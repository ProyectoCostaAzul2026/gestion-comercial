// Ejecutar con Node 22.18 o posterior mediante node --test tests/factura-emision.test.mjs
// Emisión de la factura en el servidor: lectura del certificado .p12 (con node-forge), firma de una factura completa
// con él y los cortes de los conectores DIAN y Siigo.
import assert from 'node:assert/strict'
import { createPublicKey, verify } from 'node:crypto'
import { test } from 'node:test'
import forge from 'node-forge'
import { disponibilidad, leerP12 } from '../src/lib/facturacion/servidor.ts'
import { generarDocumento } from '../src/lib/facturacion/motor.ts'
import { municipio } from '../src/lib/facturacion/documento.ts'
import { leerCertificado } from '../src/lib/facturacion/cripto.ts'

function p12DePrueba(clave) {
  const llaves = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = llaves.publicKey
  cert.serialNumber = '0a1b2c'
  cert.validity.notBefore = new Date(Date.now() - 86400000)
  cert.validity.notAfter = new Date(Date.now() + 86400000 * 365)
  const nombre = [{ name: 'commonName', value: 'Firmante de prueba' }, { name: 'countryName', value: 'CO' }]
  cert.setSubject(nombre)
  cert.setIssuer([{ name: 'commonName', value: 'Entidad de prueba' }, { name: 'countryName', value: 'CO' }])
  cert.sign(llaves.privateKey, forge.md.sha256.create())
  const asn1 = forge.pkcs12.toPkcs12Asn1(llaves.privateKey, [cert], clave, { algorithm: '3des' })
  return { base64: forge.util.encode64(forge.asn1.toDer(asn1).getBytes()), pem: forge.pki.certificateToPem(cert) }
}

test('Lee la llave y el certificado del .p12 y firma una factura que se verifica con el certificado', async () => {
  const { base64, pem } = p12DePrueba('clave-123')
  const firmante = await leerP12(base64, 'clave-123')
  const datos = leerCertificado(firmante.certificado)
  assert.equal(datos.emisor, 'C=CO,CN=Entidad de prueba') // RFC 2253: del último atributo al primero
  assert.equal(datos.serie, String(0x0a1b2c))

  const bogota = municipio('11001')
  const g = await generarDocumento({
    doc: {
      tipo: 'factura', ambiente: 'pruebas',
      numeracion: { prefijo: 'SETP', numero: 990000001, resolucion: '18760000001', desde: 990000000, hasta: 995000000, vigenteDesde: '2019-01-19', vigenteHasta: '2030-01-19' },
      fecha: '2026-12-17', hora: '10:00:00-05:00',
      emisor: { razonSocial: 'Prueba', nombreComercial: 'Prueba', nit: '900123456', dv: '8', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false, direccion: 'Calle 1', municipio: bogota, correo: 'a@example.com', telefono: '' },
      adquirente: { tipoDocumento: '13', numero: '1020304050', nombre: 'Cliente', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false },
      lineas: [{ codigo: 'A', descripcion: 'A', cantidad: 1, unidad: '94', precioUnitario: 1000, total: 1000, ivaPorcentaje: 0 }],
      totalAPagar: 1000, formaPago: 'contado', pagos: [{ codigo: '10', monto: 1000 }], softwareId: 'sw',
    },
    claveTecnica: 'x', pin: '1', firmante,
  })
  const firma = g.xml.match(/<ds:SignatureValue[^>]*>([^<]+)</)[1]
  const info = g.xml.match(/<ds:SignedInfo>[\s\S]*<\/ds:SignedInfo>/)[0]
  // La forma canónica de SignedInfo hereda los espacios de nombres de la raíz: se reconstruye igual que la firma
  const raiz = g.xml.match(/<Invoice ([^>]*)>/)[1]
  const decl = [...raiz.matchAll(/(xmlns(?::\w+)?)="([^"]+)"/g)].map((m) => `${m[1]}="${m[2]}"`).join(' ')
  const canonico = info.replace('<ds:SignedInfo>', `<ds:SignedInfo ${decl}>`)
  assert.ok(verify('sha256', Buffer.from(canonico), createPublicKey(pem), Buffer.from(firma, 'base64')))
})

test('Una clave equivocada del .p12 no deja firmar', async () => {
  const { base64 } = p12DePrueba('buena')
  await assert.rejects(() => leerP12(base64, 'mala'))
})

test('Sin certificado ni activación, el conector DIAN no está disponible; el simulado sí con los datos del negocio', () => {
  const emisor = { razon_social: 'Prueba', nit: '900123456', direccion: 'Calle 1', municipio_codigo: '11001', correo: 'a@example.com' }
  const base = { ambiente: 'produccion', emisor, software_id: null, test_set_id: null, siigo: {} }
  assert.equal(disponibilidad({ ...base, conector: 'simulado' }, {}).disponible, true)
  const dian = disponibilidad({ ...base, conector: 'dian' }, {})
  assert.equal(dian.disponible, false)
  assert.ok(dian.falta.some((f) => f.includes('certificado')))
  const siigo = disponibilidad({ ...base, conector: 'siigo' }, { siigo_usuario: 'x', siigo_llave: 'y' })
  assert.equal(siigo.disponible, false)
  assert.ok(siigo.falta.some((f) => f.includes('FACTURACION_SIIGO_ACTIVA')))
  assert.equal(disponibilidad({ ...base, conector: 'simulado', emisor: {} }, {}).disponible, false)
})
