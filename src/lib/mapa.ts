// Mapa del local: tipos, geometría y búsqueda de las ubicaciones (tablas mapa_plantas, mapa_estructura, ubicaciones y
// producto_ubicaciones; migración mapa_local, nota 45 de DATABASE.md) y el camino a pie desde la entrada hasta un mueble.
// Todo en metros: x a lo largo del frente (0 = izquierda vista desde la calle), y hacia el fondo (0 = fachada), z hacia
// arriba desde el piso de cada planta. Sin dependencias: lo usan el visor 3D, las páginas y las specs.

export type AreaUbicacion = 'almacen' | 'bodega'
export type TipoUbicacion =
  | 'zona' | 'estante' | 'gondola' | 'vitrina' | 'mostrador' | 'rack' | 'cajonera' | 'exhibidor'
  | 'pared' | 'piso' | 'nivel' | 'cajon' | 'canasta'
export type TipoEstructura = 'muro' | 'puerta' | 'escalera' | 'columna' | 'ventana' | 'baranda'

export interface Planta {
  id: string
  nombre: string
  nivel: number
  ancho_m: number
  fondo_m: number
  altura_m: number
  /** Parte del edificio con piso en esta planta; null = todo el edificio */
  piso_x?: number | null
  piso_y?: number | null
  piso_ancho?: number | null
  piso_fondo?: number | null
}

/** Rectángulo con piso de una planta */
export function pisoDe(p: Planta): { x: number; y: number; ancho: number; fondo: number } {
  return p.piso_ancho && p.piso_fondo
    ? { x: Number(p.piso_x ?? 0), y: Number(p.piso_y ?? 0), ancho: Number(p.piso_ancho), fondo: Number(p.piso_fondo) }
    : { x: 0, y: 0, ancho: Number(p.ancho_m), fondo: Number(p.fondo_m) }
}

export interface Estructura {
  id: string
  planta_id: string
  tipo: TipoEstructura
  nombre: string | null
  x: number
  y: number
  ancho: number
  fondo: number
  alto: number
  rotacion: number
  destino_planta_id: string | null
}

export interface Ubicacion {
  id: string
  codigo: string
  nombre: string
  tipo: TipoUbicacion
  area: AreaUbicacion
  planta_id: string
  padre_id: string | null
  x: number | null
  y: number | null
  z: number
  ancho: number | null
  fondo: number | null
  alto: number | null
  rotacion: number
  orden: number
  descripcion: string | null
  activo: boolean
}

export interface Caja {
  x: number
  y: number
  z: number
  ancho: number
  fondo: number
  alto: number
  rotacion: number
}

export const NOMBRE_AREA: Record<AreaUbicacion, string> = { almacen: 'Almacén', bodega: 'Bodega' }

export const NOMBRE_TIPO: Record<TipoUbicacion, string> = {
  zona: 'Zona', estante: 'Estante', gondola: 'Góndola', vitrina: 'Vitrina', mostrador: 'Mostrador', rack: 'Rack',
  cajonera: 'Cajonera', exhibidor: 'Exhibidor', pared: 'Pared', piso: 'Piso', nivel: 'Nivel', cajon: 'Cajón', canasta: 'Canasta',
}

/** Muebles: lo que ocupa espacio en el piso (no las zonas, que son áreas, ni los niveles o cajones, que van dentro) */
export const TIPOS_MUEBLE: TipoUbicacion[] = ['estante', 'gondola', 'vitrina', 'mostrador', 'rack', 'cajonera', 'exhibidor', 'pared', 'canasta']

export const esMueble = (u: Pick<Ubicacion, 'tipo'>) => TIPOS_MUEBLE.includes(u.tipo)

/** Mismo formato que la base: bloques de 1 a 4 letras mayúsculas o números separados por guion (ALM-A-E03-N2) */
export function codigoValido(codigo: string): boolean {
  return /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$/.test(codigo)
}

export const indexar = <T extends { id: string }>(lista: T[]) => new Map(lista.map(x => [x.id, x]))

