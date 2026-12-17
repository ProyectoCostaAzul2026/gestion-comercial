/**
 * Kits: grupos de productos que se venden juntos (por ejemplo, todo lo de instalar una lámpara). Cada producto entra a
 * la venta en su propia línea. Un kit puede tener un descuento de 0 a 10 % que el administrador fija al crearlo: solo
 * vale si se lleva el kit completo (todos sus productos, en la misma cantidad de kits, por unidades y sin descuento por
 * línea). Cada línea del kit se cobra al menor entre su precio de kit y el que ya tendría (promoción, lista o precio por
 * cantidad), nunca los dos, y el precio de kit nunca queda bajo el costo con IVA. Son las mismas reglas de
 * precio_kit, kits_completos, registrar_venta y recibir_pedido (sql/kits_descuento.sql).
 */

export interface ComponenteKit {
  producto_id: string
  nombre: string
  cantidad: number
  activo: boolean
  stock_almacen: number
  stock_bodega: number
}

export interface PlanKit {
  /** Productos que se suman: cantidad total de la línea por unidades después de agregar el kit */
  lineas: { producto_id: string; cantidad: number; existente: boolean }[]
  /** Productos que impiden agregar el kit, con el motivo en palabras */
  faltantes: string[]
}

/**
 * Qué pasa al agregar `veces` kits a una venta que ya tiene ciertas cantidades por unidades. El kit entra completo o
 * no entra: si un producto está desactivado o no alcanza en el almacén, se avisa y no se agrega nada.
 */
export function planKit(componentes: ComponenteKit[], enCarrito: ReadonlyMap<string, number>, veces = 1): PlanKit {
  const faltantes: string[] = []
  const lineas: PlanKit['lineas'] = []
  if (componentes.length === 0) return { lineas, faltantes: ['El kit no tiene productos'] }
  for (const c of componentes) {
    const actual = enCarrito.get(c.producto_id) ?? 0
    const total = actual + c.cantidad * veces
    if (!c.activo) { faltantes.push(`${c.nombre} está desactivado`); continue }
    if (total > c.stock_almacen) {
      const falta = total - c.stock_almacen
      faltantes.push(c.stock_bodega >= falta
        ? `${c.nombre}: faltan ${falta} en almacén (hay ${c.stock_bodega} en bodega)`
        : `${c.nombre}: no alcanza (hay ${c.stock_almacen} en almacén y ${c.stock_bodega} en bodega)`)
      continue
    }
    lineas.push({ producto_id: c.producto_id, cantidad: total, existente: actual > 0 })
  }
  return faltantes.length > 0 ? { lineas: [], faltantes } : { lineas, faltantes }
}

