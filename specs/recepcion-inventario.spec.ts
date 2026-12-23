import {
  coincideRenglon, convertirEmpaque, costoParaProducto, cuadraConTotal, diferenciaRenglon, hayDiferencias, motivoNoContable,
  pendientesParaCerrar, precioPropuesto, preciosDelRenglon, redondearCentavos, sumaRenglones, textoReparto,
  unidadesBuenas, validarConteo,
} from '@/lib/recepcion'
import { cantidadDePeso, formatearPeso, pesoDeCantidad, pesoUnitarioDeMuestra, rangoDePeso } from '@/lib/peso'
import { cargaConteo, leerCantidad, lineasContadas, type ProductoConteo } from '@/lib/conteo'
import { cantidadSugerida } from '@/lib/pedido'
import { faltantesPorCompletar } from '@/lib/por-completar'

const IVA19 = { tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }

describe('Recepción de mercancía (contar_renglon_recepcion, aprobar_precios_recepcion, cerrar_recepcion)', () => {
  it('las unidades buenas son las contadas menos las averiadas', () => {
    expect(unidadesBuenas({ cantidad_contada: 12, cantidad_averiada: 2 })).toBe(10)
    expect(unidadesBuenas({ cantidad_contada: null, cantidad_averiada: 0 })).toBe(0)
  })

  it('el buscador del conteo encuentra por palabras, medida exacta, código y referencia', () => {
    const renglon = (nombre: string, unidad_medida: string, referencia: string | null = null, marca = 'Pavco') =>
      ({ descripcion: `${nombre} factura`, referencia, producto: { nombre, codigo: 'COD-0012', marca, unidad_medida } })
    const codo = renglon('Codo - PVC Presion', '1/2 Pulgada', 'TOM2420')
    expect(coincideRenglon(codo, '')).toBe(true)
    expect(coincideRenglon(codo, 'presión codo')).toBe(true)
    expect(coincideRenglon(codo, 'codo 1/2')).toBe(true)
    expect(coincideRenglon(codo, 'pavco 1/')).toBe(true)
    expect(coincideRenglon(codo, 'codo 3/4')).toBe(false)
    expect(coincideRenglon(codo, 'tee 1/2')).toBe(false)
    expect(coincideRenglon(renglon('Codo - PVC Presion', '1-1/2 Pulgada'), 'codo 1/2')).toBe(false)
    expect(coincideRenglon(renglon('Cable - THHN Rojo', '12 Calibre'), 'cable 2')).toBe(false)
    expect(coincideRenglon(renglon('Tornillo - Drywall', '6x2 Pulgada'), 'tornillo 6x')).toBe(true)
    expect(coincideRenglon(codo, '2420')).toBe(true)
    expect(coincideRenglon(codo, 'tom24')).toBe(true)
    expect(coincideRenglon(codo, '20')).toBe(false)
    expect(coincideRenglon(codo, 'cod-0012')).toBe(true)
    expect(coincideRenglon({ descripcion: 'Sensor de techo', referencia: null, producto: null }, 'sensor')).toBe(true)
  })

  it('no se cuenta sin producto ni sin precio aprobado', () => {
    expect(motivoNoContable({ producto_id: null, precio_aprobado: 1000 })).toContain('Falta el producto')
    expect(motivoNoContable({ producto_id: 'p', precio_aprobado: null })).toContain('apruebe el precio')
    expect(motivoNoContable({ producto_id: 'p', precio_aprobado: 1000 })).toBeNull()
  })

  describe('conteo y reparto entre almacén y bodega', () => {
    it('reparte las buenas: lo que no va al almacén entra a la bodega', () => {
      expect(validarConteo(15, 0, 10)).toEqual({ ok: true, reparto: { almacen: 10, bodega: 5 } })
      expect(textoReparto({ almacen: 10, bodega: 5 })).toBe('10 al almacén y 5 a la bodega')
      expect(textoReparto({ almacen: 0, bodega: 0 })).toBe('nada entra al inventario')
    })

    it('rechaza averiadas de más y más almacén que unidades buenas', () => {
      expect(validarConteo(5, 6, 0)).toEqual({ ok: false, error: 'Las averiadas no pueden ser más que las contadas' })
      expect(validarConteo(10, 2, 9)).toEqual({ ok: false, error: 'Lo que va al almacén no puede ser más que las unidades buenas (8)' })
      expect(validarConteo(-1, 0, 0).ok).toBeFalse()
    })

    it('diferencias con la factura', () => {
      expect(diferenciaRenglon({ cantidad_facturada: 10, cantidad_contada: 8, cantidad_averiada: 1 }))
        .toEqual({ faltan: 2, sobran: 0, averiadas: 1, cuadra: false })
      expect(diferenciaRenglon({ cantidad_facturada: 10, cantidad_contada: 10, cantidad_averiada: 0 })?.cuadra).toBeTrue()
      expect(diferenciaRenglon({ cantidad_facturada: 10, cantidad_contada: null, cantidad_averiada: 0 })).toBeNull()
      expect(hayDiferencias([{ cantidad_facturada: 10, cantidad_contada: 11, cantidad_averiada: 0 }])).toBeTrue()
    })
  })

  describe('costos y precios', () => {
    it('redondea a centavos como round(numeric, 2) de Postgres: la mitad sube', () => {
      expect(redondearCentavos(1.005)).toBe(1.01)
      expect(redondearCentavos(-1.005)).toBe(-1.01)
      expect(redondearCentavos(2.344)).toBe(2.34)
    })

    it('factura con IVA y producto que guarda el costo sin IVA: se le quita', () => {
      expect(costoParaProducto(11900, true, IVA19)).toBe(10000)
    })

    it('factura sin IVA y producto que guarda el costo con IVA: se le suma', () => {
      expect(costoParaProducto(10000, false, { ...IVA19, ivaIncluido: true })).toBe(11900)
    })

    it('producto sin IVA: el costo no cambia', () => {
      expect(costoParaProducto(10000, true, { tieneIva: false, ivaIncluido: false, porcentajeIva: 0 })).toBe(10000)
    })

    it('propone el mayor entre el precio actual y el sugerido, salvo en un producto nuevo', () => {
      expect(precioPropuesto(30000, 29750, true)).toBe(30000)
      expect(precioPropuesto(25000, 29800, true)).toBe(29800)
      expect(precioPropuesto(99999, 29800, false)).toBe(29800)
    })

    it('el renglón de la lámpara con factura sin IVA: costo $15.000, sugerido $29.800 con 40 %', () => {
      expect(preciosDelRenglon(15000, false, IVA19, 40, 29800)).toEqual({ costoNuevo: 15000, sugerido: 29800, margen: jasmine.any(Number) })
    })

    it('2 cajas de 100 a $5.000 la caja son 200 unidades a $50', () => {
      expect(convertirEmpaque(2, 100, 5000)).toEqual({ cantidad: 200, costoUnitario: 50 })
      expect(convertirEmpaque(0, 100, 5000)).toBeNull()
      expect(convertirEmpaque(1, 3, 1000)).toEqual({ cantidad: 3, costoUnitario: 333.33 })
    })
  })

  describe('cierre', () => {
    it('pide producto, precio y conteo en ese orden', () => {
      expect(pendientesParaCerrar([
        { producto_id: null, precio_aprobado: null, cantidad_facturada: 1, cantidad_contada: null, cantidad_averiada: 0 },
        { producto_id: 'p', precio_aprobado: null, cantidad_facturada: 1, cantidad_contada: null, cantidad_averiada: 0 },
      ])).toEqual([
        'Hay renglones sin producto (1): créalos o asócialos antes de cerrar',
        'Aprueba los precios antes de cerrar',
        'Hay renglones sin contar (2)',
      ])
      expect(pendientesParaCerrar([])).toEqual(['La recepción no tiene renglones'])
    })

    it('suma la factura con el IVA estimado y la compara con el total (1 %)', () => {
      const suma = sumaRenglones([{ cantidad_facturada: 2, costo_unitario: 10000, porcentajeIva: 19 }, { cantidad_facturada: 1, costo_unitario: 5000, porcentajeIva: null }], false)
      expect(suma).toEqual({ valor: 25000, conIva: 29750 })
      expect(cuadraConTotal(29750, 30000)).toBeTrue()
      expect(cuadraConTotal(29600, 30000)).toBeFalse()
      expect(cuadraConTotal(100, 0)).toBeFalse()
    })
  })
})