/** Cadena de la zona al nivel: [zona, mueble, nivel] */
export function ancestros(u: Ubicacion, porId: Map<string, Ubicacion>): Ubicacion[] {
  const cadena: Ubicacion[] = [u]
  let actual = u
  for (let i = 0; i < 10 && actual.padre_id; i++) {
    const padre = porId.get(actual.padre_id)
    if (!padre) break
    cadena.unshift(padre)
    actual = padre
  }
  return cadena
}

/** «Almacén pasillo A › Estante 3 › Nivel 2», igual que ruta_ubicacion de la base */
export function rutaUbicacion(u: Ubicacion, porId: Map<string, Ubicacion>): string {
  return ancestros(u, porId).map(a => a.nombre).join(' › ')
}

/** Texto de productos.ubicacion: las rutas, primero el almacén y luego por código (igual que texto_ubicaciones_producto) */
export function textoUbicaciones(ids: string[], porId: Map<string, Ubicacion>): string | null {
  const lista = ids.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u)
  if (lista.length === 0) return null
  return lista
    .sort((a, b) => a.area.localeCompare(b.area) || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0))
    .map(u => rutaUbicacion(u, porId))
    .join(' / ')
}

/**
 * Caja de una ubicación en el modelo. Un nivel o un cajón sin posición propia toma el rectángulo del mueble que lo
 * contiene; su z es la altura del entrepaño y su alto, el espacio hasta el siguiente.
 */
export function cajaUbicacion(u: Ubicacion, porId: Map<string, Ubicacion>): Caja | null {
  const cadena = ancestros(u, porId).reverse()
  const conPosicion = cadena.find(a => a.x != null && a.y != null && a.ancho != null && a.fondo != null)
  if (!conPosicion) return null
  return {
    x: Number(conPosicion.x), y: Number(conPosicion.y),
    ancho: Number(conPosicion.ancho), fondo: Number(conPosicion.fondo),
    rotacion: Number(conPosicion.rotacion ?? 0),
    z: conPosicion === u ? Number(u.z ?? 0) : Number(u.z ?? 0),
    alto: Number(u.alto ?? conPosicion.alto ?? 0),
  }
}

/** Huella en el piso de una caja girada en múltiplos de 90° (sobre su centro): rectángulo alineado a los ejes */
export function huella(c: Pick<Caja, 'x' | 'y' | 'ancho' | 'fondo' | 'rotacion'>): { x1: number; y1: number; x2: number; y2: number } {
  const girada = Math.round(((c.rotacion % 180) + 180) % 180) === 90
  const ancho = girada ? c.fondo : c.ancho
  const fondo = girada ? c.ancho : c.fondo
  const cx = c.x + c.ancho / 2
  const cy = c.y + c.fondo / 2
  return { x1: cx - ancho / 2, y1: cy - fondo / 2, x2: cx + ancho / 2, y2: cy + fondo / 2 }
}

/** Hijos de cada ubicación, en su orden (orden y luego código) */
export function hijosPorPadre(ubicaciones: Ubicacion[]): Map<string | null, Ubicacion[]> {
  const mapa = new Map<string | null, Ubicacion[]>()
  for (const u of ubicaciones) {
    const lista = mapa.get(u.padre_id) ?? []
    lista.push(u)
    mapa.set(u.padre_id, lista)
  }
  for (const lista of mapa.values()) lista.sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
  return mapa
}

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Busca por código o por la ruta («pasillo a estante 3», «alm-a-e03»). Todas las palabras deben aparecer. */
export function buscarUbicaciones(texto: string, ubicaciones: Ubicacion[], porId: Map<string, Ubicacion>): Ubicacion[] {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return []
  return ubicaciones.filter(u => {
    const donde = normalizar(`${u.codigo} ${rutaUbicacion(u, porId)} ${NOMBRE_AREA[u.area]}`)
    return palabras.every(p => donde.includes(p))
  })
}

// ── Camino a pie ──────────────────────────────────────────────────────────────────────────────────────────────────
// Rejilla de 25 cm por planta: los muebles, muros y columnas son obstáculos. Se busca el camino más corto (A*) hasta la
// celda libre más cercana al mueble. Si el mueble está en otra planta, el camino pasa por la escalera.

export interface Punto { x: number; y: number }
export interface Tramo { planta_id: string; puntos: Punto[] }

const CELDA = 0.25

