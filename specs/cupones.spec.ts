import {
  errorCodigo, erroresCupon, estadoCupon, firmaCupon, formatoEmitido, normalizarCodigo, numeroCupon,
  porcentajeLinea, textoCuponWhatsApp, type BorradorCupon,
} from '@/lib/cupones'

const AHORA = new Date('2026-12-17T15:00:00Z')
const borrador = (cambios: Partial<BorradorCupon> = {}): BorradorCupon => ({
  tipo: 'codigo', nombre: 'Feria', codigo: 'FERIA10', disparador: 'compra_mayor', pct: '10', minimo: '', monto: '',
  dias: '', usosMax: '', ...cambios,
})

describe('Cupones (validar_cupon_caja y guardar_cupon)', () => {
  describe('códigos', () => {
    it('se guardan en mayúsculas, sin espacios, guiones ni tildes', () => {
      expect(normalizarCodigo('feria-2026')).toBe('FERIA2026')
      expect(normalizarCodigo(' Pintá 5 ')).toBe('PINTA5')
    })

    it('de 5 a 20 letras o números', () => {
      expect(errorCodigo('AB1')).toContain('de 5 a 20')
      expect(errorCodigo('FERIA10')).toBeNull()
    })

    it('un código con la forma de los automáticos no se deja crear a mano', () => {
      expect(errorCodigo('CA-2345-6789')).toContain('forma de los que se entregan')
    })

    it('los automáticos se muestran como CA-XXXX-XXXX', () => {
      expect(formatoEmitido('ca2345abcd')).toBe('CA-2345-ABCD')
      expect(formatoEmitido('feria10')).toBe('FERIA10')
    })
  })

  describe('porcentaje de la línea en caja', () => {
    it('el pegante a $8.550 con PINTA5 lleva exactamente 5 %', () => {
      expect(porcentajeLinea(9000, 8550)).toBe(5)
    })

    it('la lámpara a $23.750 con un cupón de compra grande lleva 5 %', () => {
      expect(porcentajeLinea(25000, 23750)).toBe(5)
    })

    it('$11.450 con cupón de 4 % ($11.000) lleva 3,930132 %, como validar_cupon_caja, y no $11.100 al redondear', () => {
      const pct = porcentajeLinea(11450, 11000, 4)
      expect(pct).toBe(3.930132)
      expect(11450 - 11450 * pct / 100).toBeLessThanOrEqual(11000)
    })

    it('nunca pasa del porcentaje del cupón ni del 10 %', () => {
      expect(porcentajeLinea(1000, 0, 5)).toBe(5)
      expect(porcentajeLinea(1000, 0, 50)).toBe(10)
    })

    it('si el precio con cupón no baja, no hay descuento', () => {
      expect(porcentajeLinea(1000, 1000)).toBe(0)
      expect(porcentajeLinea(0, 0)).toBe(0)
    })
  })

  describe('estado del cupón', () => {
    const c = { activo: true, desde: '2026-12-01T05:00:00Z', hasta: '2026-12-31T05:00:00Z', usos_max: 2 }

    it('pausado, programado, vencido, agotado y vigente', () => {
      expect(estadoCupon({ ...c, activo: false }, 0, AHORA)).toBe('pausado')
      expect(estadoCupon({ ...c, desde: '2026-12-20T05:00:00Z' }, 0, AHORA)).toBe('programado')
      expect(estadoCupon({ ...c, hasta: '2026-12-17T15:00:00Z' }, 0, AHORA)).toBe('vencido')
      expect(estadoCupon(c, 2, AHORA)).toBe('agotado')
      expect(estadoCupon(c, 1, AHORA)).toBe('vigente')
    })
  })

  describe('al guardar', () => {
    it('un cupón de código bien escrito no tiene errores', () => {
      expect(erroresCupon(borrador(), null, null)).toEqual([])
    })

    it('el descuento va de 1 % a 10 % con un decimal', () => {
      expect(erroresCupon(borrador({ pct: '11' }), null, null)).toEqual(['El descuento va de 1 % a 10 %, con un decimal como máximo'])
      expect(erroresCupon(borrador({ pct: '5,25' }), null, null)).toEqual(['El descuento va de 1 % a 10 %, con un decimal como máximo'])
      expect(erroresCupon(borrador({ pct: '7,5' }), null, null)).toEqual([])
    })

    it('el de compra grande pide desde qué valor y por cuántos días', () => {
      const errores = erroresCupon(borrador({ tipo: 'automatico', monto: '', dias: '0' }), null, null)
      expect(errores).toContain('Escribe desde qué valor de compra se entrega')
      expect(errores).toContain('Escribe por cuántos días sirve cada cupón entregado (1 a 365)')
    })

    it('la fecha final va después de la inicial', () => {
      expect(erroresCupon(borrador(), '2026-12-20T05:00:00Z', '2026-12-20T05:00:00Z'))
        .toEqual(['La fecha final debe ser después de la inicial'])
    })

    it('los usos son un entero desde 1', () => {
      expect(erroresCupon(borrador({ usosMax: '0' }), null, null)).toEqual(['Los usos deben ser un número entero desde 1, o vacío para no limitarlos'])
    })

    it('lee valores con puntos de miles y coma decimal', () => {
      expect(numeroCupon('100.000')).toBe(100000)
      expect(numeroCupon('7,5')).toBe(7.5)
      expect(numeroCupon('')).toBeNull()
      expect(numeroCupon('cien')).toBeNaN()
    })
  })

  it('el mensaje de WhatsApp lleva el código, el mínimo y la fecha en hora de Bogotá', () => {
    const texto = textoCuponWhatsApp('Costa Azul', {
      codigo: 'CA-2345-ABCD', nombre: 'Compra grande', descripcion: null, descuento_pct: 5, minimo_compra: 100000,
      vence: '2027-01-17T04:59:00Z', telefono: '3001234567',
    })
    expect(texto).toContain('cupón de 5 %')
    expect(texto).toContain('CA-2345-ABCD')
    expect(texto).toContain('$100.000')
    expect(texto).toContain('16 de enero de 2027')
  })

  describe('firma de la venta', () => {
    const lineas = [{ producto_id: 'p', cantidad: 2, es_fraccionado: false, precio_unitario: 9000 }]

    it('cambia si cambia la cantidad, el precio o el cliente', () => {
      const firma = firmaCupon(lineas, 'cliente-a')
      expect(firmaCupon([{ ...lineas[0], cantidad: 3 }], 'cliente-a')).not.toBe(firma)
      expect(firmaCupon([{ ...lineas[0], precio_unitario: 8550 }], 'cliente-a')).not.toBe(firma)
      expect(firmaCupon(lineas, 'cliente-b')).not.toBe(firma)
    })

    it('en una línea por fracción no cuenta la cantidad', () => {
      const f = { ...lineas[0], es_fraccionado: true }
      expect(firmaCupon([f], 'a')).toBe(firmaCupon([{ ...f, cantidad: 7 }], 'a'))
    })
  })
})
