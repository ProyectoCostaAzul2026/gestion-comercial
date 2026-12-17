// Lectura de facturas en foto o PDF escaneado con un agente de IA (Claude).
//
// PRE IMPLEMENTADA, DETENIDA: leer una imagen con IA se cobra por uso, así que la ruta /api/factura-ia responde
// "no disponible todavía" y nunca hace la llamada. Aquí queda lista la estructura para cuando se active:
//   - la petición exacta (modelo, instrucciones, esquema de la respuesta),
//   - la validación de lo que devuelva, que lo convierte en la misma FacturaLeida que el lector del XML,
//     así el resto del flujo (emparejar productos, revisar, importar) es el mismo para las dos vías.
// Cómo activarla está en docs/pendientes.md ("Lectura de facturas con IA").

import { normalizarNit, type FacturaLeida, type RenglonFactura } from './factura-electronica.ts'

/** Modelo de Claude con el que se leería la factura */
export const MODELO_FACTURA_IA = 'claude-opus-5-5'

/** Tipos de archivo que leería: fotos y PDF (escaneado o no) */
export const TIPOS_FACTURA_IA = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const
export type TipoFacturaIa = (typeof TIPOS_FACTURA_IA)[number]

/** Tamaño máximo del archivo que se mandaría (el límite de la petición es 32 MB; base64 crece un tercio) */
export const MAXIMO_ARCHIVO_IA = 15 * 1024 * 1024

export interface EstadoFacturaIa {
  disponible: boolean
  motivo: string
}

/**
 * Si la lectura con IA se puede usar. Hoy siempre responde que no: además de la variable que la enciende
 * (FACTURA_IA_HABILITADA=si) hace falta la clave del servicio y el código de la llamada, que no se ha puesto a
 * propósito para que no haya forma de generar un cobro.
 */
export function estadoFacturaIa(): EstadoFacturaIa {
  return {
    disponible: false,
    motivo:
      'La lectura de fotos y PDF escaneados con IA no está disponible todavía porque es un servicio de pago. ' +
      'Por ahora sube el XML o el ZIP de la factura electrónica, que se lee gratis.',
  }
}

export const INSTRUCCIONES_FACTURA_IA = `Lees facturas de compra de proveedores colombianos para registrarlas en el inventario de una tienda.
Copia los datos tal como aparecen en el documento. Si un dato no aparece o no se lee, déjalo en null; no lo inventes ni lo calcules.
- nit: el NIT del proveedor (quien vende), no el del comprador. Escríbelo como aparece, con el dígito de verificación si lo trae.
- Fechas en formato AAAA-MM-DD.
- Valores en pesos, como números sin separadores de miles (1.234.567,50 se escribe 1234567.5).
- Un renglón por cada producto facturado, en el orden de la factura. costo_unitario es el valor unitario sin IVA y ya con el descuento del renglón, si lo hay.
- referencia es el código del producto que usa el proveedor (código, ref., item), si lo trae.
- iva es el porcentaje de IVA del renglón (19, 5 o 0), o null si no se indica.
- En dudas, anota en "dudas" qué dato no se leía bien o qué no cuadraba.`

const numeroONulo = { type: ['number', 'null'] }
const textoONulo = { type: ['string', 'null'] }

/** Esquema JSON de la respuesta (salida estructurada) */
export const ESQUEMA_FACTURA_IA = {
  type: 'object',
  additionalProperties: false,
  required: ['es_factura', 'proveedor', 'numero', 'fecha_emision', 'fecha_vence', 'totales', 'renglones', 'dudas'],
  properties: {
    es_factura: { type: 'boolean' },
    proveedor: {
      type: 'object',
      additionalProperties: false,
      required: ['nombre', 'nit', 'telefono', 'correo', 'direccion'],
      properties: { nombre: textoONulo, nit: textoONulo, telefono: textoONulo, correo: textoONulo, direccion: textoONulo },
    },
    numero: textoONulo,
    fecha_emision: textoONulo,
    fecha_vence: textoONulo,
    totales: {
      type: 'object',
      additionalProperties: false,
      required: ['subtotal', 'iva', 'descuentos', 'total'],
      properties: { subtotal: numeroONulo, iva: numeroONulo, descuentos: numeroONulo, total: numeroONulo },
    },
    renglones: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['descripcion', 'referencia', 'cantidad', 'costo_unitario', 'iva'],
        properties: {
          descripcion: { type: 'string' },
          referencia: textoONulo,
          cantidad: { type: 'number' },
          costo_unitario: { type: 'number' },
          iva: numeroONulo,
        },
      },
    },
    dudas: { type: 'array', items: { type: 'string' } },
  },
} as const

/**
 * Cuerpo de la petición a la API de mensajes de Claude para leer una factura. Cuando se active, se manda con el SDK
 * oficial (@anthropic-ai/sdk): client.messages.create(armarPeticionFacturaIa(...)).
 */
