import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cantidadKit, erroresKit, planKit, totalKit } from '../src/lib/kits.ts'

const lampara = { producto_id: 'a', nombre: 'Lámpara', cantidad: 1, activo: true, stock_almacen: 5, stock_bodega: 0 }
const cable = { producto_id: 'b', nombre: 'Cable', cantidad: 5, activo: true, stock_almacen: 12, stock_bodega: 50 }

test('un kit agrega cada producto con su cantidad, sumando a lo que ya hay', () => {
  const plan = planKit([lampara, cable], new Map([['b', 2]]))
  assert.deepEqual(plan.faltantes, [])
  assert.deepEqual(plan.lineas, [
    { producto_id: 'a', cantidad: 1, existente: false },
    { producto_id: 'b', cantidad: 7, existente: true },
  ])
})

test('dos kits duplican las cantidades', () => {
  assert.deepEqual(planKit([cable], new Map(), 2).lineas, [{ producto_id: 'b', cantidad: 10, existente: false }])
})

test('si falta algo no se agrega nada y se dice por qué', () => {
  const plan = planKit([lampara, cable], new Map([['b', 10]]))
  assert.deepEqual(plan.lineas, [])
  assert.deepEqual(plan.faltantes, ['Cable: faltan 3 en almacén (hay 50 en bodega)'])
  const sinNada = planKit([{ ...lampara, stock_almacen: 0 }, { ...cable, activo: false }], new Map())
  assert.deepEqual(sinNada.faltantes, ['Lámpara: no alcanza (hay 0 en almacén y 0 en bodega)', 'Cable está desactivado'])
  assert.deepEqual(planKit([], new Map()).faltantes, ['El kit no tiene productos'])
})

test('cantidades del formulario: enteras de 1 a 999', () => {
  assert.equal(cantidadKit('3'), 3)
  assert.equal(cantidadKit(' 12 '), 12)
  for (const t of ['0', '1000', '1.5', '-1', '', 'dos']) assert.equal(cantidadKit(t), null)
})

test('errores del formulario como los de la base', () => {
  assert.deepEqual(erroresKit({ nombre: 'Kit', descripcion: '', imagen: '', productos: [{ nombre: 'A', cantidad: '1' }] }), [])
  assert.deepEqual(erroresKit({ nombre: ' ', descripcion: '', imagen: 'http://x.co/a.jpg', productos: [] }), [
    'Escribe el nombre del kit (máximo 80 letras)', 'La foto debe ser un enlace que empiece por https://', 'Agrega al menos un producto al kit',
  ])
  assert.deepEqual(erroresKit({ nombre: 'Kit', descripcion: '', imagen: '', productos: [{ nombre: 'A', cantidad: '0' }] }),
    ['La cantidad de "A" debe ser un número entero entre 1 y 999'])
})

test('total a precio de hoy', () => {
  assert.equal(totalKit([{ cantidad: 1, precio: 25000 }, { cantidad: 5, precio: 2000 }]), 35000)
})