interface Rejilla { columnas: number; filas: number; bloqueada: Uint8Array }

function rejillaPlanta(planta: Planta, estructura: Estructura[], ubicaciones: Ubicacion[], porId: Map<string, Ubicacion>): Rejilla {
  const columnas = Math.max(1, Math.round(planta.ancho_m / CELDA))
  const filas = Math.max(1, Math.round(planta.fondo_m / CELDA))
  const bloqueada = new Uint8Array(columnas * filas)
  const bloquear = (h: ReturnType<typeof huella>) => {
    for (let c = Math.max(0, Math.floor(h.x1 / CELDA)); c < Math.min(columnas, Math.ceil(h.x2 / CELDA)); c++) {
      for (let f = Math.max(0, Math.floor(h.y1 / CELDA)); f < Math.min(filas, Math.ceil(h.y2 / CELDA)); f++) bloqueada[f * columnas + c] = 1
    }
  }
  for (const e of estructura) if (e.planta_id === planta.id && (e.tipo === 'muro' || e.tipo === 'columna' || e.tipo === 'baranda')) bloquear(huella(e))
  for (const u of ubicaciones) {
    if (u.planta_id !== planta.id || !u.activo || !esMueble(u)) continue
    const caja = cajaUbicacion(u, porId)
    if (caja) bloquear(huella(caja))
  }
  return { columnas, filas, bloqueada }
}

const celdaDe = (p: Punto, r: Rejilla) => ({
  c: Math.min(r.columnas - 1, Math.max(0, Math.floor(p.x / CELDA))),
  f: Math.min(r.filas - 1, Math.max(0, Math.floor(p.y / CELDA))),
})
const centro = (c: number, f: number): Punto => ({ x: (c + 0.5) * CELDA, y: (f + 0.5) * CELDA })

/** La celda libre más cercana a un punto (búsqueda en anillos) */
function libreCercana(p: Punto, r: Rejilla): { c: number; f: number } | null {
  const { c, f } = celdaDe(p, r)
  for (let radio = 0; radio < Math.max(r.columnas, r.filas); radio++) {
    let mejor: { c: number; f: number; d: number } | null = null
    for (let dc = -radio; dc <= radio; dc++) {
      for (let df = -radio; df <= radio; df++) {
        if (Math.max(Math.abs(dc), Math.abs(df)) !== radio) continue
        const cc = c + dc, ff = f + df
        if (cc < 0 || ff < 0 || cc >= r.columnas || ff >= r.filas || r.bloqueada[ff * r.columnas + cc]) continue
        const d = Math.hypot(centro(cc, ff).x - p.x, centro(cc, ff).y - p.y)
        if (!mejor || d < mejor.d) mejor = { c: cc, f: ff, d }
      }
    }
    if (mejor) return { c: mejor.c, f: mejor.f }
  }
  return null
}

/** A* en 8 direcciones (sin cortar esquinas); devuelve los puntos de giro */
function caminoEnRejilla(r: Rejilla, desde: { c: number; f: number }, hasta: { c: number; f: number }): Punto[] | null {
  const idx = (c: number, f: number) => f * r.columnas + c
  const total = r.columnas * r.filas
  const g = new Float64Array(total).fill(Infinity)
  const previo = new Int32Array(total).fill(-1)
  const cerrada = new Uint8Array(total)
  const abiertos: { i: number; puntaje: number }[] = []
  const h = (c: number, f: number) => Math.hypot(c - hasta.c, f - hasta.f)
  const inicio = idx(desde.c, desde.f)
  g[inicio] = 0
  abiertos.push({ i: inicio, puntaje: h(desde.c, desde.f) })
  const meta = idx(hasta.c, hasta.f)
  while (abiertos.length) {
    let k = 0
    for (let j = 1; j < abiertos.length; j++) if (abiertos[j].puntaje < abiertos[k].puntaje) k = j
    const { i } = abiertos.splice(k, 1)[0]
    if (i === meta) break
    if (cerrada[i]) continue
    cerrada[i] = 1
    const c = i % r.columnas, f = Math.floor(i / r.columnas)
    for (const [dc, df] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cc = c + dc, ff = f + df
      if (cc < 0 || ff < 0 || cc >= r.columnas || ff >= r.filas) continue
      const j = idx(cc, ff)
      if (r.bloqueada[j] || cerrada[j]) continue
      if (dc && df && (r.bloqueada[idx(c + dc, f)] || r.bloqueada[idx(c, f + df)])) continue
      const costo = g[i] + (dc && df ? Math.SQRT2 : 1)
      if (costo < g[j]) {
        g[j] = costo
        previo[j] = i
        abiertos.push({ i: j, puntaje: costo + h(cc, ff) })
      }
    }
  }
  if (g[meta] === Infinity) return null
  const celdas: number[] = []
  for (let i = meta; i !== -1; i = previo[i]) celdas.unshift(i)
  // Solo los puntos donde cambia la dirección
  const puntos: Punto[] = []
  for (let n = 0; n < celdas.length; n++) {
    const a = celdas[n - 1], b = celdas[n], d = celdas[n + 1]
    const giro = a === undefined || d === undefined || (b - a) !== (d - b)
    if (giro) puntos.push(centro(b % r.columnas, Math.floor(b / r.columnas)))
  }
  return puntos
}

