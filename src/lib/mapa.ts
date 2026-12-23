// Mapa del local: tipos, geometría y búsqueda de las ubicaciones (tablas mapa_plantas, mapa_estructura, ubicaciones y
// producto_ubicaciones; migración mapa_local, nota 45 de DATABASE.md) y el camino a pie desde la entrada hasta un mueble.
// Todo en metros: x a lo largo del frente (0 = izquierda vista desde la calle), y hacia el fondo (0 = fachada), z hacia
// arriba desde el piso de cada planta. Sin dependencias: lo usan el visor 3D, las páginas y las specs.

export type AreaUbicacion = 'almacen' | 'bodega'
export type TipoUbicacion =
  | 'zona' | 'estante' | 'gondola' | 'vitrina' | 'mostrador' | 'rack' | 'cajonera' | 'exhibidor'
  | 'pared' | 'piso' | 'canasta' | 'nivel' | 'casilla'
/** Hacia dónde mira el mueble: fachada (a la calle), fondo, derecha (hacia x mayor) o izquierda */
export type Frente = 'fachada' | 'fondo' | 'izquierda' | 'derecha'
export type Cuerpo =
  | 'abierto' | 'cerrado' | 'vitrina' | 'cajonera' | 'gondola' | 'mesa' | 'panel' | 'repisa' | 'tubos' | 'carretes'
  | 'canasta' | 'colgado' | 'piso'
export type FormaNivel =
  | 'entrepano' | 'casillas' | 'gavetas' | 'bandeja' | 'cajones' | 'vidrio' | 'ganchos' | 'tubos' | 'carretes' | 'canasta'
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
  /** Nivel: su número; casilla: su columna, de izquierda a derecha visto de frente */
  orden: number
  /** Mueble: hacia dónde mira, cómo está armado y su color */
  frente: Frente | null
  cuerpo: Cuerpo | null
  color: string | null
  /** Nivel: qué hay sobre el entrepaño y en cuántas casillas se divide */
  forma: FormaNivel | null
  columnas: number
  descripcion: string | null
  foto: string | null
  /** De aquí sale el recorrido cuando no se elige otro punto (uno solo en todo el mapa) */
  es_partida: boolean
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
  cajonera: 'Cajonera', exhibidor: 'Exhibidor', pared: 'Panel', piso: 'Piso', nivel: 'Nivel', casilla: 'Casilla', canasta: 'Canasta',
}

/** Lo que guarda mercancía: muebles, paneles y arrumes en el piso (no las zonas, ni los niveles o casillas, que van dentro) */
export const esMueble = (u: Pick<Ubicacion, 'tipo'>) => u.tipo !== 'zona' && u.tipo !== 'nivel' && u.tipo !== 'casilla'

/** Mismo formato que la base: bloques de 1 a 4 letras mayúsculas o números separados por guion (ALM-A-E03-N2) */
export function codigoValido(codigo: string): boolean {
  return /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$/.test(codigo)
}

export const indexar = <T extends { id: string }>(lista: T[]) => new Map(lista.map(x => [x.id, x]))

/** Cadena de la zona a la casilla: [zona, subzona, mueble, nivel, casilla] */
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

/** El mueble de una ubicación (ella misma, si es un mueble) */
export function muebleDe(u: Ubicacion, porId: Map<string, Ubicacion>): Ubicacion | null {
  return ancestros(u, porId).reverse().find(esMueble) ?? null
}

/** «Almacén › Pasillo A › Estante 3 › Nivel 2», igual que ruta_ubicacion de la base */
export function rutaUbicacion(u: Ubicacion, porId: Map<string, Ubicacion>): string {
  return ancestros(u, porId).map(a => a.nombre).join(' › ')
}

/** «Estante 3, nivel 2, casilla 4»: el lugar sin las zonas, para títulos y listas */
export function lugarCorto(u: Ubicacion, porId: Map<string, Ubicacion>): string {
  const cadena = ancestros(u, porId)
  return cadena
    .filter((a, i) => a.tipo !== 'zona' || i === cadena.length - 1)
    .map(a => (a.tipo === 'nivel' || a.tipo === 'casilla' ? a.nombre.toLowerCase() : a.nombre))
    .join(', ')
}