/** Cantidad entera de 1 a 999 escrita en el formulario del kit, o null si no sirve */
export function cantidadKit(texto: string): number | null {
  const t = texto.trim()
  if (!/^[0-9]{1,3}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 ? n : null
}

/** Errores del formulario del kit, en el mismo orden y con las mismas reglas que guardar_kit */
export function erroresKit(b: { nombre: string; descripcion: string; imagen: string; descuento?: string; productos: { nombre: string; cantidad: string }[] }): string[] {
  const e: string[] = []
  const descuento = descuentoKit(b.descuento ?? '0')
  const nombre = b.nombre.trim()
  if (!nombre || nombre.length > 80) e.push('Escribe el nombre del kit (máximo 80 letras)')
  if (b.descripcion.length > 1000) e.push('La descripción puede tener máximo 1000 letras')
  const imagen = b.imagen.trim()
  if (imagen && (!/^https:\/\/\S+$/.test(imagen) || imagen.length > 500)) e.push('La foto debe ser un enlace que empiece por https://')
  if (b.productos.length === 0) e.push('Agrega al menos un producto al kit')
  if (b.productos.length > 30) e.push('Un kit puede tener máximo 30 productos')
  for (const p of b.productos) {
    if (cantidadKit(p.cantidad) == null) e.push(`La cantidad de "${p.nombre}" debe ser un número entero entre 1 y 999`)
  }
  if (descuento == null) e.push('El descuento del kit debe estar entre 0 y 10 %, con máximo un decimal')
  else if (descuento > 0 && b.productos.length < 2) e.push('Un kit con descuento necesita al menos dos productos')
  return e
}

/** Total del kit a precio de hoy (solo para mostrar: la venta cobra cada línea por su cuenta) */
export function totalKit(componentes: { cantidad: number; precio: number }[]): number {
  return componentes.reduce((s, c) => s + c.cantidad * c.precio, 0)
}

/** Descuento del kit escrito en el formulario (0 a 10, con un decimal; acepta coma), o null si no sirve. Vacío es 0 */
export function descuentoKit(texto: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (t === '') return 0
  if (!/^[0-9]{1,2}(\.[0-9])?$/.test(t)) return null
  const n = Number(t)
  return n >= 0 && n <= 10 ? n : null
}

/** El descuento como se escribe en pantalla: 8 → "8", 8.5 → "8,5" */
export function textoDescuento(pct: number): string {
  return (Math.round(pct * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 })
}

/**
 * Precio por unidad de un producto dentro de un kit completo (precio_kit): el precio normal menos el descuento,
 * redondeado hacia arriba a $50. Si queda bajo el piso (costo con IVA) o no baja nada, es el precio normal.
 * Sin piso (piso = 0) sirve para mostrar una idea en el formulario; la base de datos siempre revisa el costo.
 */
export function precioKit(precioVenta: number, pct: number, piso = 0): number {
  if (!(pct > 0) || !(precioVenta > 0)) return precioVenta
  const precio = menosPorcentajeA50(precioVenta, Math.min(pct, 10))
  return precio >= precioVenta || precio < piso ? precioVenta : precio
}

/**
 * Precio menos el porcentaje (con un decimal), hacia arriba a $50, con la cuenta exacta en enteros (centavos) que hace
 * la base con numeric. En coma flotante, $70.000 con 6,5 % daba $65.500 en vez de $65.450.
 */
function menosPorcentajeA50(precio: number, pct: number): number {
  const centavos = BigInt(Math.round(precio * 100))
  const decimas = BigInt(Math.round(pct * 10))
  const divisor = BigInt(5_000_000) // $50 en centavos, por 1000 (el porcentaje va en décimas)
  return Number((centavos * (BigInt(1000) - decimas) + divisor - BigInt(1)) / divisor) * 50
}

/** Línea de una venta o un pedido vista por la regla del kit completo */
export interface LineaKit {
  kit_id: string | null
  producto_id: string
  cantidad: number
  /** Por unidades (no una fracción de metros o kilos) */
  porUnidad: boolean
  descuento_porcentaje: number
}

/** Kit con su descuento y lo que lleva de cada producto */
export interface KitConDescuento {
  id: string
  descuento_pct: number
  componentes: { producto_id: string; cantidad: number }[]
}

/**
 * Kits que están completos en estas líneas (kits_completos): cada línea marcada con el kit es por unidades, sin
 * descuento, de un producto del kit (una sola línea por producto) y todas llevan la misma cantidad de kits, entera y de
 * al menos uno. El kit debe tener descuento: sin descuento no hay nada que marcar.
 */
export function kitsCompletos(lineas: readonly LineaKit[], kits: ReadonlyMap<string, KitConDescuento>): Set<string> {
  const grupos = new Map<string, LineaKit[]>()
  for (const l of lineas) {
    if (!l.kit_id) continue
    grupos.set(l.kit_id, [...(grupos.get(l.kit_id) ?? []), l])
  }
  const completos = new Set<string>()
  for (const [id, grupo] of grupos) {
    const kit = kits.get(id)
    if (!kit || !(kit.descuento_pct > 0) || kit.componentes.length === 0) continue
    if (grupo.length !== kit.componentes.length) continue
    if (new Set(grupo.map(l => l.producto_id)).size !== grupo.length) continue
    let veces: number | null = null
    let valido = true
    for (const l of grupo) {
      const c = kit.componentes.find(x => x.producto_id === l.producto_id)
      if (!c || !l.porUnidad || l.descuento_porcentaje !== 0 || !Number.isInteger(l.cantidad) || l.cantidad <= 0
        || l.cantidad % c.cantidad !== 0) { valido = false; break }
      const v = l.cantidad / c.cantidad
      if (veces == null) veces = v
      else if (veces !== v) { valido = false; break }
    }
    if (valido && veces != null && veces >= 1) completos.add(id)
  }
  return completos
}

/** Piso de precio de un producto: su costo con IVA (el mismo de precio_kit, promociones y listas) */
export function pisoProducto(p: { precio_costo_base: number | null; tiene_iva: boolean; iva_incluido: boolean; porcentaje_iva: number | null }): number {
  const iva = p.porcentaje_iva ?? 0
  const costo = p.precio_costo_base ?? 0
  const neto = p.tiene_iva && p.iva_incluido ? costo / (1 + iva / 100) : costo
  return neto * (1 + iva / 100)
}

/** Si con este descuento el precio de kit del producto queda bajo su piso (lo que guardar_kit no deja guardar) */
export function kitBajoCosto(precioVenta: number, pct: number, piso: number): boolean {
  return pct > 0 && precioVenta > 0 && menosPorcentajeA50(precioVenta, pct) < piso
}

/** El descuento máximo que guardar_kit le sugiere a un producto que quedó bajo su costo (mismo cálculo y redondeo) */
export function maximoDescuentoKit(precioVenta: number, piso: number): number {
  if (!(precioVenta > 0)) return 0
  return Math.min(Math.max(Math.floor((1 - piso / precioVenta) * 1000) / 10, 0), 10)
}

/** Línea por unidades de la venta vista para cobrar los kits */
export interface LineaVentaKit<K extends KitConDescuento & { nombre: string; precio_kit: number }> {
  producto_id: string
  cantidad: number
  porUnidad: boolean
  descuento_porcentaje: number
  kit: K | null
}

/**
 * Cómo se cobra cada línea de una venta con kits con descuento (lo mismo que registrar_venta): el precio por cantidad
 * cuenta todo lo que se lleva del producto en la venta, y cada línea de un kit completo se cobra al menor entre su
 * precio de kit y el que ya tendría, nunca los dos. `precioSinKit` da el precio de la línea sin kit para la cantidad
 * total del producto (promoción, lista o tramo) y la cantidad mínima del tramo que aplicó (null si ninguno).
 * Devuelve, por línea, null si no hay que tocarla, o su kit (null si el kit quedó incompleto), su precio y su tramo.
 */
export function cobroKits<K extends KitConDescuento & { nombre: string; precio_kit: number }>(
  lineas: readonly LineaVentaKit<K>[],
  precioSinKit: (indice: number, cantidadTotal: number) => { precio: number; tramoDesde: number | null },
): { resultado: ({ kit: K | null; aplica: boolean; precio: number; tramoDesde: number | null } | null)[]; deshechos: string[] } {
  const marcadas = lineas.filter(l => !!l.kit && l.kit.componentes.length > 0)
  const completos = kitsCompletos(marcadas.map(l => ({ ...l, kit_id: l.kit!.id })), new Map(marcadas.map(l => [l.kit!.id, l.kit!])))
  const total = new Map<string, number>()
  const nLineas = new Map<string, number>()
  for (const l of lineas) {
    if (!l.porUnidad) continue
    total.set(l.producto_id, (total.get(l.producto_id) ?? 0) + l.cantidad)
    nLineas.set(l.producto_id, (nLineas.get(l.producto_id) ?? 0) + 1)
  }
  // Se revisan los productos de un kit y los que tienen más de una línea por unidades
  const revisar = new Set(lineas.filter(l => l.porUnidad && (!!l.kit || (nLineas.get(l.producto_id) ?? 0) > 1)).map(l => l.producto_id))
  const deshechos = new Set<string>()
  const resultado = lineas.map((l, i) => {
    if (!l.porUnidad || !revisar.has(l.producto_id)) return null
    // Un kit que todavía no se ha leído (venta que sale de un pedido web) se deja como está
    if (l.kit && l.kit.componentes.length === 0) return null
    const kit = l.kit && completos.has(l.kit.id) ? l.kit : null
    if (l.kit && !kit) deshechos.add(l.kit.nombre)
    const sin = precioSinKit(i, total.get(l.producto_id) ?? l.cantidad)
    const aplica = !!kit && kit.precio_kit < sin.precio
    return { kit, aplica, precio: aplica ? kit!.precio_kit : sin.precio, tramoDesde: aplica ? null : sin.tramoDesde }
  })
  return { resultado, deshechos: [...deshechos] }
}
