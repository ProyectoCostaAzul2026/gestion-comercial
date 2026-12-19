// Motor de la factura electrónica (sin red ni base): de la fila guardada en `facturas_electronicas` y la configuración
// al documento fiscal, el XML firmado y las validaciones del conector simulado. Lo usan el servidor (para emitir) y la
// pantalla (para la representación gráfica en PDF), así los dos leen el mismo documento.

import { certificadoDePrueba, type FirmanteXml } from './cripto.ts'
import {
  adquirenteDesdeCliente, calcularCufe, calcularTotales, codigoSeguridadSoftware, digitoVerificacion, fechaHoraBogota,
  lineasDesdeVenta, municipio, numeroCompleto, pagosDesdeVenta, urlConsultaDian,
  type Ambiente, type Documento, type Emisor, type InstantaneaVenta, type Totales, type TipoDocumentoFiscal,
} from './documento.ts'
import { firmarXades } from './firma.ts'
import type { ConfigSiigo } from './siigo.ts'
import { construirXml } from './ubl.ts'
import { documentoXml } from './xml.ts'

export type Conector = 'simulado' | 'dian' | 'siigo'
export type EstadoFactura = 'pendiente' | 'aceptada' | 'rechazada' | 'error' | 'no_disponible'

/** Clave técnica del ejemplo del anexo técnico de la DIAN: la usa el conector simulado (no sirve ante la DIAN) */
export const CLAVE_EJEMPLO_ANEXO = '693ff6f2a553c3646a063436fd4dd9ded0311471'
export const PIN_SIMULADO = '00000'

/** Lo que se guarda en facturacion_config.emisor */
export interface EmisorConfig {
  razon_social?: string
  nombre_comercial?: string
  nit?: string
  dv?: string
  tipo_persona?: 'natural' | 'juridica'
  responsabilidades?: string
  responsable_iva?: boolean
  direccion?: string
  municipio_codigo?: string
  correo?: string
  telefono?: string
  matricula?: string
}

export interface ConfigFacturacion {
  conector: Conector
  ambiente: Ambiente
  emisor: EmisorConfig
  software_id: string | null
  test_set_id: string | null
  siigo: ConfigSiigo
  emitir_al_vender?: boolean
  /** Envío real encendido en Configuración (migración integraciones_configurables; exige verificación en dos pasos) */
  dian_activa?: boolean
  siigo_activa?: boolean
}

export interface ResolucionFila {
  id: string
  ambiente: Ambiente
  tipo: TipoDocumentoFiscal
  prefijo: string
  resolucion: string | null
  fecha_resolucion: string | null
  vigente_desde: string | null
  vigente_hasta: string | null
  desde: number
  hasta: number
  siguiente: number
  activa: boolean
}

export type InstantaneaDocumento = InstantaneaVenta & {
  total_nota?: number
  referencia?: { numero: string; cufe: string | null; fecha: string; externo_id?: string | null }
}

export interface FilaFactura {
  id: string
  tipo: TipoDocumentoFiscal
  venta_id: string
  factura_id: string | null
  devolucion_id: string | null
  resolucion_id: string
  ambiente: Ambiente
  conector: Conector
  prefijo: string
  numero: number
  numero_completo: string
  emitida_en: string
  estado: EstadoFactura
  cufe: string | null
  mensajes: string[] | null
  intentos: number
  documento: InstantaneaDocumento
  total: number
  motivo_codigo: string | null
  motivo: string | null
  externo_id: string | null
  respuesta?: unknown
}

export const ETIQUETA_ESTADO: Record<EstadoFactura, string> = {
  pendiente: 'Pendiente',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
  error: 'Con error',
  no_disponible: 'No disponible todavía',
}

export const ETIQUETA_CONECTOR: Record<Conector, string> = {
  simulado: 'Simulado (prueba sin validez fiscal)',
  dian: 'Directo con la DIAN',
  siigo: 'Siigo Nube',
}

