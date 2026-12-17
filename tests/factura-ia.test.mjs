// Lectura de facturas con IA (pre implementada y detenida): la petición que se mandaría y la validación de la respuesta.
// No llama a ningún servicio. Datos inventados.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ESQUEMA_FACTURA_IA, MODELO_FACTURA_IA, armarPeticionFacturaIa, estadoFacturaIa, facturaDesdeIa,
} from '../src/lib/factura-ia.ts'

test('la lectura con IA está detenida', () => {
  const e = estadoFacturaIa()
  assert.equal(e.disponible, false)
  assert.match(e.motivo, /no está disponible todavía/)
})

test('la petición lleva el PDF como documento y la foto como imagen, con salida estructurada', () => {
  const pdf = armarPeticionFacturaIa({ tipo: 'application/pdf', base64: 'QUJD' })
  assert.equal(pdf.model, MODELO_FACTURA_IA)
  assert.equal(pdf.messages[0].content[0].type, 'document')
  assert.equal(pdf.output_config.format.type, 'json_schema')
  assert.equal(pdf.output_config.format.schema, ESQUEMA_FACTURA_IA)
  const foto = armarPeticionFacturaIa({ tipo: 'image/jpeg', base64: 'QUJD' })
  assert.equal(foto.messages[0].content[0].type, 'image')
  assert.equal(foto.messages[0].content[0].source.media_type, 'image/jpeg')
})

const respuesta = {
  es_factura: true,
  proveedor: { nombre: 'PROVEEDOR DE PRUEBA S.A.S.', nit: '900.000.001-5', telefono: null, correo: null, direccion: null },
  numero: 'PR-1', fecha_emision: '2026-12-01', fecha_vence: 'mañana',
  totales: { subtotal: 25000, iva: 4750, descuentos: null, total: 29750 },
  renglones: [
    { descripcion: 'Tornillo de prueba', referencia: 'T-1', cantidad: 10, costo_unitario: 1500, iva: 19 },
    { descripcion: 'Brocha de prueba', referencia: null, cantidad: 2, costo_unitario: 5000, iva: 19 },
    { descripcion: '', referencia: null, cantidad: 1, costo_unitario: 10, iva: null },
  ],
  dudas: ['El número de la factura está borroso'],
}

test('convierte la respuesta en una factura leída y avisa lo dudoso', () => {
  const f = facturaDesdeIa(respuesta)
  assert.equal(f.origen, 'ia')
  assert.equal(f.cufe, null)
  assert.equal(f.proveedor.nit, '900000001')
  assert.equal(f.proveedor.dv, '5')
  assert.equal(f.fechaEmision, '2026-12-01')
  assert.equal(f.fechaVence, null)
  assert.equal(f.renglones.length, 2)
  assert.deepEqual(f.renglones.map(r => r.linea), [1, 2])
  assert.equal(f.renglones[0].totalSinIva, 15000)
  assert.equal(f.totales.total, 29750)
  assert.ok(f.avisos.some(a => a.includes('renglón 3')))
  assert.ok(f.avisos.some(a => a.includes('borroso')))
})

test('rechaza lo que no es factura o no trae renglones', () => {
  assert.throws(() => facturaDesdeIa({ ...respuesta, es_factura: false }), /no parece una factura/)
  assert.throws(() => facturaDesdeIa({ ...respuesta, renglones: [] }), /ningún renglón/)
  assert.throws(() => facturaDesdeIa('texto'), /no trajo datos/)
})
