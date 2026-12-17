// Factura electrónica del proveedor (DIAN, UBL 2.1): lee el XML, o el ZIP que lo trae junto al PDF, y saca el
// proveedor, el número, las fechas, los totales y cada renglón. Gratis y sin IA: el XML ya trae todo escrito.
// La lectura de fotos o PDF escaneados está en factura-ia.ts (pre implementada, detenida porque necesita un servicio
// de pago).

import { hijo, hijos, leerXml, texto, type NodoXml } from './xml-simple.ts'
import { esZip, listarZip } from './zip-lectura.ts'

export interface ProveedorFactura {
  nombre: string
  /** NIT sin dígito de verificación, solo números */
  nit: string
  dv: string | null
  telefono: string | null
  correo: string | null
  direccion: string | null
}

export interface RenglonFactura {
  linea: number
  descripcion: string
  /** Código del producto para el proveedor (SellersItemIdentification) */
  referencia: string | null
  /** Código estándar si lo trae (StandardItemIdentification): GTIN o el del proveedor */
  codigoEstandar: string | null
  marca: string | null
  cantidad: number
  /** Código UN/ECE de la unidad (94, EA, MTR, KGM...) */
  unidad: string
  /** Costo unitario sin IVA, ya con los descuentos del renglón */
  costoUnitario: number
  /** Precio de lista sin IVA, antes de descuentos */
  precioLista: number
  descuento: number
  /** Porcentaje de IVA del renglón; null si no trae IVA */
  iva: number | null
  totalSinIva: number
}

export interface FacturaLeida {
  origen: 'xml' | 'ia'
  /** Código único de la factura electrónica (CUFE) */
  cufe: string | null
  numero: string
  fechaEmision: string
  fechaVence: string | null
  moneda: string
  proveedor: ProveedorFactura
  totales: { subtotal: number; iva: number; descuentos: number; cargos: number; total: number }
  renglones: RenglonFactura[]
  /** Cosas para revisar: totales que no cuadran, moneda distinta, cantidades con decimales... */
  avisos: string[]
}

const UNIDADES: Record<string, string> = {
  '94': 'unidad', EA: 'unidad', NIU: 'unidad', C62: 'unidad', H87: 'pieza', UN: 'unidad', ZZ: 'unidad',
  MTR: 'metro', MTK: 'm²', MTQ: 'm³', CMT: 'centímetro', MMT: 'milímetro', KGM: 'kilo', GRM: 'gramo', LTR: 'litro',
  MLT: 'mililitro', GLL: 'galón', BX: 'caja', PK: 'paquete', PA: 'paquete', BG: 'bolsa', RO: 'rollo', DZN: 'docena',
  PR: 'par', SET: 'juego', TNE: 'tonelada', LBR: 'libra', FOT: 'pie', INH: 'pulgada',
}

/** Nombre de la unidad para mostrar */
export function nombreUnidad(codigo: string): string {
  return UNIDADES[codigo.toUpperCase()] ?? codigo
}

const numero = (valor: string): number => {
  const n = Number(valor.replace(/\s/g, ''))
  return Number.isFinite(n) ? n : 0
}
const redondear = (v: number) => Math.round((v + Math.sign(v) * 1e-9) * 100) / 100
const vacio = (v: string) => (v ? v : null)

/** Solo los dígitos del NIT, sin el dígito de verificación si viene con guion ("900.123.456-7" → "900123456") */
export function normalizarNit(nit: string | null | undefined): string {
  if (!nit) return ''
  const sinDv = nit.includes('-') ? nit.slice(0, nit.lastIndexOf('-')) : nit
  return sinDv.replace(/\D/g, '')
}

/** Referencia para comparar: mayúsculas, sin espacios, puntos, guiones ni barras ("ab-12 3" → "AB123") */
export function normalizarReferencia(ref: string | null | undefined): string {
  return (ref ?? '').toUpperCase().replace(/[\s.\-_/\\]/g, '')
}

function ivaDe(nodo: NodoXml): number | null {
  for (const total of hijos(nodo, 'TaxTotal')) {
    for (const sub of hijos(total, 'TaxSubtotal')) {
      if (texto(sub, 'TaxCategory', 'TaxScheme', 'ID') === '01') return numero(texto(sub, 'TaxCategory', 'Percent'))
    }
  }
  return null
}

function sumarImpuesto(factura: NodoXml, esquema: string): number {
  let suma = 0
  for (const total of hijos(factura, 'TaxTotal')) {
    for (const sub of hijos(total, 'TaxSubtotal')) {
      if (texto(sub, 'TaxCategory', 'TaxScheme', 'ID') === esquema) suma += numero(texto(sub, 'TaxAmount'))
    }
  }
  return suma
}

