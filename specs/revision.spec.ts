// Revisión del catálogo: tiempos desde la última revisión, filtros, orden y datos que le faltan a un producto.

import {
  avanceRevision, contarPorFiltro, cumpleFiltroRevision, diasDesdeRevision, faltantesRevision, ordenarPorRevision, textoRevision,
  tramoRevision, type DatosRevision,
} from '../src/lib/revision.ts'

// 20 de diciembre de 2026, 9:00 p. m. en Bogotá (ya es 21 en UTC)
const AHORA = new Date('2026-12-21T02:00:00Z')

describe('Revisión: días y tiempos', () => {
  it('cuenta los días en la hora de Bogotá, no en UTC', () => {
    expect(diasDesdeRevision('2026-12-20T14:00:00Z', AHORA)).toBe(0)
    expect(diasDesdeRevision('2026-12-20T06:00:00Z', AHORA)).toBe(0) // 1 a. m. del 20 en Bogotá
    expect(diasDesdeRevision('2026-12-20T04:00:00Z', AHORA)).toBe(1) // 11 p. m. del 19 en Bogotá
    expect(diasDesdeRevision('2026-11-20T15:00:00Z', AHORA)).toBe(30)
  })

  it('cada producto cae en un solo tiempo, con los bordes en 0, 7, 30 y 90 días', () => {
    expect(tramoRevision(null, AHORA)).toBe('sin_revisar')
    expect(tramoRevision('2026-12-20T15:00:00Z', AHORA)).toBe('hoy')
    expect(tramoRevision('2026-12-19T15:00:00Z', AHORA)).toBe('semana')
    expect(tramoRevision('2026-12-13T15:00:00Z', AHORA)).toBe('semana') // 7 días
    expect(tramoRevision('2026-12-12T15:00:00Z', AHORA)).toBe('mes') // 8 días
    expect(tramoRevision('2026-11-20T15:00:00Z', AHORA)).toBe('mes') // 30 días
    expect(tramoRevision('2026-11-19T15:00:00Z', AHORA)).toBe('trimestre') // 31 días
    expect(tramoRevision('2026-09-21T15:00:00Z', AHORA)).toBe('trimestre') // 90 días
    expect(tramoRevision('2026-09-20T15:00:00Z', AHORA)).toBe('antiguo') // 91 días
  })

  it('una fecha futura (reloj del equipo adelantado) cuenta como hoy', () => {
    expect(tramoRevision('2026-12-23T15:00:00Z', AHORA)).toBe('hoy')
  })
})

describe('Revisión: filtros y avance', () => {
  const fechas = [null, null, '2026-12-20T15:00:00Z', '2026-12-16T15:00:00Z', '2026-12-01T15:00:00Z', '2026-10-01T15:00:00Z', '2026-06-01T15:00:00Z']

  it('el filtro toma su tiempo; Todos toma todo', () => {
    expect(cumpleFiltroRevision(null, 'sin_revisar', AHORA)).toBeTrue()
    expect(cumpleFiltroRevision(null, 'todos', AHORA)).toBeTrue()
    expect(cumpleFiltroRevision('2026-12-20T15:00:00Z', 'semana', AHORA)).toBeFalse()
  })

  it('las cuentas de los tiempos suman el total', () => {
    expect(contarPorFiltro(fechas, AHORA)).toEqual({ todos: 7, sin_revisar: 2, hoy: 1, semana: 1, mes: 1, trimestre: 1, antiguo: 1 })
  })

  it('el avance es lo revisado en los últimos 30 días sobre el total, sin redondear hacia arriba', () => {
    expect(avanceRevision(fechas, AHORA)).toBe(42) // 3 de 7
    expect(avanceRevision([], AHORA)).toBe(0)
  })
})

