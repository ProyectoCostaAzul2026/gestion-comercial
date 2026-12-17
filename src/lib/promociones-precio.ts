// Promociones con fecha: un precio especial por producto entre dos momentos. Se cobra igual en caja y en la tienda.
// Las reglas son las de sql/promociones.sql (precio_promocion, guardar_promocion y las RPC de venta) y las de
// src/lib/precios.ts en la tienda: si se cambia una aquí, hay que cambiarla allá (y al revés).
// - El precio fijo del producto manda; si no tiene, el porcentaje de la promoción, redondeado hacia abajo a $50.
// - Vale desde "desde" (incluido) hasta "hasta" (excluido). Si hay varias, gana la más barata, y solo si es más
//   barata que el precio normal. Aplica a la venta por unidades, no por fracción.
// - Una línea en promoción no admite descuento, y la venta no admite descuento global ni total editado.

/** Promoción vigente de un producto, como la devuelven buscar_productos y promociones_vigentes */
export interface PromocionVigente {
  id: string
  nombre: string
  precio: number
  /** Fin de la promoción (ISO) */
  hasta: string
}

/** Precio con el porcentaje de la promoción: hacia abajo, en múltiplos de $50 (como precio_promocion). */
export function precioConPorcentaje(precioVenta: number, porcentaje: number): number {
  return Math.floor((precioVenta * (1 - porcentaje / 100)) / 50 + 1e-9) * 50
}

/** Precio de un producto en una promoción: el fijo o el del porcentaje. null si no sirve (0 o no más barato). */
export function precioEnPromocion(precioVenta: number, precioFijo: number | null | undefined, porcentaje: number | null | undefined): number | null {
  const precio = precioFijo != null && precioFijo > 0 ? precioFijo
    : porcentaje != null && porcentaje > 0 ? precioConPorcentaje(precioVenta, porcentaje) : null
  if (precio == null || !(precio > 0) || !(precio < precioVenta)) return null
  return precio
}

/** Lee la promoción que trae una fila de buscar_productos (jsonb o null); null si no sirve. */
export function leerPromocion(valor: unknown): PromocionVigente | null {
  if (!valor || typeof valor !== 'object') return null
  const v = valor as Record<string, unknown>
  const precio = Number(v.precio)
  if (typeof v.id !== 'string' || typeof v.nombre !== 'string' || typeof v.hasta !== 'string' || !(precio > 0)) return null
  return { id: v.id, nombre: v.nombre, precio, hasta: v.hasta }
}

/** Si la promoción ya terminó en ese momento (vale hasta "hasta", excluido). Una venta abierta no la puede seguir usando. */
export function promocionTerminada(promocion: PromocionVigente | null | undefined, ahora: number): boolean {
  if (!promocion) return false
  const fin = Date.parse(promocion.hasta)
  return Number.isNaN(fin) || fin <= ahora
}

/** Precio base por unidad de un producto: el de la promoción vigente o el normal. */
export function precioBase(precioVenta: number, promocion: PromocionVigente | null | undefined): number {
  return promocion && promocion.precio > 0 && promocion.precio < precioVenta ? promocion.precio : precioVenta
}

const formatoFin = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
})

/** "hasta 24 dic, 11:59 p. m." en hora de Bogotá */
export function textoHasta(hasta: string): string {
  const fecha = new Date(hasta)
  if (Number.isNaN(fecha.getTime())) return ''
  return `hasta ${formatoFin.format(fecha)}`
}

/** Estado de una promoción para la lista del administrador */
export function estadoPromocion(p: { activa: boolean; desde: string; hasta: string }, ahora = new Date()): 'activa' | 'programada' | 'terminada' | 'pausada' {
  if (!p.activa) return 'pausada'
  const t = ahora.getTime()
  if (t < new Date(p.desde).getTime()) return 'programada'
  if (t >= new Date(p.hasta).getTime()) return 'terminada'
  return 'activa'
}

export interface DatosPrecioPromocion {
  precioVenta: number
  costo: number | null
  tieneIva: boolean
  ivaIncluido: boolean
  porcentajeIva: number
}

/**
 * Problema del precio de un producto en una promoción, con las reglas de guardar_promocion: tiene que haber precio
 * (fijo o porcentaje), menor que el normal y no bajo el costo. null si está bien.
 */
export function errorPrecioPromocion(d: DatosPrecioPromocion, precioFijo: number | null, porcentaje: number | null): string | null {
  if (precioFijo == null && porcentaje == null) return 'Escribe el precio o un porcentaje para toda la promoción'
  if (precioFijo != null && !(precioFijo > 0)) return 'El precio no es válido'
  const precio = precioFijo ?? precioConPorcentaje(d.precioVenta, porcentaje ?? 0)
  if (!(precio > 0) || precio >= d.precioVenta) return 'Debe quedar más barato que el precio normal'
  const costo = d.costo ?? 0
  if (costo > 0) {
    const iva = d.porcentajeIva / 100
    const costoNeto = d.tieneIva && d.ivaIncluido ? costo / (1 + iva) : costo
    if (precio < costoNeto * (1 + iva) - 1e-6) return 'Queda bajo el costo'
  }
  return null
}

// Colombia no cambia de hora: los campos de fecha y hora del formulario van en hora de Bogotá (UTC-5).
/** ISO a "AAAA-MM-DDTHH:mm" en hora de Bogotá, para un <input type="datetime-local"> */
export function aHoraLocal(iso: string): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  return new Date(t - 5 * 3600_000).toISOString().slice(0, 16)
}

/** "AAAA-MM-DDTHH:mm" en hora de Bogotá a ISO con zona. null si no es una fecha. */
export function deHoraLocal(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null
  const fecha = new Date(`${local}:00-05:00`)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString()
}

/** Solo los renglones nuevos usan el centenar más cercano. El precio manual es exacto. */
export function precioOferta(venta: number, fijo: number | null, porcentaje: number | null, centenar: boolean) {
  if (fijo !== null || porcentaje === null) return fijo
  if (!centenar) return precioConPorcentaje(venta, porcentaje)
  return Math.round(venta * (100 - porcentaje) / 10000 + 1e-9) * 100
}
