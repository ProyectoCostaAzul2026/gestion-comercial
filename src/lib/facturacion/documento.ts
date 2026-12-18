// Documento fiscal (factura electrónica de venta o nota crédito) según el anexo técnico 1.9 de la DIAN: datos, totales,
// CUFE/CUDE, huella del software y código QR. Las cuentas van en centavos enteros, sin decimales flotantes, para que
// cada total cuadre exacto con lo que se escribe en el XML.
//
// El negocio no es responsable de IVA (confirmado el 2026-11-18): con `responsableIva` en falso el documento no lleva
// impuestos y el emisor va con el esquema "ZZ No aplica". El modo con IVA queda listo por si eso cambia.

import { sha384Hex } from './cripto.ts'

export type Ambiente = 'produccion' | 'pruebas'
export type TipoDocumentoFiscal = 'factura' | 'nota_credito'

export interface Municipio {
  /** Código DANE de 5 dígitos */
  codigo: string
  nombre: string
  departamento: string
  departamentoCodigo: string
}

export interface Emisor {
  razonSocial: string
  nombreComercial: string
  /** NIT sin dígito de verificación */
  nit: string
  dv: string
  tipoPersona: 'natural' | 'juridica'
  /** Responsabilidades fiscales separadas por ";" (O-13, O-15, O-23, O-47, R-99-PN) */
  responsabilidades: string
  responsableIva: boolean
  direccion: string
  municipio: Municipio
  correo: string
  telefono: string
  matricula?: string | null
}

export interface Adquirente {
  /** Tipo de documento de la tabla 13.2.1 (13 cédula, 31 NIT...) */
  tipoDocumento: string
  numero: string
  dv?: string | null
  nombre: string
  tipoPersona: 'natural' | 'juridica'
  responsabilidades: string
  responsableIva: boolean
  direccion?: string | null
  municipio?: Municipio | null
  correo?: string | null
  telefono?: string | null
}

export interface LineaDocumento {
  codigo: string
  descripcion: string
  cantidad: number
  /** Código de unidad de la DIAN (94 unidad, MTR metro, KGM kilo...) */
  unidad: string
  /** Precio de lista por unidad, con IVA incluido si lo tiene */
  precioUnitario: number
  /** Lo que de verdad se cobra por la línea, con IVA incluido y descuentos */
  total: number
  /** Tarifa de IVA (19, 5, 0). Solo cuenta si el emisor es responsable de IVA */
  ivaPorcentaje: number
}

export interface Numeracion {
  prefijo: string
  numero: number
  resolucion?: string | null
  fechaResolucion?: string | null
  desde?: number | null
  hasta?: number | null
  vigenteDesde?: string | null
  vigenteHasta?: string | null
}

export interface PagoDocumento {
  /** Código de medio de pago de la DIAN (10 efectivo, 47 transferencia, 48 tarjeta...) */
  codigo: string
  monto: number
}

export interface Documento {
  tipo: TipoDocumentoFiscal
  ambiente: Ambiente
  numeracion: Numeracion
  /** AAAA-MM-DD */
  fecha: string
  /** HH:MM:SS-05:00 */
  hora: string
  emisor: Emisor
  adquirente: Adquirente
  lineas: LineaDocumento[]
  /** Lo que paga el cliente (en una nota crédito, lo que se le reconoce) */
  totalAPagar: number
  formaPago: 'contado' | 'credito'
  pagos: PagoDocumento[]
  vence?: string | null
  notas?: string[]
  softwareId: string
  /** Factura a la que se refiere una nota crédito */
  referencia?: { numero: string; cufe: string; fecha: string } | null
  /** Concepto de la nota crédito (tabla 13.2.4: 1 devolución parcial, 2 anulación, 3 rebaja, 4 ajuste de precio) */
  motivo?: { codigo: string; descripcion: string } | null
}

