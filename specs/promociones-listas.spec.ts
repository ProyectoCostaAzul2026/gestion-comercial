import {
  aHoraLocal, deHoraLocal, errorPrecioPromocion, estadoPromocion, leerPromocion, precioBase, precioConPorcentaje,
  precioEnPromocion, promocionTerminada, textoHasta,
} from '@/lib/promociones-precio'
import {
  avisoPorcentajeLista, baseConEspecial, errorPrecioLista, leerEspecial, precioListaConPorcentaje,
} from '@/lib/listas-precios'
import { CABLE, CAJA, LAMPARA } from './datos'

const AHORA = Date.parse('2026-12-17T15:00:00Z')
const NAVIDAD = { id: 'p1', nombre: 'Navidad', precio: 20000, hasta: '2026-12-25T04:59:00Z' }

describe('Promociones con fecha (precio_promocion y guardar_promocion)', () => {
  describe('precio con porcentaje: hacia abajo, a $50', () => {
    it('el cable con 5 % queda en $1.900, como en la prueba de la base', () => {
      expect(precioConPorcentaje(2000, 5)).toBe(1900)
    })

    it('baja al múltiplo de $50 de abajo', () => {
      expect(precioConPorcentaje(1999, 5)).toBe(1850)
      expect(precioConPorcentaje(25000, 8)).toBe(23000)
    })
  })

  describe('precio de un producto en la promoción', () => {
    it('el precio fijo manda sobre el porcentaje', () => {
      expect(precioEnPromocion(25000, 20000, 5)).toBe(20000)
    })

    it('sin precio fijo usa el porcentaje', () => {
      expect(precioEnPromocion(25000, null, 5)).toBe(23750)
      expect(precioEnPromocion(25000, 0, 5)).toBe(23750)
    })

    it('si no queda más barato no hay promoción', () => {
      expect(precioEnPromocion(25000, 25000, null)).toBeNull()
      expect(precioEnPromocion(25000, null, 0)).toBeNull()
    })
  })

  describe('vigencia', () => {
    it('vale hasta "hasta", sin incluirlo', () => {
      const fin = Date.parse(NAVIDAD.hasta)
      expect(promocionTerminada(NAVIDAD, fin - 1)).toBeFalse()
      expect(promocionTerminada(NAVIDAD, fin)).toBeTrue()
    })

    it('una fecha que no se lee cuenta como terminada', () => {
      expect(promocionTerminada({ ...NAVIDAD, hasta: 'mañana' }, AHORA)).toBeTrue()
    })

    it('sin promoción no hay nada que terminar', () => {
      expect(promocionTerminada(null, AHORA)).toBeFalse()
    })

    it('estado para el administrador: pausada, programada, activa y terminada', () => {
      const p = { activa: true, desde: '2026-12-17T05:00:00Z', hasta: '2026-12-25T05:00:00Z' }
      expect(estadoPromocion({ ...p, activa: false }, new Date(AHORA))).toBe('pausada')
      expect(estadoPromocion(p, new Date('2026-12-17T04:59:59Z'))).toBe('programada')
      expect(estadoPromocion(p, new Date(AHORA))).toBe('activa')
      expect(estadoPromocion(p, new Date('2026-12-25T05:00:00Z'))).toBe('terminada')
    })

    it('el fin se muestra en hora de Bogotá aunque el navegador esté en otra zona', () => {
      const texto = textoHasta(NAVIDAD.hasta)
      expect(texto.startsWith('hasta 24')).toBeTrue()
      expect(texto).toContain('dic')
      expect(texto).toContain('11:59')
    })
  })

  describe('precio base', () => {
    it('cobra la promoción si es más barata que el normal', () => {
      expect(precioBase(25000, NAVIDAD)).toBe(20000)
    })

    it('si la promoción no es más barata, cobra el normal', () => {
      expect(precioBase(18000, NAVIDAD)).toBe(18000)
      expect(precioBase(25000, null)).toBe(25000)
    })

    it('lee la promoción de buscar_productos y descarta lo mal formado', () => {
      expect(leerPromocion({ ...NAVIDAD, precio: '20000' })?.precio).toBe(20000)
      expect(leerPromocion({ ...NAVIDAD, precio: 0 })).toBeNull()
      expect(leerPromocion('Navidad')).toBeNull()
    })
  })

  describe('al guardar (nunca bajo el costo con IVA)', () => {
    it('la lámpara a $20.000 está bien (piso $17.850)', () => {
      expect(errorPrecioPromocion(LAMPARA, 20000, null)).toBeNull()
    })

    it('el cable a $1.400 queda bajo el costo ($1.428)', () => {
      expect(errorPrecioPromocion(CABLE, 1400, null)).toBe('Queda bajo el costo')
    })

    it('la caja con 10 % ($1.350) queda bajo el costo', () => {
      expect(errorPrecioPromocion(CAJA, null, 10)).toBe('Queda bajo el costo')
    })

    it('pide un precio más barato que el normal, y algún precio', () => {
      expect(errorPrecioPromocion(CABLE, 2000, null)).toBe('Debe quedar más barato que el precio normal')
      expect(errorPrecioPromocion(CABLE, null, null)).toContain('Escribe el precio')
    })
  })

  describe('fecha y hora del formulario en hora de Bogotá (UTC-5)', () => {
    it('convierte de ISO a la hora local y de vuelta', () => {
      expect(aHoraLocal('2026-12-24T17:00:00Z')).toBe('2026-12-24T12:00')
      expect(deHoraLocal('2026-12-24T12:00')).toBe('2026-12-24T17:00:00.000Z')
    })

    it('la medianoche de Bogotá es las 5 de la mañana en UTC', () => {
      expect(deHoraLocal('2026-12-25T00:00')).toBe('2026-12-25T05:00:00.000Z')
    })

    it('un texto que no es fecha no se convierte', () => {
      expect(deHoraLocal('24/12/2026')).toBeNull()
      expect(aHoraLocal('no es fecha')).toBe('')
    })
  })
})

