// Conector directo con la DIAN (software propio): comprime el XML firmado en un ZIP, lo envía por los servicios web
// de la DIAN (SOAP 1.2 con WS-Security firmado con el mismo certificado) y lee la respuesta.
//
// DETENIDO hasta que Luis compre el certificado de firma y habilite el software en el portal de la DIAN: sin la
// variable FACTURACION_DIAN_ACTIVA=si, el certificado, el identificador y el PIN del software, `dianDisponible` dice
// qué falta y no se envía nada.

import { aBase64, firmarRsaSha256, sha256Base64, utf8, type FirmanteXml } from './cripto.ts'
import { ALG, referencia } from './firma.ts'
import type { Ambiente, TipoDocumentoFiscal } from './documento.ts'
import { buscar, canonico, documentoXml, el } from './xml.ts'

export const SERVICIOS_DIAN: Record<Ambiente, string> = {
  pruebas: 'https://vpfe-hab.dian.gov.co/WcfDianCustomerServices.svc',
  produccion: 'https://vpfe.dian.gov.co/WcfDianCustomerServices.svc',
}

const NS = {
  soap: 'http://www.w3.org/2003/05/soap-envelope',
  wcf: 'http://wcf.dian.colombia',
  wsa: 'http://www.w3.org/2005/08/addressing',
  wsse: 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd',
  wsu: 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd',
  ds: 'http://www.w3.org/2000/09/xmldsig#',
  ec: 'http://www.w3.org/2001/10/xml-exc-c14n#',
}
const X509V3 = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-x509-token-profile-1.0#X509v3'
const BASE64 = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary'

export type AccionDian = 'SendBillSync' | 'SendTestSetAsync' | 'GetStatus' | 'GetStatusZip'

export interface DisponibilidadDian {
  disponible: boolean
  falta: string[]
}

export function dianDisponible(d: {
  activa: boolean
  certificado: boolean
  softwareId: string | null | undefined
  pin: boolean
  claveTecnica: boolean
  testSetId?: string | null
  ambiente: Ambiente
}): DisponibilidadDian {
  const falta: string[] = []
  if (!d.certificado) falta.push('el certificado de firma digital (.p12) y su clave')
  if (!d.softwareId) falta.push('el identificador del software que da el portal de la DIAN')
  if (!d.pin) falta.push('el PIN del software')
  if (!d.claveTecnica) falta.push('la clave técnica de la numeración')
  if (d.ambiente === 'pruebas' && !d.testSetId) falta.push('el identificador del set de pruebas (TestSetId)')
  if (!d.activa) falta.push('encender el envío real a la DIAN (en esta misma página, con la verificación en dos pasos)')
  return { disponible: falta.length === 0, falta }
}

// ---------------------------------------------------------------------------------------------------------------
// ZIP con un solo archivo, sin compresión (la DIAN pide el XML dentro de un ZIP)

const TABLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(datos: Uint8Array): number {
  let c = 0xffffffff
  for (const b of datos) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zipUnArchivo(nombre: string, contenido: Uint8Array, fecha = new Date()): Uint8Array {
  const n = utf8(nombre)
  const crc = crc32(contenido)
  const hora = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | Math.floor(fecha.getSeconds() / 2)
  const dia = ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate()
  const local = new DataView(new ArrayBuffer(30))
  local.setUint32(0, 0x04034b50, true)
  local.setUint16(4, 20, true)
  local.setUint16(6, 0x0800, true) // nombre en UTF-8
  local.setUint16(8, 0, true) // sin compresión
  local.setUint16(10, hora, true)
  local.setUint16(12, dia, true)
  local.setUint32(14, crc, true)
  local.setUint32(18, contenido.length, true)
  local.setUint32(22, contenido.length, true)
  local.setUint16(26, n.length, true)
  local.setUint16(28, 0, true)
  const central = new DataView(new ArrayBuffer(46))
  central.setUint32(0, 0x02014b50, true)
  central.setUint16(4, 20, true)
  central.setUint16(6, 20, true)
  central.setUint16(8, 0x0800, true)
  central.setUint16(10, 0, true)
  central.setUint16(12, hora, true)
  central.setUint16(14, dia, true)
  central.setUint32(16, crc, true)
  central.setUint32(20, contenido.length, true)
  central.setUint32(24, contenido.length, true)
  central.setUint16(28, n.length, true)
  central.setUint32(42, 0, true) // posición del encabezado local
  const inicioCentral = 30 + n.length + contenido.length
  const tamCentral = 46 + n.length
  const fin = new DataView(new ArrayBuffer(22))
  fin.setUint32(0, 0x06054b50, true)
  fin.setUint16(8, 1, true)
  fin.setUint16(10, 1, true)
  fin.setUint32(12, tamCentral, true)
  fin.setUint32(16, inicioCentral, true)
  const partes = [new Uint8Array(local.buffer), n, contenido, new Uint8Array(central.buffer), n, new Uint8Array(fin.buffer)]
  const total = new Uint8Array(partes.reduce((s, p) => s + p.length, 0))
  let p = 0
  for (const parte of partes) {
    total.set(parte, p)
    p += parte.length
  }
  return total
}

/**
 * Nombres de archivo del anexo: prefijo del tipo + NIT a 10 dígitos + código del proveedor tecnológico (000 en
 * software propio) + año a 2 dígitos + consecutivo en hexadecimal a 8 dígitos.
 */
export function nombresArchivo(tipo: TipoDocumentoFiscal, nit: string, anio: number, consecutivo: number) {
  const base = `${nit.replace(/\D/g, '').padStart(10, '0')}000${String(anio % 100).padStart(2, '0')}${(consecutivo >>> 0).toString(16).padStart(8, '0')}`
  return { xml: `${tipo === 'factura' ? 'fv' : 'nc'}${base}.xml`, zip: `z${base}.zip` }
}

// ---------------------------------------------------------------------------------------------------------------
// Sobre SOAP con WS-Security

function fechaUtc(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, '.000Z')
}

export async function sobreSoap(
  accion: AccionDian,
  parametros: [string, string][],
  firmante: FirmanteXml,
  ambiente: Ambiente,
  ahora = new Date(),
): Promise<string> {
  const id = globalThis.crypto.randomUUID().replace(/-/g, '').toUpperCase()
  const url = SERVICIOS_DIAN[ambiente]
  const para = el('wsa:To', { 'xmlns:wsu': NS.wsu, 'wsu:Id': `id-${id}` }, url)
  const token = el('wsse:BinarySecurityToken', { EncodingType: BASE64, ValueType: X509V3, 'wsu:Id': `X509-${id}` }, aBase64(firmante.certificado))
  const valorFirma = el('ds:SignatureValue')
  const firma = el('ds:Signature', { Id: `SIG-${id}`, 'xmlns:ds': NS.ds },
    valorFirma,
    el('ds:KeyInfo', { Id: `KI-${id}` },
      el('wsse:SecurityTokenReference', { 'wsu:Id': `STR-${id}` },
        el('wsse:Reference', { URI: `#X509-${id}`, ValueType: X509V3 }))))
  const seguridad = el('wsse:Security', { 'soap:mustUnderstand': 'true', 'xmlns:wsse': NS.wsse, 'xmlns:wsu': NS.wsu },
    el('wsu:Timestamp', { 'wsu:Id': `TS-${id}` },
      el('wsu:Created', null, fechaUtc(ahora)),
      el('wsu:Expires', null, fechaUtc(new Date(ahora.getTime() + 60_000_000)))),
    token,
    firma)
  const sobre = el('soap:Envelope', { 'xmlns:soap': NS.soap, 'xmlns:wcf': NS.wcf },
    el('soap:Header', { 'xmlns:wsa': NS.wsa },
      seguridad,
      el('wsa:Action', null, `http://wcf.dian.colombia/IWcfDianCustomerServices/${accion}`),
      para),
    el('soap:Body', null, el(`wcf:${accion}`, null, parametros.map(([k, v]) => el(`wcf:${k}`, null, v)))))

  const enPara = buscar(sobre, (e) => e === para)!
  const huella = await sha256Base64(canonico(para, enPara.ancestros, { exclusiva: true, prefijosInclusivos: ['soap', 'wcf'] }))
  const info = el('ds:SignedInfo', null,
    el('ds:CanonicalizationMethod', { Algorithm: ALG.excC14n },
      el('ec:InclusiveNamespaces', { PrefixList: 'wsa soap wcf', 'xmlns:ec': NS.ec })),
    el('ds:SignatureMethod', { Algorithm: ALG.rsaSha256 }),
    referencia(`#id-${id}`, huella, {
      transformaciones: [el('ds:Transform', { Algorithm: ALG.excC14n },
        el('ec:InclusiveNamespaces', { PrefixList: 'soap wcf', 'xmlns:ec': NS.ec }))],
    }))
  firma.hijos.unshift(info)
  const enInfo = buscar(sobre, (e) => e === info)!
  valorFirma.hijos = [await firmarRsaSha256(firmante.llave, canonico(info, enInfo.ancestros, {
    exclusiva: true, prefijosInclusivos: ['wsa', 'soap', 'wcf'],
  }))]
  return documentoXml(sobre)
}

