// Ejecutar con Node 22.18 o posterior mediante node --test tests/adjuntos-factura.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leerAdjuntos, nombreAdjunto, rutaAdjunto, validarAdjunto } from '../src/lib/adjuntos-factura.ts'

test('Acepta fotos y PDF, y rechaza otros archivos o PDF muy pesados', () => {
  assert.equal(validarAdjunto({ type: 'image/jpeg', size: 8_000_000 }), null)
  assert.equal(validarAdjunto({ type: 'application/pdf', size: 2_000_000 }), null)
  assert.match(validarAdjunto({ type: 'application/pdf', size: 6 * 1024 * 1024 }), /máximo/)
  assert.match(validarAdjunto({ type: 'text/plain', size: 10 }), /fotos o PDF/)
  assert.match(validarAdjunto({ type: 'image/png', size: 30 * 1024 * 1024 }), /máximo/)
})

test('La ruta queda dentro de la carpeta de la recepción con la extensión correcta', () => {
  assert.equal(rutaAdjunto('rec-1', 'application/pdf', 'abc'), 'recepciones/rec-1/abc.pdf')
  assert.equal(rutaAdjunto('rec-1', 'image/webp', 'abc'), 'recepciones/rec-1/abc.webp')
  assert.equal(rutaAdjunto('rec-1', 'image/jpeg', 'abc'), 'recepciones/rec-1/abc.jpg')
})

test('Las fotos de cámara se nombran por página y los PDF conservan su nombre', () => {
  assert.equal(nombreAdjunto('IMG_20261217_101500.jpg', 2), 'Página 2')
  assert.equal(nombreAdjunto('PXL_20261217.jpg', 1), 'Página 1')
  assert.equal(nombreAdjunto('Factura proveedor diciembre.pdf', 1), 'Factura proveedor diciembre')
})

test('Lee la lista guardada aunque venga vacía o mal formada', () => {
  assert.deepEqual(leerAdjuntos(undefined), [])
  assert.deepEqual(leerAdjuntos([{ nombre: 'sin ruta' }]), [])
  const [a] = leerAdjuntos([{ ruta: 'recepciones/r/a.pdf', tipo: 'application/pdf', peso: '10' }])
  assert.equal(a.nombre, 'Factura')
  assert.equal(a.peso, 10)
})
