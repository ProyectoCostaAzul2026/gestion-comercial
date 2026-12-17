/**
 * Lo que la gente busca en la tienda y no encuentra, y lo agotado que más piden.
 * Funciones puras para la pestaña "Lo que buscan" de Página web (se prueban sin base de datos).
 */

export type EstadoBusqueda = 'pendiente' | 'resuelta' | 'ignorada'

export interface BusquedaSinResultado {
  id: string
  texto: string
  ejemplo: string
  veces: number
  primera: string
  ultima: string
  estado: EstadoBusqueda
  nota: string | null
  revisada_en: string | null
}

export interface AgotadoPedido {
  producto_id: string
  nombre: string
  codigo: string | null
  stock_actual: number
  stock_minimo: number
  pedidos_web: number
  unidades_pedidas: number
  unidades_vendidas: number
  ultima_vez: string | null
}

export const ESTADOS_BUSQUEDA: { id: EstadoBusqueda; etiqueta: string }[] = [
  { id: 'pendiente', etiqueta: 'Por revisar' },
  { id: 'resuelta', etiqueta: 'Resueltas' },
  { id: 'ignorada', etiqueta: 'Ignoradas' },
]

export const NOTA_MAXIMA = 300

/** Búsquedas de un estado, de la más repetida a la menos; a igual número, la más reciente primero. */
export function filtrarBusquedas(lista: BusquedaSinResultado[], estado: EstadoBusqueda): BusquedaSinResultado[] {
  return lista
    .filter(b => b.estado === estado)
    .sort((a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima))
}

export function contarPorEstado(lista: BusquedaSinResultado[]): Record<EstadoBusqueda, number> {
  const cuenta: Record<EstadoBusqueda, number> = { pendiente: 0, resuelta: 0, ignorada: 0 }
  for (const b of lista) if (b.estado in cuenta) cuenta[b.estado]++
  return cuenta
}

/** "hoy", "ayer", "hace 5 días", "hace 3 semanas" o la fecha, contado en días de Bogotá. */
export function haceCuanto(fecha: string | null | undefined, ahora: Date = new Date()): string {
  if (!fecha) return ''
  const d = new Date(fecha)
  if (Number.isNaN(d.getTime())) return ''
  const dia = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
  const dias = Math.round((Date.parse(dia(ahora)) - Date.parse(dia(d))) / 86_400_000)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 14) return `hace ${dias} días`
  if (dias < 60) return `hace ${Math.floor(dias / 7)} semanas`
  return d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' })
}

/** Frase corta de cuánto se pidió un producto agotado. */
export function resumenDemanda(a: AgotadoPedido): string {
  const partes: string[] = []
  if (a.pedidos_web > 0) {
    partes.push(`${a.pedidos_web} ${a.pedidos_web === 1 ? 'pedido' : 'pedidos'} web (${cantidad(a.unidades_pedidas)} und.)`)
  }
  if (a.unidades_vendidas > 0) partes.push(`${cantidad(a.unidades_vendidas)} und. vendidas`)
  return partes.join(' · ')
}

function cantidad(n: number): string {
  return Number(n).toLocaleString('es-CO', { maximumFractionDigits: 2 })
}

/** Nota limpia para guardar: sin espacios de sobra y con el largo que acepta la base. */
export function limpiarNota(nota: string): string | null {
  const limpia = nota.replace(/\s+/g, ' ').trim().slice(0, NOTA_MAXIMA)
  return limpia || null
}
