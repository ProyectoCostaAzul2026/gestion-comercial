import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contarPorEstado, filtrarBusquedas, haceCuanto, limpiarNota, resumenDemanda } from '../src/lib/demanda-web.ts'

const b = (id, estado, veces, ultima) => ({
  id, texto: id, ejemplo: id, veces, primera: ultima, ultima, estado, nota: null, revisada_en: null,
})

test('filtra por estado y ordena por veces y luego por la más reciente', () => {
  const lista = [
    b('a', 'pendiente', 2, '2026-12-10T10:00:00Z'),
    b('b', 'pendiente', 5, '2026-12-01T10:00:00Z'),
    b('c', 'resuelta', 9, '2026-12-11T10:00:00Z'),
    b('d', 'pendiente', 2, '2026-12-12T10:00:00Z'),
  ]
  assert.deepEqual(filtrarBusquedas(lista, 'pendiente').map(x => x.id), ['b', 'd', 'a'])
  assert.deepEqual(contarPorEstado(lista), { pendiente: 3, resuelta: 1, ignorada: 0 })
})

test('dice hace cuánto con días de Bogotá', () => {
  const ahora = new Date('2026-12-17T15:00:00Z') // 10 a. m. en Bogotá
  assert.equal(haceCuanto('2026-12-17T13:00:00Z', ahora), 'hoy')
  // 11 p. m. del 16 en Bogotá ya es 17 en UTC: sigue siendo ayer
  assert.equal(haceCuanto('2026-12-17T04:00:00Z', ahora), 'ayer')
  assert.equal(haceCuanto('2026-12-12T15:00:00Z', ahora), 'hace 5 días')
  assert.equal(haceCuanto('2026-11-26T15:00:00Z', ahora), 'hace 3 semanas')
  assert.equal(haceCuanto(null, ahora), '')
  assert.equal(haceCuanto('no es fecha', ahora), '')
})

test('resume la demanda de un agotado', () => {
  const base = { producto_id: 'p', nombre: 'X', codigo: null, stock_actual: 0, stock_minimo: 0, ultima_vez: null }
  assert.equal(resumenDemanda({ ...base, pedidos_web: 1, unidades_pedidas: 3, unidades_vendidas: 0 }), '1 pedido web (3 und.)')
  assert.equal(resumenDemanda({ ...base, pedidos_web: 2, unidades_pedidas: 5, unidades_vendidas: 4.5 }), '2 pedidos web (5 und.) · 4,5 und. vendidas')
})

test('limpia la nota y la corta al largo que acepta la base', () => {
  assert.equal(limpiarNota('  le   cambié el nombre  '), 'le cambié el nombre')
  assert.equal(limpiarNota('   '), null)
  assert.equal(limpiarNota('x'.repeat(400)).length, 300)
})