function leerRenglon(linea: NodoXml, indice: number, avisos: string[]): RenglonFactura {
  const item = hijo(linea, 'Item')
  const cantidadNodo = hijo(linea, 'InvoicedQuantity')
  const cantidad = numero(cantidadNodo?.texto ?? '')
  const unidad = (cantidadNodo?.atributos.unitCode ?? '94').trim() || '94'
  const totalSinIva = numero(texto(linea, 'LineExtensionAmount'))
  const precio = numero(texto(linea, 'Price', 'PriceAmount'))
  const base = numero(texto(linea, 'Price', 'BaseQuantity')) || 1
  let descuento = 0
  for (const ac of hijos(linea, 'AllowanceCharge')) {
    if (texto(ac, 'ChargeIndicator') === 'false') descuento += numero(texto(ac, 'Amount'))
  }
  const descripcion = (texto(item, 'Description') || texto(item, 'Name') || 'Sin descripción').replace(/\s+/g, ' ')
  const numeroLinea = numero(texto(linea, 'ID')) || indice + 1
  if (!(cantidad > 0)) avisos.push(`El renglón ${numeroLinea} no trae una cantidad válida`)
  else if (!Number.isInteger(cantidad)) {
    avisos.push(`El renglón ${numeroLinea} (${descripcion}) tiene ${cantidad} ${nombreUnidad(unidad)}: escribe una cantidad entera`)
  }
  // El costo sale del total del renglón (ya con descuentos y sin IVA); si no hay total, del precio de lista
  const costo = cantidad > 0 && totalSinIva > 0 ? totalSinIva / cantidad : precio / base
  return {
    linea: numeroLinea,
    descripcion: descripcion.slice(0, 300),
    referencia: vacio(texto(item, 'SellersItemIdentification', 'ID')),
    codigoEstandar: vacio(texto(item, 'StandardItemIdentification', 'ID')),
    marca: vacio(texto(item, 'BrandName')),
    cantidad,
    unidad,
    costoUnitario: redondear(costo),
    precioLista: redondear(precio / base),
    descuento: redondear(descuento),
    iva: ivaDe(linea),
    totalSinIva: redondear(totalSinIva),
  }
}

/** Saca la factura (Invoice) de un AttachedDocument de la DIAN, que la trae como texto dentro de Description */
function facturaDentro(documento: NodoXml): NodoXml {
  if (documento.nombre === 'Invoice') return documento
  if (documento.nombre === 'CreditNote') throw new Error('Es una nota crédito, no una factura')
  if (documento.nombre === 'DebitNote') throw new Error('Es una nota débito, no una factura')
  if (documento.nombre === 'AttachedDocument') {
    for (const adjunto of hijos(documento, 'Attachment')) {
      const descripcion = texto(adjunto, 'ExternalReference', 'Description')
      if (descripcion.includes('<')) {
        const interno = leerXml(descripcion)
        if (interno.nombre === 'Invoice' || interno.nombre === 'CreditNote' || interno.nombre === 'DebitNote') return facturaDentro(interno)
      }
    }
    throw new Error('El documento adjunto no trae la factura')
  }
  throw new Error('El XML no es una factura electrónica')
}