describe('Peso por unidad', () => {
  it('el peso de una unidad sale de pesar una muestra', () => {
    expect(pesoUnitarioDeMuestra(235, 100)).toBe(2.35)
    expect(pesoUnitarioDeMuestra(0, 100)).toBeNull()
  })

  it('cuánto pesan 50 tornillos de 2,35 g y entre qué pesos la báscula marca 10', () => {
    expect(pesoDeCantidad(50, 2.35)).toBe(117.5)
    expect(rangoDePeso(10, 2.35)).toEqual([22.33, 24.68])
  })

  it('unidades en 1.200 g con un recipiente de 25 g', () => {
    expect(cantidadDePeso(1200, 2.35, 25)).toBe(500)
    expect(cantidadDePeso(20, 2.35, 25)).toBe(0)
  })

  it('escribe el peso con separadores de Colombia', () => {
    expect(formatearPeso(250)).toBe('250 g')
    expect(formatearPeso(2.35)).toBe('2,35 g')
    expect(formatearPeso(1250)).toBe('1.250 g (1,25 kg)')
  })
})

describe('Conteo de inventario (registrar_conteo_inventario)', () => {
  const producto = (id: string, almacen: number, bodega: number): ProductoConteo => ({
    id, codigo: null, nombre: id, marca: null, unidad_medida: null, ubicacion: null, categoria_id: null, familia_id: null,
    caracteristica: null, stock_almacen: almacen, stock_bodega: bodega, peso_unitario_g: null, vender_por_fraccion: false,
  })
  const productos = [producto('a', 10, 5), producto('b', 3, 0), producto('c', 7, 7)]

  it('lee solo enteros no negativos', () => {
    expect(leerCantidad(' 12 ')).toBe(12)
    expect(leerCantidad('')).toBeNull()
    expect(leerCantidad('1,5')).toBeNull()
    expect(leerCantidad('-2')).toBeNull()
  })

  it('calcula la diferencia de lo contado frente al sistema; lo vacío no cambia', () => {
    const lineas = lineasContadas(productos, { a: { almacen: '8', bodega: '' }, b: { almacen: '', bodega: '' }, c: { almacen: '7', bodega: '9', porPeso: true } })
    expect(lineas.map(l => [l.producto.id, l.almacen, l.bodega, l.diferencia, l.porPeso])).toEqual([
      ['a', 8, null, -2, false],
      ['c', 7, 9, 2, true],
    ])
  })

  it('envía solo lo que cambió, con el stock que mostraba la pantalla', () => {
    const lineas = lineasContadas(productos, { a: { almacen: '10', bodega: '5' }, c: { almacen: '7', bodega: '9' } })
    expect(cargaConteo(lineas)).toEqual([
      { producto_id: 'c', stock_almacen: 7, stock_bodega: 9, esperado_almacen: 7, esperado_bodega: 7, por_peso: false },
    ])
  })
})

describe('Pedido sugerido y productos por completar', () => {
  it('pide lo que se vendería en los días del pedido menos lo que hay', () => {
    expect(cantidadSugerida({ rotacionDiaria: 2.1, dias: 15, stock: 10, stockMinimo: 0 })).toBe(22)
  })

  it('sin ventas repone hasta el doble del stock mínimo', () => {
    expect(cantidadSugerida({ rotacionDiaria: 0, dias: 30, stock: 1, stockMinimo: 5 })).toBe(9)
    expect(cantidadSugerida({ rotacionDiaria: 0, dias: 30, stock: 20, stockMinimo: 5 })).toBe(0)
  })

  it('un producto de alta rápida sale de "por completar" con categoría, familia y proveedor con costo', () => {
    expect(faltantesPorCompletar({ categoria_id: null, familia_id: null, costos: [0] }))
      .toEqual(['categoría', 'familia (nombre "Familia - Característica")', 'proveedor con costo'])
    expect(faltantesPorCompletar({ categoria_id: 'c', familia_id: 'f', costos: [0, 1200] })).toEqual([])
  })
})
