// Listas de precios para clientes frecuentes: un precio menor que el normal para los clientes que tienen la lista.
// Las reglas son las de sql/listas_precios.sql (precio_lista, precio_especial, guardar_lista_precios y las RPC de venta):
// si se cambia una aquí, hay que cambiarla allá.
// - El precio fijo del producto en la lista manda; si no tiene, el porcentaje de la lista, hacia abajo a $50.
// - Nunca se suma a una promoción: se cobra la más barata de las dos (en empate, la promoción).
// - Nunca bajo el costo con IVA: si el costo sube, la lista deja de aplicar a ese producto y se cobra el normal.
// - Un cliente sin lista paga exactamente lo mismo que antes. El cliente general no puede tener lista.
// - Una línea con precio de lista no admite descuento, y la venta no admite descuento global ni total editado.

// Solo el tipo: así las pruebas de node pueden importar este archivo directamente
import type { PromocionVigente } from './promociones-precio'

/** Lista de precios con la que se cobra una línea */
export interface ListaAplicada {
  id: string
  nombre: string
  precio: number
}

/** Precio especial de un producto para un cliente, como lo devuelve precios_especiales */
export type PrecioEspecial =
  | { tipo: 'promocion'; promocion: PromocionVigente }
  | { tipo: 'lista'; lista: ListaAplicada }

/** Lee el jsonb "especial" de precios_especiales; null si no sirve. */
export function leerEspecial(valor: unknown): PrecioEspecial | null {
  if (!valor || typeof valor !== 'object') return null
  const v = valor as Record<string, unknown>
  if (v.tipo === 'promocion') {
    const precio = Number(v.precio)
    if (typeof v.id !== 'string' || typeof v.nombre !== 'string' || typeof v.hasta !== 'string' || !(precio > 0)) return null
    return { tipo: 'promocion', promocion: { id: v.id, nombre: v.nombre, precio, hasta: v.hasta } }
  }
  if (v.tipo === 'lista') {
    const precio = Number(v.precio)
    if (typeof v.id !== 'string' || typeof v.nombre !== 'string' || !(precio > 0)) return null
    return { tipo: 'lista', lista: { id: v.id, nombre: v.nombre, precio } }
  }
  return null
}

/**
 * Base por unidad de una línea según el precio especial que trae la base de datos: el especial si es más barato que el
 * normal, y si no, el normal. La promoción que ya terminó no cuenta (la base de datos tampoco la cobraría).
 */
export function baseConEspecial(precioNormal: number, especial: PrecioEspecial | null, ahora: number):
  { precio: number; promocion: PromocionVigente | null; lista: ListaAplicada | null } {
  if (especial?.tipo === 'promocion') {
    const fin = Date.parse(especial.promocion.hasta)
    if (!Number.isNaN(fin) && fin > ahora && especial.promocion.precio < precioNormal) {
      return { precio: especial.promocion.precio, promocion: especial.promocion, lista: null }
    }
  }
  if (especial?.tipo === 'lista' && especial.lista.precio < precioNormal) {
    return { precio: especial.lista.precio, promocion: null, lista: especial.lista }
  }
  return { precio: precioNormal, promocion: null, lista: null }
}

/** Precio con el porcentaje de la lista: hacia abajo, en múltiplos de $50 (como precio_lista). */
export function precioListaConPorcentaje(precioVenta: number, porcentaje: number): number {
  return Math.floor((precioVenta * (1 - porcentaje / 100)) / 50 + 1e-9) * 50
}

export interface DatosPrecioLista {
  precioVenta: number
  costo: number | null
  tieneIva: boolean
  ivaIncluido: boolean
  porcentajeIva: number
}

/** Problema del precio fijo de un producto en una lista, con las reglas de guardar_lista_precios. null si está bien. */
export function errorPrecioLista(d: DatosPrecioLista, precio: number | null): string | null {
  if (precio == null) return 'Escribe el precio de lista'
  if (!(precio > 0)) return 'El precio no es válido'
  if (precio >= d.precioVenta) return 'Debe quedar más barato que el precio normal'
  const costo = d.costo ?? 0
  if (costo > 0) {
    const iva = d.porcentajeIva / 100
    const costoNeto = d.tieneIva && d.ivaIncluido ? costo / (1 + iva) : costo
    if (precio < costoNeto * (1 + iva) - 1e-6) return 'Queda bajo el costo'
  }
  return null
}

/**
 * Aviso para un producto que la lista cubre solo con el porcentaje: si con el porcentaje queda bajo el costo, la lista
 * no se le aplica (se cobra el normal). null si aplica.
 */
export function avisoPorcentajeLista(d: DatosPrecioLista, porcentaje: number): string | null {
  const precio = precioListaConPorcentaje(d.precioVenta, porcentaje)
  if (!(precio > 0) || precio >= d.precioVenta) return 'Con el porcentaje no baja de precio: se cobra el normal'
  return errorPrecioLista(d, precio) === 'Queda bajo el costo' ? 'Con el porcentaje queda bajo el costo: se cobra el normal' : null
}