export interface LineaCalculada extends LineaDocumento {
  /** Centavos: precio unitario sin IVA */
  precioBase: number
  /** Centavos: precio por cantidad, antes de descuentos */
  bruto: number
  /** Centavos: descuento (positivo) o cargo (negativo) de la línea */
  ajuste: number
  /** Centavos: valor de la línea sin IVA (LineExtensionAmount) */
  base: number
  /** Centavos de IVA de la línea */
  iva: number
  /** Tarifa que se informa (0 cuando el emisor no es responsable de IVA) */
  porcentaje: number
}

export interface Totales {
  lineas: LineaCalculada[]
  /** LineExtensionAmount: suma de las líneas sin IVA */
  base: number
  /** TaxExclusiveAmount: base de las líneas con IVA */
  baseGravada: number
  iva: number
  /** TaxInclusiveAmount */
  conImpuestos: number
  /** AllowanceTotalAmount: descuento del documento */
  descuento: number
  /** PayableRoundingAmount: redondeo hacia arriba del total */
  redondeo: number
  /** PayableAmount */
  total: number
  ivaPorTarifa: { porcentaje: number; base: number; iva: number }[]
}

export const centavos = (pesos: number) => Math.round(Number(pesos) * 100)

/** Centavos a texto con dos decimales y punto (el formato del XML y del CUFE) */
export function monto(c: number): string {
  const neg = c < 0
  const abs = Math.abs(Math.round(c))
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
  return neg ? `-${s}` : s
}

/** Cantidad con hasta 6 decimales, sin ceros de sobra */
export function cantidadTexto(n: number): string {
  return Number(n).toFixed(6).replace(/\.?0+$/, '')
}

export function calcularTotales(doc: Pick<Documento, 'lineas' | 'totalAPagar' | 'emisor'>): Totales {
  const conIva = doc.emisor.responsableIva
  const lineas = doc.lineas.map((l): LineaCalculada => {
    const porcentaje = conIva ? Number(l.ivaPorcentaje) || 0 : 0
    const totalC = centavos(l.total)
    const factor = 1 + porcentaje / 100
    const base = porcentaje > 0 ? Math.round(totalC / factor) : totalC
    const precioBase = porcentaje > 0 ? Math.round(centavos(l.precioUnitario) / factor) : centavos(l.precioUnitario)
    const bruto = Math.round(precioBase * Number(l.cantidad))
    return { ...l, porcentaje, precioBase, bruto, ajuste: bruto - base, base, iva: totalC - base }
  })
  const base = lineas.reduce((s, l) => s + l.base, 0)
  const iva = lineas.reduce((s, l) => s + l.iva, 0)
  const baseGravada = conIva ? lineas.reduce((s, l) => s + l.base, 0) : 0
  const conImpuestos = base + iva
  const total = centavos(doc.totalAPagar)
  const diferencia = total - conImpuestos
  const tarifas = new Map<number, { porcentaje: number; base: number; iva: number }>()
  if (conIva) {
    for (const l of lineas) {
      const t = tarifas.get(l.porcentaje) ?? { porcentaje: l.porcentaje, base: 0, iva: 0 }
      t.base += l.base
      t.iva += l.iva
      tarifas.set(l.porcentaje, t)
    }
  }
  return {
    lineas,
    base,
    baseGravada,
    iva,
    conImpuestos,
    descuento: diferencia < 0 ? -diferencia : 0,
    redondeo: diferencia > 0 ? diferencia : 0,
    total,
    ivaPorTarifa: [...tarifas.values()].sort((a, b) => b.porcentaje - a.porcentaje),
  }
}

export function numeroCompleto(n: Pick<Numeracion, 'prefijo' | 'numero'>): string {
  return `${n.prefijo ?? ''}${n.numero}`
}

/**
 * CUFE (factura) o CUDE (nota crédito) con SHA-384, como en la sección 11 del anexo técnico:
 * número + fecha + hora + valor sin impuestos + 01 + IVA + 04 + INC + 03 + ICA + total + NIT del emisor +
 * documento del adquirente + clave técnica (factura) o PIN del software (nota) + ambiente (1 producción, 2 pruebas).
 */
