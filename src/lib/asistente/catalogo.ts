// Lo que el asistente lee de la base: el catálogo público (web.catalogo, el mismo de la tienda) y los datos del
// negocio (web.negocio). Funciona con cualquier cliente de Supabase que pueda leer el esquema web.

import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizar, type ContextoAsistente, type ProductoAsistente } from './motor.ts'

const VACIAS = new Set(['de', 'la', 'el', 'los', 'las', 'un', 'una', 'para', 'por', 'con', 'y', 'en', 'del', 'me', 'quiero', 'necesito', 'tienen', 'hay', 'precio', 'cuanto', 'vale'])

/** Palabras de la búsqueda, sin tildes ni palabras de relleno */
export function palabrasBusqueda(texto: string): string[] {
  return normalizar(texto).split(' ').map((p) => p.replace(/[^a-z0-9/.\-ñ]/g, '')).filter((p) => p.length >= 2 && !VACIAS.has(p)).slice(0, 6)
}

interface FilaCatalogo {
  producto_id: string
  nombre: string
  familia: string | null
  caracteristica: string | null
  marca: string | null
  medida: string | null
  orden_medida: number | null
  precio: number
  disponibilidad: ProductoAsistente['disponibilidad']
  vender_por_fraccion: boolean
  medida_venta: string | null
  cantidad_minima_venta: number | null
  precios_cantidad: { desde: number; precio: number }[] | null
  precio_por_unidad_medida?: number | null
  precios_fraccion?: { desde: number; precio: number }[] | null
  promociones: { precio: number; desde: string | null; hasta: string | null }[] | null
  familia_id?: string | null
  grupo_slug?: string | null
  medida_slug?: string | null
}

const COLUMNAS = 'producto_id, nombre, familia, familia_id, caracteristica, marca, medida, orden_medida, grupo_slug, medida_slug, precio, disponibilidad, vender_por_fraccion, medida_venta, cantidad_minima_venta, precios_cantidad, precio_por_unidad_medida, precios_fraccion, promociones'

function aProducto(f: FilaCatalogo): ProductoAsistente {
  return {
    producto_id: f.producto_id, nombre: f.nombre, medida: f.medida, marca: f.marca, precio: Number(f.precio),
    disponibilidad: f.disponibilidad, vender_por_fraccion: !!f.vender_por_fraccion, medida_venta: f.medida_venta,
    cantidad_minima_venta: f.cantidad_minima_venta, precios_cantidad: f.precios_cantidad, precio_por_unidad_medida: f.precio_por_unidad_medida,
    precios_fraccion: f.precios_fraccion, promociones: f.promociones,
    grupo_slug: f.grupo_slug ?? null, medida_slug: f.medida_slug ?? null, familia_id: f.familia_id ?? null, caracteristica: f.caracteristica ?? null,
  }
}

/** Ordena y filtra lo que trajo la base: todas las palabras deben estar; primero lo disponible */
export function filtrarCatalogo(filas: FilaCatalogo[], palabras: string[]): ProductoAsistente[] {
  const orden = { disponible: 0, pocas: 1, agotado: 2 }
  return filas
    .filter((f) => {
      const todo = normalizar(`${f.familia ?? ''} ${f.nombre} ${f.caracteristica ?? ''} ${f.marca ?? ''} ${f.medida ?? ''}`)
      return palabras.every((p) => todo.includes(p))
    })
    .sort((a, b) => orden[a.disponibilidad] - orden[b.disponibilidad] || a.nombre.localeCompare(b.nombre, 'es') || (a.orden_medida ?? 0) - (b.orden_medida ?? 0))
    .map(aProducto)
}

/**
 * Parecidos de un producto: primero las otras medidas y marcas del mismo grupo (misma característica), ordenadas por
 * cercanía de la medida; luego otros productos de la misma familia. Lo disponible primero.
 */
export function ordenarParecidos(base: Pick<ProductoAsistente, 'producto_id' | 'grupo_slug' | 'caracteristica'> & { orden_medida?: number | null }, filas: FilaCatalogo[]): ProductoAsistente[] {
  const orden = { disponible: 0, pocas: 1, agotado: 2 }
  const mismoGrupo = (f: FilaCatalogo) => (base.grupo_slug && f.grupo_slug === base.grupo_slug) || (!!base.caracteristica && f.caracteristica === base.caracteristica)
  const distancia = (f: FilaCatalogo) => Math.abs((f.orden_medida ?? 0) - (base.orden_medida ?? 0))
  return filas
    .filter((f) => f.producto_id !== base.producto_id)
    .sort((a, b) => Number(!mismoGrupo(a)) - Number(!mismoGrupo(b)) || orden[a.disponibilidad] - orden[b.disponibilidad] || distancia(a) - distancia(b) || a.nombre.localeCompare(b.nombre, 'es'))
    .map(aProducto)
}

export async function similaresCatalogo(cliente: SupabaseClient, p: ProductoAsistente): Promise<ProductoAsistente[]> {
  if (!p.familia_id) return []
  const { data, error } = await cliente.schema('web').from('catalogo').select(COLUMNAS).eq('familia_id', p.familia_id).neq('disponibilidad', 'agotado').limit(60)
  if (error) return []
  const filas = (data ?? []) as FilaCatalogo[]
  const propio = filas.find((f) => f.producto_id === p.producto_id)
  return ordenarParecidos({ ...p, orden_medida: propio?.orden_medida ?? null }, filas).slice(0, 6)
}

export async function buscarCatalogo(cliente: SupabaseClient, texto: string): Promise<ProductoAsistente[]> {
  const palabras = palabrasBusqueda(texto)
  if (!palabras.length) return []
  const principal = [...palabras].sort((a, b) => b.length - a.length)[0]
  const { data, error } = await cliente.schema('web').from('catalogo')
    .select(COLUMNAS)
    .or(`nombre.ilike.*${principal}*,familia.ilike.*${principal}*,caracteristica.ilike.*${principal}*,medida.ilike.*${principal}*`)
    .limit(400)
  if (error) throw new Error(error.message)
  return filtrarCatalogo((data ?? []) as FilaCatalogo[], palabras)
}

export async function negocioAsistente(cliente: SupabaseClient, web: string | null): Promise<ContextoAsistente['negocio']> {
  const { data } = await cliente.schema('web').from('negocio').select('nombre, direccion, ciudad, horario_atencion, domicilios').limit(1).maybeSingle()
  const d = (data ?? {}) as { nombre?: string; direccion?: string | null; ciudad?: string | null; horario_atencion?: string | null; domicilios?: { activo?: boolean; zonas?: unknown[] } | unknown[] | null }
  const domicilios = Array.isArray(d.domicilios) ? d.domicilios.length > 0 : !!(d.domicilios && (d.domicilios.activo ?? (d.domicilios.zonas?.length ?? 0) > 0))
  return { nombre: d.nombre || 'la ferretería', direccion: d.direccion ?? null, ciudad: d.ciudad ?? null, horario: d.horario_atencion ?? null, web, domicilios }
}
