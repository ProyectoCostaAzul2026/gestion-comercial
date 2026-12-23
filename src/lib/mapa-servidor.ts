import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { traerTodo } from '@/lib/supabase/traer-todo'
import type { Estructura, Planta, Ubicacion } from '@/lib/mapa'

/** Solo lo que usa el mapa: son más de mil ubicaciones y viajan al navegador */
const COLUMNAS_UBICACION = 'id, codigo, nombre, tipo, area, planta_id, padre_id, x, y, z, ancho, fondo, alto, rotacion, orden, frente, cuerpo, color, forma, columnas, descripcion, foto, es_partida, activo'

export interface DatosMapa {
  plantas: Planta[]
  estructura: Estructura[]
  ubicaciones: Ubicacion[]
  /** Productos por ubicación (solo la ubicación exacta) y cuántos de ellos están por confirmar */
  conteos: Record<string, { total: number; porConfirmar: number }>
  error: string | null
}

const n = (v: unknown) => (v == null ? null : Number(v))

type FilaUbicacion = { [K in keyof Ubicacion]: K extends 'tipo' | 'area' ? string : Ubicacion[K] extends string | null ? string | null : Ubicacion[K] }

function comoUbicacion(u: FilaUbicacion): Ubicacion {
  return {
    ...u, tipo: u.tipo as Ubicacion['tipo'], area: u.area as Ubicacion['area'], x: n(u.x), y: n(u.y), z: Number(u.z),
    ancho: n(u.ancho), fondo: n(u.fondo), alto: n(u.alto), rotacion: Number(u.rotacion), columnas: Number(u.columnas),
    frente: u.frente as Ubicacion['frente'], cuerpo: u.cuerpo as Ubicacion['cuerpo'], forma: u.forma as Ubicacion['forma'],
  } as Ubicacion
}

/** Todas las ubicaciones activas del mapa */
export async function leerUbicaciones(supabase: SupabaseClient<Database>): Promise<{ data: Ubicacion[]; error: string | null }> {
  const { data, error } = await traerTodo((desde, hasta) =>
    supabase.from('ubicaciones').select(COLUMNAS_UBICACION).eq('activo', true).order('id').range(desde, hasta))
  return { data: (data ?? []).map(u => comoUbicacion(u as unknown as FilaUbicacion)), error: error?.message ?? null }
}

export interface UbicacionesProducto {
  asignadas: { ubicacion_id: string; estado: string }[]
  /** Sus muebles completos (para dibujar el frente) y las zonas que los contienen */
  ubicaciones: Ubicacion[]
  plantas: { id: string; nombre: string }[]
  /** Falso si falta la migración mapa_local o el mapa está vacío */
  hayMapa: boolean
}

/** Dónde está un producto, sin traer todo el mapa: el código lleva la zona y el mueble (ALM-A-E03-N2-C4) */
export async function ubicacionesDelProducto(supabase: SupabaseClient<Database>, productoId: string): Promise<UbicacionesProducto> {
  const [asignadas, plantas] = await Promise.all([
    supabase.from('producto_ubicaciones').select('ubicacion_id, estado, ubicacion:ubicaciones(codigo)').eq('producto_id', productoId),
    supabase.from('mapa_plantas').select('id, nombre').order('nivel'),
  ])
  const base = { asignadas: (asignadas.data ?? []).map(a => ({ ubicacion_id: a.ubicacion_id, estado: a.estado })), plantas: plantas.data ?? [], ubicaciones: [] }
  if (asignadas.error || plantas.error || !plantas.data?.length) return { ...base, hayMapa: false }
  const codigos = (asignadas.data ?? []).map(a => (a.ubicacion as { codigo: string } | null)?.codigo).filter((c): c is string => !!c)
  if (codigos.length === 0) return { ...base, hayMapa: true }
  const partes = codigos.map(c => c.split('-'))
  const zonas = [...new Set(partes.flatMap(p => p.map((_, i) => p.slice(0, i + 1).join('-'))))]
  const muebles = [...new Set(partes.map(p => p.slice(0, 3).join('-')))]
  const { data, error } = await supabase.from('ubicaciones').select(COLUMNAS_UBICACION).eq('activo', true)
    .or([`codigo.in.(${zonas.join(',')})`, ...muebles.map(m => `codigo.like.${m}-*`)].join(',')).limit(1000)
  return { ...base, ubicaciones: (data ?? []).map(u => comoUbicacion(u as unknown as FilaUbicacion)), hayMapa: !error }
}

/** Todo el mapa del local. Si falta la migración mapa_local, devuelve el error y listas vacías. */
export async function cargarMapa(supabase: SupabaseClient<Database>): Promise<DatosMapa> {
  const [plantas, estructura, ubicaciones, asignaciones] = await Promise.all([
    supabase.from('mapa_plantas').select('*').order('nivel'),
    supabase.from('mapa_estructura').select('*').order('id'),
    leerUbicaciones(supabase),
    traerTodo((desde, hasta) => supabase.from('producto_ubicaciones').select('ubicacion_id, estado, producto_id').order('producto_id').order('ubicacion_id').range(desde, hasta)),
  ])
  const error = plantas.error?.message ?? estructura.error?.message ?? ubicaciones.error ?? asignaciones.error?.message ?? null
  const conteos: DatosMapa['conteos'] = {}
  for (const a of asignaciones.data ?? []) {
    const c = (conteos[a.ubicacion_id] ??= { total: 0, porConfirmar: 0 })
    c.total++
    if (a.estado === 'por_confirmar') c.porConfirmar++
  }
  return {
    plantas: (plantas.data ?? []).map(p => ({
      ...p, ancho_m: Number(p.ancho_m), fondo_m: Number(p.fondo_m), altura_m: Number(p.altura_m),
      piso_x: n(p.piso_x), piso_y: n(p.piso_y), piso_ancho: n(p.piso_ancho), piso_fondo: n(p.piso_fondo),
    })),
    estructura: (estructura.data ?? []).map(e => ({
      ...e, tipo: e.tipo as Estructura['tipo'], x: Number(e.x), y: Number(e.y), ancho: Number(e.ancho), fondo: Number(e.fondo),
      alto: Number(e.alto), rotacion: Number(e.rotacion),
    })),
    ubicaciones: ubicaciones.data,
    conteos,
    error,
  }
}
