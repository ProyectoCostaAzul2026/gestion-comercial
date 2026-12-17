import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  avisoPorcentajeLista, baseConEspecial, errorPrecioLista, leerEspecial, precioListaConPorcentaje,
} from '../src/lib/listas-precios.ts'

const ahora = Date.parse('2026-12-17T15:00:00Z')
const futuro = '2026-12-20T05:00:00Z'
const pasado = '2026-12-17T14:59:00Z'

test('lee el especial de precios_especiales: lista, promoción o nada', () => {
  assert.deepEqual(leerEspecial({ tipo: 'lista', id: 'l1', nombre: 'Plomeros', precio: 380, hasta: null }),
    { tipo: 'lista', lista: { id: 'l1', nombre: 'Plomeros', precio: 380 } })
  assert.deepEqual(leerEspecial({ tipo: 'promocion', id: 'p1', nombre: 'Relámpago', precio: '850', hasta: futuro }),
    { tipo: 'promocion', promocion: { id: 'p1', nombre: 'Relámpago', precio: 850, hasta: futuro } })
  assert.equal(leerEspecial(null), null)
  assert.equal(leerEspecial({ tipo: 'lista', id: 'l1', nombre: 'X', precio: 0 }), null)
  assert.equal(leerEspecial({ tipo: 'otro', id: 'l1', nombre: 'X', precio: 10 }), null)
})

test('sin especial (cliente sin lista y sin promoción) se cobra el precio normal', () => {
  assert.deepEqual(baseConEspecial(1000, null, ahora), { precio: 1000, promocion: null, lista: null })
})

test('con lista se cobra el precio de lista, sin promoción encima', () => {
  const r = baseConEspecial(500, leerEspecial({ tipo: 'lista', id: 'l1', nombre: 'Plomeros', precio: 380 }), ahora)
  assert.equal(r.precio, 380)
  assert.equal(r.lista?.id, 'l1')
  assert.equal(r.promocion, null)
})

test('la promoción vigente se cobra; la que ya terminó no', () => {
  const vigente = leerEspecial({ tipo: 'promocion', id: 'p1', nombre: 'R', precio: 850, hasta: futuro })
  assert.equal(baseConEspecial(1000, vigente, ahora).precio, 850)
  const terminada = leerEspecial({ tipo: 'promocion', id: 'p1', nombre: 'R', precio: 850, hasta: pasado })
  assert.deepEqual(baseConEspecial(1000, terminada, ahora), { precio: 1000, promocion: null, lista: null })
})

test('un especial que no es más barato que el normal no se usa', () => {
  assert.equal(baseConEspecial(500, leerEspecial({ tipo: 'lista', id: 'l', nombre: 'L', precio: 500 }), ahora).precio, 500)
})

test('reglas del precio de lista: menor que el normal y nunca bajo el costo con IVA', () => {
  const d = { precioVenta: 500, costo: 300, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }
  assert.equal(errorPrecioLista(d, 380), null)
  assert.equal(errorPrecioLista(d, 350), 'Queda bajo el costo') // 300 * 1.19 = 357
  assert.equal(errorPrecioLista(d, 500), 'Debe quedar más barato que el precio normal')
  assert.equal(errorPrecioLista(d, null), 'Escribe el precio de lista')
  assert.equal(errorPrecioLista(d, 0), 'El precio no es válido')
  // Costo con IVA incluido: el costo ya trae el IVA
  assert.equal(errorPrecioLista({ ...d, ivaIncluido: true }, 300), null)
  assert.equal(errorPrecioLista({ ...d, ivaIncluido: true }, 299), 'Queda bajo el costo')
})

test('el porcentaje de la lista redondea hacia abajo a $50 y avisa si queda bajo el costo', () => {
  assert.equal(precioListaConPorcentaje(1000, 15), 850)
  assert.equal(precioListaConPorcentaje(1290, 10), 1150)
  const d = { precioVenta: 500, costo: 300, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }
  assert.equal(avisoPorcentajeLista(d, 20), null) // 400
  assert.equal(avisoPorcentajeLista(d, 40), 'Con el porcentaje queda bajo el costo: se cobra el normal') // 300
})
