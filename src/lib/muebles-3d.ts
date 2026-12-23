// Muebles del mapa en 3D: arma cada estante, casillero, vitrina, cajonera o panel con sus entrepaños, casillas, gavetas,
// ganchos y carretes, a partir de lo que guarda la base (frente, cuerpo, color y niveles). Todo el mueble sale en una sola
// geometría con color por vértice: con más de mil casillas, así el celular dibuja unas pocas mallas y no diez mil.
//
// Coordenadas: x del modelo → x; altura → y; y del modelo (hacia el fondo) → -z. Dentro de un mueble se trabaja de frente:
// u de izquierda a derecha, v hacia arriba y w del frente hacia atrás.

import * as THREE from 'three'
import type { Frente, Ubicacion } from '@/lib/mapa'

type Vector = [number, number, number]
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

/** Hacia dónde mira el mueble, en three.js */
export function direccionFrente(frente: Frente | null | undefined): THREE.Vector3 {
  switch (frente) {
    case 'fondo': return new THREE.Vector3(0, 0, -1)
    case 'derecha': return new THREE.Vector3(1, 0, 0)
    case 'izquierda': return new THREE.Vector3(-1, 0, 0)
    default: return new THREE.Vector3(0, 0, 1)
  }
}

class Malla {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private idx: number[] = []
  private cara(p: Vector[], n: Vector, c: THREE.Color) {
    const i = this.pos.length / 3
    for (const q of p) { this.pos.push(...q); this.nor.push(...n); this.col.push(c.r, c.g, c.b) }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** Caja alineada a los ejes entre dos esquinas */
  caja(p: Vector, q: Vector, c: THREE.Color) {
    const [x0, x1] = p[0] < q[0] ? [p[0], q[0]] : [q[0], p[0]]
    const [y0, y1] = p[1] < q[1] ? [p[1], q[1]] : [q[1], p[1]]
    const [z0, z1] = p[2] < q[2] ? [p[2], q[2]] : [q[2], p[2]]
    this.cara([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], c)
    this.cara([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], c)
    this.cara([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], c)
    this.cara([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], c)
    this.cara([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], c)
    this.cara([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c)
  }
  /** Cilindro entre dos puntos, con tapas */
  tubo(p: Vector, q: Vector, radio: number, lados: number, c: THREE.Color) {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), eje = b.clone().sub(a).normalize()
    const s = Math.abs(eje.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const e1 = new THREE.Vector3().crossVectors(eje, s).normalize(), e2 = new THREE.Vector3().crossVectors(eje, e1)
    const inicio = this.pos.length / 3
    for (let k = 0; k <= lados; k++) {
      const t = (k / lados) * Math.PI * 2, n = e1.clone().multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t))
      for (const o of [a, b]) { this.pos.push(o.x + n.x * radio, o.y + n.y * radio, o.z + n.z * radio); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b) }
    }
    for (let k = 0; k < lados; k++) { const i = inicio + k * 2; this.idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3) }
    for (const [o, signo] of [[a, -1], [b, 1]] as const) {
      const i = this.pos.length / 3
      this.pos.push(o.x, o.y, o.z); this.nor.push(eje.x * signo, eje.y * signo, eje.z * signo); this.col.push(c.r, c.g, c.b)
      for (let k = 0; k <= lados; k++) {
        const t = (k / lados) * Math.PI * 2, n = e1.clone().multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t))
        this.pos.push(o.x + n.x * radio, o.y + n.y * radio, o.z + n.z * radio); this.nor.push(eje.x * signo, eje.y * signo, eje.z * signo); this.col.push(c.r, c.g, c.b)
      }
      for (let k = 1; k <= lados; k++) this.idx.push(i, ...(signo > 0 ? [i + k, i + k + 1] : [i + k + 1, i + k]))
    }
  }
  geometria(): THREE.BufferGeometry | null {
    if (this.idx.length === 0) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}