/** Texto de productos.ubicacion: código y lugar, primero el almacén (igual que texto_ubicaciones_producto) */
export function textoUbicaciones(ids: string[], porId: Map<string, Ubicacion>): string | null {
  const lista = ids.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u)
  if (lista.length === 0) return null
  return lista
    .sort((a, b) => a.area.localeCompare(b.area) || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0))
    .map(u => `${u.codigo} ${lugarCorto(u, porId)}`)
    .join(' / ')
}

/** De ese texto, los muebles («ALM-A-E03 Estante 3»), para filtrar por mueble y no por cada casilla */
export function mueblesDelTexto(texto: string | null | undefined): string[] {
  if (!texto?.trim()) return []
  return texto.trim().split(' / ').map(parte => {
    const m = /^([A-Z0-9]{1,4}(?:-[A-Z0-9]{1,4})*?)(?:-N\d+)?(?:-C\d+)? (.+?)(?:, (?:nivel|casilla|gaveta|cajón) .*)?$/.exec(parte)
    return m ? `${m[1]} ${m[2]}` : parte
  })
}

/** A qué altura queda, en palabras, para quien lo va a buscar */
export function alturaEnPalabras(z: number, alto = 0): string {
  const h = z + Math.min(alto, 0.4) / 2
  const donde = h < 0.35 ? 'abajo, junto al piso' : h < 0.8 ? 'a la altura de la rodilla' : h < 1.15 ? 'a la altura de la cintura'
    : h < 1.5 ? 'a la altura del pecho' : h < 1.85 ? 'a la altura de los ojos' : 'arriba, hay que alcanzarlo con escalera'
  return donde
}

const FRENTE_ANCHO = (f: Frente) => f === 'fachada' || f === 'fondo'

/** Ancho del mueble visto de frente */
export function anchoFrente(m: Pick<Ubicacion, 'ancho' | 'fondo' | 'frente'>): number {
  return Number(FRENTE_ANCHO(m.frente ?? 'fachada') ? m.ancho : m.fondo) || 0
}

/** Franja de una casilla (de la 1 a la N, de izquierda a derecha visto de frente) sobre el plano */
export function cajaCasilla(m: { x: number; y: number; ancho: number; fondo: number; frente: Frente | null }, columna: number, columnas: number) {
  const n = Math.max(1, columnas), k = Math.min(n, Math.max(1, columna))
  const paso = (FRENTE_ANCHO(m.frente ?? 'fachada') ? m.ancho : m.fondo) / n
  switch (m.frente ?? 'fachada') {
    // De frente a un mueble que mira a la calle, la izquierda es la x menor; si mira al fondo, la mayor
    case 'fachada': return { x: m.x + (k - 1) * paso, y: m.y, ancho: paso, fondo: m.fondo }
    case 'fondo': return { x: m.x + m.ancho - k * paso, y: m.y, ancho: paso, fondo: m.fondo }
    case 'derecha': return { x: m.x, y: m.y + (k - 1) * paso, ancho: m.ancho, fondo: paso }
    case 'izquierda': return { x: m.x, y: m.y + m.fondo - k * paso, ancho: m.ancho, fondo: paso }
  }
}

/**
 * Caja de una ubicación en el modelo. Un nivel toma el rectángulo del mueble que lo contiene y su propia altura; una
 * casilla, la parte del nivel que le toca según el frente del mueble y el número de casillas.
 */
