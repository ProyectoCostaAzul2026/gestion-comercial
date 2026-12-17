import type { EstiloBanner } from '@/campanas/Campana'

// Portada de la tienda web: franja de aviso, banners, días especiales y orden de las categorías.
// Se guarda en configuracion_negocio (web_aviso, web_banners, web_dias_especiales, web_categorias) y la copia lo pasa a
// web.negocio (migración web_portada_avisos). La tienda vuelve a revisar todo antes de mostrarlo.

export type TonoAviso = 'info' | 'oferta' | 'alerta'

export const TONOS_AVISO: { id: TonoAviso; etiqueta: string; muestra: string }[] = [
  { id: 'info', etiqueta: 'Informativo', muestra: 'bg-[#0368b6] text-white' },
  { id: 'oferta', etiqueta: 'Oferta', muestra: 'bg-[#12263a] text-[#fedb03]' },
  { id: 'alerta', etiqueta: 'Importante', muestra: 'bg-[#ce0d00] text-white' },
]

export interface AvisoWeb {
  mensaje: string
  enlace: string | null
  tono: TonoAviso
  desde: string | null
  hasta: string | null
  activo: boolean
}

export interface BannerWeb {
  estilo: EstiloBanner
  boton: string | null
  id: string
  titulo: string
  texto: string | null
  imagen_url: string | null
  enlace: string | null
  desde: string | null
  hasta: string | null
  activo: boolean
}

/** Un día con otro horario. Sin horas = cerrado todo el día. */
export interface DiaEspecial {
  fecha: string
  abre: string | null
  cierra: string | null
  nota: string | null
}

export interface CategoriaWeb { id: string; portada: boolean }

export const LIMITES = { mensaje: 160, titulo: 70, texto: 140, nota: 60, banners: 6, dias: 60 } as const

/** Cuántas categorías salen en la portada de la tienda si no se elige ninguna. */
export const CATEGORIAS_PORTADA_POR_DEFECTO = 10

const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

const texto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
const fecha = (v: unknown) => (typeof v === 'string' && FECHA.test(v) ? v : null)
const hora = (v: unknown) => (typeof v === 'string' && HORA.test(v) ? v : null)

/**
 * Un enlace sirve si es una página de la tienda ("/catalogo/…") o una dirección https. Nada de "//otro-sitio",
 * javascript: ni espacios.
 */
export function enlaceValido(v: string): boolean {
  if (/\s/.test(v)) return false
  if (v.startsWith('/')) return !v.startsWith('//') && !v.includes('\\')
  return /^https:\/\/[^/\s]+\.[^/\s]+/.test(v)
}

const enlace = (v: unknown) => {
  const t = texto(v, 300)
  return t && enlaceValido(t) ? t : null
}

export function leerAviso(v: unknown): AvisoWeb | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const mensaje = texto(o.mensaje, LIMITES.mensaje)
  if (!mensaje) return null
  const tono = TONOS_AVISO.some(t => t.id === o.tono) ? (o.tono as TonoAviso) : 'info'
  return { mensaje, enlace: enlace(o.enlace), tono, desde: fecha(o.desde), hasta: fecha(o.hasta), activo: o.activo !== false }
}

const idBanner = (b: Record<string, unknown>, i: number) => texto(b.id, 60) ?? `banner-${i}`

/** Conserva los campos originales y fija los IDs de anuncios antiguos antes de cambiar su posición. */
export function retirarBanner(valor: unknown, id: string): unknown[] | null {
  if (!Array.isArray(valor)) return null
  const restantes = valor.flatMap((b, i) => {
    if (!b || typeof b !== 'object' || !texto(b.titulo, LIMITES.titulo)) return [b]
    const actual = idBanner(b, i)
    if (actual === id) return []
    return [texto(b.id, 60) ? b : { ...b, id: actual }]
  })
  return restantes.length === valor.length - 1 ? restantes : null
}

export function leerBanners(v: unknown): BannerWeb[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((b, i): BannerWeb[] => {
    if (!b || typeof b !== 'object') return []
    const o = b as Record<string, unknown>
    const titulo = texto(o.titulo, LIMITES.titulo)
    if (!titulo) return []
    const imagen = texto(o.imagen_url, 500)
    return [{
      id: idBanner(o, i),
      estilo: o.estilo === 'azul' || o.estilo === 'noche' ? o.estilo : 'sol',
      boton: texto(o.boton, 24),
      titulo,
      texto: texto(o.texto, LIMITES.texto),
      imagen_url: imagen && /^https:\/\//.test(imagen) ? imagen : null,
      enlace: enlace(o.enlace),
      desde: fecha(o.desde),
      hasta: fecha(o.hasta),
      activo: o.activo !== false,
    }]
  }).slice(0, LIMITES.banners)
}

export function leerDiasEspeciales(v: unknown): DiaEspecial[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((d): DiaEspecial[] => {
    if (!d || typeof d !== 'object') return []
    const o = d as Record<string, unknown>
    const f = fecha(o.fecha)
    if (!f) return []
    const abre = hora(o.abre)
    const cierra = hora(o.cierra)
    const conHoras = abre && cierra && cierra > abre
    return [{ fecha: f, abre: conHoras ? abre : null, cierra: conHoras ? cierra : null, nota: texto(o.nota, LIMITES.nota) }]
  }).sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export function leerCategoriasWeb(v: unknown): CategoriaWeb[] {
  if (!Array.isArray(v)) return []
  const vistos = new Set<string>()
  return v.flatMap((c): CategoriaWeb[] => {
    if (!c || typeof c !== 'object') return []
    const o = c as Record<string, unknown>
    if (typeof o.id !== 'string' || vistos.has(o.id)) return []
    vistos.add(o.id)
    return [{ id: o.id, portada: o.portada === true }]
  })
}

/** Fecha de hoy en Bogotá (UTC−5 todo el año) como "AAAA-MM-DD". */
export function hoyBogota(ahora = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10)
}