export function emisorDesdeConfig(e: EmisorConfig): Emisor {
  const nit = (e.nit ?? '').replace(/\D/g, '')
  return {
    razonSocial: (e.razon_social ?? '').trim(),
    nombreComercial: (e.nombre_comercial ?? e.razon_social ?? '').trim(),
    nit,
    dv: e.dv || (nit ? digitoVerificacion(nit) : ''),
    tipoPersona: e.tipo_persona === 'juridica' ? 'juridica' : 'natural',
    responsabilidades: e.responsabilidades || 'R-99-PN',
    responsableIva: !!e.responsable_iva,
    direccion: (e.direccion ?? '').trim(),
    municipio: municipio(e.municipio_codigo) ?? municipio('11001')!,
    correo: (e.correo ?? '').trim(),
    telefono: (e.telefono ?? '').trim(),
    matricula: e.matricula?.trim() || null,
  }
}

/** Datos del negocio que faltan para facturar */
export function faltantesEmisor(e: EmisorConfig): string[] {
  const f: string[] = []
  if (!e.razon_social?.trim()) f.push('la razón social o nombre del titular')
  const nit = (e.nit ?? '').replace(/\D/g, '')
  if (nit.length < 6) f.push('el NIT')
  else if (e.dv && e.dv !== digitoVerificacion(nit)) f.push('un dígito de verificación correcto (no coincide con el NIT)')
  if (!e.direccion?.trim()) f.push('la dirección')
  if (!municipio(e.municipio_codigo)) f.push('el municipio')
  if (!e.correo?.trim()) f.push('el correo de facturación')
  return f
}

/** Documento fiscal de una fila guardada, con la fecha y hora de emisión dadas */
export function documentoDesdeFila(
  fila: Pick<FilaFactura, 'tipo' | 'prefijo' | 'numero' | 'ambiente' | 'conector' | 'documento' | 'total' | 'motivo_codigo' | 'motivo'>,
  config: Pick<ConfigFacturacion, 'emisor' | 'software_id'>,
  resolucion: ResolucionFila | null,
  emitida: Date,
): Documento {
  const v = fila.documento
  const { fecha, hora } = fechaHoraBogota(emitida)
  const { forma, pagos } = fila.tipo === 'factura' ? pagosDesdeVenta(v) : { forma: 'contado' as const, pagos: [{ codigo: '10', monto: Number(fila.total) }] }
  const notas = fila.tipo === 'factura'
    ? [`Venta No. ${v.venta.numero_ticket}`]
    : [fila.motivo ?? 'Nota crédito']
  return {
    tipo: fila.tipo,
    ambiente: fila.ambiente,
    numeracion: {
      prefijo: fila.prefijo,
      numero: Number(fila.numero),
      resolucion: resolucion?.resolucion ?? null,
      fechaResolucion: resolucion?.fecha_resolucion ?? null,
      desde: resolucion?.desde ?? null,
      hasta: resolucion?.hasta ?? null,
      vigenteDesde: resolucion?.vigente_desde ?? null,
      vigenteHasta: resolucion?.vigente_hasta ?? null,
    },
    fecha,
    hora,
    emisor: emisorDesdeConfig(config.emisor),
    adquirente: adquirenteDesdeCliente(v.cliente),
    lineas: lineasDesdeVenta(v),
    totalAPagar: Number(fila.total),
    formaPago: forma,
    pagos,
    vence: forma === 'credito' ? (v.credito?.fecha_pago_programada ?? null) : null,
    notas,
    softwareId: config.software_id || (fila.conector === 'simulado' ? 'simulado' : ''),
    referencia: v.referencia ? { numero: v.referencia.numero, cufe: v.referencia.cufe ?? '', fecha: v.referencia.fecha } : null,
    motivo: fila.tipo === 'nota_credito' ? { codigo: fila.motivo_codigo ?? '1', descripcion: fila.motivo ?? 'Devolución de productos' } : null,
  }
}