export function cadenaCufe(doc: Documento, totales: Totales, claveOPin: string): string {
  return [
    numeroCompleto(doc.numeracion),
    doc.fecha,
    doc.hora,
    monto(totales.base),
    '01', monto(totales.iva),
    '04', monto(0),
    '03', monto(0),
    monto(totales.total),
    doc.emisor.nit,
    doc.adquirente.numero,
    claveOPin,
    doc.ambiente === 'produccion' ? '1' : '2',
  ].join('')
}

export async function calcularCufe(doc: Documento, totales: Totales, claveOPin: string): Promise<string> {
  return sha384Hex(cadenaCufe(doc, totales, claveOPin))
}

/** Huella del software: SHA-384 de identificador del software + PIN + número del documento */
export async function codigoSeguridadSoftware(softwareId: string, pin: string, numero: string): Promise<string> {
  return sha384Hex(`${softwareId}${pin}${numero}`)
}

/** Dirección de consulta del documento en el catálogo de la DIAN (va en el código QR) */
export function urlConsultaDian(cufe: string, ambiente: Ambiente): string {
  const servidor = ambiente === 'produccion' ? 'catalogo-vpfe' : 'catalogo-vpfe-hab'
  return `https://${servidor}.dian.gov.co/document/searchqr?documentkey=${cufe}`
}

/** Dígito de verificación de un NIT (algoritmo de la DIAN, módulo 11) */
export function digitoVerificacion(nit: string): string {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]
  const d = nit.replace(/\D/g, '')
  let suma = 0
  for (let i = 0; i < d.length; i++) suma += Number(d[d.length - 1 - i]) * pesos[i]
  const r = suma % 11
  return String(r > 1 ? 11 - r : r)
}

/** Separa "900.123.456-7" en número y dígito; sin guion, el dígito queda null */
export function separarNit(texto: string): { numero: string; dv: string | null } {
  const limpio = (texto ?? '').trim()
  const m = limpio.match(/^([\d.\s]+)-\s*(\d)$/)
  if (m) return { numero: m[1].replace(/\D/g, ''), dv: m[2] }
  return { numero: limpio.replace(/\D/g, ''), dv: null }
}

// ---------------------------------------------------------------------------------------------------------------
// Catálogos

export const TIPOS_DOCUMENTO: { codigo: string; nombre: string }[] = [
  { codigo: '13', nombre: 'Cédula de ciudadanía' },
  { codigo: '31', nombre: 'NIT' },
  { codigo: '22', nombre: 'Cédula de extranjería' },
  { codigo: '41', nombre: 'Pasaporte' },
  { codigo: '42', nombre: 'Documento de identificación extranjero' },
  { codigo: '47', nombre: 'Permiso especial de permanencia (PEP)' },
  { codigo: '48', nombre: 'Permiso por protección temporal (PPT)' },
  { codigo: '50', nombre: 'NIT de otro país' },
  { codigo: '12', nombre: 'Tarjeta de identidad' },
  { codigo: '11', nombre: 'Registro civil' },
  { codigo: '21', nombre: 'Tarjeta de extranjería' },
  { codigo: '91', nombre: 'NUIP' },
]

export const RESPONSABILIDADES: { codigo: string; nombre: string }[] = [
  { codigo: 'R-99-PN', nombre: 'No aplica (otros)' },
  { codigo: 'O-13', nombre: 'Gran contribuyente' },
  { codigo: 'O-15', nombre: 'Autorretenedor' },
  { codigo: 'O-23', nombre: 'Agente de retención IVA' },
  { codigo: 'O-47', nombre: 'Régimen simple de tributación' },
]

const DEPARTAMENTOS: Record<string, string> = {
  '05': 'Antioquia', '08': 'Atlántico', '11': 'Bogotá', '13': 'Bolívar', '15': 'Boyacá', '17': 'Caldas',
  '18': 'Caquetá', '19': 'Cauca', '20': 'Cesar', '23': 'Córdoba', '25': 'Cundinamarca', '27': 'Chocó', '41': 'Huila',
  '44': 'La Guajira', '47': 'Magdalena', '50': 'Meta', '52': 'Nariño', '54': 'Norte de Santander', '63': 'Quindío',
  '66': 'Risaralda', '68': 'Santander', '70': 'Sucre', '73': 'Tolima', '76': 'Valle del Cauca', '81': 'Arauca',
  '85': 'Casanare', '86': 'Putumayo', '88': 'San Andrés', '91': 'Amazonas', '94': 'Guainía', '95': 'Guaviare',
  '97': 'Vaupés', '99': 'Vichada',
}