/** Largo de un camino en metros */
export function largoCamino(puntos: Punto[]): number {
  let total = 0
  for (let i = 1; i < puntos.length; i++) total += Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y)
  return total
}

/** Punto de partida: la puerta de entrada del primer piso (o el centro de la fachada) */
export function puntoEntrada(plantas: Planta[], estructura: Estructura[]): { planta_id: string; punto: Punto } | null {
  const primera = [...plantas].sort((a, b) => a.nivel - b.nivel)[0]
  if (!primera) return null
  const puertas = estructura.filter(e => e.planta_id === primera.id && e.tipo === 'puerta')
  const puerta = puertas.find(e => /entrada/i.test(e.nombre ?? '')) ?? puertas[0]
  if (!puerta) return { planta_id: primera.id, punto: { x: primera.ancho_m / 2, y: 0.4 } }
  const h = huella(puerta)
  return { planta_id: primera.id, punto: { x: (h.x1 + h.x2) / 2, y: (h.y1 + h.y2) / 2 } }
}

/**
 * Camino a pie desde la entrada hasta una ubicación: un tramo por planta. Si la ubicación está en otra planta, el
 * primer tramo llega a la escalera que lleva a esa planta y el segundo sale de la misma escalera.
 */
export function caminoHasta(
  destino: Ubicacion,
  plantas: Planta[],
  estructura: Estructura[],
  ubicaciones: Ubicacion[],
  porId: Map<string, Ubicacion>,
  desde?: { planta_id: string; punto: Punto },
): Tramo[] | null {
  const inicio = desde ?? puntoEntrada(plantas, estructura)
  const caja = cajaUbicacion(destino, porId)
  if (!inicio || !caja) return null
  const h = huella(caja)
  const objetivo = { x: (h.x1 + h.x2) / 2, y: (h.y1 + h.y2) / 2 }
  const plantaPorId = indexar(plantas)

  const tramo = (planta_id: string, a: Punto, b: Punto): Tramo | null => {
    const planta = plantaPorId.get(planta_id)
    if (!planta) return null
    const r = rejillaPlanta(planta, estructura, ubicaciones, porId)
    const ca = libreCercana(a, r), cb = libreCercana(b, r)
    if (!ca || !cb) return null
    const puntos = caminoEnRejilla(r, ca, cb)
    return puntos ? { planta_id, puntos } : null
  }

  if (inicio.planta_id === destino.planta_id) {
    const t = tramo(destino.planta_id, inicio.punto, objetivo)
    return t ? [t] : null
  }
  const escalera = estructura.find(e => e.tipo === 'escalera' && e.planta_id === inicio.planta_id && e.destino_planta_id === destino.planta_id)
  if (!escalera) return null
  const he = huella(escalera)
  const pie = { x: (he.x1 + he.x2) / 2, y: (he.y1 + he.y2) / 2 }
  const t1 = tramo(inicio.planta_id, inicio.punto, pie)
  const t2 = tramo(destino.planta_id, pie, objetivo)
  return t1 && t2 ? [t1, t2] : null
}
