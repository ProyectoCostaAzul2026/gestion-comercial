// Ejecutar con Node 22.18 o posterior mediante node --test tests/pedidos-web.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ETIQUETA_ESTADO, grupoDe, pasosPosibles, textoClientePedidoWeb, textoPaso } from '../src/lib/pedidos-web.ts'

test('Un pedido con la venta anulada vuelve a "Por revisar"', () => {
  assert.equal(grupoDe('venta_anulada'), 'revisar')
  assert.equal(ETIQUETA_ESTADO.venta_anulada, 'Venta anulada')
})

test('Con la venta anulada, solo el administrador decide: volver a aceptar o cancelar', () => {
  const p = { estado: 'venta_anulada', tipo: 'pedido' }
  assert.deepEqual(pasosPosibles(p, true), ['aceptado', 'cancelado'])
  assert.deepEqual(pasosPosibles(p, false), [])
  assert.equal(textoPaso(p, 'aceptado'), 'Volver a aceptar para vender de nuevo')
  assert.equal(textoPaso({ estado: 'recibido' }, 'aceptado'), 'Aceptar')
})

test('El mensaje al cliente no le agradece la compra si la venta se anuló', () => {
  const texto = textoClientePedidoWeb('Tienda', {
    nombre: 'Ana Prueba', tipo: 'pedido', codigo: 'W-PRBAA', estado: 'venta_anulada', entrega: 'recoger', total: 1000,
  })
  assert.match(texto, /anular la venta/)
  assert.doesNotMatch(texto, /Gracias por tu compra/)
})
