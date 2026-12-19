// Actualizar la app: cuándo hay una versión nueva publicada y cómo se consulta.

import { consultarVersion, hayVersionNueva } from '../src/lib/version-app.ts'

const respuesta = (cuerpo: unknown, ok = true) => (async () => ({ ok, json: async () => cuerpo })) as unknown as typeof fetch

describe('Actualizar la app', () => {
  it('hay versión nueva solo con una marca válida y distinta', () => {
    expect(hayVersionNueva('dpl_viejo123', 'dpl_nuevo456')).toBeTrue()
    expect(hayVersionNueva('dpl_viejo123', 'dpl_viejo123')).toBeFalse()
    expect(hayVersionNueva('dpl_viejo123', null)).toBeFalse()
    expect(hayVersionNueva('dpl_viejo123', '<!DOCTYPE html>')).toBeFalse()
    expect(hayVersionNueva('', 'dpl_nuevo456')).toBeFalse()
  })

  it('consulta la versión publicada y no se cae sin señal o con una respuesta rara', async () => {
    expect(await consultarVersion(respuesta({ version: 'dpl_nuevo456' }))).toBe('dpl_nuevo456')
    expect(await consultarVersion(respuesta({}, false))).toBeNull()
    expect(await consultarVersion((async () => { throw new Error('sin señal') }) as unknown as typeof fetch)).toBeNull()
    expect(await consultarVersion((async () => ({ ok: true, json: async () => { throw new Error('html') } })) as unknown as typeof fetch)).toBeNull()
  })
})