/** Lee el texto de un XML de factura electrónica (Invoice o AttachedDocument) */
export function leerFacturaXml(xml: string): FacturaLeida {
  const factura = facturaDentro(leerXml(xml))
  const avisos: string[] = []
  const parte = hijo(factura, 'AccountingSupplierParty', 'Party')
  const esquema = hijo(parte, 'PartyTaxScheme')
  const empresa = hijo(esquema, 'CompanyID') ?? hijo(parte, 'PartyLegalEntity', 'CompanyID')
  const nit = normalizarNit(empresa?.texto ?? '')
  if (!nit) throw new Error('La factura no trae el NIT del proveedor')
  const nombre = texto(esquema, 'RegistrationName') || texto(parte, 'PartyLegalEntity', 'RegistrationName') ||
    texto(parte, 'PartyName', 'Name') || `NIT ${nit}`
  const direccion = texto(hijo(parte, 'PhysicalLocation', 'Address', 'AddressLine'), 'Line') ||
    texto(hijo(esquema, 'RegistrationAddress', 'AddressLine'), 'Line')
  const ciudad = texto(parte, 'PhysicalLocation', 'Address', 'CityName')

  const numeroFactura = texto(factura, 'ID')
  if (!numeroFactura) throw new Error('La factura no trae número')
  const fechaEmision = texto(factura, 'IssueDate')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaEmision)) throw new Error('La factura no trae una fecha válida')
  const vence = texto(factura, 'DueDate') || texto(factura, 'PaymentMeans', 'PaymentDueDate')
  const moneda = texto(factura, 'DocumentCurrencyCode') || 'COP'
  if (moneda !== 'COP') avisos.push(`La factura está en ${moneda}, no en pesos: revisa los costos`)

  const lineas = hijos(factura, 'InvoiceLine')
  if (lineas.length === 0) throw new Error('La factura no trae renglones')
  if (lineas.length > 500) throw new Error('La factura trae más de 500 renglones')
  const renglones = lineas.map((l, i) => leerRenglon(l, i, avisos))

  const totales = hijo(factura, 'LegalMonetaryTotal')
  const subtotal = numero(texto(totales, 'LineExtensionAmount'))
  const total = numero(texto(totales, 'PayableAmount')) || numero(texto(totales, 'TaxInclusiveAmount'))
  const descuentos = numero(texto(totales, 'AllowanceTotalAmount'))
  const cargos = numero(texto(totales, 'ChargeTotalAmount'))
  const sumaRenglones = renglones.reduce((s, r) => s + r.totalSinIva, 0)
  if (subtotal > 0 && Math.abs(sumaRenglones - subtotal) > 1) {
    avisos.push('La suma de los renglones no da el subtotal de la factura: revisa los costos')
  }
  if (descuentos > 0) avisos.push('La factura trae un descuento general que no está repartido en los renglones')
  if (cargos > 0) avisos.push('La factura trae cargos (por ejemplo, fletes) que no están en los renglones')

  return {
    origen: 'xml',
    cufe: vacio(texto(factura, 'UUID')),
    numero: numeroFactura.slice(0, 100),
    fechaEmision,
    fechaVence: /^\d{4}-\d{2}-\d{2}$/.test(vence) ? vence : null,
    moneda,
    proveedor: {
      nombre: nombre.replace(/\s+/g, ' ').slice(0, 200),
      nit,
      dv: vacio((empresa?.atributos.schemeID ?? '').trim()),
      telefono: vacio(texto(parte, 'Contact', 'Telephone')),
      correo: vacio(texto(parte, 'Contact', 'ElectronicMail')),
      direccion: vacio([direccion, ciudad].filter(Boolean).join(', ')),
    },
    totales: { subtotal: redondear(subtotal), iva: redondear(sumarImpuesto(factura, '01')), descuentos, cargos, total: redondear(total) },
    renglones,
    avisos,
  }
}

/** Pasa los bytes de un XML a texto, respetando la codificación que declara (UTF-8 o ISO-8859-1) */
export function textoDeXml(bytes: Uint8Array): string {
  const cabecera = new TextDecoder('latin1').decode(bytes.subarray(0, 200))
  const declarada = /encoding\s*=\s*["']([^"']+)["']/i.exec(cabecera)?.[1]?.toLowerCase()
  const latina = declarada === 'iso-8859-1' || declarada === 'latin1' || declarada === 'windows-1252'
  return new TextDecoder(latina ? 'windows-1252' : 'utf-8').decode(bytes).replace(/^\uFEFF/, '')
}

/** Tamaño máximo del archivo que se sube (XML o ZIP) */
export const MAXIMO_ARCHIVO_FACTURA = 10 * 1024 * 1024

/**
 * Lee la factura de un archivo: un XML o un ZIP que lo traiga (el que manda el proveedor por correo, con el PDF).
 * Lanza un error con un mensaje para el usuario si no se puede.
 */
export async function leerArchivoFactura(bytes: Uint8Array): Promise<FacturaLeida> {
  if (bytes.length > MAXIMO_ARCHIVO_FACTURA) throw new Error('El archivo pesa más de 10 MB')
  if (esZip(bytes)) {
    const xmls = listarZip(bytes).filter(a => a.nombre.toLowerCase().endsWith('.xml'))
    if (xmls.length === 0) throw new Error('El ZIP no trae el XML de la factura: pídeselo al proveedor')
    let error: Error | null = null
    for (const archivo of xmls) {
      try {
        return leerFacturaXml(textoDeXml(await archivo.leer()))
      } catch (e) {
        error = e instanceof Error ? e : new Error('No se pudo leer el XML')
      }
    }
    throw error ?? new Error('No se pudo leer el XML')
  }
  const inicio = new TextDecoder('latin1').decode(bytes.subarray(0, 4)).replace(/^\u00EF\u00BB\u00BF/, '')
  if (inicio.startsWith('%PDF')) {
    throw new Error('Es un PDF. Sube el XML o el ZIP que manda el proveedor; leer PDF todavía no está disponible')
  }
  if (!textoDeXml(bytes.subarray(0, 400)).trimStart().startsWith('<')) {
    throw new Error('El archivo no es un XML ni un ZIP')
  }
  return leerFacturaXml(textoDeXml(bytes))
}

/** Busca el proveedor del sistema con el mismo NIT */
export function proveedorPorNit<T extends { nit_ruc: string | null }>(proveedores: T[], nit: string): T | null {
  const buscado = normalizarNit(nit)
  if (!buscado) return null
  return proveedores.find(p => {
    const propio = normalizarNit(p.nit_ruc)
    // Algunos guardan el NIT con el dígito de verificación pegado (9001234567)
    return propio === buscado || (propio.length === buscado.length + 1 && propio.startsWith(buscado))
  }) ?? null
}

