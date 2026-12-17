// Configuración de la tienda web que se guarda en configuracion_negocio y la copia pasa a web.negocio.
// La tienda solo muestra lo que está aquí: sin horario no dice si está abierta, sin zonas no ofrece domicilio.

export interface Franja { abre: string; cierra: string }

export interface HorarioWeb {
  lunes_sabado: Franja | null
  domingo_festivo: Franja | null
}

export interface ZonaDomicilio { hasta_km: number; costo: number; minimo: number }

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

function leerFranja(v: unknown): Franja | null {
  if (!v || typeof v !== 'object') return null
  const { abre, cierra } = v as Record<string, unknown>
  return typeof abre === 'string' && typeof cierra === 'string' && HORA.test(abre) && HORA.test(cierra)
    ? { abre, cierra }
    : null
}

/** Lee lo guardado en la base; si no es un horario válido devuelve null. */
export function leerHorario(v: unknown): HorarioWeb | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const h = { lunes_sabado: leerFranja(o.lunes_sabado), domingo_festivo: leerFranja(o.domingo_festivo) }
  return h.lunes_sabado || h.domingo_festivo ? h : null
}

export function leerZonas(v: unknown): ZonaDomicilio[] {
  if (!Array.isArray(v)) return []
  return v
    .map(z => (z && typeof z === 'object' ? (z as Record<string, unknown>) : {}))
    .map(z => ({ hasta_km: Number(z.hasta_km), costo: Number(z.costo), minimo: Number(z.minimo) }))
    .filter(z => z.hasta_km > 0 && z.costo >= 0 && z.minimo >= 0)
}

/** "8 a. m.", "7:30 p. m." */
export function horaLegible(h: string): string {
  const m = minutos(h)
  const h24 = Math.floor(m / 60)
  const min = m % 60
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const sufijo = h24 < 12 ? 'a. m.' : 'p. m.'
  return `${h12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${sufijo}`
}

/** Texto que se guarda en horario_atencion para los recibos y la web. */
export function textoHorario(h: HorarioWeb): string {
  const parte = (nombre: string, f: Franja | null) =>
    // "p. m." ya termina en punto: no se agrega otro.
    (f ? `${nombre}, ${horaLegible(f.abre)} a ${horaLegible(f.cierra)}` : `${nombre}, cerrado`).replace(/\.?$/, '.')
  return `${parte('Lunes a sábado', h.lunes_sabado)} ${parte('Domingos y festivos', h.domingo_festivo)}`
}

/** Devuelve el primer problema encontrado, o null si todo está bien. */
export function revisarConfiguracion(url: string, h: HorarioWeb, zonas: ZonaDomicilio[]): string | null {
  if (url && !/^https:\/\/\S+$/.test(url)) return 'La dirección de la tienda debe empezar por https:// y no llevar espacios.'
  for (const [nombre, f] of [['lunes a sábado', h.lunes_sabado], ['domingos y festivos', h.domingo_festivo]] as const) {
    if (!f) continue
    if (!HORA.test(f.abre) || !HORA.test(f.cierra)) return `Revisa las horas de ${nombre}.`
    if (minutos(f.cierra) <= minutos(f.abre)) return `En ${nombre}, la hora de cierre debe ser después de la de apertura.`
  }
  let anterior = 0
  for (const [i, z] of zonas.entries()) {
    if (!(z.hasta_km > anterior)) return `La zona ${i + 1} debe llegar más lejos que la anterior (en km).`
    if (!Number.isInteger(z.costo) || z.costo < 0) return `El costo de la zona ${i + 1} debe ser un valor en pesos.`
    if (!Number.isInteger(z.minimo) || z.minimo < 0) return `El pedido mínimo de la zona ${i + 1} debe ser un valor en pesos.`
    anterior = z.hasta_km
  }
  return null
}

// Ubicación del local: con ella la base calcula la distancia al cliente y elige la zona de domicilio.
export interface PuntoMapa { lat: number; lng: number }

const enRango = (p: PuntoMapa) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180

/** Lee lo guardado en la base; si no es un punto válido devuelve null. */
export function leerPunto(v: unknown): PuntoMapa | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const p = { lat: Number(o.lat), lng: Number(o.lng) }
  return typeof o.lat === 'number' && typeof o.lng === 'number' && enRango(p) ? p : null
}

/**
 * Saca el punto de lo que pegue el usuario: "4.7110, -74.0721" o un enlace de Google Maps
 * que lleve las coordenadas (…/@4.7110,-74.0721,17z o …?q=4.7110,-74.0721).
 */
export function puntoDeTexto(texto: string): PuntoMapa | null {
  const m = texto.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/)
  if (!m) return null
  const p = { lat: Math.round(Number(m[1]) * 1e6) / 1e6, lng: Math.round(Number(m[2]) * 1e6) / 1e6 }
  return enRango(p) ? p : null
}

export const textoPunto = (p: PuntoMapa) => `${p.lat}, ${p.lng}`

/** Enlace gratuito de Google Maps que abre el punto (no usa ninguna clave ni servicio pago). */
export const enlaceMapa = (p: PuntoMapa) =>
  `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
