import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { traerTodo } from '@/lib/supabase/traer-todo'
import type { Estructura, Planta, Ubicacion } from '@/lib/mapa'

export interface DatosMapa {
  plantas: Planta[]
  estructura: Estructura[]
  ubicaciones: Ubicacion[]
  /** Productos por ubicación (solo la ubicación exacta) y cuántos de ellos están por confirmar */
  conteos: Record<string, { total: number; porConfirmar: number }>
  error: string | null
}

const n = (v: unknown) => (v == null ? null : Number(v))

/** Todo el mapa del local. Si falta la migración mapa_local, devuelve el error y listas vacías. */
export async function cargarMapa(supabase: SupabaseClient<Database>): Promise<DatosMapa> {
  const [plantas, estructura, ubicaciones, asignaciones] = await Promise.all([
    supabase.from('mapa_plantas').select('*').order('nivel'),
    supabase.from('mapa_estructura').select('*').order('id'),
    traerTodo((desde, hasta) => supabase.from('ubicaciones').select('*').eq('activo', true).order('id').range(desde, hasta)),
    traerTodo((desde, hasta) => supabase.from('producto_ubicaciones').select('ubicacion_id, estado, producto_id').order('producto_id').order('ubicacion_id').range(desde, hasta)),
  ])
  const error = plantas.error?.message ?? estructura.error?.message ?? ubicaciones.error?.message ?? asignaciones.error?.message ?? null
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
    ubicaciones: (ubicaciones.data ?? []).map(u => ({
      ...u, tipo: u.tipo as Ubicacion['tipo'], area: u.area as Ubicacion['area'], x: n(u.x), y: n(u.y), z: Number(u.z),
      ancho: n(u.ancho), fondo: n(u.fondo), alto: n(u.alto), rotacion: Number(u.rotacion),
    })),
    conteos,
    error,
  }
}
