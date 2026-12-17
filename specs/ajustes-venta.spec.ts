import {
  calcularCambio, calcularMontoDevolucion, medioPorDefecto, redondearCentena, repartirAjusteCredito,
} from '@/lib/ajustes-venta'

describe('Devoluciones, cambios y anulaciones (devolver_productos, cambiar_productos, anular_venta)', () => {
  describe('medio por defecto para devolver o cobrar', () => {
    it('el de la venta si se pagó con uno solo', () => {
      expect(medioPorDefecto('nequi')).toBe('nequi')
      expect(medioPorDefecto('tarjeta')).toBe('tarjeta')
    })

    it('efectivo si fue mixta, a crédito o no se sabe', () => {
      expect(medioPorDefecto('mixto')).toBe('efectivo')
      expect(medioPorDefecto('credito')).toBe('efectivo')
      expect(medioPorDefecto(null)).toBe('efectivo')
    })
  })

  describe('redondeo del total: hacia arriba a la centena (registrar_venta)', () => {
    it('$33.650 se cobra $33.700 y $33.700 se queda igual', () => {
      expect(redondearCentena(33650)).toBe(33700)
      expect(redondearCentena(33700)).toBe(33700)
    })

    it('el ruido de la coma flotante no sube una centena', () => {
      expect(redondearCentena(0.1 * 3 * 1000)).toBe(300)
      expect(redondearCentena(8550 + 1e-9)).toBe(8600)
    })
  })

  describe('monto a devolver: la parte del total pagado, hacia abajo a la centena', () => {
    it('devolver la lámpara de un kit de $33.650 cobrado en $33.700 devuelve $23.000', () => {
      const monto = calcularMontoDevolucion([{ subtotalLinea: 23000, cantidadLinea: 1, cantidadDevuelta: 1 }], 33700, 33650)
      expect(monto).toBe(23000)
    })

    it('devolver todo devuelve lo que se pagó', () => {
      const lineas = [
        { subtotalLinea: 23000, cantidadLinea: 1, cantidadDevuelta: 1 },
        { subtotalLinea: 9250, cantidadLinea: 5, cantidadDevuelta: 5 },
        { subtotalLinea: 1400, cantidadLinea: 1, cantidadDevuelta: 1 },
      ]
      expect(calcularMontoDevolucion(lineas, 33700, 33650)).toBe(33700)
    })

    it('con descuento global devuelve en proporción a lo pagado', () => {
      expect(calcularMontoDevolucion([{ subtotalLinea: 10000, cantidadLinea: 2, cantidadDevuelta: 1 }], 9000, 10000)).toBe(4500)
    })

    it('sin base no devuelve nada', () => {
      expect(calcularMontoDevolucion([{ subtotalLinea: 10000, cantidadLinea: 1, cantidadDevuelta: 1 }], 0, 0)).toBe(0)
    })
  })

  describe('cambio de productos', () => {
    it('cambiar el pegante ($9.000) por una lámpara ($25.000) cobra $16.000', () => {
      const r = calcularCambio({
        totalVenta: 9000, baseVenta: 9000, descuentoGlobalPorcentaje: 0,
        retiros: [{ precioUnitario: 9000, cantidadLinea: 1, descuentoLinea: 0, subtotalLinea: 9000, cantidadRetirada: 1 }],
        agregados: [{ precioVenta: 25000, cantidad: 1 }],
      })
      expect(r).toEqual({ totalNuevo: 25000, diferencia: 16000 })
    })

    it('con 5 % global, agregar un cable de $2.000 a un pegante cobrado en $8.600 lleva el total a $10.500', () => {
      const r = calcularCambio({
        totalVenta: 8600, baseVenta: 9000, descuentoGlobalPorcentaje: 5, retiros: [],
        agregados: [{ precioVenta: 2000, cantidad: 1 }],
      })
      expect(r).toEqual({ totalNuevo: 10500, diferencia: 1900 })
    })

    it('al retirar parte de una línea, lo que queda conserva su descuento', () => {
      const r = calcularCambio({
        totalVenta: 17100, baseVenta: 17100, descuentoGlobalPorcentaje: 0,
        retiros: [{ precioUnitario: 9000, cantidadLinea: 2, descuentoLinea: 900, subtotalLinea: 17100, cantidadRetirada: 1 }],
        agregados: [],
      })
      expect(r).toEqual({ totalNuevo: 8600, diferencia: -8500 })
    })

    it('el total nunca queda negativo', () => {
      const r = calcularCambio({
        totalVenta: 1000, baseVenta: 5000, descuentoGlobalPorcentaje: 0,
        retiros: [{ precioUnitario: 5000, cantidadLinea: 1, descuentoLinea: 0, subtotalLinea: 5000, cantidadRetirada: 1 }],
        agregados: [],
      })
      expect(r.totalNuevo).toBe(0)
    })
  })

  describe('reparto entre la deuda y la caja en una venta a crédito', () => {
    it('una venta de contado mueve todo por caja', () => {
      expect(repartirAjusteCredito(-5000, null)).toEqual({ deuda: 0, caja: -5000 })
    })

    it('una devolución baja primero la deuda y solo el resto sale de caja', () => {
      expect(repartirAjusteCredito(-5000, 3000)).toEqual({ deuda: -3000, caja: -2000 })
      expect(repartirAjusteCredito(-2000, 3000)).toEqual({ deuda: -2000, caja: 0 })
    })

    it('un cambio que sube el total se suma a la deuda si sigue abierta', () => {
      expect(repartirAjusteCredito(2000, 1000)).toEqual({ deuda: 2000, caja: 0 })
    })

    it('si el crédito ya está pagado, se cobra en caja', () => {
      expect(repartirAjusteCredito(2000, 0)).toEqual({ deuda: 0, caja: 2000 })
    })

    it('al devolver todo se cancela la deuda aunque el redondeo deje lo devuelto por debajo', () => {
      expect(repartirAjusteCredito(-9900, 10000, true)).toEqual({ deuda: -10000, caja: 0 })
    })
  })
})
