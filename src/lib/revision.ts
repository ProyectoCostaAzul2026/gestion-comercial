// Revisión del catálogo: cuándo se revisó por última vez cada producto (productos.revisado_en) y cómo se clasifica.
// Revisar es recorrer todo el formulario del producto («Revisar» abre Editar producto en modo revisión) y tocar
// «Revisado» al final: eso guarda el producto y llama a la RPC marcar_productos_revisados. No es updated_at, que cambia
// con cada venta.

/** Días que una revisión se considera al día (avance del catálogo). */
export const DIAS_REVISION_AL_DIA = 30

/** Tiempo desde la última revisión. Cada producto cae en uno solo. */
export type TramoRevision = 'sin_revisar' | 'hoy' | 'semana' | 'mes' | 'trimestre' | 'antiguo'

export type FiltroRevision = 'todos' | TramoRevision

export type OrdenRevision = 'antiguos' | 'recientes'

/** Los tiempos, de lo más reciente a lo más viejo. «Últimos 7 días» va de ayer a hace 7 días (hoy tiene el suyo). */
export const TRAMOS_REVISION: { id: TramoRevision; texto: string; hasta?: number }[] = [
  { id: 'hoy', texto: 'Revisado hoy', hasta: 0 },
  { id: 'semana', texto: 'Últimos 7 días', hasta: 7 },
  { id: 'mes', texto: 'Últimos 30 días', hasta: 30 },
  { id: 'trimestre', texto: 'Últimos 3 meses', hasta: 90 },
  { id: 'antiguo', texto: 'Más de 3 meses' },
  { id: 'sin_revisar', texto: 'Sin revisar' },
]

export const FILTROS_REVISION: { id: FiltroRevision; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'sin_revisar', texto: 'Sin revisar' },
  ...TRAMOS_REVISION.filter(t => t.id !== 'sin_revisar'),
]

const DIA_MS = 24 * 60 * 60 * 1000

/** Fecha AAAA-MM-DD en Bogotá */
function diaBogota(fecha: Date): string {
  return fecha.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
}

/** Días de calendario (en Bogotá) entre la revisión y ahora: 0 si fue hoy, 1 si fue ayer. */
export function diasDesdeRevision(revisadoEn: string, ahora: Date = new Date()): number {
  const a = Date.parse(`${diaBogota(new Date(revisadoEn))}T00:00:00Z`)
  const b = Date.parse(`${diaBogota(ahora)}T00:00:00Z`)
  return Math.max(0, Math.round((b - a) / DIA_MS))
}

export function tramoRevision(revisadoEn: string | null | undefined, ahora: Date = new Date()): TramoRevision {
  if (!revisadoEn) return 'sin_revisar'
  const dias = diasDesdeRevision(revisadoEn, ahora)
  return TRAMOS_REVISION.find(t => t.hasta !== undefined && dias <= t.hasta)?.id ?? 'antiguo'
}

export function textoTramo(tramo: TramoRevision): string {
  return TRAMOS_REVISION.find(t => t.id === tramo)!.texto
}

/** Al día = revisado en los últimos 30 días */
export function alDia(revisadoEn: string | null | undefined, ahora: Date = new Date()): boolean {
  return !!revisadoEn && diasDesdeRevision(revisadoEn, ahora) <= DIAS_REVISION_AL_DIA
}

export function cumpleFiltroRevision(revisadoEn: string | null | undefined, filtro: FiltroRevision, ahora: Date = new Date()): boolean {
  return filtro === 'todos' || tramoRevision(revisadoEn, ahora) === filtro
}

/** Cuántos productos hay en cada tiempo (y en total) */
export function contarPorFiltro(fechas: (string | null | undefined)[], ahora: Date = new Date()): Record<FiltroRevision, number> {
  const cuenta: Record<FiltroRevision, number> = { todos: 0, sin_revisar: 0, hoy: 0, semana: 0, mes: 0, trimestre: 0, antiguo: 0 }
  for (const f of fechas) { cuenta.todos++; cuenta[tramoRevision(f, ahora)]++ }
  return cuenta
}

