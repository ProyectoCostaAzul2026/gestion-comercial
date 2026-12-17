import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  erroresCupon, errorCodigo, estadoCupon, firmaCupon, formatoEmitido, normalizarCodigo, porcentajeLinea, textoCuponWhatsApp,
} from '../src/lib/cupones.ts'

test('el código se guarda en mayúsculas, sin espacios, guiones ni tildes', () => {
  assert.equal(normalizarCodigo(' feria-2026 '), 'FERIA2026')
  assert.equal(normalizarCodigo('ca-2345-abcd'), 'CA2345ABCD')
  assert.equal(normalizarCodigo('Navidad Ñ'), 'NAVIDADN')
})

test('un código escrito por el administrador no puede parecer uno de los automáticos', () => {
  assert.equal(errorCodigo('FERIA2026'), null)
  assert.match(errorCodigo('CA2345ABCD'), /forma de los que se entregan solos/)
  assert.match(errorCodigo('abc'), /5 a 20/)
})

test('los códigos automáticos se muestran en grupos', () => {
  assert.equal(formatoEmitido('CA2345ABCD'), 'CA-2345-ABCD')
  assert.equal(formatoEmitido('FERIA2026'), 'FERIA2026')
})

test('el porcentaje de la línea cobra el precio con cupón o un poco menos, nunca más', () => {
  for (const [precio, conCupon] of [[5000, 4500], [4999, 4500], [9000, 8550], [1234567, 1172850], [3333, 3200], [100000, 90000]]) {
    const pct = porcentajeLinea(precio, conCupon)
    const cobrado = precio * (1 - pct / 100)
    assert.ok(cobrado <= conCupon + 1e-9, `${precio}: cobra ${cobrado} > ${conCupon}`)
    assert.ok(conCupon - cobrado < precio * 1e-8 + 1e-9, `${precio}: descuenta de más`)
    assert.ok(pct <= 10)
  }
  assert.equal(porcentajeLinea(5000, 4500), 10)
  assert.equal(porcentajeLinea(5000, 5000), 0)
  assert.equal(porcentajeLinea(5000, 4000, 10), 10, 'nunca pasa del 10 %')
})

test('el estado del cupón', () => {
  const ahora = new Date('2026-12-17T12:00:00Z')
  const base = { activo: true, desde: null, hasta: null, usos_max: null }
  assert.equal(estadoCupon(base, 0, ahora), 'vigente')
  assert.equal(estadoCupon({ ...base, activo: false }, 0, ahora), 'pausado')
  assert.equal(estadoCupon({ ...base, hasta: '2026-12-01T00:00:00Z' }, 0, ahora), 'vencido')
  assert.equal(estadoCupon({ ...base, desde: '2027-01-01T00:00:00Z' }, 0, ahora), 'programado')
  assert.equal(estadoCupon({ ...base, usos_max: 3 }, 3, ahora), 'agotado')
})

test('las reglas del formulario son las de guardar_cupon', () => {
  const ok = { tipo: 'codigo', nombre: 'Feria', codigo: 'FERIA2026', disparador: 'compra_mayor', pct: '5', minimo: '', monto: '', dias: '30', usosMax: '' }
  assert.deepEqual(erroresCupon(ok, null, null), [])
  assert.equal(erroresCupon({ ...ok, pct: '12' }, null, null).length, 1)
  assert.equal(erroresCupon({ ...ok, pct: '5.25' }, null, null).length, 1)
  assert.equal(erroresCupon({ ...ok, usosMax: '0' }, null, null).length, 1)
  assert.equal(erroresCupon(ok, '2026-12-20T00:00:00Z', '2026-12-19T00:00:00Z').length, 1)
  const auto = { ...ok, tipo: 'automatico', codigo: '' }
  assert.equal(erroresCupon(auto, null, null).length, 1, 'compra desde un valor pide el monto')
  assert.deepEqual(erroresCupon({ ...auto, monto: '200000' }, null, null), [])
  assert.deepEqual(erroresCupon({ ...auto, disparador: 'primera_compra' }, null, null), [])
  assert.equal(erroresCupon({ ...auto, disparador: 'primera_compra', dias: '400' }, null, null).length, 1)
})

test('la firma cambia si cambian las líneas o el cliente, no si cambia el descuento', () => {
  const l = [{ producto_id: 'a', cantidad: 2, es_fraccionado: false, precio_unitario: 5000, descuento_porcentaje: 0 }]
  const f = firmaCupon(l, 'c1')
  assert.equal(firmaCupon([{ ...l[0], descuento_porcentaje: 10 }], 'c1'), f)
  assert.notEqual(firmaCupon([{ ...l[0], cantidad: 3 }], 'c1'), f)
  assert.notEqual(firmaCupon(l, 'c2'), f)
  assert.notEqual(firmaCupon([{ ...l[0], precio_unitario: 4800 }], 'c1'), f)
})

test('el mensaje de WhatsApp dice el código, el mínimo y que es de un solo uso', () => {
  const t = textoCuponWhatsApp('Tienda', { codigo: 'CA-2345-ABCD', nombre: 'Gracias', descripcion: null, descuento_pct: 5,
    minimo_compra: 50000, vence: '2027-01-16T05:00:00Z', telefono: '3001234567' })
  assert.match(t, /CA-2345-ABCD/)
  assert.match(t, /\$50\.000/)
  assert.match(t, /se usa una vez/)
})
