// Muebles en 3D, lo más parecidos al real que dejan los datos: arma cada estante, casillero, vitrina, cajonera, panel o
// arrume con sus parales, entrepaños, casillas, gavetas, ganchos y carretes, y con mercancía del tipo que guarda
// (mercancia-3d.ts). Lo usan el mapa, el mueble abierto y las vistas de «¿Dónde está?».
//
// Los colores salen de `color` y de la descripción del mueble: «gavetas azules (N3 a N5)», «entrepaños rojos» o «repisa
// blanca encima (N5 a N7)» pintan esos niveles. Para corregir un color basta con editar la descripción en el mapa.
//
// Coordenadas: x del modelo → x; altura → y; y del modelo (hacia el fondo) → -z. Dentro de un mueble se trabaja de frente:
// u de izquierda a derecha, v hacia arriba y w del frente hacia atrás.

import * as THREE from 'three'
import type { Frente, Ubicacion } from '@/lib/mapa'
import { Malla, azarDe, type Pincel, type Vector } from '@/lib/malla-3d'
import { arrume, claseDe, colgar, llenar, queGuarda, sinTildes } from '@/lib/mercancia-3d'

export interface BaseMueble {
  /** Ancho visto de frente y profundidad */
  W: number
  D: number
  mundo: (u: number, v: number, w: number) => Vector
}

export function baseMueble(m: Pick<Ubicacion, 'x' | 'y' | 'ancho' | 'fondo' | 'frente'>): BaseMueble {
  const x = Number(m.x), y = Number(m.y), a = Number(m.ancho), f = Number(m.fondo)
  const frente: Frente = m.frente ?? 'fachada'
  const aLoAncho = frente === 'fachada' || frente === 'fondo'
  const planta = (u: number, w: number): [number, number] => {
    switch (frente) {
      case 'fachada': return [x + u, y + w]
      case 'fondo': return [x + a - u, y + f - w]
      case 'derecha': return [x + a - w, y + u]
      case 'izquierda': return [x + w, y + f - u]
    }
  }
  return { W: aLoAncho ? a : f, D: aLoAncho ? f : a, mundo: (u, v, w) => { const [px, py] = planta(u, w); return [px, v, -py] } }
}

