import {
  cantidadKit, cobroKits, descuentoKit, erroresKit, kitBajoCosto, kitsCompletos, maximoDescuentoKit, pisoProducto,
  planKit, precioKit, textoDescuento, totalKit, type KitConDescuento, type LineaKit, type LineaVentaKit,
} from '@/lib/kits'
import { precioConCantidad } from '@/lib/precios-cantidad'
import { redondearCentena } from '@/lib/ajustes-venta'
import { PISO, TRAMOS_CABLE } from './datos'

// Kit "Instalación de lámpara" de la prueba SQL: 1 lámpara, 5 metros de cable y 1 caja, con 8 %
const L = 'lampara', C = 'cable', K = 'caja'
type KitVenta = KitConDescuento & { nombre: string; precio_kit: number }
const componentes = [{ producto_id: L, cantidad: 1 }, { producto_id: C, cantidad: 5 }, { producto_id: K, cantidad: 1 }]
const PRECIO_KIT: Record<string, number> = { [L]: 23000, [C]: 1850, [K]: 1400 }
const PRECIO_NORMAL: Record<string, number> = { [L]: 25000, [C]: 2000, [K]: 1500 }
const kitDe = (producto: string): KitVenta =>
  ({ id: 'kit', nombre: 'Instalación de lámpara', descuento_pct: 8, componentes, precio_kit: PRECIO_KIT[producto] })

const lineasKit = (veces: number, quitar: string[] = []): LineaVentaKit<KitVenta>[] =>
  componentes.filter(c => !quitar.includes(c.producto_id)).map(c => ({
    producto_id: c.producto_id, cantidad: c.cantidad * veces, porUnidad: true, descuento_porcentaje: 0, kit: kitDe(c.producto_id),
  }))

/** Precio sin kit como lo arma Nueva venta: el especial (promoción o lista) si es más barato, y el tramo si gana */
function precioSinKit(lineas: LineaVentaKit<KitVenta>[], especial: Record<string, number> = {}) {
  return (i: number, cantidadTotal: number) => {
    const id = lineas[i].producto_id
    const base = Math.min(PRECIO_NORMAL[id], especial[id] ?? Infinity)
    const r = precioConCantidad(base, id === C ? TRAMOS_CABLE : [], cantidadTotal)
    return { precio: r.precio, tramoDesde: r.tramo?.cantidad_minima ?? null }
  }
}

const totalDe = (lineas: LineaVentaKit<KitVenta>[], precios: (number | undefined)[]) =>
  lineas.reduce((t, l, i) => t + l.cantidad * (precios[i] ?? 0), 0)