export function cajaUbicacion(u: Ubicacion, porId: Map<string, Ubicacion>): Caja | null {
  const cadena = ancestros(u, porId).reverse()
  const base = cadena.find(a => a.x != null && a.y != null && a.ancho != null && a.fondo != null)
  if (!base) return null
  const rect = { x: Number(base.x), y: Number(base.y), ancho: Number(base.ancho), fondo: Number(base.fondo) }
  const rotacion = Number(base.rotacion ?? 0)
  if (u.tipo === 'casilla' && base !== u) {
    const nivel = u.padre_id ? porId.get(u.padre_id) : null
    return {
      ...cajaCasilla({ ...rect, frente: base.frente }, u.orden, nivel?.columnas ?? 1), rotacion,
      z: Number(nivel?.z ?? 0), alto: Number(nivel?.alto ?? base.alto ?? 0),
    }
  }
  return { ...rect, rotacion, z: Number(u.z ?? 0), alto: Number(u.alto ?? base.alto ?? 0) }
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
  const exacto = texto.trim().toUpperCase()
  const profundidad = (u: Ubicacion) => u.codigo.split('-').length
  return ubicaciones
    .filter(u => {
      const donde = normalizar(`${u.codigo} ${rutaUbicacion(u, porId)} ${NOMBRE_AREA[u.area]}`)
      return palabras.every(p => donde.includes(p))
    })
    // Primero el código exacto y luego lo más general: el estante antes que sus niveles y casillas
    .sort((a, b) => Number(b.codigo === exacto) - Number(a.codigo === exacto) || profundidad(a) - profundidad(b)
      || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
}

// ── Camino a pie ──────────────────────────────────────────────────────────────────────────────────────────────────
// Rejilla de 10 cm por planta. Muros, columnas, barandas, escaleras y muebles son obstáculos; las puertas abren el muro y
// lo que cuelga por encima de la cabeza no estorba. Caminar pegado a los muebles cuesta un poco más, para que el camino
// vaya por la mitad del pasillo. Se prueban todas las entradas y todas las escaleras y queda el camino más corto.

export interface Punto { x: number; y: number }
/** Lo que se camina en una planta; `escalera` es la que se toma al terminar el tramo, y `sube`, hacia dónde */
export interface Tramo { planta_id: string; puntos: Punto[]; escalera?: string | null; sube?: boolean }

const CELDA = 0.1
const HOLGURA = 0.08 // lo que se separa el cuerpo de un mueble
const ALTURA_LIBRE = 1.2 // un mueble que empieza más arriba cuelga: se pasa por debajo
const ALCANCE = 1.3 // hasta dónde se estira el brazo desde el último paso
const AREA_MINIMA = 3 // m² que debe abrir una entrada: una reja con vitrinas detrás no lleva a ninguna parte

interface Rejilla { columnas: number; filas: number; bloqueada: Uint8Array; costo: Float32Array }

/** ¿El mueble cuelga (panel alto, canasta del techo, repisa sobre el paso)? */
export function cuelga(mueble: Ubicacion, niveles: Ubicacion[]): boolean {
  return niveles.length > 0 && Math.min(...niveles.map(n => Number(n.z))) > ALTURA_LIBRE
}

function crearRejilla(planta: Planta, estructura: Estructura[], ubicaciones: Ubicacion[], hijos: Map<string | null, Ubicacion[]>): Rejilla {
  const columnas = Math.max(1, Math.round(planta.ancho_m / CELDA))
  const filas = Math.max(1, Math.round(planta.fondo_m / CELDA))
  const bloqueada = new Uint8Array(columnas * filas)
  const marcar = (h: ReturnType<typeof huella>, margen: number, valor: 0 | 1) => {
    for (let c = Math.max(0, Math.floor((h.x1 - margen) / CELDA)); c < Math.min(columnas, Math.ceil((h.x2 + margen) / CELDA)); c++) {
      for (let f = Math.max(0, Math.floor((h.y1 - margen) / CELDA)); f < Math.min(filas, Math.ceil((h.y2 + margen) / CELDA)); f++) {
        const x = (c + 0.5) * CELDA, y = (f + 0.5) * CELDA
        if (x > h.x1 - margen && x < h.x2 + margen && y > h.y1 - margen && y < h.y2 + margen) bloqueada[f * columnas + c] = valor
      }
    }
  }
  const aqui = estructura.filter(e => e.planta_id === planta.id)
  for (const e of aqui) if (e.tipo === 'muro') marcar(huella(e), HOLGURA, 1)
  // La puerta abre el muro a lo grueso (con la holgura del muro) y a lo ancho queda el vano menos el cuerpo
  for (const e of aqui) {
    if (e.tipo !== 'puerta') continue
    const h = huella(e)
    const aLoAncho = h.x2 - h.x1 >= h.y2 - h.y1
    marcar(aLoAncho ? { x1: h.x1 + HOLGURA, x2: h.x2 - HOLGURA, y1: h.y1 - 0.12, y2: h.y2 + 0.12 } : { x1: h.x1 - 0.12, x2: h.x2 + 0.12, y1: h.y1 + HOLGURA, y2: h.y2 - HOLGURA }, 0, 0)
  }
  for (const e of aqui) if (e.tipo === 'columna' || e.tipo === 'baranda') marcar(huella(e), 0.02, 1)
  // La escalera no se cruza caminando: abajo es el macizo y arriba, el hueco
  for (const e of estructura) if (e.tipo === 'escalera' && (e.planta_id === planta.id || e.destino_planta_id === planta.id)) marcar(huella(e), 0, 1)
  for (const u of ubicaciones) {
    if (u.planta_id !== planta.id || !u.activo || !esMueble(u) || u.x == null || u.y == null) continue
    if (cuelga(u, hijos.get(u.id) ?? [])) continue
    marcar(huella({ x: Number(u.x), y: Number(u.y), ancho: Number(u.ancho), fondo: Number(u.fondo), rotacion: Number(u.rotacion ?? 0) }), HOLGURA, 1)
  }
  // Fuera del piso de la planta no hay por dónde caminar
  const piso = pisoDe(planta)
  for (let c = 0; c < columnas; c++) for (let f = 0; f < filas; f++) {
    const x = (c + 0.5) * CELDA, y = (f + 0.5) * CELDA
    if (x < piso.x || x > piso.x + piso.ancho || y < piso.y || y > piso.y + piso.fondo) bloqueada[f * columnas + c] = 1
  }
  // Costo por cercanía: 1,8 pegado a algo, 1 a partir de 40 cm
  const costo = new Float32Array(columnas * filas).fill(1)
  let borde: number[] = []
  const vista = new Uint8Array(bloqueada)
  for (let i = 0; i < bloqueada.length; i++) if (bloqueada[i]) borde.push(i)
  for (let d = 1; d <= 4; d++) {
    const siguiente: number[] = []
    for (const i of borde) {
      const c = i % columnas, f = (i - c) / columnas
      for (const [dc, df] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, ff = f + df
        if (cc < 0 || ff < 0 || cc >= columnas || ff >= filas) continue
        const j = ff * columnas + cc
        if (vista[j]) continue
        vista[j] = 1
        costo[j] = 1 + (5 - d) * 0.2
        siguiente.push(j)
      }
    }
    borde = siguiente
  }
  return { columnas, filas, bloqueada, costo }
}

const centro = (i: number, r: Rejilla): Punto => ({ x: (i % r.columnas + 0.5) * CELDA, y: (Math.floor(i / r.columnas) + 0.5) * CELDA })

/** Celda libre más cercana a un punto, sin pasar de `alcance` metros */
function libreCercana(p: Punto, r: Rejilla, alcance: number): number | null {
  let mejor: number | null = null, menor = alcance
  const radio = Math.ceil(alcance / CELDA), c0 = Math.floor(p.x / CELDA), f0 = Math.floor(p.y / CELDA)
  for (let c = Math.max(0, c0 - radio); c <= Math.min(r.columnas - 1, c0 + radio); c++) {
    for (let f = Math.max(0, f0 - radio); f <= Math.min(r.filas - 1, f0 + radio); f++) {
      const i = f * r.columnas + c
      if (r.bloqueada[i]) continue
      const q = centro(i, r), d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < menor) { menor = d; mejor = i }
    }
  }
  return mejor
}

