import { calcularIvaUnitario, calcularMargenCalculado, calcularPrecioVentaSugerido } from '@/lib/precio-utils'
import {
  alertasEscala, estimarCostos, leerMedida, margenResultante, ordenarPorMedida, pasoRedondeo, precioSugerido,
  redondearPrecio,
} from '@/lib/escala-precios'
import {
  cantidadNeta, cantidadVendida, costoLineaVenta, costoPorUnidadVendida, subtotalNeto, totalNetoVenta,
} from '@/lib/costo-venta'
import { CABLE, LAMPARA } from './datos'

describe('IVA y margen (precio-utils)', () => {
  it('precio sugerido = costo × (1 + IVA) / (1 − margen): la lámpara con 40 % vale $29.750', () => {
    expect(calcularPrecioVentaSugerido(15000, 40, true, false, 19)).toBe(29750)
  })

  it('si el costo ya trae el IVA, no se suma dos veces', () => {
    expect(calcularPrecioVentaSugerido(17850, 40, true, true, 19)).toBe(29750)
  })

  it('el margen de vender la lámpara en $29.750 es 40 %', () => {
    expect(calcularMargenCalculado(15000, 29750, true, false, 19)).toBe(40)
  })

  it('el IVA de una venta es el contenido en el precio, nunca se suma: $11.900 al 19 % trae $1.900', () => {
    expect(calcularIvaUnitario(11900, 19)).toBeCloseTo(1900, 6)
    expect(calcularIvaUnitario(10500, 5)).toBeCloseTo(500, 6)
    expect(calcularIvaUnitario(10000, 0)).toBe(0)
  })
})

