import {
  cadaUna, datosFraccion, enPlural, erroresTramos, ordenarTramos, precioConCantidad, precioMinimoTramo, precioPaquete,
  precioSugeridoTramo, preciosFraccion, siguienteTramo, tramoAplicable, unitarioDePaquete,
} from '@/lib/precios-cantidad'
import { CABLE, TRAMOS_CABLE } from './datos'

const DOS_TRAMOS = [{ cantidad_minima: 50, precio_unitario: 1600 }, ...TRAMOS_CABLE]
const datosCable = { ...CABLE }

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

    it('máximo 5 tramos', () => {
      const seis = [2, 3, 4, 5, 6, 7].map((c, i) => ({ cantidad_minima: c, precio_unitario: 1990 - i * 10 }))
      expect(erroresTramos(seis, datosCable).join(' ')).toContain('Máximo 5')
    })
  })

  // El mismo rollo de sql/pruebas_web/23_precios_por_fraccion.sql: 100 metros, $100.000, $1.400 el metro, costo $60.000
  describe('venta por fracción', () => {
    const TRAMOS = [{ cantidad_minima: 20, precio_unitario: 1300 }, { cantidad_minima: 50, precio_unitario: 1200 }]
    const metros = (cantidad: number, producto_id = 'alambre') => ({ producto_id, cantidad, precioBase: 1400, tramos: TRAMOS })
    const datos = datosFraccion({ precioVenta: 100000, costo: 60000, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 1400, 100, 'metro')

    it('medio metro vale $700 y 50 metros $60.000, no $70.000', () => {
      expect(preciosFraccion([metros(0.5)])[0].precio * 0.5).toBe(700)
      expect(preciosFraccion([metros(50)])).toEqual([{ precio: 1200, tramoDesde: 50 }])
      expect(preciosFraccion([metros(50)])[0].precio * 50).toBe(60000)
    })

    it('dos cortes del mismo producto suman para el precio; los de otro producto no', () => {
      expect(preciosFraccion([metros(12), metros(8.5)]).map(p => p.precio)).toEqual([1300, 1300])
      expect(preciosFraccion([metros(12), metros(8.5, 'otro')]).map(p => p.precio)).toEqual([1400, 1400])
    })

    it('0,1 + 0,2 + 19,7 alcanza los 20 metros aunque la coma flotante diga otra cosa', () => {
      expect(preciosFraccion([metros(0.1), metros(0.2), metros(19.7)]).map(p => p.tramoDesde)).toEqual([20, 20, 20])
    })

    it('el piso es el costo del metro: $60.000 / 100 con IVA = $714', () => {
      expect(precioMinimoTramo(datos)).toBeCloseTo(714, 6)
      expect(erroresTramos([{ cantidad_minima: 50, precio_unitario: 713 }], datos).join(' ')).toContain('bajo el costo')
      expect(erroresTramos([{ cantidad_minima: 50, precio_unitario: 714 }], datos)).toEqual([])
      expect(erroresTramos([{ cantidad_minima: 50, precio_unitario: 1400 }], datos).join(' ')).toContain('el metro debe ser menor')
    })

    it('se puede poner desde 1 metro, con cantidades enteras', () => {
      expect(erroresTramos([{ cantidad_minima: 1, precio_unitario: 1300 }], datos)).toEqual([])
      expect(erroresTramos([{ cantidad_minima: 2.5, precio_unitario: 1300 }], datos).join(' ')).toContain('entero desde 1')
      expect(unitarioDePaquete(1300, 1, 1)).toBe(1300)
      expect(unitarioDePaquete(1300, 1)).toBeNull()
    })

    it('los textos dicen la medida', () => {
      expect([enPlural('metro'), enPlural('kg'), enPlural('Galón'), enPlural('fracción'), enPlural('metro', 1), enPlural(null)])
        .toEqual(['metros', 'kg', 'galones', 'fracciones', 'metro', 'unidades'])
      expect([cadaUna('metro'), cadaUna(null)]).toEqual(['el metro', 'c/u'])
    })
  })
})
