// Enlace de ingreso de los empleados: solo sirve con su secreto, hasta su fecha, y el nuevo reemplaza al anterior.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accesoVigente, crearAcceso, leerCodigo, problemaClave } from '../src/lib/acceso-empleado.ts'

const ID = '11111111-2222-3333-4444-555555555555'

test('El código del enlace vuelve a sus partes y en el usuario solo queda la huella', () => {
  const { codigo, acceso } = crearAcceso(ID, 7)
  const partes = leerCodigo(codigo)
  assert.equal(partes?.usuarioId, ID)
  assert.ok(!JSON.stringify(acceso).includes(partes.secreto))
  assert.equal(accesoVigente(acceso, partes.secreto), true)
  // Abrirlo otra vez (la vista previa de WhatsApp) no lo gasta
  assert.equal(accesoVigente(acceso, partes.secreto), true)
})

test('No sirve vencido, con otro secreto, reemplazado o ya usado', () => {
  const ahora = Date.now()
  const uno = crearAcceso(ID, 7, ahora), dos = crearAcceso(ID, 7, ahora)
  const secreto = leerCodigo(uno.codigo).secreto
  assert.equal(accesoVigente(uno.acceso, secreto, ahora + 6.9 * 86_400_000), true)
  assert.equal(accesoVigente(uno.acceso, secreto, ahora + 7.1 * 86_400_000), false)
  assert.equal(accesoVigente(dos.acceso, secreto, ahora), false)
  for (const nada of [null, undefined, {}, { huella: 'x', vence: 'x' }, { huella: uno.acceso.huella }]) assert.equal(accesoVigente(nada, secreto), false)
})

test('Códigos mal formados', () => {
  for (const malo of ['', 'x', ID, `${ID}.corto`, `${ID}.${'a'.repeat(33)}`, `../${ID}.${'a'.repeat(32)}`]) assert.equal(leerCodigo(malo), null, malo)
})

test('La contraseña', () => {
  assert.match(problemaClave('corta', 'corta'), /8 caracteres/)
  assert.match(problemaClave('unaclave1', 'otraclave'), /no coinciden/)
  assert.match(problemaClave('ñ'.repeat(40), 'ñ'.repeat(40)), /muy larga/)
  assert.equal(problemaClave('martillo-16', 'martillo-16'), null)
})