interface Alcanzado { distancia: Float64Array; previo: Int32Array }

/** Dijkstra desde una celda a todo lo que se puede alcanzar a pie (8 direcciones, sin cortar esquinas) */
function alcanzar(r: Rejilla, inicio: number): Alcanzado {
  const total = r.columnas * r.filas
  const distancia = new Float64Array(total).fill(Infinity)
  const previo = new Int32Array(total).fill(-1)
  const lista = new Uint8Array(total)
  // Montículo binario de [distancia, celda]
  const m: [number, number][] = [[0, inicio]]
  const meter = (e: [number, number]) => {
    let i = m.push(e) - 1
    while (i > 0) { const p = (i - 1) >> 1; if (m[p][0] <= m[i][0]) break; [m[p], m[i]] = [m[i], m[p]]; i = p }
  }
  const sacar = () => {
    const primero = m[0], ultimo = m.pop()!
    if (m.length) {
      m[0] = ultimo
      for (let i = 0; ;) {
        const a = 2 * i + 1, b = a + 1
        let k = i
        if (a < m.length && m[a][0] < m[k][0]) k = a
        if (b < m.length && m[b][0] < m[k][0]) k = b
        if (k === i) break
        ;[m[k], m[i]] = [m[i], m[k]]
        i = k
      }
    }
    return primero
  }
  distancia[inicio] = 0
  while (m.length) {
    const [d, i] = sacar()
    if (lista[i]) continue
    lista[i] = 1
    const c = i % r.columnas, f = (i - c) / r.columnas
    for (let dc = -1; dc <= 1; dc++) for (let df = -1; df <= 1; df++) {
      if (!dc && !df) continue
      const cc = c + dc, ff = f + df
      if (cc < 0 || ff < 0 || cc >= r.columnas || ff >= r.filas) continue
      const j = ff * r.columnas + cc
      if (r.bloqueada[j] || lista[j]) continue
      if (dc && df && (r.bloqueada[f * r.columnas + cc] || r.bloqueada[ff * r.columnas + c])) continue
      const nueva = d + (dc && df ? Math.SQRT2 : 1) * r.costo[j]
      if (nueva < distancia[j]) { distancia[j] = nueva; previo[j] = i; meter([nueva, j]) }
    }
  }
  return { distancia, previo }
}