describe('Escala de precios por medida', () => {
  describe('redondeo hacia arriba: $50 bajo $1.000 y $100 desde $1.000', () => {
    it('elige el paso según el precio', () => {
      expect(pasoRedondeo(999)).toBe(50)
      expect(pasoRedondeo(1000)).toBe(100)
      expect(pasoRedondeo(999, '100')).toBe(100)
    })

    it('redondea hacia arriba para no quedar bajo el margen', () => {
      expect(redondearPrecio(2380)).toBe(2400)
      expect(redondearPrecio(950)).toBe(950)
      expect(redondearPrecio(950.01)).toBe(1000)
      expect(redondearPrecio(950, '100')).toBe(1000)
      expect(redondearPrecio(0)).toBe(0)
    })
  })

  it('el cable con 40 % de margen se sugiere en $2.400', () => {
    expect(precioSugerido({ costo: CABLE.costo, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 40)).toBe(2400)
  })

  it('sin costo o con un margen imposible no hay sugerido', () => {
    expect(precioSugerido({ costo: 0, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 40)).toBe(0)
    expect(precioSugerido({ costo: 1000, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 100)).toBe(0)
  })

  it('el margen que deja un precio', () => {
    expect(margenResultante({ costo: LAMPARA.costo, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 29750)).toBe(40)
    expect(margenResultante({ costo: 0, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }, 29750)).toBeNull()
  })

  describe('medidas', () => {
    it('lee fracciones, medidas compuestas y referencias', () => {
      expect(leerMedida('1-1/4 Pulgada')).toEqual({ texto: '1-1/4 Pulgada', unidad: 'Pulgada', valores: [1.25], prefijo: '' })
      expect(leerMedida('6x1-1/2 Pulgada').valores).toEqual([6, 1.5])
      expect(leerMedida('6x1-1/2 Pulgada').prefijo).toBe('6')
      expect(leerMedida('M8 mm').valores).toEqual([8])
      expect(leerMedida('RG6 Ref').valores).toBeNull()
    })

    it('ordena por tamaño y respeta el orden manual', () => {
      const items = ['1 Pulgada', '1-1/4 Pulgada', '3/4 Pulgada', '1/2 Pulgada'].map(u => ({ unidad_medida: u }))
      expect(ordenarPorMedida(items).map(i => i.unidad_medida)).toEqual(['1/2 Pulgada', '3/4 Pulgada', '1 Pulgada', '1-1/4 Pulgada'])
      const manual = [{ unidad_medida: '1 Pulgada', orden_medida: 1 }, { unidad_medida: '1/2 Pulgada', orden_medida: 2 }, { unidad_medida: '3/4 Pulgada' }]
      expect(ordenarPorMedida(manual).map(i => i.unidad_medida)).toEqual(['1 Pulgada', '1/2 Pulgada', '3/4 Pulgada'])
    })

    it('estima el costo de una medida nueva entre sus vecinas', () => {
      const filas = ['1/2 Pulgada', '3/4 Pulgada', '1 Pulgada'].map((u, i) => ({ costo: [1000, 0, 2000][i], medida: leerMedida(u) }))
      expect(estimarCostos(filas)).toEqual([
        { costo: 1000, estimado: false },
        { costo: 1500, estimado: true },
        { costo: 2000, estimado: false },
      ])
    })

    it('sin ningún costo en el grupo no estima nada', () => {
      expect(estimarCostos([{ costo: 0, medida: leerMedida('1 Pulgada') }])).toEqual([{ costo: 0, estimado: false }])
    })
  })

  it('alertas: bajo el costo, más barata, igual y más del doble que la medida anterior', () => {
    const datos = { costo: 1000, tieneIva: false, ivaIncluido: false, porcentajeIva: 0 }
    const filas = [900, 1500, 1200, 1200, 5000].map(precio => ({ serie: 'Pulgada', precio, datos }))
    expect(alertasEscala(filas)).toEqual([['perdida'], [], ['baja'], ['igual'], ['salto']])
  })
})

describe('Costo de lo vendido (Reportes y Contabilidad)', () => {
  const rollo = { cantidad_total_unidad: 100, tiene_iva: false, iva_incluido: false, porcentaje_iva: 0 }

  it('en una línea por fracción cuenta los metros, no los rollos', () => {
    expect(cantidadVendida({ cantidad: 1, es_fraccionado: true, cantidad_fraccion: 15 })).toBe(15)
    expect(cantidadVendida({ cantidad: 3 })).toBe(3)
  })

  it('el costo de un metro es el del rollo entre lo que trae', () => {
    expect(costoPorUnidadVendida({ cantidad: 1, es_fraccionado: true, cantidad_fraccion: 15, costo_unitario: 100000, productos: rollo })).toBe(1000)
  })

  it('el IVA pagado al proveedor es parte del costo (el negocio no es responsable de IVA)', () => {
    expect(costoPorUnidadVendida({ cantidad: 1, costo_unitario: 10000, productos: { tiene_iva: true, iva_incluido: false, porcentaje_iva: 19 } })).toBeCloseTo(11900, 6)
    expect(costoPorUnidadVendida({ cantidad: 1, costo_unitario: 11900, productos: { tiene_iva: true, iva_incluido: true, porcentaje_iva: 19 } })).toBe(11900)
  })

  it('sin saber cuánto trae el rollo, el costo por metro es 0', () => {
    expect(costoPorUnidadVendida({ cantidad: 1, es_fraccionado: true, cantidad_fraccion: 5, costo_unitario: 100000, productos: null })).toBe(0)
  })

  it('las devoluciones se descuentan de la cantidad, el subtotal y el costo', () => {
    const linea = { cantidad: 4, costo_unitario: 1000, subtotal_linea: 8000, devolucion_items: [{ cantidad: 1 }] }
    expect(cantidadNeta(linea)).toBe(3)
    expect(subtotalNeto(linea)).toBe(6000)
    expect(costoLineaVenta(linea)).toBe(3000)
  })

  it('el total neto resta lo devuelto, que devolver_productos anota aparte', () => {
    expect(totalNetoVenta({ total: '33700', monto_devolucion: '23000' })).toBe(10700)
    expect(totalNetoVenta({ total: 9000, monto_devolucion: null })).toBe(9000)
  })
})
