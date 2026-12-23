import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import type { Estructura, Planta, Ubicacion } from '@/lib/mapa'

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

type Conteos = Record<string, [total: number, porConfirmar: number]>

/** Lo que devuelve mapa_completo(): las ubicaciones vienen sin los campos vacíos ni los que tienen su valor por defecto */
export interface MapaCompacto {
  plantas: Planta[]
  estructura: Estructura[]
  ubicaciones: (Pick<Ubicacion, 'id' | 'codigo' | 'nombre' | 'tipo' | 'area' | 'planta_id'> & Partial<Ubicacion>)[]
  conteos: Conteos
  error?: string
}

const POR_DEFECTO = {
  padre_id: null, x: null, y: null, z: 0, ancho: null, fondo: null, alto: null, rotacion: 0, orden: 0, frente: null, cuerpo: null, color: null,
  forma: null, columnas: 1, descripcion: null, foto: null, es_partida: false, activo: true,
} satisfies Partial<Ubicacion>

const comoConteos = (c: Conteos): DatosMapa['conteos'] =>
  Object.fromEntries(Object.entries(c).map(([id, [total, porConfirmar]]) => [id, { total, porConfirmar }]))

export function expandirMapa(m: MapaCompacto): DatosMapa {
  return {
    plantas: m.plantas.map(p => ({ ...p, piso_x: p.piso_x ?? null, piso_y: p.piso_y ?? null, piso_ancho: p.piso_ancho ?? null, piso_fondo: p.piso_fondo ?? null })),
    estructura: m.estructura.map(e => ({ ...e, nombre: e.nombre ?? null, destino_planta_id: e.destino_planta_id ?? null })),
    ubicaciones: m.ubicaciones.map(u => ({ ...POR_DEFECTO, ...u })),
    conteos: comoConteos(m.conteos),
    error: m.error ?? null,
  }
}

/** Todo el mapa del local en una sola consulta (mapa_completo). Si falla, devuelve el error y listas vacías. */
export async function pedirMapa(supabase: SupabaseClient<Database>): Promise<MapaCompacto> {
  const { data, error } = await supabase.rpc('mapa_completo')
  return error || !data ? { plantas: [], estructura: [], ubicaciones: [], conteos: {}, error: error?.message ?? 'sin respuesta' } : data as unknown as MapaCompacto
}

export const cargarMapa = async (supabase: SupabaseClient<Database>): Promise<DatosMapa> => expandirMapa(await pedirMapa(supabase))

/** Vuelve a contar los productos de cada ubicación, sin traer otra vez el mapa */
export async function cargarConteos(supabase: SupabaseClient<Database>): Promise<DatosMapa['conteos'] | null> {
  const { data } = await supabase.rpc('mapa_conteos')
  return data ? comoConteos(data as unknown as Conteos) : null
}

// El mapa ya abierto se guarda mientras viva la pestaña: la ventana «¿Dónde está?» lo muestra al instante la segunda vez
const VIGENCIA = 10 * 60_000
let enMemoria: { mapa: DatosMapa; en: number } | null = null
let pidiendo: Promise<DatosMapa> | null = null

export function recordarMapa(mapa: DatosMapa) {
  if (!mapa.error) enMemoria = { mapa, en: Date.now() }
}

/** Solo en el navegador: el mapa de la memoria o, si no está o pasaron 10 minutos, uno nuevo */
export function mapaDelNavegador(supabase: SupabaseClient<Database>): Promise<DatosMapa> {
  if (enMemoria && Date.now() - enMemoria.en < VIGENCIA) return Promise.resolve(enMemoria.mapa)
  pidiendo ??= cargarMapa(supabase).then(m => { recordarMapa(m); return m }).finally(() => { pidiendo = null })
  return pidiendo
}
