// Piezas sueltas con las que se arman los muebles y la mercancía en 3D. Todo va a una sola geometría con color por vértice:
// con más de mil casillas, así el celular dibuja unas pocas mallas y no diez mil.

import * as THREE from 'three'

export type Vector = [number, number, number]

export class Malla {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private idx: number[] = []

  private cara(p: Vector[], n: Vector, c: THREE.Color) {
    const i = this.pos.length / 3
    for (const q of p) { this.pos.push(...q); this.nor.push(...n); this.col.push(c.r, c.g, c.b) }
    for (let k = 1; k < p.length - 1; k++) this.idx.push(i, i + k, i + k + 1)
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

  /** Sólido convexo entre dos siluetas iguales (los puntos van en el mismo orden en las dos) */
  prisma(a: Vector[], b: Vector[], c: THREE.Color) {
    const centro = [...a, ...b].reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(a.length * 2)
    const poner = (p: Vector[]) => {
      const [o, q, r] = p.map(x => new THREE.Vector3(...x))
      const n = q.clone().sub(o).cross(r.clone().sub(o)).normalize()
      const afuera = n.dot(o.clone().sub(centro)) >= 0
      if (!afuera) n.negate()
      this.cara(afuera ? p : [...p].reverse(), [n.x, n.y, n.z], c)
    }
    poner(a)
    poner(b)
    a.forEach((p, i) => { const j = (i + 1) % a.length; poner([p, a[j], b[j], b[i]]) })
  }

  /** Cilindro entre dos puntos, con tapas */
  tubo(p: Vector, q: Vector, radio: number, lados: number, c: THREE.Color, tapa = c) {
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
      this.pos.push(o.x, o.y, o.z); this.nor.push(eje.x * signo, eje.y * signo, eje.z * signo); this.col.push(tapa.r, tapa.g, tapa.b)
      for (let k = 0; k <= lados; k++) {
        const t = (k / lados) * Math.PI * 2, n = e1.clone().multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t))
        this.pos.push(o.x + n.x * radio, o.y + n.y * radio, o.z + n.z * radio); this.nor.push(eje.x * signo, eje.y * signo, eje.z * signo); this.col.push(tapa.r, tapa.g, tapa.b)
      }
      for (let k = 1; k <= lados; k++) this.idx.push(i, ...(signo > 0 ? [i + k, i + k + 1] : [i + k + 1, i + k]))
    }
  }

  /** Rosca: rollos de manguera, cable y alambre. `alarga` la estira hacia abajo, como cuelga una manguera larga. */
  aro(centro: Vector, eje: Vector, radio: number, grueso: number, c: THREE.Color, vueltas = 18, alarga = 1) {
    const n = new THREE.Vector3(...eje).normalize(), o = new THREE.Vector3(...centro)
    const arriba = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const e1 = new THREE.Vector3().crossVectors(arriba, n).normalize(), e2 = new THREE.Vector3().crossVectors(n, e1)
    const inicio = this.pos.length / 3, lados = 6
    for (let i = 0; i <= vueltas; i++) {
      const t = (i / vueltas) * Math.PI * 2
      const afuera = e1.clone().multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t))
      const medio = o.clone().addScaledVector(e1, Math.cos(t) * radio).addScaledVector(e2, Math.sin(t) * radio * alarga)
      for (let k = 0; k <= lados; k++) {
        const g = (k / lados) * Math.PI * 2, d = afuera.clone().multiplyScalar(Math.cos(g)).addScaledVector(n, Math.sin(g))
        this.pos.push(medio.x + d.x * grueso, medio.y + d.y * grueso, medio.z + d.z * grueso)
        this.nor.push(d.x, d.y, d.z)
        this.col.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < vueltas; i++) for (let k = 0; k < lados; k++) {
      const a = inicio + i * (lados + 1) + k, b = a + lados + 1
      this.idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }

  get vertices() { return this.pos.length / 3 }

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

/** Dibuja en las medidas del mueble visto de frente: u a la derecha, v hacia arriba y w del frente hacia atrás */
export interface Pincel {
  caja: (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, c: THREE.Color, vidrio?: boolean) => void
  tubo: (a: Vector, b: Vector, radio: number, c: THREE.Color, lados?: number, tapa?: THREE.Color) => void
  /** Silueta vista de lado, en puntos (w, v), estirada entre dos anchos */
  perfil: (u0: number, u1: number, silueta: [w: number, v: number][], c: THREE.Color) => void
  aro: (centro: Vector, eje: Vector, radio: number, grueso: number, c: THREE.Color, vueltas?: number, alarga?: number) => void
}

/** Números al azar siempre iguales para el mismo código: el estante no cambia de una vista a otra */
export function azarDe(semilla: string): () => number {
  let h = 2166136261
  for (let i = 0; i < semilla.length; i++) h = Math.imul(h ^ semilla.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
