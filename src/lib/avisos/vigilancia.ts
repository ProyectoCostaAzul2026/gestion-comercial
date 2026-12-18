// Regla del aviso dentro de la app: qué pedidos recibidos son nuevos desde la última revisión.

export interface PedidoRecibido { id: string; codigo: string; tipo: string; nombre: string }

/**
 * vistos = ids de la revisión anterior (null en la primera revisión de la sesión: nada es nuevo todavía).
 * Devuelve los pedidos nuevos y la lista de ids a guardar para la próxima revisión.
 */
export function nuevosPedidos<T extends { id: string } = PedidoRecibido>(vistos: string[] | null, recibidos: T[]): { nuevos: T[]; ids: string[] } {
  const ids = recibidos.map(p => p.id)
  if (vistos === null) return { nuevos: [], ids }
  const antes = new Set(vistos)
  return { nuevos: recibidos.filter(p => !antes.has(p.id)), ids }
}