/**
 * Dónde se para quien sale de un punto: la celda libre más cercana desde la que se puede caminar de verdad (no el hueco
 * entre una reja y la vitrina que tiene detrás)
 */
function celdaDeSalida(p: Punto, r: Rejilla, alcance: number): { celda: number; a: Alcanzado } | null {
  const libre = { ...r, bloqueada: new Uint8Array(r.bloqueada) }
  for (;;) {
    const celda = libreCercana(p, libre, alcance)
    if (celda == null) return null
    const a = alcanzar(r, celda)
    let n = 0
    for (let i = 0; i < a.distancia.length; i++) if (a.distancia[i] < Infinity) { n++; libre.bloqueada[i] = 1 }
    if (n * CELDA * CELDA >= AREA_MINIMA) return { celda, a }
  }
}

/** Celda alcanzada más cercana a un punto, sin pasar del alcance */
function alcanzadaCercana(p: Punto, r: Rejilla, a: Alcanzado, alcance: number): number | null {
  let mejor: number | null = null, menor = alcance
  for (let i = 0; i < a.distancia.length; i++) {
    if (a.distancia[i] === Infinity) continue
    const q = centro(i, r), d = Math.hypot(q.x - p.x, q.y - p.y)
    if (d < menor) { menor = d; mejor = i }
  }
  return mejor
}

/** Los puntos de giro hasta una celda, quitando los quiebres que se pueden atajar en línea recta */
function puntosHasta(r: Rejilla, a: Alcanzado, meta: number): Punto[] {
  const celdas: number[] = []
  for (let i = meta; i !== -1; i = a.previo[i]) celdas.unshift(i)
  const libre = (p: Punto, q: Punto) => {
    const pasos = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (CELDA / 2)))
    for (let k = 0; k <= pasos; k++) {
      const c = Math.floor((p.x + ((q.x - p.x) * k) / pasos) / CELDA), f = Math.floor((p.y + ((q.y - p.y) * k) / pasos) / CELDA)
      // Un atajo no puede pegarse a un mueble más de lo necesario
      if (r.bloqueada[f * r.columnas + c]) return false
    }
    return true
  }
  const todos = celdas.map(i => centro(i, r))
  const puntos = [todos[0]]
  for (let i = 0; i < todos.length - 1;) {
    let j = Math.min(todos.length - 1, i + 12)
    while (j > i + 1 && !libre(todos[i], todos[j])) j--
    puntos.push(todos[j])
    i = j
  }
  // Une los tramos que siguen en la misma dirección
  return puntos.filter((p, i) => {
    const antes = puntos[i - 1], despues = puntos[i + 1]
    if (!antes || !despues) return true
    return Math.abs((p.x - antes.x) * (despues.y - p.y) - (p.y - antes.y) * (despues.x - p.x)) > 1e-6
  })
}

/** Largo de un camino en metros */
export function largoCamino(puntos: Punto[]): number {
  let total = 0
  for (let i = 1; i < puntos.length; i++) total += Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y)
  return total
}

/** Puntos de partida: las puertas a la calle del primer piso (o el centro de la fachada, si no hay) */
export function entradas(plantas: Planta[], estructura: Estructura[]): { planta_id: string; punto: Punto; nombre: string | null }[] {
  const primera = [...plantas].sort((a, b) => a.nivel - b.nivel)[0]
  if (!primera) return []
  const lista = estructura
    .filter(e => e.planta_id === primera.id && e.tipo === 'puerta' && huella(e).y1 < 0.3)
    .map(e => { const h = huella(e); return { planta_id: primera.id, punto: { x: (h.x1 + h.x2) / 2, y: (h.y1 + h.y2) / 2 }, nombre: e.nombre } })
  return lista.length ? lista : [{ planta_id: primera.id, punto: { x: primera.ancho_m / 2, y: 0.4 }, nombre: null }]
}