export function armarPeticionFacturaIa(archivo: { tipo: TipoFacturaIa; base64: string }) {
  const bloqueArchivo =
    archivo.tipo === 'application/pdf'
      ? { type: 'document' as const, source: { type: 'base64' as const, media_type: archivo.tipo, data: archivo.base64 } }
      : { type: 'image' as const, source: { type: 'base64' as const, media_type: archivo.tipo, data: archivo.base64 } }
  return {
    model: MODELO_FACTURA_IA,
    max_tokens: 16000,
    thinking: { type: 'adaptive' as const },
    output_config: {
      effort: 'medium' as const,
      format: { type: 'json_schema' as const, schema: ESQUEMA_FACTURA_IA },
    },
    system: INSTRUCCIONES_FACTURA_IA,
    messages: [
      {
        role: 'user' as const,
        content: [bloqueArchivo, { type: 'text' as const, text: 'Lee esta factura de compra.' }],
      },
    ],
  }
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const textoLimpio = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 500) : null)
const numeroLimpio = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const fechaLimpia = (v: unknown): string | null => {
  const t = textoLimpio(v)
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)) ? t : null
}
const redondear = (v: number) => Math.round(v * 100) / 100

/**
 * Convierte la respuesta de la IA en una FacturaLeida, revisando cada dato: lo que no tenga la forma esperada se
 * descarta o queda como aviso. Lanza un error con un mensaje para la persona si no hay nada que se pueda usar.
 */
export function facturaDesdeIa(respuesta: unknown): FacturaLeida {
  if (!esObjeto(respuesta)) throw new Error('La lectura de la factura no trajo datos.')
  if (respuesta.es_factura === false) throw new Error('El archivo no parece una factura de compra.')

  const avisos = ['Leída con IA desde una foto o un PDF: revisa cada renglón contra el papel antes de importar.']
  const prov = esObjeto(respuesta.proveedor) ? respuesta.proveedor : {}
  const nitCrudo = textoLimpio(prov.nit)
  const nit = normalizarNit(nitCrudo)
  if (!nit) avisos.push('No se leyó el NIT del proveedor: elígelo de la lista.')
  const dv = nitCrudo && nitCrudo.includes('-') ? nitCrudo.slice(nitCrudo.lastIndexOf('-') + 1).replace(/\D/g, '') || null : null

  const renglones: RenglonFactura[] = []
  const lista = Array.isArray(respuesta.renglones) ? respuesta.renglones.slice(0, 500) : []
  lista.forEach((r, i) => {
    if (!esObjeto(r)) return
    const descripcion = textoLimpio(r.descripcion)
    const cantidad = numeroLimpio(r.cantidad)
    const costo = numeroLimpio(r.costo_unitario)
    if (!descripcion || cantidad === null || cantidad <= 0 || costo === null || costo < 0) {
      avisos.push(`El renglón ${i + 1} no se leyó completo y se dejó por fuera.`)
      return
    }
    const iva = numeroLimpio(r.iva)
    renglones.push({
      linea: renglones.length + 1,
      descripcion,
      referencia: textoLimpio(r.referencia),
      codigoEstandar: null,
      marca: null,
      cantidad,
      unidad: '94',
      costoUnitario: redondear(costo),
      precioLista: redondear(costo),
      descuento: 0,
      iva: iva !== null && iva >= 0 && iva <= 100 ? iva : null,
      totalSinIva: redondear(costo * cantidad),
    })
  })
  if (renglones.length === 0) throw new Error('No se pudo leer ningún renglón de la factura.')
  if (renglones.some((r) => !Number.isInteger(r.cantidad))) {
    avisos.push('Hay cantidades con decimales: corrígelas a unidades enteras antes de importar.')
  }

  const tot = esObjeto(respuesta.totales) ? respuesta.totales : {}
  const subtotalRenglones = redondear(renglones.reduce((s, r) => s + r.totalSinIva, 0))
  const subtotal = numeroLimpio(tot.subtotal) ?? subtotalRenglones
  const iva = numeroLimpio(tot.iva) ?? 0
  const descuentos = numeroLimpio(tot.descuentos) ?? 0
  const total = numeroLimpio(tot.total) ?? redondear(subtotal + iva - descuentos)
  if (Math.abs(subtotal - subtotalRenglones) > 1) {
    avisos.push('La suma de los renglones no da el subtotal de la factura: puede faltar o sobrar un renglón.')
  }

  const fechaEmision = fechaLimpia(respuesta.fecha_emision)
  if (!fechaEmision) avisos.push('No se leyó la fecha de la factura: revísala.')
  for (const duda of Array.isArray(respuesta.dudas) ? respuesta.dudas.slice(0, 10) : []) {
    const t = textoLimpio(duda)
    if (t) avisos.push(`Para revisar: ${t}`)
  }

  return {
    origen: 'ia',
    cufe: null,
    numero: textoLimpio(respuesta.numero) ?? '',
    fechaEmision: fechaEmision ?? '',
    fechaVence: fechaLimpia(respuesta.fecha_vence),
    moneda: 'COP',
    proveedor: {
      nombre: textoLimpio(prov.nombre) ?? '',
      nit,
      dv,
      telefono: textoLimpio(prov.telefono),
      correo: textoLimpio(prov.correo),
      direccion: textoLimpio(prov.direccion),
    },
    totales: { subtotal, iva, descuentos, cargos: 0, total },
    renglones,
    avisos,
  }
}
