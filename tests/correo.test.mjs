// Correo de las facturas: el mensaje, los adjuntos y el PDF armado en el servidor (Node), como lo hace el envío.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import nodemailer from 'nodemailer'
import { correoFactura, correoPrueba, correoValido, nombreAdjunto } from '../src/lib/correo/mensaje.ts'
import { municipio } from '../src/lib/facturacion/documento.ts'
import { pdfFactura } from '../src/lib/facturacion/pdf.ts'

test('Correos válidos y los que podrían colar destinatarios ocultos', () => {
  assert.equal(correoValido('cliente@gmail.com'), true)
  assert.equal(correoValido(' Cliente.Nuevo+tienda@correo.com.co '), true)
  for (const malo of ['', 'sin-arroba', 'a@b', 'a@b.c', 'uno@a.co,dos@b.co', 'uno@a.co;dos@b.co', 'a b@c.co', 'x@y.co\r\nBcc: z@w.co', '"x"@y.co', 'a@b.co>']) {
    assert.equal(correoValido(malo), false, malo)
  }
})

test('La factura simulada dice que es de prueba y no muestra el enlace de la DIAN', () => {
  const c = correoFactura({ negocio: 'Ferretería X', tipo: 'factura', numero: 'PRUE1', total: 116900, cliente: 'Cliente Prueba 1', prueba: true, cufe: 'abc', urlDian: 'https://catalogo-vpfe.dian.gov.co/x' })
  assert.match(c.asunto, /Factura electrónica PRUE1 de Ferretería X \(PRUEBA, sin validez fiscal\)/)
  assert.match(c.texto, /\$116\.900/)
  assert.match(c.texto, /PRUEBA/)
  assert.doesNotMatch(c.texto, /dian\.gov\.co/)
  assert.doesNotMatch(c.html, /dian\.gov\.co/)
})

test('La factura real lleva el CUFE y el enlace de consulta; el HTML escapa los nombres', () => {
  const c = correoFactura({ negocio: 'Costa <Azul>', tipo: 'nota_credito', numero: 'NC5', total: 5000, cliente: '<script>x</script>', prueba: false, cufe: 'f'.repeat(96), urlDian: 'https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=fff' })
  assert.match(c.asunto, /^Nota crédito NC5/)
  assert.match(c.texto, /CUFE/)
  assert.match(c.texto, /dian\.gov\.co/)
  assert.doesNotMatch(c.html, /<script>/)
  assert.match(c.html, /Costa &lt;Azul&gt;/)
})

test('El asunto nunca lleva saltos de línea (no se pueden inyectar cabeceras)', () => {
  const c = correoFactura({ negocio: 'X\r\nBcc: espia@malo.co', tipo: 'factura', numero: '1', total: 1, cliente: '', prueba: true, cufe: null, urlDian: null })
  assert.doesNotMatch(c.asunto, /[\r\n]/)
  assert.doesNotMatch(correoPrueba('Y\nZ').asunto, /[\r\n]/)
})

test('Nombres de adjuntos limpios', () => {
  assert.equal(nombreAdjunto('factura', 'PRUE 1/../x', 'pdf'), 'factura-PRUE1x.pdf')
  assert.equal(nombreAdjunto('nota_credito', 'NCP7', 'xml'), 'nota-credito-NCP7.xml')
})

test('El PDF de la factura se arma en el servidor y el correo sale con los dos adjuntos', async () => {
  const bogota = municipio('11001')
  const doc = {
    tipo: 'factura', ambiente: 'pruebas',
    numeracion: { prefijo: 'PRUE', numero: 1, resolucion: 'PRUEBA', desde: 1, hasta: 1000000, vigenteDesde: '2026-12-19', vigenteHasta: '2031-12-19' },
    fecha: '2026-12-20', hora: '10:00:00-05:00',
    emisor: { razonSocial: 'Prueba', nombreComercial: 'Prueba', nit: '900123456', dv: '8', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false, direccion: 'Calle 1', municipio: bogota, correo: 'a@example.com', telefono: '' },
    adquirente: { tipoDocumento: '13', numero: '222222222222', nombre: 'Cliente Prueba 1', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false, correo: 'cliente@example.com' },
    lineas: [{ codigo: 'A', descripcion: 'Codo PVC 1/2', cantidad: 2, unidad: '94', precioUnitario: 1500, total: 3000, ivaPorcentaje: 19 }],
    totalAPagar: 3000, formaPago: 'contado', pagos: [{ codigo: '10', monto: 3000 }], softwareId: 'simulado',
  }
  const pdf = Buffer.from(pdfFactura(doc, { cufe: 'a'.repeat(96), simulado: true }).output('arraybuffer'))
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.ok(pdf.length > 3000)

  const transporte = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' })
  const m = correoFactura({ negocio: 'Prueba', tipo: 'factura', numero: 'PRUE1', total: 3000, cliente: 'Cliente Prueba 1', prueba: true, cufe: null, urlDian: null })
  const info = await transporte.sendMail({
    from: { name: 'Prueba', address: 'tienda@example.com' }, to: 'cliente@example.com', subject: m.asunto, text: m.texto, html: m.html,
    attachments: [
      { filename: nombreAdjunto('factura', 'PRUE1', 'pdf'), content: pdf, contentType: 'application/pdf' },
      { filename: nombreAdjunto('factura', 'PRUE1', 'xml'), content: Buffer.from('<Invoice/>'), contentType: 'application/xml' },
    ],
    disableFileAccess: true, disableUrlAccess: true,
  })
  const crudo = info.message.toString()
  assert.match(crudo, /filename=factura-PRUE1\.pdf/)
  assert.match(crudo, /filename=factura-PRUE1\.xml/)
  assert.match(crudo, /^To: cliente@example\.com$/m)
})
