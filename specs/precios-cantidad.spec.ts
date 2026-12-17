import {
  erroresTramos, ordenarTramos, precioConCantidad, precioMinimoTramo, precioPaquete, precioSugeridoTramo,
  siguienteTramo, tramoAplicable, unitarioDePaquete,
} from '@/lib/precios-cantidad'
import { CABLE, TRAMOS_CABLE } from './datos'

const DOS_TRAMOS = [{ cantidad_minima: 50, precio_unitario: 1600 }, ...TRAMOS_CABLE]
const datosCable = { ...CABLE, ventaPorFraccion: false }

describe('Precios por cantidad (registrar_venta y guardar_precios_cantidad)', () => {
  describe('tramo que aplica', () => {
    it('con 9 metros de cable no aplica ningún tramo: $2.000', () => {
      expect(tramoAplicable(TRAMOS_CABLE, 2000, 9)).toBeNull()
      expect(precioConCantidad(2000, TRAMOS_CABLE, 9).precio).toBe(2000)
    })

    it('desde 10 metros cobra $1.700 el metro', () => {
      expect(precioConCantidad(2000, TRAMOS_CABLE, 10)).toEqual({ precio: 1700, tramo: TRAMOS_CABLE[0] })
      expect(precioConCantidad(2000, TRAMOS_CABLE, 37).precio).toBe(1700)
    })

    it('elige el tramo de mayor cantidad mínima que se alcance', () => {
      expect(precioConCantidad(2000, DOS_TRAMOS, 49).precio).toBe(1700)
      expect(precioConCantidad(2000, DOS_TRAMOS, 50).precio).toBe(1600)
    })

    it('ignora un tramo que no es más barato que el precio normal', () => {
      expect(tramoAplicable([{ cantidad_minima: 5, precio_unitario: 2000 }], 2000, 8)).toBeNull()
    })

    it('sin tramos cobra el precio normal', () => {
      expect(precioConCantidad(2000, null, 100)).toEqual({ precio: 2000, tramo: null })
      expect(precioConCantidad(2000, [], 100).precio).toBe(2000)
    })

    it('sobre un precio de promoción, un tramo más caro que la promoción no se usa', () => {
      expect(precioConCantidad(1650, TRAMOS_CABLE, 20).precio).toBe(1650)
    })
  })

  describe('siguiente tramo que conviene', () => {
    it('con 9 metros sugiere llegar a 10', () => {
      expect(siguienteTramo(TRAMOS_CABLE, 2000, 9)?.cantidad_minima).toBe(10)
    })

    it('con 10 metros sugiere el de 50 y con 60 ya no hay más', () => {
      expect(siguienteTramo(DOS_TRAMOS, 2000, 10)?.cantidad_minima).toBe(50)
      expect(siguienteTramo(DOS_TRAMOS, 2000, 60)).toBeNull()
    })
  })

  describe('paquetes', () => {
    it('el paquete de 10 a $1.700 vale $17.000', () => {
      expect(precioPaquete(TRAMOS_CABLE[0])).toBe(17000)
    })

    it('el unitario de un paquete se redondea al peso', () => {
      expect(unitarioDePaquete(17000, 10)).toBe(1700)
      expect(unitarioDePaquete(1000, 3)).toBe(333)
    })

    it('un paquete de 1 unidad o sin precio no sirve', () => {
      expect(unitarioDePaquete(1000, 1)).toBeNull()
      expect(unitarioDePaquete(0, 10)).toBeNull()
    })

    it('ordena los tramos de menor a mayor cantidad', () => {
      expect(ordenarTramos(DOS_TRAMOS).map(t => t.cantidad_minima)).toEqual([10, 50])
    })
  })

  describe('piso y sugerido', () => {
    it('el piso del cable es su costo con IVA: $1.428', () => {
      expect(precioMinimoTramo(CABLE)).toBeCloseTo(1428, 6)
    })

    it('con el costo que ya trae el IVA, el piso es el mismo', () => {
      expect(precioMinimoTramo({ ...CABLE, costo: 1428, ivaIncluido: true })).toBeCloseTo(1428, 6)
    })

    it('sin costo no hay piso', () => {
      expect(precioMinimoTramo({ ...CABLE, costo: 0 })).toBe(0)
    })

    it('el sugerido con 40 % de margen es $2.380, redondeado al peso', () => {
      expect(precioSugeridoTramo(CABLE, 40)).toBe(2380)
    })
  })

  describe('errores al guardar (las reglas de guardar_precios_cantidad)', () => {
    it('una lista válida no tiene errores', () => {
      expect(erroresTramos(DOS_TRAMOS, datosCable)).toEqual([])
    })

    it('rechaza un tramo igual o más caro que el precio normal', () => {
      expect(erroresTramos([{ cantidad_minima: 10, precio_unitario: 2000 }], datosCable).join(' ')).toContain('menor que el precio normal')
    })

    it('rechaza un tramo bajo el costo con IVA ($1.400 < $1.428)', () => {
      expect(erroresTramos([{ cantidad_minima: 10, precio_unitario: 1400 }], datosCable).join(' ')).toContain('queda bajo el costo')
    })

    it('a mayor cantidad tiene que ser más barato', () => {
      const errores = erroresTramos([{ cantidad_minima: 10, precio_unitario: 1700 }, { cantidad_minima: 20, precio_unitario: 1800 }], datosCable)
      expect(errores.join(' ')).toContain('debe ser más barato que desde 10')
    })

    it('la cantidad es un entero desde 2 y no se repite', () => {
      expect(erroresTramos([{ cantidad_minima: 1, precio_unitario: 1900 }], datosCable).join(' ')).toContain('entero desde 2')
      expect(erroresTramos([{ cantidad_minima: 10, precio_unitario: 1800 }, { cantidad_minima: 10, precio_unitario: 1700 }], datosCable).join(' '))
        .toContain('dos precios desde 10')
    })

    it('máximo 5 tramos y nunca en un producto por fracción', () => {
      const seis = [2, 3, 4, 5, 6, 7].map((c, i) => ({ cantidad_minima: c, precio_unitario: 1990 - i * 10 }))
      expect(erroresTramos(seis, datosCable).join(' ')).toContain('Máximo 5')
      expect(erroresTramos(TRAMOS_CABLE, { ...datosCable, ventaPorFraccion: true }).join(' ')).toContain('por fracción')
    })
  })
})
