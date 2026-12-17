import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerBanners, semanaDesdeHoy, vigente } from '../src/lib/portada-web.ts'

test('siete días en Bogotá se cuentan con ambos extremos, incluso si cambia el año', () => {
  const intervalo = semanaDesdeHoy(new Date('2027-01-01T04:30:00Z'))
  assert.deepEqual(intervalo, { desde: '2026-12-31', hasta: '2027-01-06' })
  const anuncio = { ...intervalo, activo: true }
  assert.equal(vigente(anuncio, '2026-12-30'), false)
  assert.equal(vigente(anuncio, '2026-12-31'), true)
  assert.equal(vigente(anuncio, '2027-01-06'), true)
  assert.equal(vigente(anuncio, '2027-01-07'), false)
})

test('leer la configuración mantiene el botón, el estilo y los anuncios anteriores', () => {
  const [nuevo, anterior] = leerBanners([
    { titulo: 'Prueba', estilo: 'azul', boton: 'Ver luces', enlace: '/catalogo/iluminacion' },
    { titulo: 'Sin estilo' },
  ])
  assert.equal(nuevo.estilo, 'azul')
  assert.equal(nuevo.boton, 'Ver luces')
  assert.equal(anterior.estilo, 'sol')
  assert.equal(anterior.boton, null)
})
