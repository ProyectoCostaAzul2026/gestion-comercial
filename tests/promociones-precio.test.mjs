import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aHoraLocal, deHoraLocal, errorPrecioPromocion, estadoPromocion, leerPromocion, precioBase, precioConPorcentaje,
  precioEnPromocion, promocionTerminada,
} from '../src/lib/promociones-precio.ts'
import { precioConCantidad } from '../src/lib/precios-cantidad.ts'

test('el porcentaje redondea hacia abajo a $50, como precio_promocion', () => {
  assert.equal(precioConPorcentaje(500, 20), 400)
  assert.equal(precioConPorcentaje(1000, 15), 850)
  assert.equal(precioConPorcentaje(1290, 10), 1150)
  assert.equal(precioConPorcentaje(10000, 10), 9000)
})

test('el precio fijo manda sobre el porcentaje y debe quedar más barato que el normal', () => {
  assert.equal(precioEnPromocion(1000, 850, 50), 850)
  assert.equal(precioEnPromocion(1000, null, 20), 800)
  assert.equal(precioEnPromocion(1000, 1000, null), null)
  assert.equal(precioEnPromocion(1000, null, null), null)
  assert.equal(precioEnPromocion(40, null, 10), null)
})

test('leer la promoción que trae la búsqueda descarta lo que no sirve', () => {
  const ok = { id: 'a', nombre: 'Semana', precio: '850', hasta: '2026-12-24T04:59:00Z' }
  assert.deepEqual(leerPromocion(ok), { id: 'a', nombre: 'Semana', precio: 850, hasta: '2026-12-24T04:59:00Z' })
  assert.equal(leerPromocion(null), null)
  assert.equal(leerPromocion({ ...ok, precio: 0 }), null)
  assert.equal(leerPromocion({ ...ok, id: 3 }), null)
})

test('el precio base es el de la promoción solo si es más barato', () => {
  const promo = { id: 'a', nombre: 'S', precio: 850, hasta: '' }
  assert.equal(precioBase(1000, promo), 850)
  assert.equal(precioBase(800, promo), 800)
  assert.equal(precioBase(1000, null), 1000)
})

test('un precio por cantidad solo aplica si es más barato que la promoción', () => {
  const tramos = [{ cantidad_minima: 10, precio_unitario: 900 }, { cantidad_minima: 20, precio_unitario: 800 }]
  const base = precioBase(1000, { id: 'a', nombre: 'S', precio: 850, hasta: '' })
  assert.equal(precioConCantidad(base, tramos, 5).precio, 850)
  assert.equal(precioConCantidad(base, tramos, 10).precio, 850)
  assert.equal(precioConCantidad(base, tramos, 20).precio, 800)
})

test('estado de una promoción según la hora y si está activa', () => {
  const p = { activa: true, desde: '2026-12-20T05:00:00Z', hasta: '2026-12-25T05:00:00Z' }
  assert.equal(estadoPromocion(p, new Date('2026-12-19T00:00:00Z')), 'programada')
  assert.equal(estadoPromocion(p, new Date('2026-12-20T05:00:00Z')), 'activa')
  assert.equal(estadoPromocion(p, new Date('2026-12-25T05:00:00Z')), 'terminada')
  assert.equal(estadoPromocion({ ...p, activa: false }, new Date('2026-12-21T00:00:00Z')), 'pausada')
})

test('los campos de fecha van en hora de Bogotá', () => {
  assert.equal(deHoraLocal('2026-12-24T23:59'), '2026-12-25T04:59:00.000Z')
  assert.equal(aHoraLocal('2026-12-25T04:59:00.000Z'), '2026-12-24T23:59')
  assert.equal(deHoraLocal('24/12/2026'), null)
})

test('el formulario rechaza lo mismo que guardar_promocion', () => {
  const d = { precioVenta: 1000, costo: 700, tieneIva: false, ivaIncluido: false, porcentajeIva: 0 }
  assert.equal(errorPrecioPromocion(d, 850, null), null)
  assert.equal(errorPrecioPromocion(d, null, 20), null)
  assert.match(errorPrecioPromocion(d, null, 40), /costo/)
  assert.match(errorPrecioPromocion(d, 1000, null), /más barato/)
  assert.match(errorPrecioPromocion(d, null, null), /porcentaje/)
  const conIva = { precioVenta: 1200, costo: 952, tieneIva: true, ivaIncluido: true, porcentajeIva: 19 }
  assert.equal(errorPrecioPromocion(conIva, 960, null), null)
  assert.match(errorPrecioPromocion(conIva, 940, null), /costo/)
})

test('una promoción terminada no se puede seguir cobrando en una venta abierta', () => {
  const promo = { id: 'p', nombre: 'Relámpago', precio: 850, hasta: '2026-12-17T15:01:48.007632+00:00' }
  assert.equal(promocionTerminada(promo, Date.parse('2026-12-17T15:01:00Z')), false)
  assert.equal(promocionTerminada(promo, Date.parse('2026-12-17T15:01:48.007632Z')), true)
  assert.equal(promocionTerminada(promo, Date.parse('2026-12-17T16:00:00Z')), true)
  assert.equal(promocionTerminada(null, Date.now()), false)
  assert.equal(promocionTerminada({ ...promo, hasta: 'mañana' }, Date.now()), true)
})
