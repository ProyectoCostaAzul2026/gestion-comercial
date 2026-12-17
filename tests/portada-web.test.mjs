import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leerBanners, retirarBanner } from '../src/lib/portada-web.ts'

test('se puede retirar un banner programado, vigente o vencido sin modificar los demás', () => {
  const originales = [
    { id: 'a', titulo: 'Oferta', hasta: '2020-01-01', imagen_url: null },
    { id: 'b', titulo: 'Oferta', desde: '2099-01-01' },
    { id: 'c', titulo: 'Oferta', otraPropiedad: 'conservar' },
    { id: 'd', titulo: 'Borrador', activo: false },
  ]
  for (const { id } of originales) {
    assert.deepEqual(retirarBanner(originales, id), originales.filter(b => b.id !== id))
  }
  assert.deepEqual(retirarBanner([originales[0]], 'a'), [])
})

test('al retirar anuncios antiguos se conservan sus identificadores en retiradas sucesivas', () => {
  const originales = [{ titulo: 'Uno' }, { titulo: 'Dos' }, { titulo: 'Tres' }]
  const ids = leerBanners(originales).map(b => b.id)
  const restantes = retirarBanner(originales, ids[0])
  assert.deepEqual(leerBanners(restantes).map(b => b.id), ids.slice(1))
  assert.deepEqual(leerBanners(retirarBanner(restantes, ids[2])).map(b => b.titulo), ['Dos'])
})

test('una referencia ambigua o ausente no genera una lista para guardar', () => {
  const b = { id: 'a', titulo: 'Herramientas' }
  assert.equal(retirarBanner([b, b], 'a'), null)
  assert.equal(retirarBanner([b], 'otro'), null)
  assert.equal(retirarBanner(null, 'a'), null)
})
