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

import { descuentoKit, kitsCompletos, precioKit, textoDescuento } from '../src/lib/kits.ts'

test('el descuento del kit va de 0 a 10 con un decimal', () => {
  assert.equal(descuentoKit(''), 0)
  assert.equal(descuentoKit('8'), 8)
  assert.equal(descuentoKit('8,5'), 8.5)
  assert.equal(descuentoKit('10'), 10)
  assert.equal(descuentoKit('10.5'), null)
  assert.equal(descuentoKit('11'), null)
  assert.equal(descuentoKit('8,55'), null)
  assert.equal(descuentoKit('-1'), null)
  assert.equal(textoDescuento(8.5), '8,5')
  assert.equal(textoDescuento(8), '8')
})

test('un kit con descuento necesita dos productos', () => {
  const uno = [{ nombre: 'Lámpara', cantidad: '1' }]
  assert.deepEqual(erroresKit({ nombre: 'K', descripcion: '', imagen: '', descuento: '5', productos: uno }), ['Un kit con descuento necesita al menos dos productos'])
  assert.deepEqual(erroresKit({ nombre: 'K', descripcion: '', imagen: '', descuento: '0', productos: uno }), [])
  assert.deepEqual(erroresKit({ nombre: 'K', descripcion: '', imagen: '', descuento: '12', productos: uno }), ['El descuento del kit debe estar entre 0 y 10 %, con máximo un decimal'])
})

test('precio de kit: redondeo a $50 hacia arriba y nunca bajo el piso', () => {
  // Mismos casos de sql/pruebas_web/09_kits_descuento.sql
  assert.equal(precioKit(25000, 8, 15000 * 1.19), 23000)
  assert.equal(precioKit(2000, 8, 1200 * 1.19), 1850)
  assert.equal(precioKit(1500, 8, 1150 * 1.19), 1400)
  assert.equal(precioKit(1500, 8, 1400), 1400)
  assert.equal(precioKit(1500, 8, 1401), 1500)
  assert.equal(precioKit(1500, 0), 1500)
  assert.equal(precioKit(40, 8), 40)
})

test('kit completo: todos los productos, misma cantidad de kits, sin descuento', () => {
  const kits = new Map([['k', { id: 'k', descuento_pct: 8, componentes: [{ producto_id: 'a', cantidad: 1 }, { producto_id: 'b', cantidad: 5 }] }]])
  const l = (producto_id, cantidad, extra = {}) => ({ kit_id: 'k', producto_id, cantidad, porUnidad: true, descuento_porcentaje: 0, ...extra })
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 5)], kits)], ['k'])
  assert.deepEqual([...kitsCompletos([l('a', 2), l('b', 10)], kits)], ['k'])
  assert.deepEqual([...kitsCompletos([l('a', 1)], kits)], [])
  assert.deepEqual([...kitsCompletos([l('a', 2), l('b', 5)], kits)], [])
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 6)], kits)], [])
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 5, { descuento_porcentaje: 5 })], kits)], [])
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 5), l('b', 5)], kits)], [])
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 5, { porUnidad: false })], kits)], [])
  const sinDescuento = new Map([['k', { ...kits.get('k'), descuento_pct: 0 }]])
  assert.deepEqual([...kitsCompletos([l('a', 1), l('b', 5)], sinDescuento)], [])
})

import { kitBajoCosto, maximoDescuentoKit, pisoProducto } from '../src/lib/kits.ts'

test('el piso y el máximo del descuento son los de guardar_kit', () => {
  assert.equal(pisoProducto({ precio_costo_base: 1150, tiene_iva: true, iva_incluido: false, porcentaje_iva: 19 }), 1150 * 1.19)
  assert.equal(Math.round(pisoProducto({ precio_costo_base: 1190, tiene_iva: true, iva_incluido: true, porcentaje_iva: 19 })), 1190)
  assert.equal(pisoProducto({ precio_costo_base: null, tiene_iva: false, iva_incluido: false, porcentaje_iva: null }), 0)
  const piso = 1150 * 1.19
  assert.equal(kitBajoCosto(1500, 8, piso), false)
  assert.equal(kitBajoCosto(1500, 10, piso), true)
  // Mismo texto que la prueba 09: "el máximo es 8,7 %"
  assert.equal(maximoDescuentoKit(1500, piso), 8.7)
})

import { cobroKits } from '../src/lib/kits.ts'

// Mismo caso de sql/pruebas_web/09_kits_descuento.sql: lámpara en promoción a 20.000, cable 2.000 (desde 10, 1.700)
// y caja 1.500. Kit al 8 %: 23.000, 1.850 y 1.400.
const componentes = [{ producto_id: 'lampara', cantidad: 1 }, { producto_id: 'cable', cantidad: 5 }, { producto_id: 'caja', cantidad: 1 }]
const precioKitDe = { lampara: 23000, cable: 1850, caja: 1400 }
const kitDe = producto_id => ({ id: 'k', nombre: 'Instalación', descuento_pct: 8, componentes, precio_kit: precioKitDe[producto_id] })
const sinKit = lineas => (i, total) => {
  const p = lineas[i].producto_id
  if (p === 'lampara') return { precio: 20000, tramoDesde: null }
  if (p === 'cable') return total >= 10 ? { precio: 1700, tramoDesde: 10 } : { precio: 2000, tramoDesde: null }
  return { precio: 1500, tramoDesde: null }
}
const linea = (producto_id, cantidad, conKit = true) => ({ producto_id, cantidad, porUnidad: true, descuento_porcentaje: 0, kit: conKit ? kitDe(producto_id) : null })

test('kit completo: cada línea al menor entre su precio de kit y el que ya tiene', () => {
  const lineas = [linea('lampara', 1), linea('cable', 5), linea('caja', 1)]
  const { resultado, deshechos } = cobroKits(lineas, sinKit(lineas))
  assert.deepEqual(resultado.map(r => r.precio), [20000, 1850, 1400])
  assert.deepEqual(resultado.map(r => r.aplica), [false, true, true])
  assert.deepEqual(deshechos, [])
})

test('kit más cable suelto: el tramo cuenta todo el cable y gana al precio de kit', () => {
  const lineas = [linea('lampara', 1), linea('cable', 5), linea('caja', 1), linea('cable', 5, false)]
  const { resultado } = cobroKits(lineas, sinKit(lineas))
  assert.deepEqual(resultado.map(r => r.precio), [20000, 1700, 1400, 1700])
  assert.deepEqual(resultado.map(r => r.tramoDesde), [null, 10, null, 10])
})

test('kit incompleto: pierde la marca y todo vuelve a su precio', () => {
  const lineas = [linea('lampara', 1), linea('cable', 5)]
  const { resultado, deshechos } = cobroKits(lineas, sinKit(lineas))
  assert.deepEqual(resultado.map(r => [r.kit, r.precio]), [[null, 20000], [null, 2000]])
  assert.deepEqual(deshechos, ['Instalación'])
})

test('una venta sin kits no se toca', () => {
  const lineas = [linea('lampara', 1, false), linea('cable', 3, false)]
  assert.deepEqual(cobroKits(lineas, sinKit(lineas)).resultado, [null, null])
})

test('un kit de pedido web todavía sin leer se deja como está', () => {
  const lineas = [{ ...linea('lampara', 1), kit: { ...kitDe('lampara'), componentes: [] } }]
  assert.deepEqual(cobroKits(lineas, sinKit(lineas)).resultado, [null])
})
