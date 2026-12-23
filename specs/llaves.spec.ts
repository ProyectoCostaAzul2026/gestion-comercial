import { coincideLlave, enGarantia, pideMotivo, porRegistrar, resumirLlaves, siguientePaso, type DuplicadoLlave, type PasoLlave } from '@/lib/llaves'

const paso = (tipo: PasoLlave, extra = {}) => ({
  id: tipo, tipo, cantidad: 1, producto_id: null, costo_unitario: 0, hecho_por: 'ana', monto: 0, medio: null, nota: null, created_at: '2026-12-20T15:00:00Z', ...extra,
})
const llave = (extra: Partial<DuplicadoLlave> = {}): DuplicadoLlave => ({
  id: 'd1', numero: 7, venta_id: 'v1', ticket: 41, producto_id: 'm1000', nombre_modelo: 'Llave Virgen - Yale 1000 Ref', imagen_url: null, cantidad: 1,
  cantidad_devuelta: 0, cliente_id: null, cliente_nombre: 'Señora Marína', cliente_telefono: '300 123 4567', hecha_por: 'ana', estado: 'entregada',
  notas: null, precio: 3000, created_at: '2026-12-20T14:00:00Z', pasos: [], ...extra,
})

// Mismo orden que garantia_duplicado_llave (sql/pruebas_web/25_garantia_llaves.sql)
describe('Garantía de duplicados de llaves', () => {
  it('primero se repasa, luego se hace otra y al final se devuelve el dinero', () => {
    expect(siguientePaso(llave())).toBe('repaso')
    expect(siguientePaso(llave({ pasos: [paso('repaso')] }))).toBe('rehecha')
    expect(siguientePaso(llave({ pasos: [paso('repaso'), paso('rehecha')] }))).toBe('devolucion')
    expect(siguientePaso(llave({ cantidad_devuelta: 1, pasos: [paso('devolucion')] }))).toBeNull()
  })

  it('saltarse un paso pide escribir por qué', () => {
    expect(pideMotivo(llave(), 'repaso')).toBeFalse()
    expect(pideMotivo(llave(), 'rehecha')).toBeTrue()
    expect(pideMotivo(llave({ pasos: [paso('repaso')] }), 'rehecha')).toBeFalse()
    expect(pideMotivo(llave({ pasos: [paso('repaso')] }), 'devolucion')).toBeTrue()
    expect(pideMotivo(llave({ pasos: [paso('rehecha')] }), 'devolucion')).toBeFalse()
  })

  it('de 3 llaves con 1 devuelta quedan 2 en garantía', () => {
    expect(enGarantia(llave({ cantidad: 3, cantidad_devuelta: 1 }))).toBe(2)
  })

  it('cuenta los modelos gastados con su costo y el dinero devuelto', () => {
    const r = resumirLlaves([
      llave({ cantidad: 2 }),
      llave({ hecha_por: 'beto', cantidad_devuelta: 1, pasos: [paso('repaso'), paso('rehecha', { cantidad: 2, costo_unitario: 900 }), paso('devolucion', { monto: 3000 })] }),
    ])
    expect([r.hechas, r.repasos, r.gastadas, r.costoGastado, r.devuelto]).toEqual([3, 1, 2, 1800, 3000])
    expect(r.personas).toEqual([
      { id: 'ana', hechas: 2, conGarantia: 0, rehechas: 0, devueltas: 0 },
      { id: 'beto', hechas: 1, conGarantia: 1, rehechas: 2, devueltas: 1 },
    ])
  })

  it('busca por cliente sin tildes, celular, modelo y ticket', () => {
    for (const q of ['marina', '3001234567', 'yale 1000', '#41', 'ticket #41', '']) expect(coincideLlave(llave(), q)).withContext(q).toBeTrue()
    expect(coincideLlave(llave(), 'pedro')).toBeFalse()
  })

  it('pide registrar solo las llaves vendidas que faltan', () => {
    const v = (venta_id: string, cantidad: number) => ({ venta_id, ticket: 1, fecha: '2026-12-20', cliente: null, producto_id: 'm1000', nombre: 'Llave', imagen_url: null, cantidad })
    const r = porRegistrar([v('v1', 2), v('v1', 1), v('v2', 1)], [{ venta_id: 'v1', producto_id: 'm1000', cantidad: 1 }, { venta_id: 'v2', producto_id: 'm1000', cantidad: 1 }])
    expect(r.map(x => [x.venta_id, x.faltan])).toEqual([['v1', 2]])
  })
})