const DIRECCION_ESCALERA: Record<number, Punto> = { 0: { x: 0, y: 1 }, 90: { x: -1, y: 0 }, 180: { x: 0, y: -1 }, 270: { x: 1, y: 0 } }

/** Dónde empieza y dónde termina una escalera, a un paso de su primer y su último escalón */
export function extremosEscalera(e: Estructura): { pie: Punto; cima: Punto } {
  const h = huella(e), giro = ((Math.round(Number(e.rotacion) / 90) * 90) % 360 + 360) % 360
  const d = DIRECCION_ESCALERA[giro] ?? DIRECCION_ESCALERA[0]
  const cx = (h.x1 + h.x2) / 2, cy = (h.y1 + h.y2) / 2
  const mitad = (d.x ? h.x2 - h.x1 : h.y2 - h.y1) / 2 + 0.25
  return { pie: { x: cx - d.x * mitad, y: cy - d.y * mitad }, cima: { x: cx + d.x * mitad, y: cy + d.y * mitad } }
}

/** Punto frente a una ubicación, a medio metro: ahí se para la persona */
export function puntoFrente(u: Ubicacion, porId: Map<string, Ubicacion>): Punto | null {
  const caja = cajaUbicacion(u, porId)
  if (!caja) return null
  const h = huella(caja), cx = (h.x1 + h.x2) / 2, cy = (h.y1 + h.y2) / 2
  switch (muebleDe(u, porId)?.frente) {
    case 'fachada': return { x: cx, y: h.y1 - 0.45 }
    case 'fondo': return { x: cx, y: h.y2 + 0.45 }
    case 'derecha': return { x: h.x2 + 0.45, y: cy }
    case 'izquierda': return { x: h.x1 - 0.45, y: cy }
    default: return { x: cx, y: cy }
  }
}

/** Hasta dónde se estira el brazo para una ubicación: a un arrume grande se llega a su borde, no a su centro */
function alcanceDe(u: Ubicacion, porId: Map<string, Ubicacion>): number {
  const caja = cajaUbicacion(u, porId)
  return ALCANCE + (caja && !muebleDe(u, porId)?.frente ? Math.max(caja.ancho, caja.fondo) / 2 : 0)
}

/** El punto de partida del mapa: el que marca la base; si no hay, null (se sale de las puertas a la calle) */
export function puntoPartida(ubicaciones: Ubicacion[]): Ubicacion | null {
  return ubicaciones.find(u => u.es_partida && u.activo) ?? null
}

/**
 * Camino a pie hasta una ubicación: un tramo por planta. Sale de `origen` si se elige una ubicación; si no, del punto de
 * partida del mapa, y si no hay, de las puertas a la calle. Puede subir y bajar escaleras (también para llegar a otro lado
 * del mismo piso). Null si no hay por dónde llegar.
 */