describe('Revisión: orden', () => {
  const lista = [
    { nombre: 'Tubo', revisado_en: '2026-12-10T15:00:00Z' },
    { nombre: 'Codo', revisado_en: null },
    { nombre: 'Brocha', revisado_en: '2026-12-18T15:00:00Z' },
    { nombre: 'Abrazadera', revisado_en: null },
  ]

  it('lo más antiguo primero: lo nunca revisado arriba, por nombre', () => {
    expect(ordenarPorRevision(lista, 'antiguos').map(p => p.nombre)).toEqual(['Abrazadera', 'Codo', 'Tubo', 'Brocha'])
  })

  it('lo más reciente primero: lo nunca revisado al final', () => {
    expect(ordenarPorRevision(lista, 'recientes').map(p => p.nombre)).toEqual(['Brocha', 'Tubo', 'Abrazadera', 'Codo'])
  })

  it('no cambia la lista original', () => {
    ordenarPorRevision(lista, 'antiguos')
    expect(lista[0].nombre).toBe('Tubo')
  })
})

describe('Revisión: texto', () => {
  it('dice cuándo y quién', () => {
    expect(textoRevision(null, null, AHORA)).toBe('Sin revisar')
    expect(textoRevision('2026-12-20T15:00:00Z', 'Ana', AHORA)).toBe('Revisado hoy por Ana')
    expect(textoRevision('2026-12-19T15:00:00Z', null, AHORA)).toBe('Revisado ayer')
    expect(textoRevision('2026-12-08T15:00:00Z', 'Ana', AHORA)).toBe('Revisado hace 12 días por Ana')
  })
})

describe('Revisión: lo que le falta al producto', () => {
  const completo: DatosRevision = {
    imagen_url: 'https://x.co/a.webp', nombre: 'Bombillo LED - Luz Blanca', marca: 'Generica', medida: '9', unidad: 'W',
    categoria_id: 'c1', ubicacion: 'Pasillo 2', descripcion: 'Bombillo de luz blanca.',
    proveedores: [{ proveedor_id: 'pr1', precio_costo: 3840, referencia_proveedor: 'BL9W' }],
    precio_venta: 6400, stock_minimo: 5, vender_por_fraccion: false, medida_venta: null, cantidad_total_unidad: null,
    precio_por_unidad_medida: null,
  }

  it('un producto completo no tiene faltantes', () => {
    expect(faltantesRevision(completo)).toEqual([])
  })

  it('nombra cada dato que falta, en el orden del formulario', () => {
    expect(faltantesRevision({
      ...completo, imagen_url: '', nombre: 'Bombillo Eléctrico', marca: ' ', categoria_id: 'none', ubicacion: null, descripcion: '',
      stock_minimo: 0,
    })).toEqual([
      'Foto', 'Nombre como "Familia - Característica"', 'Nombre sin tildes', 'Marca (o Generica)', 'Categoría', 'Ubicación',
      'Descripción', 'Stock mínimo',
    ])
  })

  it('pide costo antes que referencia, y no cuenta filas sin proveedor', () => {
    expect(faltantesRevision({ ...completo, proveedores: [{ proveedor_id: '', precio_costo: 100, referencia_proveedor: 'X' }] }))
      .toEqual(['Proveedor con costo'])
    expect(faltantesRevision({ ...completo, proveedores: [{ proveedor_id: 'pr1', precio_costo: 100, referencia_proveedor: '' }] }))
      .toEqual(['Referencia del proveedor'])
  })

  it('la fracción solo cuenta si se vende por fracción', () => {
    expect(faltantesRevision({ ...completo, vender_por_fraccion: true, medida_venta: 'Metro', cantidad_total_unidad: 100, precio_por_unidad_medida: 0 }))
      .toEqual(['Datos de la venta por fracción'])
    expect(faltantesRevision({ ...completo, vender_por_fraccion: true, medida_venta: 'Metro', cantidad_total_unidad: 100, precio_por_unidad_medida: 2800 }))
      .toEqual([])
  })
})
