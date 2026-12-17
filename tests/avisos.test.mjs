import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clavesIguales, estadoWhatsApp, mensajePedidoNuevo, remitenteVapid, suscripcionVencida } from '../src/lib/avisos/textos.ts'
import { nuevosPedidos } from '../src/lib/avisos/vigilancia.ts'
import { claveABytes, nombreDispositivo } from '../src/lib/avisos/navegador.ts'

test('el aviso de un pedido dice quién, cuánto y cómo se entrega', () => {
  const m = mensajePedidoNuevo({ codigo: 'W-ABCDE', tipo: 'pedido', nombre: 'Ana María Ruiz', total: 125000, entrega: 'domicilio', barrio: 'El Prado' })
  assert.equal(m.titulo, 'Pedido nuevo W-ABCDE')
  assert.match(m.cuerpo, /^Ana, \$125\.000, domicilio a El Prado\.$/)
  assert.equal(m.url, '/dashboard/pedidos-web')
  const r = mensajePedidoNuevo({ codigo: 'W-ABCDF', tipo: 'pedido', nombre: 'Pedro', total: 9000, entrega: 'recoger', barrio: null })
  assert.match(r.cuerpo, /recoge en la tienda/)
  const c = mensajePedidoNuevo({ codigo: 'W-ABCDG', tipo: 'cotizacion', nombre: '  ', total: 0, entrega: 'recoger', barrio: null })
  assert.equal(c.titulo, 'Cotización nueva W-ABCDG')
  assert.match(c.cuerpo, /^Un cliente pide una cotización/)
})

test('la clave compartida se compara completa', () => {
  assert.equal(clavesIguales('abc123', 'abc123'), true)
  assert.equal(clavesIguales('abc124', 'abc123'), false)
  assert.equal(clavesIguales('abc', 'abc123'), false)
  assert.equal(clavesIguales('', ''), false)
  assert.equal(clavesIguales('', 'abc'), false)
})

test('solo 404 y 410 borran la suscripción', () => {
  assert.equal(suscripcionVencida(410), true)
  assert.equal(suscripcionVencida(404), true)
  assert.equal(suscripcionVencida(500), false)
  assert.equal(suscripcionVencida(undefined), false)
})

test('WhatsApp queda detenido aunque tenga claves, hasta activarlo a propósito', () => {
  assert.equal(estadoWhatsApp({}), 'no_disponible')
  assert.equal(estadoWhatsApp({ WHATSAPP_TOKEN: 'x', WHATSAPP_TELEFONO_ID: 'y' }), 'no_disponible')
  assert.equal(estadoWhatsApp({ WHATSAPP_AVISOS_ACTIVO: 'si' }), 'sin_configurar')
  assert.equal(estadoWhatsApp({ WHATSAPP_AVISOS_ACTIVO: 'si', WHATSAPP_TOKEN: 'x', WHATSAPP_TELEFONO_ID: 'y' }), 'listo')
})

test('el aviso dentro de la app no repite pedidos ni avisa los que ya estaban', () => {
  const a = { id: '1', codigo: 'W-AAAAA', tipo: 'pedido', nombre: 'Ana' }
  const b = { id: '2', codigo: 'W-BBBBB', tipo: 'pedido', nombre: 'Beto' }
  assert.deepEqual(nuevosPedidos(null, [a]), { nuevos: [], ids: ['1'] })
  assert.deepEqual(nuevosPedidos(['1'], [b, a]).nuevos, [b])
  assert.deepEqual(nuevosPedidos(['1', '2'], [b, a]).nuevos, [])
})

test('la clave pública se convierte a bytes y el aparato se nombra', () => {
  assert.deepEqual([...claveABytes('AQID_-8')], [1, 2, 3, 255, 239])
  assert.equal(nombreDispositivo('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), 'Android, Chrome')
  assert.equal(nombreDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'iPhone, Safari')
})

test('el remitente de los avisos es un correo o una dirección https, nunca otra cosa', () => {
  assert.equal(remitenteVapid(undefined, 'https://sistema.ejemplo'), 'https://sistema.ejemplo')
  assert.equal(remitenteVapid('', 'http://localhost:3000'), 'https://gestion-comercial-alpha.vercel.app')
  assert.equal(remitenteVapid('avisos@ejemplo.com', 'https://x'), 'mailto:avisos@ejemplo.com')
  assert.equal(remitenteVapid('mailto:a@b.co', 'https://x'), 'mailto:a@b.co')
  assert.equal(remitenteVapid('https://otro.ejemplo', 'https://x'), 'https://otro.ejemplo')
})