export function caminoHasta(
  destino: Ubicacion,
  plantas: Planta[],
  estructura: Estructura[],
  ubicaciones: Ubicacion[],
  porId: Map<string, Ubicacion>,
  origen?: Ubicacion | null,
): Tramo[] | null {
  const objetivo = puntoFrente(destino, porId)
  if (!objetivo) return null
  const alcance = alcanceDe(destino, porId)
  const salida = origen ?? puntoPartida(ubicaciones)
  const puntoSalida = salida && puntoFrente(salida, porId)
  const inicios = salida && puntoSalida
    ? [{ planta_id: salida.planta_id, punto: puntoSalida, alcance: alcanceDe(salida, porId) }]
    : entradas(plantas, estructura).map(e => ({ ...e, alcance: 0.35 }))

  const hijos = hijosPorPadre(ubicaciones)
  const plantaPorId = indexar(plantas)
  const rejillas = new Map<string, Rejilla | null>()
  const rejilla = (id: string) => {
    if (!rejillas.has(id)) { const p = plantaPorId.get(id); rejillas.set(id, p ? crearRejilla(p, estructura, ubicaciones, hijos) : null) }
    return rejillas.get(id) ?? null
  }
  const calculados = new Map<string, Alcanzado>()
  const desdeCelda = (planta: string, r: Rejilla, celda: number) => {
    const clave = `${planta}:${celda}`
    if (!calculados.has(clave)) calculados.set(clave, alcanzar(r, celda))
    return calculados.get(clave)!
  }

  let mejor: { largo: number; tramos: Tramo[] } | null = null
  const menorQue = (largo: number) => !mejor || largo < mejor.largo
  // Desde una celda: llegar al destino si está en esta planta, o tomar cada escalera que quede por usar
  const explorar = (planta: string, celda: number, largo: number, tramos: Tramo[], usadas: Set<string>, llegada: Punto | null) => {
    const r = rejilla(planta)
    if (!r || !menorQue(largo)) return
    const a = desdeCelda(planta, r, celda)
    const puntos = (meta: number) => [...(llegada ? [llegada] : []), ...puntosHasta(r, a, meta)]
    if (planta === destino.planta_id) {
      const meta = alcanzadaCercana(objetivo, r, a, alcance)
      if (meta != null && menorQue(largo + a.distancia[meta])) mejor = { largo: largo + a.distancia[meta], tramos: [...tramos, { planta_id: planta, puntos: puntos(meta) }] }
    }
    for (const e of estructura) {
      if (e.tipo !== 'escalera' || !e.destino_planta_id || usadas.has(e.id)) continue
      const sube = e.planta_id === planta
      if (!sube && e.destino_planta_id !== planta) continue
      const { pie, cima } = extremosEscalera(e)
      const [sale, llega, otra] = sube ? [pie, cima, e.destino_planta_id] : [cima, pie, e.planta_id]
      const meta = alcanzadaCercana(sale, r, a, 0.6)
      const r2 = rejilla(otra)
      const celda2 = r2 && libreCercana(llega, r2, 0.6)
      if (meta == null || celda2 == null) continue
      // Una escalera cansa más que caminar lo mismo en plano
      const escalones = Math.hypot(cima.x - pie.x, cima.y - pie.y) * 1.5
      explorar(otra, celda2, largo + a.distancia[meta] + escalones,
        [...tramos, { planta_id: planta, puntos: [...puntos(meta), sale], escalera: e.nombre ?? 'Escalera', sube }], new Set(usadas).add(e.id), llega)
    }
  }
  for (const inicio of inicios) {
    const r = rejilla(inicio.planta_id)
    const salida = r && celdaDeSalida(inicio.punto, r, inicio.alcance)
    if (!salida) continue
    calculados.set(`${inicio.planta_id}:${salida.celda}`, salida.a)
    explorar(inicio.planta_id, salida.celda, 0, [], new Set(), null)
  }
  return (mejor as { tramos: Tramo[] } | null)?.tramos ?? null
}

/** El camino en palabras: las puertas que cruza y las escaleras que sube o baja, en orden */
export function pasosDelCamino(camino: Tramo[], estructura: Estructura[]): string[] {
  const pasos: string[] = []
  for (const t of camino) {
    const puertas = estructura.filter(e => e.planta_id === t.planta_id && e.tipo === 'puerta' && e.nombre)
    for (let i = 1; i < t.puntos.length; i++) {
      const a = t.puntos[i - 1], b = t.puntos[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05))
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n, y = a.y + ((b.y - a.y) * k) / n
        for (const e of puertas) {
          const h = huella(e)
          if (x >= h.x1 && x <= h.x2 && y >= h.y1 && y <= h.y2 && !pasos.includes(e.nombre!)) pasos.push(e.nombre!)
        }
      }
    }
    if (t.escalera) pasos.push(`${t.sube === false ? 'baja' : 'sube'} por ${t.escalera.charAt(0).toLowerCase()}${t.escalera.slice(1)}`)
  }
  return pasos
}

/** Los códigos de mueble que trae el nombre de una foto: «0157_ALM-B-E01_ALM-B-E02.jpg» */
export function codigosDeFoto(archivo: string): string[] {
  return [...new Set(archivo.toUpperCase().replace(/\.[A-Z0-9]+$/, '').split(/[_\s]+/).filter(p => p.includes('-') && codigoValido(p)))]
}

/** Filtros de PostgREST para buscar productos palabra por palabra: «candado 40» encuentra el Candado de 40 mm. Cada uno va en su propio .or() */
export const filtrosPorPalabra = (texto: string) =>
  texto.split(/[\s"\\]+/).filter(Boolean).map(p => `nombre.ilike.%${p}%,codigo.ilike.%${p}%,unidad_medida.ilike.%${p}%,marca.ilike.%${p}%`)