/**
 * Revisiones del conector simulado: lo que la DIAN rechaza de entrada (datos que faltan, totales que no cuadran,
 * numeración fuera de rango o vencida). Vacío si el documento pasa.
 */
export function validarDocumento(doc: Documento, totales: Totales, cufe: string): string[] {
  const e: string[] = []
  const em = doc.emisor
  if (!em.razonSocial) e.push('Falta la razón social del negocio')
  if (!/^\d{6,15}$/.test(em.nit)) e.push('El NIT del negocio no es válido')
  else if (em.dv !== digitoVerificacion(em.nit)) e.push('El dígito de verificación del NIT del negocio no coincide')
  if (!em.direccion) e.push('Falta la dirección del negocio')
  if (!em.correo) e.push('Falta el correo de facturación del negocio')
  const ad = doc.adquirente
  if (!ad.nombre) e.push('Falta el nombre del cliente')
  if (!/^\d{5,15}$/.test(ad.numero)) e.push('El documento del cliente no es válido')
  if (ad.tipoDocumento === '31' && ad.dv !== digitoVerificacion(ad.numero)) e.push('El dígito de verificación del NIT del cliente no coincide')
  if (!doc.lineas.length) e.push('El documento no tiene productos')
  for (const [i, l] of totales.lineas.entries()) {
    if (l.cantidad <= 0) e.push(`Línea ${i + 1}: la cantidad debe ser mayor que cero`)
    if (l.base < 0) e.push(`Línea ${i + 1}: el valor no puede ser negativo`)
  }
  if (totales.total <= 0) e.push('El total debe ser mayor que cero')
  if (totales.total !== totales.conImpuestos - totales.descuento + totales.redondeo) e.push('Los totales no cuadran')
  if (totales.redondeo >= 100_000) e.push('El ajuste al total es demasiado grande para ser redondeo')
  if (!/^[0-9a-f]{96}$/.test(cufe)) e.push('El código único (CUFE) no es válido')
  const n = doc.numeracion
  if (doc.tipo === 'factura') {
    if (!n.resolucion) e.push('Falta la resolución de numeración')
    if (n.desde != null && n.hasta != null && (n.numero < n.desde || n.numero > n.hasta)) e.push('El número está fuera del rango autorizado')
    if (n.vigenteDesde && n.vigenteHasta && (doc.fecha < n.vigenteDesde || doc.fecha > n.vigenteHasta)) e.push('La fecha está fuera de la vigencia de la resolución')
    if (doc.formaPago === 'credito' && !doc.vence) e.push('La venta a crédito necesita la fecha de pago')
  } else if (!doc.referencia?.cufe) {
    e.push('La nota crédito debe referirse a una factura con CUFE')
  }
  return e
}

export interface DocumentoGenerado {
  doc: Documento
  totales: Totales
  cufe: string
  qr: string
  xml: string
}

/** CUFE/CUDE, XML UBL y firma XAdES */
export async function generarDocumento(d: {
  doc: Documento
  /** Clave técnica (factura) */
  claveTecnica: string
  /** PIN del software (nota crédito y huella del software) */
  pin: string
  firmante?: FirmanteXml
  fechaFirma?: Date
}): Promise<DocumentoGenerado> {
  const totales = calcularTotales(d.doc)
  const cufe = await calcularCufe(d.doc, totales, d.doc.tipo === 'factura' ? d.claveTecnica : d.pin)
  const qr = urlConsultaDian(cufe, d.doc.ambiente)
  const codigoSoftware = await codigoSeguridadSoftware(d.doc.softwareId, d.pin, numeroCompleto(d.doc.numeracion))
  const raiz = construirXml(d.doc, totales, { cufe, codigoSoftware, qr })
  await firmarXades(raiz, d.firmante ?? (await certificadoDePrueba()), { fecha: d.fechaFirma })
  return { doc: d.doc, totales, cufe, qr, xml: documentoXml(raiz) }
}
