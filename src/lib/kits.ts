/**
 * Kits: grupos de productos que se venden juntos (por ejemplo, todo lo de instalar una lámpara). Un kit no tiene
 * precio ni descuento propio: cada producto entra a la venta como una línea normal, con su precio, su promoción y su
 * lista de precios de siempre. Así un kit nunca cobra distinto de lo que cobrarían sus productos uno por uno.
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
export function erroresKit(b: { nombre: string; descripcion: string; imagen: string; productos: { nombre: string; cantidad: string }[] }): string[] {
  const e: string[] = []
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
  return e
}

/** Total del kit a precio de hoy (solo para mostrar: la venta cobra cada línea por su cuenta) */
export function totalKit(componentes: { cantidad: number; precio: number }[]): number {
  return componentes.reduce((s, c) => s + c.cantidad * c.precio, 0)
}