const COLOR = {
  rojo: '#c9382e', amarillo: '#e0b92a', azul: '#2b62b8', rotulo: '#ffffff', estiba: '#c8a878', gancho: '#444a50', vidrio: '#bfe3ee',
  tubo: '#efe2b8', cable: '#cfcfcf', aro: '#33383d', alambre: '#6d7478', viga: '#a9855a',
}

/** Color por defecto cuando el mueble no lo trae */
const COLOR_AREA = { almacen: '#8aa4bd', bodega: '#b0967a' }

export function armarMueble(m: Ubicacion, niveles: Ubicacion[]): { opaco: THREE.BufferGeometry | null; vidrio: THREE.BufferGeometry | null } {
  const { W, D, mundo } = baseMueble(m)
  const solido = new Malla(), cristal = new Malla()
  const H = Math.max(Number(m.alto) || 1, 0.2), T = 0.025
  const N = niveles.map(n => ({ v: Number(n.z), h: Number(n.alto ?? 0.3), forma: n.forma ?? 'entrepano', k: Math.max(1, n.columnas), i: n.orden }))
  const cuerpo = m.cuerpo ?? (m.tipo === 'piso' ? 'piso' : m.tipo === 'vitrina' ? 'vitrina' : 'abierto')
  const color = new THREE.Color(m.color ?? COLOR_AREA[m.area])
  const blanco = new THREE.Color('#ffffff')
  const claro = (k: number) => color.clone().lerp(blanco, k)
  const fijo = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof COLOR, THREE.Color>
  const caja = (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, c: THREE.Color, vidrio = false) =>
    (vidrio ? cristal : solido).caja(mundo(u0, v0, w0), mundo(u1, v1, w1), c)
  const tubo = (a: Vector, b: Vector, r: number, c: THREE.Color, lados = 8) => solido.tubo(mundo(...a), mundo(...b), r, lados, c)

  const primero = N[0]?.v ?? 0
  const abajo = primero > 0.3 ? primero : 0

  // El cuerpo
  switch (cuerpo) {
    case 'piso':
      caja(0, W, 0, 0.1, 0, D, fijo.estiba)
      caja(0.02, W - 0.02, 0.1, H, 0.02, D - 0.02, claro(0.35), true)
      break
    case 'mesa':
      caja(0, W, H - 0.05, H, 0, D, color)
      for (const u of [0, W - 0.06]) for (const w of [0, D - 0.06]) caja(u, u + 0.06, 0, H - 0.05, w, w + 0.06, claro(0.25))
      break
    case 'cerrado': case 'cajonera': case 'gondola': {
      // La góndola lleva casilleros abajo y panel de ganchos arriba: el cajón llega hasta el primer nivel de ganchos
      const tope = cuerpo === 'gondola' ? N.find(n => n.forma === 'ganchos')?.v ?? H : H
      caja(0, W, abajo, tope, D - 0.02, D, claro(0.25))
      caja(0, 0.02, abajo, tope, 0, D, color)
      caja(W - 0.02, W, abajo, tope, 0, D, color)
      caja(0, W, tope - 0.02, tope, 0, D, color)
      break
    }
    case 'vitrina':
      for (const u of [0, W - 0.03]) for (const w of [0, D - 0.03]) caja(u, u + 0.03, 0, H, w, w + 0.03, color)
      for (const v of [0, H - 0.03]) {
        caja(0, W, v, v + 0.03, 0, 0.03, color); caja(0, W, v, v + 0.03, D - 0.03, D, color)
        caja(0, 0.03, v, v + 0.03, 0, D, color); caja(W - 0.03, W, v, v + 0.03, 0, D, color)
      }
      caja(0.01, W - 0.01, 0.03, H - 0.02, 0.008, 0.014, fijo.vidrio, true)
      break
    case 'panel': caja(0, W, primero, H, D - 0.025, D, claro(0.2)); break
    case 'colgado': caja(0, W, H - 0.07, H, D * 0.3, D * 0.7, fijo.viga); break
    case 'tubos':
      for (const u of [0, W / 2, W - 0.04]) for (const w of [0.05, D / 2, D - 0.09]) caja(u, u + 0.04, primero > 1 ? primero - 0.05 : 0, H, w, w + 0.04, color)
      break
    case 'carretes':
      for (const u of [0, W - 0.04]) caja(u, u + 0.04, primero > 1 ? primero - 0.1 : 0, H, D * 0.5 - 0.02, D * 0.5 + 0.02, color)
      break
    case 'abierto':
      for (const u of [0, W - 0.035]) for (const w of [0, D - 0.035]) caja(u, u + 0.035, 0, H, w, w + 0.035, color)
      break
  }

  // Cada nivel, con su entrepaño y lo que lleva encima
  for (const { v, h, forma, k, i: numero } of N) {
    const w = W / k
    if (cuerpo === 'repisa') {
      caja(0, W, v - T, v, 0, D, color)
      for (const u of [W * 0.12, W * 0.88]) { caja(u - 0.012, u + 0.012, v - 0.18, v - T, D - 0.02, D, fijo.gancho); caja(u - 0.012, u + 0.012, v - T - 0.02, v - T, 0.05, D, fijo.gancho) }
    } else if (cuerpo === 'vitrina' && forma !== 'ganchos') caja(0.02, W - 0.02, v - 0.01, v, 0.02, D - 0.02, forma === 'bandeja' ? color : fijo.vidrio)
    else if (!['panel', 'colgado', 'tubos', 'carretes', 'canasta'].includes(cuerpo) && forma !== 'ganchos') caja(0.005, W - 0.005, v - T, v, 0.005, D, color)

    for (let i = 0; i < k; i++) {
      const u0 = i * w, u1 = u0 + w
      switch (forma) {
        case 'casillas':
          if (i) caja(u0 - 0.007, u0 + 0.007, v, v + h - T, 0.01, D, color)
          caja(u0, u1, v - T, v + h * 0.2, 0, 0.012, color)
          caja(u0 + w * 0.3, u1 - w * 0.3, v + 0.005, v + h * 0.16, -0.004, 0.001, fijo.rotulo)
          break
        case 'gavetas': {
          const c = (i + numero) % 3 ? fijo.rojo : fijo.amarillo, a = u0 + w * 0.08, b = u1 - w * 0.08, d = Math.min(D, 0.45)
          caja(a, b, v, v + 0.01, 0.01, d, c); caja(a, a + 0.008, v, v + h * 0.62, 0.01, d, c); caja(b - 0.008, b, v, v + h * 0.62, 0.01, d, c)
          caja(a, b, v, v + h * 0.34, 0, 0.012, c); caja(a, b, v, v + h * 0.7, d - 0.01, d, c)
          caja(a + w * 0.15, b - w * 0.15, v + h * 0.08, v + h * 0.24, -0.005, 0.001, fijo.rotulo)
          break
        }
        case 'bandeja': {
          const c = claro(0.25)
          caja(u0, u1, v, v + h * 0.45, 0, 0.012, c); caja(u0, u0 + 0.008, v, v + h * 0.45, 0, D, c)
          if (i === k - 1) caja(u1 - 0.008, u1, v, v + h * 0.45, 0, D, c)
          caja(u0 + w * 0.15, u1 - w * 0.15, v + h * 0.1, v + h * 0.32, -0.005, 0.001, fijo.rotulo)
          break
        }
        case 'cajones':
          caja(u0 + 0.006, u1 - 0.006, v + 0.006, v + h - 0.012, -0.012, D * 0.9, claro(0.12))
          caja(u0 + w * 0.22, u1 - w * 0.22, v + h * 0.58, v + h * 0.84, -0.017, -0.01, fijo.rotulo)
          caja(u0 + w * 0.44, u1 - w * 0.44, v + h * 0.28, v + h * 0.38, -0.035, -0.01, fijo.tubo)
          break
        case 'ganchos': {
          const nx = Math.max(1, Math.floor(w / 0.2)), ny = Math.max(1, Math.floor(h / 0.26)), atras = cuerpo === 'gondola' ? D * 0.5 : cuerpo === 'colgado' ? D * 0.3 : D - 0.025
          if (cuerpo === 'gondola' && !i) caja(0, W, v, v + h - 0.02, D * 0.5, D * 0.5 + 0.025, claro(numero % 2 ? 0.05 : 0.25))
          for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
            const u = u0 + ((a + 0.5) * w) / nx, y = v + ((b + 0.5) * h) / ny
            caja(u - 0.004, u + 0.004, y - 0.004, y + 0.004, atras - 0.11, atras, fijo.gancho)
            caja(u - 0.004, u + 0.004, y, y + 0.025, atras - 0.115, atras - 0.107, fijo.gancho)
          }
          break
        }
        case 'tubos': {
          const r = Math.min(0.035, h * 0.16), q = Math.max(3, Math.floor(w / (r * 2.6)))
          if (cuerpo === 'tubos' && !i) for (const ww of [0.05, D / 2, D - 0.09]) caja(0, W, v - 0.03, v, ww, ww + 0.04, color)
          for (let a = 0; a < q; a++) tubo([u0 + ((a + 0.5) * w) / q, v + r, 0], [u0 + ((a + 0.5) * w) / q, v + r, D], r, fijo.tubo, 7)
          break
        }
        case 'carretes': {
          const y = v + h / 2, r = Math.min(h * 0.42, D * 0.45)
          if (!i) tubo([0, y, D / 2], [W, y, D / 2], 0.012, fijo.gancho, 6)
          tubo([u0 + w * 0.15, y, D / 2], [u0 + w * 0.2, y, D / 2], r, fijo.aro, 16)
          tubo([u0 + w * 0.8, y, D / 2], [u0 + w * 0.85, y, D / 2], r, fijo.aro, 16)
          tubo([u0 + w * 0.2, y, D / 2], [u0 + w * 0.8, y, D / 2], r * 0.55, fijo.cable, 12)
          break
        }
        case 'canasta': {
          const alto = Math.min(h * 0.8, 0.28)
          caja(u0 + 0.01, u1 - 0.01, v, v + 0.012, 0, D, fijo.alambre)
          for (const q of [0.33, 0.66, 1]) for (const [a, b, c, d] of [[u0 + 0.01, u1 - 0.01, 0, 0.01], [u0 + 0.01, u1 - 0.01, D - 0.01, D], [u0 + 0.01, u0 + 0.02, 0, D], [u1 - 0.02, u1 - 0.01, 0, D]])
            caja(a, b, v + alto * q - 0.012, v + alto * q, c, d, fijo.alambre)
          for (const u of [u0 + 0.01, u1 - 0.02]) for (const ww of [0, D - 0.01]) caja(u, u + 0.01, v, v + alto, ww, ww + 0.01, fijo.alambre)
          break
        }
      }
    }
  }
  return { opaco: solido.geometria(), vidrio: cristal.geometria() }
}

/** Qué nivel (y qué casilla) se tocó, dado el punto en coordenadas de la planta */
export function nivelEnPunto(m: Ubicacion, niveles: Ubicacion[], punto: THREE.Vector3): { nivel: Ubicacion; columna: number } | null {
  const { W, mundo } = baseMueble(m)
  const nivel = [...niveles].sort((a, b) => b.z - a.z).find(n => punto.y >= Number(n.z) - 0.03)
  if (!nivel) return null
  const o = new THREE.Vector3(...mundo(0, 0, 0)), eje = new THREE.Vector3(...mundo(1, 0, 0)).sub(o)
  const u = punto.clone().sub(o).dot(eje)
  return { nivel, columna: Math.min(nivel.columnas, Math.max(1, Math.floor((u / W) * nivel.columnas) + 1)) }
}
