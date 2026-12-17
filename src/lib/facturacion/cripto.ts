// Cuentas criptográficas de la factura electrónica con WebCrypto (sirve igual en el servidor y en el navegador):
// huellas SHA-256 y SHA-384, base64, firma RSA-SHA256 y lectura mínima de certificados X.509 (número de serie y
// emisor, que pide la firma XAdES). También arma un certificado de prueba autofirmado para el conector simulado y las
// pruebas: nunca sirve ante la DIAN.

const cod = new TextEncoder()

function sutil(): SubtleCrypto {
  const s = globalThis.crypto?.subtle
  if (!s) throw new Error('Este entorno no tiene WebCrypto')
  return s
}

function aBuffer(datos: Uint8Array): ArrayBuffer {
  return datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength) as ArrayBuffer
}

export function utf8(texto: string): Uint8Array {
  return cod.encode(texto)
}

export function aHex(datos: Uint8Array): string {
  return Array.from(datos, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function aBase64(datos: Uint8Array): string {
  let s = ''
  for (let i = 0; i < datos.length; i += 0x8000) s += String.fromCharCode(...datos.subarray(i, i + 0x8000))
  return btoa(s)
}

export function deBase64(texto: string): Uint8Array {
  const s = atob(texto.replace(/\s+/g, ''))
  const r = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) r[i] = s.charCodeAt(i)
  return r
}

export async function huella(algoritmo: 'SHA-256' | 'SHA-384', datos: Uint8Array | string): Promise<Uint8Array> {
  const bytes = typeof datos === 'string' ? utf8(datos) : datos
  return new Uint8Array(await sutil().digest(algoritmo, aBuffer(bytes)))
}

export async function sha384Hex(texto: string): Promise<string> {
  return aHex(await huella('SHA-384', texto))
}

export async function sha256Base64(datos: Uint8Array | string): Promise<string> {
  return aBase64(await huella('SHA-256', datos))
}

export async function firmarRsaSha256(llave: CryptoKey, datos: string): Promise<string> {
  const firma = await sutil().sign({ name: 'RSASSA-PKCS1-v1_5' }, llave, aBuffer(utf8(datos)))
  return aBase64(new Uint8Array(firma))
}

export async function verificarRsaSha256(llavePublica: CryptoKey, datos: string, firmaBase64: string): Promise<boolean> {
  return sutil().verify({ name: 'RSASSA-PKCS1-v1_5' }, llavePublica, aBuffer(deBase64(firmaBase64)), aBuffer(utf8(datos)))
}

/** Importa una llave privada PKCS#8 (DER) para firmar con RSA-SHA256 */
export async function importarLlavePrivada(pkcs8: Uint8Array): Promise<CryptoKey> {
  return sutil().importKey('pkcs8', aBuffer(pkcs8), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}

// ---------------------------------------------------------------------------------------------------------------
// DER (ASN.1): lo justo para leer y armar certificados

interface Tlv { etiqueta: number; inicio: number; contenido: Uint8Array; fin: number }

function leerTlv(d: Uint8Array, pos: number): Tlv {
  const etiqueta = d[pos]
  let largo = d[pos + 1]
  let p = pos + 2
  if (largo & 0x80) {
    const n = largo & 0x7f
    largo = 0
    for (let i = 0; i < n; i++) largo = largo * 256 + d[p + i]
    p += n
  }
  return { etiqueta, inicio: pos, contenido: d.subarray(p, p + largo), fin: p + largo }
}

function hijosDer(d: Uint8Array): Tlv[] {
  const r: Tlv[] = []
  let p = 0
  while (p < d.length) {
    const t = leerTlv(d, p)
    r.push(t)
    p = t.fin
  }
  return r
}

function oidATexto(d: Uint8Array): string {
  const partes = [Math.floor(d[0] / 40), d[0] % 40]
  let v = 0
  for (let i = 1; i < d.length; i++) {
    v = v * 128 + (d[i] & 0x7f)
    if (!(d[i] & 0x80)) {
      partes.push(v)
      v = 0
    }
  }
  return partes.join('.')
}

function enteroADecimal(d: Uint8Array): string {
  let n = BigInt(0)
  for (const b of d) n = n * BigInt(256) + BigInt(b)
  return n.toString()
}

const NOMBRES_ATRIBUTO: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.6': 'C',
  '2.5.4.9': 'STREET', '0.9.2342.19200300.100.1.25': 'DC', '0.9.2342.19200300.100.1.1': 'UID',
}

function escaparDn(v: string): string {
  return v.replace(/([,+"\\<>;=])/g, '\\$1').replace(/^([ #])/, '\\$1').replace(/ $/, '\\ ')
}

/** Nombre X.500 en el formato de RFC 2253 (del más específico al más general) */
function nombreDn(d: Uint8Array): string {
  const rdns = hijosDer(d).map((set) =>
    hijosDer(set.contenido)
      .map((atv) => {
        const [oid, valor] = hijosDer(atv.contenido)
        const tipo = oidATexto(oid.contenido)
        const corto = NOMBRES_ATRIBUTO[tipo]
        if (!corto) return `${tipo}=#${aHex(atv.contenido.subarray(valor.inicio, valor.fin))}`
        return `${corto}=${escaparDn(new TextDecoder().decode(valor.contenido))}`
      })
      .join('+'),
  )
  return rdns.reverse().join(',')
}

export interface DatosCertificado {
  /** Número de serie en decimal */
  serie: string
  /** Emisor en formato RFC 2253 */
  emisor: string
  sujeto: string
  desde: Date | null
  hasta: Date | null
}

function leerFecha(t: Tlv): Date | null {
  const s = new TextDecoder().decode(t.contenido)
  const m = t.etiqueta === 0x17
    ? s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
    : s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
  if (!m) return null
  let anio = Number(m[1])
  if (t.etiqueta === 0x17) anio += anio < 50 ? 2000 : 1900
  return new Date(Date.UTC(anio, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)))
}

/** Número de serie, emisor, sujeto y vigencia de un certificado X.509 en DER */
export function leerCertificado(der: Uint8Array): DatosCertificado {
  const cert = leerTlv(der, 0)
  const tbs = hijosDer(hijosDer(cert.contenido)[0].contenido)
  let i = 0
  if (tbs[0].etiqueta === 0xa0) i = 1 // versión
  const serie = enteroADecimal(tbs[i].contenido)
  const emisor = nombreDn(tbs[i + 2].contenido)
  const [desde, hasta] = hijosDer(tbs[i + 3].contenido).map(leerFecha)
  const sujeto = nombreDn(tbs[i + 4].contenido)
  return { serie, emisor, sujeto, desde, hasta }
}

function der(etiqueta: number, ...partes: Uint8Array[]): Uint8Array {
  const largo = partes.reduce((s, p) => s + p.length, 0)
  let cab: number[]
  if (largo < 0x80) cab = [etiqueta, largo]
  else {
    const bytes: number[] = []
    for (let n = largo; n > 0; n = Math.floor(n / 256)) bytes.unshift(n % 256)
    cab = [etiqueta, 0x80 | bytes.length, ...bytes]
  }
  const r = new Uint8Array(cab.length + largo)
  r.set(cab)
  let p = cab.length
  for (const parte of partes) {
    r.set(parte, p)
    p += parte.length
  }
  return r
}

const OID_SHA256_RSA = new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b])
const OID_CN = new Uint8Array([0x06, 0x03, 0x55, 0x04, 0x03])
const OID_O = new Uint8Array([0x06, 0x03, 0x55, 0x04, 0x0a])
const OID_C = new Uint8Array([0x06, 0x03, 0x55, 0x04, 0x06])

function fechaUtc(f: Date): Uint8Array {
  const p = (n: number) => String(n).padStart(2, '0')
  const s = `${p(f.getUTCFullYear() % 100)}${p(f.getUTCMonth() + 1)}${p(f.getUTCDate())}${p(f.getUTCHours())}${p(f.getUTCMinutes())}${p(f.getUTCSeconds())}Z`
  return der(0x17, utf8(s))
}

export interface FirmanteXml {
  llave: CryptoKey
  /** Certificado X.509 en DER */
  certificado: Uint8Array
}

/**
 * Llave RSA de 2048 bits y certificado autofirmado de prueba ("Costa Azul - certificado de prueba"). Sirve para probar
 * la firma de punta a punta; la DIAN lo rechazaría porque no lo expidió una entidad acreditada.
 */
export async function certificadoDePrueba(nombre = 'Costa Azul - certificado de prueba'): Promise<FirmanteXml & { publica: CryptoKey }> {
  const par = (await sutil().generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const spki = new Uint8Array(await sutil().exportKey('spki', par.publicKey))
  const algoritmo = der(0x30, OID_SHA256_RSA, new Uint8Array([0x05, 0x00]))
  const nombreX500 = der(
    0x30,
    der(0x31, der(0x30, OID_C, der(0x13, utf8('CO')))),
    der(0x31, der(0x30, OID_O, der(0x0c, utf8('Prueba sin validez')))),
    der(0x31, der(0x30, OID_CN, der(0x0c, utf8(nombre)))),
  )
  const serie = globalThis.crypto.getRandomValues(new Uint8Array(8))
  serie[0] &= 0x7f
  const ahora = new Date()
  const tbs = der(
    0x30,
    der(0xa0, der(0x02, new Uint8Array([0x02]))),
    der(0x02, serie),
    algoritmo,
    nombreX500,
    der(0x30, fechaUtc(new Date(ahora.getTime() - 86_400_000)), fechaUtc(new Date(ahora.getTime() + 365 * 86_400_000))),
    nombreX500,
    spki,
  )
  const firma = new Uint8Array(await sutil().sign({ name: 'RSASSA-PKCS1-v1_5' }, par.privateKey, aBuffer(tbs)))
  const bits = new Uint8Array(firma.length + 1)
  bits.set(firma, 1)
  const certificado = der(0x30, tbs, algoritmo, der(0x03, bits))
  return { llave: par.privateKey, certificado, publica: par.publicKey }
}

/** Llave pública del certificado, para verificar firmas */
export async function llavePublicaDe(certificado: Uint8Array): Promise<CryptoKey> {
  const cert = leerTlv(certificado, 0)
  const contenidoTbs = hijosDer(cert.contenido)[0].contenido
  const tbs = hijosDer(contenidoTbs)
  const i = tbs[0].etiqueta === 0xa0 ? 1 : 0
  const spki = tbs[i + 5]
  return sutil().importKey(
    'spki', aBuffer(contenidoTbs.subarray(spki.inicio, spki.fin)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  )
}
