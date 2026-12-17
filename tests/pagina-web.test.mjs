import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agruparParaWeb, medidasPorCategoria, PESTANAS, resumirWeb } from '../src/lib/pagina-web.ts'

test('las seis secciones están disponibles durante el renderizado del servidor', () => {
  assert.deepEqual(PESTANAS.map(p => p.id), ['resumen', 'productos', 'portada', 'ofertas', 'tienda', 'demanda'])
})

test('agrupa las medidas, conserva la búsqueda por código y distingue lo publicado de lo visible', () => {
  const base = {
    familia_id: 'f', categoria_id: 'c', nombre: 'Broca', caracteristica: 'Acero', marca: 'Marca',
    web_publicar: true, web_destacado: false, web_nombre: 'Broca metálica',
  }
  const grupos = agruparParaWeb([
    { ...base, id: 'a', codigo: 'BR1', unidad_medida: '1/4' },
    { ...base, id: 'b', codigo: 'BR2', unidad_medida: '3/8' },
    { ...base, id: 'c', caracteristica: 'Madera', web_publicar: false },
  ], new Map([['f', 'Perforación']]), new Map([['c', 'Herramientas']]), [{ producto_id: 'a', nombre: 'Broca' }])
  assert.equal(grupos.length, 2)
  const acero = grupos.find(g => g.ids.includes('a'))
  assert.deepEqual(acero.ids, ['a', 'b'])
  for (const termino of ['br2', '3/8', 'metalica', 'perforacion', 'acero']) assert.ok(acero.busqueda.includes(termino))
  assert.equal(acero.publicadas, 2)
  assert.equal(acero.enWeb, 1)
  assert.equal(resumirWeb(grupos).gruposEnWeb, 1)
  assert.equal(medidasPorCategoria(grupos).get('c'), 1)
})
