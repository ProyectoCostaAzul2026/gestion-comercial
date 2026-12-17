import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precioOferta } from '../src/lib/promociones-precio.ts'
import { semanaDesdeHoy } from '../src/lib/portada-web.ts'
import { leerInicio } from '../src/lib/inicio.ts'

test('El centenar redondea empates hacia arriba, preserva el precio fijo y las promociones anteriores', () => {
  assert.equal(precioOferta(3500, null, 10, true), 3200)
  assert.equal(precioOferta(3500, null, 10, false), 3150)
  assert.equal(precioOferta(7200, null, 8, true), 6600)
  assert.equal(precioOferta(4100, 3750, 10, true), 3750)
  assert.equal(precioOferta(1200, null, null, true), null)
})

test('Diseño respeta orden y visibilidad, limita tamaños y rechaza rutas externas', () => {
  const c = leerInicio({ bloques: [{ id: 'kits', titulo: 'Taller', limite: 200, visible: false }, {id: 'kits'}, null, {id: 'extra'}], ruta: '//otro.com' })
  assert.deepEqual(c.bloques[0], { id: 'kits', visible: false, limite: 3, titulo: 'Taller' })
  assert.equal(c.bloques.length, 7)
  assert.equal(c.ruta, '/catalogo')
  assert.equal(leerInicio({ruta: '/ofertas'}).ruta, '/ofertas')
  assert.deepEqual(semanaDesdeHoy(new Date('2027-01-01T04:30:00Z'), 5), { desde: '2026-12-31', hasta: '2027-01-04' })
})