describe('Listas de precios (precio_lista y precio_especial)', () => {
  it('el cable con 10 % de lista queda en $1.800', () => {
    expect(precioListaConPorcentaje(2000, 10)).toBe(1800)
  })

  it('la caja con 10 % de lista quedaría bajo el costo: se cobra el normal', () => {
    expect(precioListaConPorcentaje(1500, 10)).toBe(1350)
    expect(errorPrecioLista(CAJA, 1350)).toBe('Queda bajo el costo')
    expect(avisoPorcentajeLista(CAJA, 10)).toBe('Con el porcentaje queda bajo el costo: se cobra el normal')
  })

  it('el cable con 10 % sí aplica', () => {
    expect(avisoPorcentajeLista(CABLE, 10)).toBeNull()
    expect(errorPrecioLista(CABLE, 1800)).toBeNull()
  })

  it('un porcentaje que no baja de precio avisa que se cobra el normal', () => {
    expect(avisoPorcentajeLista({ ...CABLE, precioVenta: 50, costo: 0 }, 1)).toContain('no baja de precio')
  })

  describe('base con el precio especial que trae la base', () => {
    const lista = { id: 'l1', nombre: 'Contratistas', precio: 1800 }

    it('la promoción vigente más barata se cobra', () => {
      const r = baseConEspecial(25000, { tipo: 'promocion', promocion: NAVIDAD }, AHORA)
      expect(r.precio).toBe(20000)
      expect(r.promocion?.nombre).toBe('Navidad')
      expect(r.lista).toBeNull()
    })

    it('la promoción que ya terminó no cuenta', () => {
      const r = baseConEspecial(25000, { tipo: 'promocion', promocion: NAVIDAD }, Date.parse(NAVIDAD.hasta))
      expect(r).toEqual({ precio: 25000, promocion: null, lista: null })
    })

    it('el precio de lista se cobra si es más barato', () => {
      expect(baseConEspecial(2000, { tipo: 'lista', lista }, AHORA)).toEqual({ precio: 1800, promocion: null, lista })
    })

    it('un cliente sin lista paga exactamente lo mismo que antes', () => {
      expect(baseConEspecial(2000, null, AHORA)).toEqual({ precio: 2000, promocion: null, lista: null })
    })

    it('lee el jsonb de precios_especiales y descarta lo mal formado', () => {
      expect(leerEspecial({ tipo: 'lista', id: 'l1', nombre: 'Contratistas', precio: '1800' })).toEqual({ tipo: 'lista', lista })
      expect(leerEspecial({ tipo: 'cupon', id: 'x', nombre: 'x', precio: 1 })).toBeNull()
      expect(leerEspecial({ tipo: 'promocion', id: 'p', nombre: 'x', precio: 100 })).toBeNull()
    })
  })
})