describe('Kits con descuento (precio_kit, kits_completos y registrar_venta)', () => {
  describe('precio de kit: menos el porcentaje, hacia arriba a $50, nunca bajo el costo', () => {
    it('con 8 %: lámpara $23.000, cable $1.850 y caja $1.400, como en la base', () => {
      expect(precioKit(25000, 8, PISO.lampara)).toBe(23000)
      expect(precioKit(2000, 8, PISO.cable)).toBe(1850)
      expect(precioKit(1500, 8, PISO.caja)).toBe(1400)
    })

    it('con 10 % la caja se queda en su precio: $1.350 quedaría bajo el costo', () => {
      expect(precioKit(1500, 10, PISO.caja)).toBe(1500)
      expect(kitBajoCosto(1500, 10, PISO.caja)).toBeTrue()
      expect(kitBajoCosto(1500, 8, PISO.caja)).toBeFalse()
    })

    it('para la caja el máximo es 8,7 %, el mismo mensaje de guardar_kit', () => {
      expect(maximoDescuentoKit(1500, PISO.caja)).toBe(8.7)
      expect(textoDescuento(8.7)).toBe('8,7')
    })

    it('$70.000 con 6,5 % da $65.450, como la base (en coma flotante salía $65.500)', () => {
      expect(precioKit(70000, 6.5)).toBe(65450)
      expect(kitBajoCosto(70000, 6.5, 65451)).toBeTrue()
    })

    it('sin descuento o sin precio no cambia nada', () => {
      expect(precioKit(25000, 0)).toBe(25000)
      expect(precioKit(0, 8)).toBe(0)
    })

    it('con la lámpara a costo $20.000 (piso $23.800) el precio de kit es el normal', () => {
      expect(precioKit(25000, 8, 23800)).toBe(25000)
    })

    it('el piso es el costo con IVA', () => {
      expect(pisoProducto({ precio_costo_base: 15000, tiene_iva: true, iva_incluido: false, porcentaje_iva: 19 })).toBeCloseTo(PISO.lampara, 6)
      expect(pisoProducto({ precio_costo_base: 17850, tiene_iva: true, iva_incluido: true, porcentaje_iva: 19 })).toBeCloseTo(PISO.lampara, 6)
    })
  })

  describe('kit completo', () => {
    const kits = new Map<string, KitConDescuento>([['kit', { id: 'kit', descuento_pct: 8, componentes }]])
    const linea = (producto_id: string, cantidad: number, cambios: Partial<LineaKit> = {}): LineaKit =>
      ({ kit_id: 'kit', producto_id, cantidad, porUnidad: true, descuento_porcentaje: 0, ...cambios })

    it('un kit y dos kits enteros están completos', () => {
      expect(kitsCompletos([linea(L, 1), linea(C, 5), linea(K, 1)], kits).has('kit')).toBeTrue()
      expect(kitsCompletos([linea(L, 2), linea(C, 10), linea(K, 2)], kits).has('kit')).toBeTrue()
    })

    it('sin la caja no está completo', () => {
      expect(kitsCompletos([linea(L, 1), linea(C, 5)], kits).size).toBe(0)
    })

    it('cantidades que no son de kits enteros no cuentan', () => {
      expect(kitsCompletos([linea(L, 2), linea(C, 5), linea(K, 2)], kits).size).toBe(0)
      expect(kitsCompletos([linea(L, 1), linea(C, 7), linea(K, 1)], kits).size).toBe(0)
    })

    it('con descuento por línea o por fracción no cuenta', () => {
      expect(kitsCompletos([linea(L, 1, { descuento_porcentaje: 5 }), linea(C, 5), linea(K, 1)], kits).size).toBe(0)
      expect(kitsCompletos([linea(L, 1), linea(C, 5, { porUnidad: false }), linea(K, 1)], kits).size).toBe(0)
    })

    it('el mismo producto dos veces en el kit no cuenta', () => {
      expect(kitsCompletos([linea(L, 1), linea(C, 5), linea(C, 5)], kits).size).toBe(0)
    })

    it('un kit sin descuento no se marca', () => {
      const sinDescuento = new Map([['kit', { id: 'kit', descuento_pct: 0, componentes }]])
      expect(kitsCompletos([linea(L, 1), linea(C, 5), linea(K, 1)], sinDescuento).size).toBe(0)
    })
  })

  describe('cobro de una venta con kit (los casos de la prueba SQL)', () => {
    it('1 kit: $23.000 + 5 × $1.850 + $1.400 = $33.650, y la venta redondea a $33.700', () => {
      const lineas = lineasKit(1)
      const { resultado, deshechos } = cobroKits(lineas, precioSinKit(lineas))
      const precios = resultado.map(r => r?.precio)
      expect(precios).toEqual([23000, 1850, 1400])
      expect(resultado.every(r => r?.aplica)).toBeTrue()
      expect(deshechos).toEqual([])
      expect(totalDe(lineas, precios)).toBe(33650)
      expect(redondearCentena(totalDe(lineas, precios))).toBe(33700)
    })

    it('2 kits: el cable lleva 10 metros y su precio por cantidad ($1.700) gana al de kit', () => {
      const lineas = lineasKit(2)
      const cable = cobroKits(lineas, precioSinKit(lineas)).resultado[1]
      expect(cable).toEqual(jasmine.objectContaining({ precio: 1700, aplica: false, tramoDesde: 10 }))
    })

    it('con promoción: la lámpara a $20.000 gana al kit y el cable a kit ($1.850) gana a la promoción ($1.900)', () => {
      const lineas = lineasKit(1)
      const r = cobroKits(lineas, precioSinKit(lineas, { [L]: 20000, [C]: 1900 })).resultado
      expect(r.map(x => x?.precio)).toEqual([20000, 1850, 1400])
      expect(r.map(x => x?.aplica)).toEqual([false, true, true])
    })

    it('cliente con lista de 10 %: cable a lista ($1.800), caja a kit, lámpara a promoción', () => {
      const lineas = lineasKit(1)
      const r = cobroKits(lineas, precioSinKit(lineas, { [L]: 20000, [C]: 1800 })).resultado
      expect(r.map(x => x?.precio)).toEqual([20000, 1800, 1400])
    })

    it('sin la caja el kit se deshace y todo vuelve a su precio de siempre', () => {
      const lineas = lineasKit(1, [K])
      const { resultado, deshechos } = cobroKits(lineas, precioSinKit(lineas))
      expect(resultado.map(x => x?.precio)).toEqual([25000, 2000])
      expect(resultado.every(x => x?.kit === null)).toBeTrue()
      expect(deshechos).toEqual(['Instalación de lámpara'])
    })

    it('kit más 5 metros de cable aparte: 10 metros en total, $1.700 en las dos líneas', () => {
      const lineas = [...lineasKit(1), { producto_id: C, cantidad: 5, porUnidad: true, descuento_porcentaje: 0, kit: null }]
      const r = cobroKits(lineas, precioSinKit(lineas)).resultado
      expect(r[1]?.precio).toBe(1700)
      expect(r[3]?.precio).toBe(1700)
    })

    it('una línea que no es de kit ni se repite no se toca', () => {
      const lineas: LineaVentaKit<KitVenta>[] = [{ producto_id: L, cantidad: 1, porUnidad: true, descuento_porcentaje: 0, kit: null }]
      expect(cobroKits(lineas, precioSinKit(lineas)).resultado).toEqual([null])
    })
  })

  describe('agregar un kit a la venta', () => {
    const comp = (producto_id: string, cantidad: number, almacen: number, bodega = 0, activo = true) =>
      ({ producto_id, nombre: producto_id, cantidad, activo, stock_almacen: almacen, stock_bodega: bodega })

    it('entra completo y suma a lo que ya había en la venta', () => {
      const plan = planKit([comp(L, 1, 10), comp(C, 5, 100)], new Map([[C, 3]]))
      expect(plan.faltantes).toEqual([])
      expect(plan.lineas).toEqual([
        { producto_id: L, cantidad: 1, existente: false },
        { producto_id: C, cantidad: 8, existente: true },
      ])
    })

    it('si no alcanza en el almacén no agrega nada y dice qué falta', () => {
      const plan = planKit([comp(L, 1, 10), comp(C, 5, 3, 10)], new Map())
      expect(plan.lineas).toEqual([])
      expect(plan.faltantes).toEqual(['cable: faltan 2 en almacén (hay 10 en bodega)'])
    })

    it('un producto desactivado impide agregar el kit', () => {
      expect(planKit([comp(L, 1, 10, 0, false)], new Map()).faltantes).toEqual(['lampara está desactivado'])
    })

    it('un kit sin productos no se agrega', () => {
      expect(planKit([], new Map()).faltantes).toEqual(['El kit no tiene productos'])
    })
  })

  describe('formulario del kit (las reglas de guardar_kit)', () => {
    it('lee cantidades enteras de 1 a 999', () => {
      expect(cantidadKit('5')).toBe(5)
      expect(cantidadKit('0')).toBeNull()
      expect(cantidadKit('1000')).toBeNull()
      expect(cantidadKit('2,5')).toBeNull()
    })

    it('el descuento va de 0 a 10 con un decimal y acepta coma', () => {
      expect(descuentoKit('8,5')).toBe(8.5)
      expect(descuentoKit('')).toBe(0)
      expect(descuentoKit('10.5')).toBeNull()
      expect(descuentoKit('5.25')).toBeNull()
      expect(descuentoKit('-1')).toBeNull()
    })

    it('un kit con descuento necesita al menos dos productos', () => {
      const errores = erroresKit({ nombre: 'x', descripcion: '', imagen: '', descuento: '5', productos: [{ nombre: 'Lámpara', cantidad: '2' }] })
      expect(errores).toEqual(['Un kit con descuento necesita al menos dos productos'])
    })

    it('la foto debe ser un enlace https', () => {
      const errores = erroresKit({ nombre: 'x', descripcion: '', imagen: 'http://foto', productos: [{ nombre: 'a', cantidad: '1' }] })
      expect(errores).toEqual(['La foto debe ser un enlace que empiece por https://'])
    })

    it('el total del kit a precio de hoy suma cada producto por su cantidad', () => {
      expect(totalKit([{ cantidad: 1, precio: 25000 }, { cantidad: 5, precio: 2000 }, { cantidad: 1, precio: 1500 }])).toBe(36500)
    })
  })
})