/** Municipios más usados (Bogotá, la Sabana y capitales). Otro municipio se escribe con su código DANE. */
export const MUNICIPIOS: { codigo: string; nombre: string }[] = [
  ['11001', 'Bogotá, D.C.'], ['25754', 'Soacha'], ['25175', 'Chía'], ['25473', 'Mosquera'], ['25286', 'Funza'],
  ['25430', 'Madrid'], ['25214', 'Cota'], ['25269', 'Facatativá'], ['25899', 'Zipaquirá'], ['25126', 'Cajicá'],
  ['25740', 'Sibaté'], ['25290', 'Fusagasugá'], ['25307', 'Girardot'], ['25377', 'La Calera'], ['25817', 'Tocancipá'],
  ['25758', 'Sopó'], ['25799', 'Tenjo'], ['25785', 'Tabio'], ['25295', 'Gachancipá'], ['25099', 'Bojacá'],
  ['25260', 'El Rosal'], ['25769', 'Subachoque'], ['05001', 'Medellín'], ['76001', 'Cali'], ['08001', 'Barranquilla'],
  ['13001', 'Cartagena'], ['68001', 'Bucaramanga'], ['50001', 'Villavicencio'], ['15001', 'Tunja'], ['73001', 'Ibagué'],
  ['41001', 'Neiva'], ['66001', 'Pereira'], ['17001', 'Manizales'], ['63001', 'Armenia'], ['52001', 'Pasto'],
  ['54001', 'Cúcuta'], ['47001', 'Santa Marta'], ['23001', 'Montería'], ['70001', 'Sincelejo'], ['20001', 'Valledupar'],
  ['19001', 'Popayán'], ['85001', 'Yopal'],
].map(([codigo, nombre]) => ({ codigo, nombre }))

export function municipio(codigo: string | null | undefined): Municipio | null {
  const c = (codigo ?? '').trim()
  if (!/^\d{5}$/.test(c)) return null
  const dep = c.slice(0, 2)
  return {
    codigo: c,
    nombre: MUNICIPIOS.find((m) => m.codigo === c)?.nombre ?? `Municipio ${c}`,
    departamento: DEPARTAMENTOS[dep] ?? dep,
    departamentoCodigo: dep,
  }
}

/** Medio de pago del sistema → código de la DIAN (tabla 13.3.4.2) */
export function codigoMedioPago(metodo: string): string {
  switch (metodo) {
    case 'efectivo': return '10'
    case 'tarjeta': return '48'
    case 'nequi':
    case 'daviplata':
    case 'transferencia': return '47'
    default: return 'ZZZ'
  }
}

/** Unidad de venta → código de unidad de la DIAN. Lo que se vende por unidad es 94. */
export function codigoUnidad(unidadMedida: string | null | undefined, porFraccion: boolean): string {
  if (!porFraccion) return '94'
  const palabra = (unidadMedida ?? '').trim().split(/\s+/).pop() ?? ''
  const mapa: Record<string, string> = {
    Metro: 'MTR', cm: 'CMT', mm: 'MMT', Kg: 'KGM', g: 'GRM', Libra: 'LBR', L: 'LTR', mL: 'MLT', 'Galón': 'GLL',
    Yarda: 'YRD', Pie: 'FOT', Pulgada: 'INH', Tonelada: 'TNE', Onza: 'ONZ',
  }
  return mapa[palabra] ?? '94'
}

// ---------------------------------------------------------------------------------------------------------------
// De la venta (lo que guarda la base al preparar la factura) al documento

