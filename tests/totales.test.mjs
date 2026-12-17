// Ejecutar con Node 22.18 o posterior mediante node --test tests/totales.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { traerParaTotal } from '../src/lib/supabase/traer-todo.ts'

for (const cantidad of [0, 999, 1000, 1001, 2005]) {
  test(`Incluye una sola vez cada fila de un total con ${cantidad} registros`, async () => {
    const filas = Array.from({ length: cantidad }, (_, id) => ({ id, monto: id + 1 }))
    const { data } = await traerParaTotal(async (desde, hasta) => ({
      data: filas.slice(desde, hasta + 1),
      error: null,
    }))
    assert.deepEqual(data, filas)
  })
}

test('Si falla la segunda página, evita devolver un total parcial', async () => {
  const fallo = new Error('Fallo simulado')
  await assert.rejects(
    traerParaTotal(async (desde) => desde === 0
      ? { data: Array(1000).fill({ monto: 1 }), error: null }
      : { data: null, error: fallo }),
    { cause: fallo },
  )
})
