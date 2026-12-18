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
  promociones: { precio: number; desde: string | null; hasta: string | null }[] | null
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
    .map((f) => ({
      producto_id: f.producto_id, nombre: f.nombre, medida: f.medida, marca: f.marca, precio: Number(f.precio),
      disponibilidad: f.disponibilidad, vender_por_fraccion: !!f.vender_por_fraccion, medida_venta: f.medida_venta,
      cantidad_minima_venta: f.cantidad_minima_venta, precios_cantidad: f.precios_cantidad, promociones: f.promociones,
    }))
}

export async function buscarCatalogo(cliente: SupabaseClient, texto: string): Promise<ProductoAsistente[]> {
  const palabras = palabrasBusqueda(texto)
  if (!palabras.length) return []
  const principal = [...palabras].sort((a, b) => b.length - a.length)[0]
  const { data, error } = await cliente.schema('web').from('catalogo')
    .select('producto_id, nombre, familia, caracteristica, marca, medida, orden_medida, precio, disponibilidad, vender_por_fraccion, medida_venta, cantidad_minima_venta, precios_cantidad, promociones')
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
