import {
  borradorVacio, claveBorradorPrecios, guardarPorTandas, leerBorradorPrecios, motivoGuardado, type BorradorPrecios, type ErrorGuardado,
  type PrecioPorGuardar,
} from '@/lib/precios-recepcion'

const lista = (n: number): PrecioPorGuardar[] =>
  Array.from({ length: n }, (_, i) => ({ renglon_id: `r${i + 1}`, precio_venta: 1000 + i }))

describe('Precios de la recepción: guardado por tandas', () => {
  it('manda todos los renglones una sola vez, en orden y sin pasarse del tamaño', async () => {
    const tandas: number[] = []
    const avance: number[] = []
    const r = await guardarPorTandas(lista(681), async t => { tandas.push(t.length); return null }, (_, van) => avance.push(van))
    expect(tandas.length).toBe(18)
    expect(Math.max(...tandas)).toBe(40)
    expect(r.guardados).toEqual(lista(681))
    expect(avance[avance.length - 1]).toBe(681)
    expect(r.corte).toBeNull()
  })

  it('si se corta la conexión, lo ya guardado queda y se detiene', async () => {
    let n = 0
    const r = await guardarPorTandas(lista(100), async () => (++n === 2 ? { message: 'Failed to fetch' } : null))
    expect(n).toBe(2)
    expect(r.guardados.length).toBe(40)
    expect(r.corte).toBe('Failed to fetch')
  })

  it('también si la petición lanza un error o la base la cancela por tiempo', async () => {
    const lanza = await guardarPorTandas(lista(5), async () => { throw new Error('sin red') })
    expect(lanza.corte).toBe('sin red')
    const tiempo = await guardarPorTandas(lista(5), async () => ({ code: '57014', message: 'canceling statement due to statement timeout' }))
    expect(tiempo.corte).toContain('timeout')
    expect(tiempo.guardados).toEqual([])
  })

  it('un producto que la base rechaza no detiene a los demás', async () => {
    const malos = new Set(['r3', 'r45'])
    const enviar = async (t: PrecioPorGuardar[]): Promise<ErrorGuardado | null> => {
      const malo = t.find(p => malos.has(p.renglon_id))
      return malo ? { code: 'P0001', message: `No se puede activar "${malo.renglon_id}"` } : null
    }
    const r = await guardarPorTandas(lista(90), enviar)
    expect(r.guardados.length).toBe(88)
    expect(r.rechazados.map(x => x.renglon_id)).toEqual(['r3', 'r45'])
    expect(r.corte).toBeNull()
  })

  it('si todos fallan por lo mismo, se detiene con ese motivo sin probar los cientos restantes', async () => {
    let n = 0
    const r = await guardarPorTandas(lista(200), async () => { n++; return { code: 'P0001', message: 'La recepción ya está cerrada' } })
    expect(n).toBe(4)
    expect(r.corte).toBe('La recepción ya está cerrada')
    expect(r.rechazados).toEqual([])
  })

  it('uno solo rechazado dice su motivo', async () => {
    const r = await guardarPorTandas(lista(1), async () => ({ code: 'P0001', message: 'debe ser mayor que cero' }))
    expect(r.rechazados).toEqual([{ renglon_id: 'r1', mensaje: 'debe ser mayor que cero' }])
  })
})

describe('Precios de la recepción: motivo del error', () => {
  it('traduce lo técnico y deja los mensajes de la base', () => {
    expect(motivoGuardado('TypeError: Failed to fetch')).toBe('No hay conexión a internet')
    expect(motivoGuardado('JWT expired')).toContain('La sesión venció')
    expect(motivoGuardado('canceling statement due to statement timeout')).toContain('tardó demasiado')
    expect(motivoGuardado('La recepción ya está cerrada')).toBe('La recepción ya está cerrada')
  })
})

describe('Precios de la recepción: borrador en el navegador', () => {
  const b: BorradorPrecios = {
    editados: { r1: '1200', r9: '50' }, margenes: { r1: '35' }, margen: '45', margenAplicado: 45, reproponer: true, guardadosDespues: ['r2', 'r9'],
  }

  it('vuelve igual, sin los renglones que ya no están', () => {
    expect(leerBorradorPrecios(JSON.stringify(b), ['r1', 'r2'])).toEqual({ ...b, editados: { r1: '1200' }, guardadosDespues: ['r2'] })
  })

  it('un borrador dañado o ausente se ignora', () => {
    expect(leerBorradorPrecios(null, ['r1'])).toBeNull()
    expect(leerBorradorPrecios('{', ['r1'])).toBeNull()
    expect(leerBorradorPrecios('null', ['r1'])).toBeNull()
    expect(leerBorradorPrecios('{"editados":{}}', ['r1'])).toBeNull()
  })

  it('no guarda borrador si no hay nada escrito ni otra propuesta', () => {
    const nada: BorradorPrecios = { editados: {}, margenes: {}, margen: '40', margenAplicado: 40, reproponer: false, guardadosDespues: ['r1'] }
    expect(borradorVacio(nada, 40)).toBe(true)
    expect(borradorVacio({ ...nada, editados: { r1: '' } }, 40)).toBe(false)
    expect(borradorVacio({ ...nada, reproponer: true }, 40)).toBe(false)
  })

  it('cada recepción y cada persona tiene el suyo', () => {
    expect(claveBorradorPrecios('a', 'x')).not.toBe(claveBorradorPrecios('a', 'y'))
    expect(claveBorradorPrecios('a', 'x')).not.toBe(claveBorradorPrecios('b', 'x'))
  })
})