/**
 * Ordena por la última revisión. «antiguos» pone primero lo que nunca se ha revisado y luego lo revisado hace más tiempo
 * (el orden de trabajo); «recientes», lo último revisado primero y lo nunca revisado al final. Empates por nombre.
 */
export function ordenarPorRevision<T extends { revisado_en: string | null; nombre: string }>(lista: T[], orden: OrdenRevision): T[] {
  const valor = (p: T) => (p.revisado_en ? Date.parse(p.revisado_en) : null)
  return [...lista].sort((x, y) => {
    const a = valor(x)
    const b = valor(y)
    if (a !== b) {
      if (a === null) return orden === 'antiguos' ? -1 : 1
      if (b === null) return orden === 'antiguos' ? 1 : -1
      return orden === 'antiguos' ? a - b : b - a
    }
    return x.nombre.localeCompare(y.nombre, 'es')
  })
}

/** «Revisado hoy por Ana», «Revisado hace 12 días por Ana» o «Sin revisar». */
export function textoRevision(revisadoEn: string | null | undefined, revisor?: string | null, ahora: Date = new Date()): string {
  if (!revisadoEn) return 'Sin revisar'
  const dias = diasDesdeRevision(revisadoEn, ahora)
  const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`
  return `Revisado ${cuando}${revisor ? ` por ${revisor}` : ''}`
}

/** Fecha y hora de la revisión, para mostrar debajo: «17 de dic de 2026, 3:40 p. m.» */
export function fechaRevision(revisadoEn: string): string {
  return new Date(revisadoEn).toLocaleString('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

/** Porcentaje del catálogo al día (revisado en los últimos 30 días), entero hacia abajo. */
export function avanceRevision(fechas: (string | null | undefined)[], ahora: Date = new Date()): number {
  if (fechas.length === 0) return 0
  return Math.floor((fechas.filter(f => alDia(f, ahora)).length / fechas.length) * 100)
}

/** Lo que el formulario de revisión mira para decir qué le falta al producto */
export interface DatosRevision {
  imagen_url: string | null
  nombre: string
  marca: string | null
  medida: string | null
  unidad: string | null
  categoria_id: string | null
  ubicacion: string | null
  descripcion: string | null
  proveedores: { proveedor_id: string; precio_costo: number; referencia_proveedor: string | null }[]
  precio_venta: number
  stock_minimo: number
  vender_por_fraccion: boolean
  medida_venta: string | null
  cantidad_total_unidad: number | null
  precio_por_unidad_medida: number | null
}

const vacio = (t: string | null | undefined) => !t || !t.trim()

/**
 * Qué le falta al producto para quedar completo y estandarizado (la lista final del tutorial). La fracción solo cuenta
 * si el producto se vende por fracción; el peso por unidad y los precios por cantidad son opcionales.
 */
export function faltantesRevision(d: DatosRevision): string[] {
  const falta: string[] = []
  if (vacio(d.imagen_url)) falta.push('Foto')
  if (!d.nombre.includes(' - ')) falta.push('Nombre como "Familia - Característica"')
  if (/[áéíóúÁÉÍÓÚ]/.test(d.nombre)) falta.push('Nombre sin tildes')
  if (vacio(d.marca)) falta.push('Marca (o Generica)')
  if (vacio(d.medida) || vacio(d.unidad)) falta.push('Medida con su unidad')
  if (!d.categoria_id || d.categoria_id === 'none') falta.push('Categoría')
  if (vacio(d.ubicacion)) falta.push('Ubicación')
  if (vacio(d.descripcion)) falta.push('Descripción')
  const conProveedor = d.proveedores.filter(p => p.proveedor_id)
  if (!conProveedor.some(p => p.precio_costo > 0)) falta.push('Proveedor con costo')
  else if (!conProveedor.some(p => !vacio(p.referencia_proveedor))) falta.push('Referencia del proveedor')
  if (!(d.precio_venta > 0)) falta.push('Precio de venta')
  if (!(d.stock_minimo > 0)) falta.push('Stock mínimo')
  if (d.vender_por_fraccion && (vacio(d.medida_venta) || !(Number(d.cantidad_total_unidad) > 0) || !(Number(d.precio_por_unidad_medida) > 0))) {
    falta.push('Datos de la venta por fracción')
  }
  return falta
}