/** El día final también cuenta, por eso se suma un día menos. */
export function semanaDesdeHoy(ahora = new Date(), dias = 7) {
  const desde = hoyBogota(ahora)
  const fin = new Date(desde + 'T12:00:00Z')
  fin.setUTCDate(fin.getUTCDate() + dias - 1)
  return { desde, hasta: fin.toISOString().slice(0, 10) }
}

/** Si algo con fechas y "activo" sale hoy en la tienda. */
export function vigente(x: { activo: boolean; desde: string | null; hasta: string | null }, hoy = hoyBogota()): boolean {
  return x.activo && (!x.desde || x.desde <= hoy) && (!x.hasta || x.hasta >= hoy)
}

/** Explica en palabras cuándo sale: "Sale hoy", "Desde el 20 dic.", "Terminó el 31 dic.", "Apagado". */
export function estadoVigencia(x: { activo: boolean; desde: string | null; hasta: string | null }, hoy = hoyBogota()) {
  if (!x.activo) return { texto: 'Apagado', tono: 'apagado' as const }
  if (x.desde && x.desde > hoy) return { texto: `Sale desde el ${fechaCorta(x.desde)}`, tono: 'espera' as const }
  if (x.hasta && x.hasta < hoy) return { texto: `Terminó el ${fechaCorta(x.hasta)}`, tono: 'apagado' as const }
  return { texto: x.hasta ? `En la tienda hasta el ${fechaCorta(x.hasta)}` : 'En la tienda', tono: 'activo' as const }
}

const MESES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** "20 dic." */
export function fechaCorta(f: string): string {
  return `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`
}

/** "jueves 25 dic." */
export function fechaConDia(f: string): string {
  const d = new Date(`${f}T12:00:00Z`)
  return `${DIAS[d.getUTCDay()]} ${fechaCorta(f)}`
}

/** Primer problema del aviso, o null. */
export function revisarAviso(a: AvisoWeb): string | null {
  if (!a.mensaje.trim()) return 'Escribe el mensaje de la franja.'
  if (a.mensaje.length > LIMITES.mensaje) return `El mensaje puede tener hasta ${LIMITES.mensaje} letras.`
  if (a.enlace && !enlaceValido(a.enlace)) return 'El enlace debe ser una página de la tienda (empieza por /) o una dirección https://.'
  if (a.desde && a.hasta && a.hasta < a.desde) return 'La fecha final de la franja debe ser después de la inicial.'
  return null
}

export function revisarBanners(lista: BannerWeb[]): string | null {
  if (lista.length > LIMITES.banners) return `Puede haber hasta ${LIMITES.banners} banners.`
  for (const [i, b] of lista.entries()) {
    const n = `banner ${i + 1}`
    if (!b.titulo.trim()) return `Escribe el título del ${n}.`
    if (b.enlace && !enlaceValido(b.enlace)) return `El enlace del ${n} debe empezar por / o por https://.`
    if (b.desde && b.hasta && b.hasta < b.desde) return `En el ${n}, la fecha final debe ser después de la inicial.`
  }
  return null
}

export function revisarDias(lista: DiaEspecial[]): string | null {
  if (lista.length > LIMITES.dias) return `Puede haber hasta ${LIMITES.dias} días especiales.`
  const vistos = new Set<string>()
  for (const d of lista) {
    if (!FECHA.test(d.fecha)) return 'Revisa las fechas de los días especiales.'
    if (vistos.has(d.fecha)) return `El ${fechaCorta(d.fecha)} está dos veces.`
    vistos.add(d.fecha)
    if ((d.abre && !d.cierra) || (!d.abre && d.cierra)) return `El ${fechaCorta(d.fecha)} necesita hora de abrir y de cerrar, o ninguna si cierra.`
    if (d.abre && d.cierra && d.cierra <= d.abre) return `El ${fechaCorta(d.fecha)}, la hora de cierre debe ser después de la de apertura.`
  }
  return null
}

/**
 * Ordena las categorías como se guardaron; las que no estén en la lista van al final, de la que tiene más productos a
 * la que tiene menos (el orden que la tienda usaba antes). Si nadie eligió portada, salen las primeras diez.
 * La tienda hace la misma cuenta en src/datos/catalogo.ts.
 */
export function ordenarCategorias<T extends { id: string; nombre: string; productos: number }>(todas: T[], guardado: CategoriaWeb[]) {
  const pos = new Map(guardado.map((c, i) => [c.id, i]))
  const enPortada = new Set(guardado.filter(c => c.portada).map(c => c.id))
  const ordenadas = [...todas].sort((a, b) => {
    const pa = pos.get(a.id) ?? Infinity
    const pb = pos.get(b.id) ?? Infinity
    if (pa !== pb) return pa - pb
    return b.productos - a.productos || a.nombre.localeCompare(b.nombre, 'es')
  })
  const nadie = enPortada.size === 0
  return ordenadas.map((c, i) => ({ ...c, portada: nadie ? i < CATEGORIAS_PORTADA_POR_DEFECTO : enPortada.has(c.id) }))
}