export interface ClienteFiscal {
  nombre: string
  nit_cc: string | null
  tipo_documento: string | null
  dv: string | null
  tipo_persona: string | null
  responsabilidad_fiscal: string | null
  responsable_iva: boolean | null
  direccion: string | null
  municipio_codigo: string | null
  email: string | null
  telefono: string | null
}

export interface InstantaneaVenta {
  venta: { id: string; numero_ticket: number; fecha: string; hora: string | null; total: number; tipo_pago: string }
  cliente: ClienteFiscal
  items: {
    codigo: string | null
    nombre: string
    cantidad: number
    cantidad_fraccion: number | null
    es_fraccionado: boolean
    unidad_medida: string | null
    precio_unitario: number
    subtotal: number
    iva_porcentaje: number | null
  }[]
  servicios: { nombre: string; precio: number }[]
  pagos: { metodo: string; monto: number }[]
  credito?: { fecha_pago_programada: string | null } | null
}

/** Datos del cliente que faltan para facturarle; vacío si está completo */
export function faltantesCliente(c: Partial<ClienteFiscal> | null | undefined): string[] {
  const f: string[] = []
  if (!c?.nombre?.trim()) f.push('nombre')
  const { numero } = separarNit(c?.nit_cc ?? '')
  if (!numero || numero.length < 5) f.push('número de documento')
  if (!c?.tipo_documento) f.push('tipo de documento')
  return f
}

export function adquirenteDesdeCliente(c: ClienteFiscal): Adquirente {
  const { numero, dv } = separarNit(c.nit_cc ?? '')
  const tipo = c.tipo_documento || '13'
  return {
    tipoDocumento: tipo,
    numero,
    dv: tipo === '31' ? (c.dv || dv || digitoVerificacion(numero)) : null,
    nombre: c.nombre.trim(),
    tipoPersona: c.tipo_persona === 'juridica' ? 'juridica' : 'natural',
    responsabilidades: c.responsabilidad_fiscal || 'R-99-PN',
    responsableIva: !!c.responsable_iva,
    direccion: c.direccion?.trim() || null,
    municipio: municipio(c.municipio_codigo),
    correo: c.email?.trim() || null,
    telefono: c.telefono?.trim() || null,
  }
}

export function lineasDesdeVenta(v: InstantaneaVenta): LineaDocumento[] {
  const items = v.items.map((i): LineaDocumento => {
    const cantidad = i.es_fraccionado && i.cantidad_fraccion != null ? Number(i.cantidad_fraccion) : Number(i.cantidad)
    return {
      codigo: i.codigo || 'SIN-CODIGO',
      descripcion: i.nombre,
      cantidad,
      unidad: codigoUnidad(i.unidad_medida, i.es_fraccionado),
      precioUnitario: Number(i.precio_unitario),
      total: Number(i.subtotal),
      ivaPorcentaje: Number(i.iva_porcentaje ?? 0),
    }
  })
  const servicios = v.servicios.map((s, n): LineaDocumento => ({
    codigo: `SERV-${n + 1}`,
    descripcion: s.nombre,
    cantidad: 1,
    unidad: '94',
    precioUnitario: Number(s.precio),
    total: Number(s.precio),
    ivaPorcentaje: 0,
  }))
  return [...items, ...servicios]
}

export function pagosDesdeVenta(v: InstantaneaVenta): { forma: 'contado' | 'credito'; pagos: PagoDocumento[] } {
  if (v.venta.tipo_pago === 'credito') return { forma: 'credito', pagos: [{ codigo: 'ZZZ', monto: Number(v.venta.total) }] }
  const pagos = v.pagos.map((p) => ({ codigo: codigoMedioPago(p.metodo), monto: Number(p.monto) }))
  return { forma: 'contado', pagos: pagos.length ? pagos : [{ codigo: '10', monto: Number(v.venta.total) }] }
}

/** Fecha y hora de emisión en Bogotá, con el formato del anexo */
export function fechaHoraBogota(d: Date): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d)
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? '00'
  return { fecha: `${p('year')}-${p('month')}-${p('day')}`, hora: `${p('hour')}:${p('minute')}:${p('second')}-05:00` }
}