// ---------------------------------------------------------------------------------------------------------------
// Respuesta

export interface RespuestaDian {
  valido: boolean
  codigo: string | null
  descripcion: string | null
  mensaje: string | null
  errores: string[]
  /** Clave del lote en el envío asíncrono del set de pruebas */
  zipKey: string | null
  /** ApplicationResponse de la DIAN en base64 */
  respuestaBase64: string | null
}

function etiqueta(xml: string, nombre: string): string | null {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nombre}>`))
  return m ? m[1].trim() : null
}

function sinEntidades(t: string): string {
  return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

export function interpretarRespuesta(xml: string): RespuestaDian {
  const listaErrores = etiqueta(xml, 'ErrorMessage') ?? ''
  const errores = [...listaErrores.matchAll(/<(?:\w+:)?string>([\s\S]*?)<\/(?:\w+:)?string>/g)].map((m) => sinEntidades(m[1].trim()))
  const falla = etiqueta(xml, 'Text') ?? etiqueta(xml, 'faultstring')
  if (falla && !etiqueta(xml, 'IsValid')) errores.push(sinEntidades(falla))
  const val = (n: string) => {
    const v = etiqueta(xml, n)
    return v ? sinEntidades(v) : null
  }
  return {
    valido: etiqueta(xml, 'IsValid') === 'true',
    codigo: val('StatusCode'),
    descripcion: val('StatusDescription'),
    mensaje: val('StatusMessage'),
    errores,
    zipKey: val('ZipKey'),
    respuestaBase64: val('XmlBase64Bytes'),
  }
}

/** Llama un servicio de la DIAN. `enviar` es fetch (se recibe para poder probarlo sin red). */
export async function llamarDian(
  accion: AccionDian,
  parametros: [string, string][],
  firmante: FirmanteXml,
  ambiente: Ambiente,
  enviar: typeof fetch = fetch,
): Promise<RespuestaDian> {
  const cuerpo = await sobreSoap(accion, parametros, firmante, ambiente)
  const r = await enviar(SERVICIOS_DIAN[ambiente], {
    method: 'POST',
    headers: { 'Content-Type': `application/soap+xml;charset=UTF-8;action="http://wcf.dian.colombia/IWcfDianCustomerServices/${accion}"` },
    body: cuerpo,
  })
  const texto = await r.text()
  const res = interpretarRespuesta(texto)
  if (!r.ok && res.errores.length === 0) res.errores.push(`La DIAN respondió ${r.status}`)
  return res
}

/** Arma el ZIP del documento firmado y lo envía: en pruebas al set de pruebas, en producción en línea */
export async function enviarDocumentoDian(d: {
  xmlFirmado: string
  tipo: TipoDocumentoFiscal
  nit: string
  anio: number
  consecutivo: number
  firmante: FirmanteXml
  ambiente: Ambiente
  testSetId?: string | null
  enviar?: typeof fetch
}): Promise<RespuestaDian & { archivo: string }> {
  const nombres = nombresArchivo(d.tipo, d.nit, d.anio, d.consecutivo)
  const zip = aBase64(zipUnArchivo(nombres.xml, utf8(d.xmlFirmado)))
  const respuesta = d.ambiente === 'pruebas'
    ? await llamarDian('SendTestSetAsync', [['fileName', nombres.zip], ['contentFile', zip], ['testSetId', d.testSetId ?? '']], d.firmante, d.ambiente, d.enviar)
    : await llamarDian('SendBillSync', [['fileName', nombres.zip], ['contentFile', zip]], d.firmante, d.ambiente, d.enviar)
  return { ...respuesta, archivo: nombres.zip }
}