const TINTAS: [RegExp, string][] = [
  [/madera/, '#b98a5e'], [/transparente/, '#cfdbe2'], [/roj[ao]/, '#b9302a'], [/azul/, '#2456a6'], [/verde/, '#2c6b45'], [/amarill/, '#e3b505'],
  [/negr/, '#2b2b2b'], [/blanc/, '#e9ebec'], [/gris/, '#8e979b'], [/crema/, '#d8d2bc'],
]
const tinta = (t: string) => TINTAS.map(([r, c]) => ({ c, i: t.search(r) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0]?.c ?? null

/** Colores que da la descripción: los de unos niveles («gavetas azules (N3 a N5)») y los de todos los entrepaños */
export function coloresDescritos(descripcion: string | null): { nivel: Map<number, string>; entrepanos: string | null } {
  const nivel = new Map<number, string>()
  const t = sinTildes(descripcion ?? '')
  for (const x of t.matchAll(/([^(),;.]*)\(n(\d+)(?:\s*(a|y)\s*n(\d+))?\)/g)) {
    // Solo la última cosa nombrada antes del paréntesis: «casillero amarillo; encima, cajoneras transparentes (N7)»
    const color = tinta(x[1].split(/\bcon\b/).pop() ?? '')
    if (color) for (let n = Number(x[2]); n <= Number(x[4] ?? x[2]); n++) nivel.set(n, color)
  }
  return { nivel, entrepanos: tinta(t.match(/entrepanos? (?:de )?([a-z]+)/)?.[1] ?? '') }
}

const COLOR = {
  rojo: '#c0322b', amarillo: '#e0b92a', azul: '#2b62b8', rotulo: '#f4f4f0', gancho: '#444a50', vidrio: '#cfe8ee', canto: '#7fb8a8',
  aro: '#26292c', eje: '#9aa3a7', alambre: '#7d858a', viga: '#a9855a', sombra: '#26282a', madera: '#b98a5e', muro: '#ddd6bd', pantalla: '#15181b',
}

/** Color por defecto cuando el mueble no lo trae */
const COLOR_AREA = { almacen: '#8aa4bd', bodega: '#b0967a' }
const COLOR_TUBO = ['#efe2b8', '#e8b93a', '#e0782f', '#f1f0ea', '#4f9a63', '#efe2b8']
const COLOR_CARRETE = { cadena: ['#c4cace', '#d3a92c', '#4a4f53', '#b9bfc3', '#d9dde0'], cuerda: ['#3b9c6b', '#c8324f', '#5fb58a', '#e6e2d4', '#3f78b8'] }

export interface OpcionesMueble {
  /** Con la mercancía dibujada; sin ella queda el mueble vacío (cuando encima van las fotos de los productos) */
  mercancia?: boolean
  /** Vista de cerca: agrega perforaciones, etiquetas y piezas pequeñas */
  fino?: boolean
  /** Dibuja detrás un pedazo de pared a los que van colgados de ella */
  pared?: boolean
  /** Las casillas que no guardan nada se dibujan vacías (columna desde 0) */
  sinNada?: (nivel: Ubicacion, columna: number) => boolean
}

export function armarMueble(m: Ubicacion, niveles: Ubicacion[], { mercancia: conMercancia = true, fino = false, pared = false, sinNada }: OpcionesMueble = {}): { opaco: THREE.BufferGeometry | null; vidrio: THREE.BufferGeometry | null } {
  const { W, D, mundo } = baseMueble(m)
  const solido = new Malla(), cristal = new Malla()
  const H = Math.max(Number(m.alto) || 1, 0.2), T = 0.025
  const N = niveles.map(n => ({ v: Number(n.z), h: Number(n.alto ?? 0.3), forma: n.forma ?? 'entrepano', k: Math.max(1, n.columnas), i: n.orden, u: n })).sort((a, b) => a.v - b.v)
  const cuerpo = m.cuerpo ?? (m.tipo === 'piso' ? 'piso' : m.tipo === 'vitrina' ? 'vitrina' : 'abierto')
  const blanco = new THREE.Color('#ffffff'), color = new THREE.Color(m.color ?? COLOR_AREA[m.area])
  const claro = (k: number) => color.clone().lerp(blanco, k)
  const fijo = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof COLOR, THREE.Color>
  const caja: Pincel['caja'] = (u0, u1, v0, v1, w0, w1, c, vidrio = false) => (vidrio ? cristal : solido).caja(mundo(u0, v0, w0), mundo(u1, v1, w1), c)
  const pincel: Pincel = {
    caja,
    tubo: (a, b, r, c, lados = 8, tapa = c) => solido.tubo(mundo(...a), mundo(...b), r, lados, c, tapa),
    perfil: (u0, u1, silueta, c) => solido.prisma(silueta.map(([w, v]) => mundo(u0, v, w)), silueta.map(([w, v]) => mundo(u1, v, w)), c),
    aro: (centro, [eu, ev, ew], r, g, c, vueltas, alarga) => {
      const o = mundo(0, 0, 0), e = mundo(eu, ev, ew)
      solido.aro(mundo(...centro), [e[0] - o[0], e[1] - o[1], e[2] - o[2]], r, g, c, vueltas, alarga)
    },
  }
  const { tubo } = pincel
  const azar = azarDe(m.codigo), descripcion = sinTildes(m.descripcion ?? ''), guarda = queGuarda(m)
  const descritos = coloresDescritos(m.descripcion)
  const colorNivel = (i: number) => { const c = descritos.nivel.get(i); return c ? new THREE.Color(c) : null }
  const entrepanos = descritos.entrepanos ? new THREE.Color(descritos.entrepanos) : null
  const deMadera = /estante de madera/.test(descripcion)

  const primero = N[0]?.v ?? 0
  const abajo = primero > 0.3 ? primero : 0
  const tablero = (u0: number, u1: number, v0: number, v1: number, w: number, c: THREE.Color) => {
    if (/rejilla en la pared/.test(descripcion)) {
      const paso = fino ? 0.06 : 0.12
      for (let u = u0; u <= u1; u += paso) caja(u - 0.003, u + 0.003, v0, v1, w, w + 0.006, c)
      for (let v = v0; v <= v1; v += paso) caja(u0, u1, v - 0.003, v + 0.003, w - 0.004, w, c)
      return
    }
    caja(u0, u1, v0, v1, w, w + 0.018, c)
    if (!fino) return
    // Perforaciones del tablero, como en los paneles del almacén
    const oscuro = c.clone().lerp(fijo.sombra, 0.62), paso = 0.05
    for (let u = u0 + paso / 2; u < u1; u += paso) for (let v = v0 + paso / 2; v < v1; v += paso) caja(u - 0.007, u + 0.007, v - 0.007, v + 0.007, w - 0.001, w, oscuro)
  }

  if (pared && (cuerpo === 'repisa' || cuerpo === 'panel' || (cuerpo === 'colgado' && !/viga|techo/.test(descripcion)))) {
    caja(-0.12, W + 0.12, abajo ? Math.max(0, abajo - 0.25) : 0, H + 0.12, D + 0.002, D + 0.03, fijo.muro)
    // Hiladas del bloque
    const junta = fijo.muro.clone().lerp(fijo.sombra, 0.14)
    for (let v = Math.ceil((abajo ? Math.max(0, abajo - 0.25) : 0) / 0.2) * 0.2 + 0.2; v < H + 0.1; v += 0.2) caja(-0.12, W + 0.12, v - 0.004, v + 0.004, D, D + 0.003, junta)
  }

  // El cuerpo
  switch (cuerpo) {
    case 'piso':
      if (conMercancia) arrume(pincel, m, W, D, H, azar, fino)
      else caja(0, W, 0, 0.08, 0, D, fijo.madera)
      break
    case 'mesa':
      caja(0, W, H - 0.05, H, 0, D, color)
      for (const u of [0, W - 0.06]) for (const w of [0, D - 0.06]) caja(u, u + 0.06, 0, H - 0.05, w, w + 0.06, claro(0.25))
      if (/computador/.test(descripcion)) {
        caja(0, W, 0, H - 0.05, 0.03, 0.05, claro(0.2))
        caja(W * 0.3, W * 0.72, H + 0.12, H + 0.42, D * 0.45, D * 0.49, fijo.pantalla)
        caja(W * 0.49, W * 0.53, H, H + 0.14, D * 0.48, D * 0.52, fijo.pantalla)
        caja(W * 0.3, W * 0.66, H, H + 0.02, D * 0.72, D * 0.92, fijo.gancho)
      }
      if (/prensa/.test(descripcion)) {
        // Prensa de banco y, a los lados, las máquinas del mesón
        const u = W * 0.18
        caja(u, u + 0.14, H, H + 0.09, 0.02, 0.24, fijo.gancho); caja(u, u + 0.14, H + 0.09, H + 0.16, 0.02, 0.07, fijo.gancho); caja(u, u + 0.14, H + 0.09, H + 0.16, 0.12, 0.17, fijo.gancho)
        for (const x of [0.5, 0.76]) { caja(W * x, W * x + 0.26, H, H + 0.13, D * 0.35, D * 0.8, claro(0.45)); tubo([W * x + 0.05, H + 0.17, D * 0.5], [W * x + 0.2, H + 0.17, D * 0.5], 0.045, fijo.eje, 12) }
      }
      break
    case 'cerrado': case 'cajonera': case 'gondola': {
      // La góndola lleva casilleros abajo y panel de ganchos arriba: el cajón llega hasta el primer nivel de ganchos
      const tope = cuerpo === 'gondola' ? N.find(n => n.forma === 'ganchos')?.v ?? H : H
      caja(0, W, abajo, tope, D - 0.02, D, claro(0.25))
      caja(0.02, W - 0.02, abajo + 0.01, tope - 0.02, D - 0.024, D - 0.02, color.clone().lerp(fijo.sombra, 0.72)) // por dentro se ve en sombra
      caja(0, 0.02, abajo, tope, 0, D, color)
      caja(W - 0.02, W, abajo, tope, 0, D, color)
      caja(0, W, tope - 0.02, tope, 0, D, color)
      if (/puertas de vidrio/.test(descripcion)) {
        const medio = abajo + (tope - abajo) * 0.5
        caja(0, W, medio - 0.025, medio + 0.025, -0.012, 0.02, color)
        for (const u of [0.02, W / 2]) caja(u, u + W / 2 - 0.02, medio + 0.025, tope - 0.02, -0.008, -0.004, fijo.vidrio, true)
        for (const u of [0.02, W / 2 - 0.02, W / 2 + 0.005, W - 0.045]) caja(u, u + 0.02, medio + 0.025, tope - 0.02, -0.012, 0, fijo.eje)
      }
      break
    }
    case 'vitrina': {
      const P = 0.035
      for (const u of [0, W - P]) for (const w of [0, D - P]) caja(u, u + P, 0, H, w, w + P, color)
      for (const v of [0, H - P]) {
        caja(0, W, v, v + P, 0, P, color); caja(0, W, v, v + P, D - P, D, color)
        caja(0, P, v, v + P, 0, D, color); caja(W - P, W, v, v + P, 0, D, color)
      }
      caja(P, W - P, P, H - P, D - 0.012, D - 0.006, claro(0.55))
      caja(0.01, W - 0.01, 0.03, H - 0.02, 0.008, 0.014, fijo.vidrio, true)
      for (const u of [0.004, W - 0.01]) caja(u, u + 0.006, 0.03, H - 0.02, P, D - P, fijo.vidrio, true)
      if (/corrediza/.test(descripcion)) for (const u of [W / 2 - 0.035, W / 2 + 0.005]) caja(u, u + 0.03, P, H - P, 0, 0.02, color)
      // Los niveles por dentro que son ganchos llevan tablero perforado al fondo
      if (N.some(n => n.forma === 'ganchos')) {
        const g = N.filter(n => n.forma === 'ganchos')
        tablero(P, W - P, Math.max(P, g[0].v), Math.min(H - P, g[g.length - 1].v + g[g.length - 1].h), D - 0.04, /negro/.test(descripcion) ? fijo.sombra : fijo.amarillo)
      }
      break
    }
    case 'panel':
      if (/llaves en bruto y gavetas/.test(guarda) || N.some(n => n.forma === 'gavetas')) caja(0, W, primero, H, D - 0.025, D, color)
      else if (N.length) tablero(0, W, primero, H, D - 0.02, color)
      for (const u of [0, W - 0.02]) caja(u, u + 0.02, primero, H, D - 0.032, D, color.clone().lerp(fijo.sombra, 0.12))
      break
    case 'colgado': if (/viga|techo/.test(descripcion)) caja(-0.05, W + 0.05, H - 0.09, H, D * 0.2, D * 0.8, fijo.viga); break
    case 'tubos':
      for (const u of [0, W - 0.04]) for (const w of [0.05, D / 2, D - 0.09]) caja(u, u + 0.04, primero > 1 ? primero - 0.05 : 0, H, w, w + 0.04, color)
      break
    case 'carretes':
      for (const u of [-0.02, W - 0.02]) {
        if (primero > 1) tubo([u + 0.02, primero, D * 0.5], [u + 0.02, H, D * 0.5], 0.008, fijo.gancho, 5)
        else { tubo([u + 0.02, 0, D * 0.5], [u + 0.02, H, D * 0.5], 0.028, color, 10); caja(u - 0.01, u + 0.05, 0, 0.03, 0.02, D - 0.02, color) }
      }
      break
    case 'abierto': {
      if (deMadera) {
        for (const u of [0, W - 0.022]) caja(u, u + 0.022, 0, H, 0, D, color)
        caja(0, W, 0, H, D - 0.012, D, color.clone().lerp(fijo.sombra, 0.55))
        caja(0, W, H - 0.022, H, 0, D, color)
        break
      }
      // Paral de ángulo ranurado; con dos o más cuerpos lleva parales en el medio
      const planos = N.filter(n => n.forma === 'entrepano' || n.forma === 'canasta'), cuerpos = planos.length ? Math.min(...planos.map(n => n.k)) : 1, P = 0.038
      const hueco = color.clone().lerp(fijo.sombra, 0.7)
      for (let c = 0; c <= cuerpos; c++) {
        const u = (W - P) * (c / cuerpos), derecha = c === cuerpos
        for (const w of [0, D - 0.004]) caja(u, u + P, 0, H, w, w + 0.004, color)
        for (const w of [0, D - P]) caja(derecha ? u + P - 0.004 : u, derecha ? u + P : u + 0.004, 0, H, w, w + P, color)
        if (fino) for (let v = 0.06; v < H; v += 0.075) caja(u + P * 0.36, u + P * 0.64, v, v + 0.026, -0.001, 0, hueco)
      }
      // Tensores en cruz atrás: le quitan lo plano al estante metálico
      if (fino && cuerpos === 1) for (const [a, b] of [[0, H * 0.96], [H * 0.96, 0]]) tubo([0.02, a, D - 0.006], [W - 0.02, b, D - 0.006], 0.004, color.clone().lerp(fijo.sombra, 0.2), 4)
      break
    }
  }
  if (cuerpo === 'repisa' && fino) for (const u of [W * 0.12, W * 0.88]) caja(u - 0.012, u + 0.012, Math.max(0, primero - 0.2), H, D - 0.008, D, fijo.gancho)

  // Cada nivel, con su entrepaño y lo que lleva encima
  for (const { v, h, forma, k, i: numero, u: nivel } of N) {
    const w = W / k, propio = colorNivel(numero)
    const alterno = /roja y blanca/.test(descripcion) && numero % 2 ? fijo.rotulo : null
    const plano = propio && forma !== 'gavetas' && !/canastas plasticas/.test(descripcion) ? propio : entrepanos ?? alterno ?? color
    const enPiso = v < 0.12 && cuerpo === 'repisa' && /cajas en el piso/.test(descripcion)
    if (cuerpo === 'repisa') {
      if (!enPiso) {
        caja(0, W, v - T, v, 0, D, plano)
        for (const u of [W * 0.12, W * 0.88]) { caja(u - 0.012, u + 0.012, v - 0.18, v - T, D - 0.02, D, fijo.gancho); pincel.perfil(u - 0.006, u + 0.006, [[D, v - 0.18], [D, v - T], [0.06, v - T], [0.06, v - T - 0.015]], fijo.gancho) }
      }
    } else if (cuerpo === 'vitrina' && forma !== 'ganchos') {
      if (forma === 'bandeja') caja(0.02, W - 0.02, v - 0.01, v, 0.02, D - 0.02, color)
      else { caja(0.035, W - 0.035, v - 0.008, v, 0.04, D - 0.02, fijo.vidrio, true); caja(0.035, W - 0.035, v - 0.008, v, 0.036, 0.04, fijo.canto) }
    } else if (!['panel', 'colgado', 'tubos', 'carretes', 'canasta', 'mesa'].includes(cuerpo) && forma !== 'ganchos') {
      caja(0.005, W - 0.005, v - T, v, 0.005, D - 0.005, plano)
      // El entrepaño metálico dobla hacia abajo por el frente
      if (cuerpo === 'abierto' && !deMadera) caja(0.005, W - 0.005, v - 0.042, v, 0.002, 0.007, plano)
    } else if (cuerpo === 'mesa' && v < H - 0.1) caja(0.03, W - 0.03, v - T, v, 0.03, D - 0.03, claro(0.15))

    const canastas = /canastas plasticas/.test(descripcion) && !!propio && forma === 'entrepano'
    const clase = canastas ? 'canastas' : claseDe(m, forma, numero)
    const bajo = (cuerpo === 'cerrado' || cuerpo === 'vitrina') && v + h >= H - 0.05 ? 0.04 : T // sin salirse por la tapa
    const libre = h - bajo - 0.012
    for (let i = 0; i < k; i++) {
      const mercancia = conMercancia && !sinNada?.(nivel, i)
      const u0 = i * w, u1 = u0 + w
      const hueco = { u0: u0 + (i ? 0.012 : 0.04), u1: u1 - (i === k - 1 ? 0.04 : 0.012), v, h: libre, w0: 0.035, w1: Math.max(0.1, D * 0.86) }
      const poner = () => { if (mercancia && !/no guarda mercancia/.test(descripcion)) llenar(pincel, m, clase, hueco, azar, fino) }
      switch (forma) {
        case 'entrepano': case 'vidrio':
          if (cuerpo === 'mesa' && v >= H - 0.1) break
          poner()
          break
        case 'casillas': {
          // En la estantería metálica, los divisores y el frente rotulado son de madera
          const c = propio ?? (cuerpo === 'abierto' && !deMadera && /tornillo|tuerca/.test(guarda) ? fijo.madera : color), labio = Math.min(h * 0.24, 0.06)
          if (i) caja(u0 - 0.007, u0 + 0.007, v, v + h - T, 0.01, D - 0.024, c.clone().lerp(fijo.sombra, 0.1))
          caja(u0, u1, v - T, v + labio, 0, 0.012, c)
          caja(u0 + w * 0.28, u1 - w * 0.28, v - 0.008, v + labio * 0.75, -0.002, 0, fijo.rotulo)
          if (mercancia) llenar(pincel, m, clase, { ...hueco, u0: u0 + 0.012, u1: u1 - 0.012, w0: 0.03, w1: Math.min(D * 0.85, 0.3) }, azar, fino)
          break
        }
        case 'gavetas': {
          // Gaveta plástica apilable: frente bajo, lados inclinados y rótulo
          const suelta = azar(), c = propio ?? (suelta < 0.16 ? (guarda.includes('rueda') ? fijo.azul : fijo.amarillo) : fijo.rojo)
          const a = u0 + w * 0.05, b = u1 - w * 0.05, d = Math.min(D * 0.9, 0.34), g = 0.007, alto = Math.min(h - T, w * 1.1) * 0.84
          const lado: [number, number][] = [[0.012, v], [d, v], [d, v + alto], [d * 0.42, v + alto], [0, v + alto * 0.5]]
          pincel.perfil(a, a + g, lado, c); pincel.perfil(b - g, b, lado, c)
          caja(a, b, v, v + 0.008, 0.012, d, c); caja(a, b, v, v + alto, d - g, d, c)
          pincel.perfil(a, b, [[0.012, v], [0.02, v], [0.008, v + alto * 0.5], [0, v + alto * 0.5]], c)
          caja(a + w * 0.12, b - w * 0.12, v + alto * 0.12, v + alto * 0.38, -0.003, 0.004, fijo.rotulo)
          if (mercancia) llenar(pincel, m, clase, { u0: a + g, u1: b - g, v: v + 0.008, h: alto * 1.05, w0: 0.02, w1: d - g }, azar, fino)
          break
        }
        case 'bandeja': {
          const c = propio ?? (cuerpo === 'vitrina' ? claro(0.25) : cuerpo === 'abierto' && numero % 3 ? fijo.madera : claro(0.2)), alto = Math.min(h * 0.45, 0.09)
          const o = cuerpo === 'cerrado' ? 0.022 : 0, a = i ? u0 : u0 + o, b = i === k - 1 ? u1 - o : u1
          caja(a, b, v, v + alto, 0, 0.012, c); caja(a, a + 0.008, v, v + alto, 0, D - 0.026, c)
          if (i === k - 1) caja(b - 0.008, b, v, v + alto, 0, D - 0.026, c)
          caja(u0 + w * 0.12, u1 - w * 0.12, v + alto * 0.2, v + alto * 0.75, -0.002, 0, fijo.rotulo)
          if (mercancia) llenar(pincel, m, 'tornillos', { u0: a + 0.008, u1: b - 0.008, v, h: alto * 1.7, w0: 0.012, w1: D * 0.8 }, azar, fino)
          break
        }
        case 'cajones': {
          if (cuerpo !== 'cajonera') {
            // Cajonera plástica de cajoncitos (transparentes o negros)
            const c = propio ?? fijo.sombra, filas = Math.max(2, Math.round(h / 0.06)), columnas = Math.max(1, Math.round(w / 0.1)), dw = (w - 0.03) / columnas, dh = (h - T - 0.02) / filas
            caja(u0 + 0.006, u1 - 0.006, v, v + h - T, 0.012, D * 0.7, c.clone().lerp(fijo.sombra, 0.25))
            for (let f = 0; f < filas; f++) for (let g = 0; g < columnas; g++) {
              const x = u0 + 0.015 + g * dw, y = v + 0.01 + f * dh
              caja(x + 0.003, x + dw - 0.003, y + 0.003, y + dh - 0.003, 0, 0.012, c.clone().lerp(blanco, 0.12))
              if (fino) caja(x + dw * 0.32, x + dw * 0.68, y + dh * 0.35, y + dh * 0.6, -0.008, 0, c.clone().lerp(fijo.sombra, 0.4))
            }
            break
          }
          if (/casilleros? metalic|locker/.test(guarda + descripcion)) {
            // Casillero con puerta: rejillas de ventilación y manija
            caja(u0 + 0.008, u1 - 0.008, v + 0.008, v + h - 0.014, -0.01, 0.01, claro(0.12))
            for (const y of [0.84, 0.88, 0.92]) caja(u0 + w * 0.28, u1 - w * 0.28, v + h * y, v + h * y + 0.008, -0.012, -0.01, fijo.sombra)
            caja(u1 - w * 0.2, u1 - w * 0.13, v + h * 0.42, v + h * 0.54, -0.024, -0.01, fijo.gancho)
            break
          }
          // Cajón de madera con rótulo y perilla
          caja(u0 + 0.006, u1 - 0.006, v + 0.006, v + h - 0.012, -0.012, D * 0.9, claro(0.06 + azar() * 0.12))
          caja(u0 + w * 0.2, u1 - w * 0.2, v + h * 0.62, v + h * 0.86, -0.015, -0.012, fijo.rotulo)
          tubo([u0 + w / 2, v + h * 0.38, -0.036], [u0 + w / 2, v + h * 0.38, -0.012], Math.min(w, h) * 0.09, color.clone().lerp(fijo.madera, 0.35), fino ? 14 : 6)
          break
        }
        case 'ganchos': {
          const menudo = /llaves en bruto/.test(guarda), muestras = /muestras de paneles/.test(guarda), rollos = /manguera|alambre|piola/.test(guarda) && !/gas/.test(guarda)
          const pu = menudo ? 0.055 : muestras ? 0.26 : rollos ? 0.5 : /gas/.test(guarda) ? 0.12 : /espatula/.test(guarda) ? 0.13 : 0.17, pv = menudo ? 0.1 : muestras ? 0.26 : rollos ? 0.55 : /gas/.test(guarda) ? h : /griferia|sanitario|guante/.test(guarda) ? 0.34 : 0.24
          const nx = Math.max(1, Math.round(w / pu)), ny = Math.max(1, Math.floor(h / pv))
          const atras = cuerpo === 'gondola' ? D * 0.5 : cuerpo === 'colgado' && /viga|techo/.test(descripcion) ? D * 0.35 : cuerpo === 'vitrina' ? D - 0.045 : D - 0.02
          if (cuerpo === 'gondola' && !i) tablero(0, W, v, v + h - 0.02, D * 0.5, numero % 2 ? claro(0.05) : claro(0.18))
          if (cuerpo === 'gondola' && !i) for (const u of [0, W - 0.04]) caja(u, u + 0.04, v, v + h, D * 0.5 - 0.01, D * 0.5 + 0.03, color)
          for (let b = ny - 1; b >= 0; b--) for (let a = 0; a < nx; a++) {
            const u = u0 + ((a + 0.5) * w) / nx, y = v + ((b + 0.94) * h) / ny - 0.015
            if (!mercancia || (fino && !menudo)) { caja(u - 0.003, u + 0.003, y - 0.003, y + 0.003, atras - 0.09, atras, fijo.gancho); caja(u - 0.003, u + 0.003, y, y + 0.018, atras - 0.094, atras - 0.088, fijo.gancho) }
            if (mercancia) colgar(pincel, m, { u, v: y, w: atras - 0.015, a: w / nx, h: h / ny, i: a + b }, azar, fino)
          }
          break
        }
        case 'tubos': {
          if (cuerpo === 'tubos' && !i) for (const ww of [0.05, D / 2, D - 0.09]) caja(0, W, v - 0.03, v, ww, ww + 0.04, color)
          if (!mercancia) break
          const c = new THREE.Color(COLOR_TUBO[numero % COLOR_TUBO.length])
          const r = Math.min(0.04, 0.018 + 0.006 * (numero % 4)), q = Math.max(3, Math.floor((w - 0.09) / (r * 2.1))), pisos = Math.max(1, Math.min(fino ? 4 : 2, Math.floor((h * 0.8) / (r * 1.9))))
          for (let f = 0; f < pisos; f++) for (let a = 0; a < q - (f % 2); a++) {
            const u = u0 + 0.045 + r + (f % 2 ? r : 0) + a * ((w - 0.09 - r * 2) / Math.max(1, q - 1)), punta = azar() * 0.12
            if (u + r > u1 - 0.04) continue
            tubo([u, v + r + f * r * 1.8, punta], [u, v + r + f * r * 1.8, D], r, c.clone().lerp(blanco, azar() * 0.2), fino ? 12 : 6, c)
            if (fino) tubo([u, v + r + f * r * 1.8, punta - 0.002], [u, v + r + f * r * 1.8, punta], r * 0.78, fijo.sombra, 12)
          }
          break
        }
        case 'carretes': {
          const y = v + h / 2, r = Math.min(h * 0.42, D * 0.45), lista = primero > 1 ? COLOR_CARRETE.cuerda : COLOR_CARRETE.cadena
          const c = new THREE.Color(lista[(i + numero * 2) % lista.length])
          if (!i) tubo([0, y, D / 2], [W, y, D / 2], 0.012, fijo.eje, 6)
          if (!mercancia) { tubo([u0 + w * 0.15, y, D / 2], [u0 + w * 0.85, y, D / 2], r * 0.3, fijo.aro, 12); break }
          for (const x of [0.12, 0.84]) tubo([u0 + w * x, y, D / 2], [u0 + w * (x + 0.04), y, D / 2], r, fijo.aro, fino ? 26 : 14)
          const vueltas = fino ? 9 : 1, paso = (w * 0.68) / vueltas
          for (let q = 0; q < vueltas; q++) tubo([u0 + w * 0.16 + q * paso, y, D / 2], [u0 + w * 0.16 + (q + 0.86) * paso, y, D / 2], r * (q % 2 ? 0.76 : 0.72), c, fino ? 20 : 10)
          break
        }
        case 'canasta': {
          const alto = Math.min(h * 0.8, 0.28), c = propio ?? fijo.alambre
          caja(u0 + 0.01, u1 - 0.01, v, v + 0.012, 0, D, c)
          for (const q of fino ? [0.2, 0.4, 0.6, 0.8, 1] : [0.33, 0.66, 1]) for (const [a, b, e, d] of [[u0 + 0.01, u1 - 0.01, 0, 0.006], [u0 + 0.01, u1 - 0.01, D - 0.006, D], [u0 + 0.01, u0 + 0.016, 0, D], [u1 - 0.016, u1 - 0.01, 0, D]])
            caja(a, b, v + alto * q - 0.006, v + alto * q, e, d, c)
          const barras = fino ? Math.max(4, Math.round(w / 0.05)) : 1
          for (let q = 0; q <= barras; q++) for (const ww of [0, D - 0.006]) { const u = u0 + 0.01 + ((w - 0.026) * q) / barras; caja(u, u + 0.006, v, v + alto, ww, ww + 0.006, c) }
          if (cuerpo === 'canasta') for (const u of [0.02, W - 0.02]) tubo([u, v + alto, D / 2], [u, Math.max(H, v + alto + 0.1), D / 2], 0.004, fijo.gancho, 4)
          if (mercancia) llenar(pincel, m, cuerpo === 'canasta' ? 'cajas' : 'bolsas', { ...hueco, u0: u0 + 0.03, u1: u1 - 0.03, v: v + 0.014, h: alto * 0.95 }, azar, fino)
          break
        }
      }
    }
  }
  return { opaco: solido.geometria(), vidrio: cristal.geometria() }
}
