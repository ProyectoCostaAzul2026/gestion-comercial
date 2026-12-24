// Pinta un mueble solo, visto de cerca, en un lienzo normal. Un único dibujante de WebGL sirve para todos los muebles de la
// página (los navegadores de celular solo dejan unos pocos abiertos a la vez): dibuja, copia la imagen al lienzo y queda libre.

import * as THREE from 'three'
import { cuelga, type Ubicacion } from '@/lib/mapa'
import { armarMueble, baseMueble } from '@/lib/muebles-3d'

export interface Parte { u: Ubicacion; nivel: Ubicacion; caja: THREE.Box3 }

export interface Vista {
  escena: THREE.Scene
  camara: THREE.PerspectiveCamera
  marcas: THREE.Group
  /** Todo lo que se ve, para encuadrar */
  entorno: THREE.Box3
  /** Cada nivel y casilla con el espacio que ocupa */
  partes: Parte[]
  niveles: { u: Ubicacion; v: number; h: number }[]
  soltar: () => void
}

let dibujante: THREE.WebGLRenderer | null = null
function pedirDibujante(): THREE.WebGLRenderer {
  if (dibujante) return dibujante
  const nuevo = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  nuevo.domElement.addEventListener('webglcontextlost', () => { if (dibujante === nuevo) dibujante = null })
  dibujante = nuevo
  return nuevo
}

const metal = new THREE.MeshLambertMaterial({ vertexColors: true })
const cristal = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false })

/** `vacia` dice qué niveles y casillas no tienen productos: esos se dibujan sin mercancía */
export function crearVista(mueble: Ubicacion, hijos: Map<string | null, Ubicacion[]>, vacia?: (u: Ubicacion, nivel: Ubicacion) => boolean): Vista {
  const { W, D } = baseMueble(mueble)
  const niveles = (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel')
  // De frente a quien mira, sin importar hacia dónde mira en el local
  const piezas = armarMueble({ ...mueble, x: 0, y: 0, frente: 'fachada', ancho: W, fondo: D }, niveles, {
    fino: true, pared: true,
    sinNada: vacia && ((nivel, i) => vacia((hijos.get(nivel.id) ?? []).filter(c => c.tipo === 'casilla')[i] ?? nivel, nivel)),
  })
  const escena = new THREE.Scene(), entorno = new THREE.Box3()
  const sol = new THREE.DirectionalLight(0xfff3e0, 2.1), relleno = new THREE.DirectionalLight(0xe6f0ff, 0.55)
  sol.position.set(-2.5, 5, 6)
  relleno.position.set(5, 1.5, 3)
  escena.add(new THREE.HemisphereLight(0xffffff, 0x7d8894, 1.55), sol, relleno)
  for (const [g, material] of [[piezas.opaco, metal], [piezas.vidrio, cristal]] as const) {
    if (!g) continue
    g.computeBoundingBox()
    entorno.union(g.boundingBox!)
    escena.add(new THREE.Mesh(g, material))
  }
  let sombra: THREE.Mesh | null = null
  if (!cuelga(mueble, niveles) && entorno.min.y < 0.05) {
    // Sombra en el piso
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = 64
    const c = lienzo.getContext('2d')!, d = c.createRadialGradient(32, 32, 8, 32, 32, 32)
    d.addColorStop(0, 'rgba(10,20,32,.42)')
    d.addColorStop(1, 'rgba(10,20,32,0)')
    c.fillStyle = d
    c.fillRect(0, 0, 64, 64)
    sombra = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5 + 0.3, D * 1.7 + 0.4).rotateX(-Math.PI / 2).translate(W / 2, -0.004, -D / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lienzo), transparent: true, depthWrite: false }))
    escena.add(sombra)
  }
  const marcas = new THREE.Group()
  escena.add(marcas)
  const partes: Parte[] = []
  const caja = (u0: number, u1: number, v: number, h: number) => new THREE.Box3(new THREE.Vector3(u0, v, -D), new THREE.Vector3(u1, v + h, 0))
  for (const nivel of niveles) {
    const v = Number(nivel.z), h = Math.max(Number(nivel.alto ?? 0.3), 0.06)
    const casillas = (hijos.get(nivel.id) ?? []).filter(c => c.tipo === 'casilla')
    if (casillas.length) casillas.forEach((u, i) => partes.push({ u, nivel, caja: caja((W * i) / casillas.length, (W * (i + 1)) / casillas.length, v, h) }))
    else partes.push({ u: nivel, nivel, caja: caja(0, W, v, h) })
  }
  return {
    escena, marcas, entorno, partes, camara: new THREE.PerspectiveCamera(26, 1, 0.1, 60),
    niveles: niveles.map(u => ({ u, v: Number(u.z), h: Number(u.alto ?? 0.3) })),
    soltar: () => {
      for (const g of [piezas.opaco, piezas.vidrio]) g?.dispose()
      if (sombra) { const mat = sombra.material as THREE.MeshBasicMaterial; mat.map?.dispose(); mat.dispose(); sombra.geometry.dispose() }
      limpiar(marcas)
    },
  }
}

function limpiar(g: THREE.Group) {
  g.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose() })
  g.clear()
}

/** Señala las ubicaciones buscadas: bloque amarillo translúcido con marco rojo */
export function marcar(vista: Vista, ids: Set<string>) {
  limpiar(vista.marcas)
  for (const { u, nivel, caja } of vista.partes) {
    if (!ids.has(u.id) && !ids.has(nivel.id)) continue
    const t = caja.getSize(new THREE.Vector3())
    const bloque = new THREE.Mesh(new THREE.BoxGeometry(t.x, t.y, t.z + 0.04), new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.55, depthWrite: false }))
    caja.getCenter(bloque.position)
    bloque.renderOrder = 5
    vista.marcas.add(bloque)
    // Marco rojo grueso al frente: el relleno amarillo solo se pierde en los muebles amarillos
    const g = Math.max(0.014, vista.entorno.max.y * 0.007), frente = new THREE.MeshBasicMaterial({ color: 0xe11d2e })
    for (const [x, y, a, h] of [[0, t.y / 2, t.x + g, g], [0, -t.y / 2, t.x + g, g], [t.x / 2, 0, g, t.y], [-t.x / 2, 0, g, t.y]]) {
      const lado = new THREE.Mesh(new THREE.BoxGeometry(a, h, 0.012), frente.clone())
      caja.getCenter(lado.position)
      lado.position.x += x
      lado.position.y += y
      lado.position.z = 0.035
      vista.marcas.add(lado)
    }
    frente.dispose()
  }
}

/** Ubica la cámara para que el mueble quepa entero desde ese ángulo (radianes) */
export function encuadrar(vista: Vista, giro: number, inclinacion: number, aspecto: number, margen = { izq: 0.1, otros: 0.04 }) {
  const { camara, entorno } = vista
  const centro = entorno.getCenter(new THREE.Vector3())
  const hacia = new THREE.Vector3(Math.sin(giro) * Math.cos(inclinacion), Math.sin(inclinacion), Math.cos(giro) * Math.cos(inclinacion))
  const derecha = new THREE.Vector3(Math.cos(giro), 0, -Math.sin(giro)), arriba = new THREE.Vector3().crossVectors(hacia, derecha)
  const ty = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * (1 - margen.otros * 2), tx = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * aspecto * (1 - margen.izq * 2)
  let lejos = 0
  for (const x of [entorno.min.x, entorno.max.x]) for (const y of [entorno.min.y, entorno.max.y]) for (const z of [entorno.min.z, entorno.max.z]) {
    const p = new THREE.Vector3(x, y, z).sub(centro), fondo = p.dot(hacia)
    lejos = Math.max(lejos, Math.abs(p.dot(derecha)) / tx + fondo, Math.abs(p.dot(arriba)) / ty + fondo)
  }
  camara.aspect = aspecto
  camara.position.copy(centro).addScaledVector(hacia, lejos)
  camara.lookAt(centro)
  camara.updateProjectionMatrix()
  camara.updateMatrixWorld()
}

/** Dibuja la vista en el lienzo; lanza un error si el equipo no tiene WebGL */
export function pintar(vista: Vista, lienzo: HTMLCanvasElement, ancho: number, alto: number, densidad: number): CanvasRenderingContext2D | null {
  const r = pedirDibujante(), w = Math.round(ancho * densidad), h = Math.round(alto * densidad)
  r.setPixelRatio(1)
  r.setSize(w, h, false)
  r.setClearColor(0x000000, 0)
  r.render(vista.escena, vista.camara)
  if (lienzo.width !== w) lienzo.width = w
  if (lienzo.height !== h) lienzo.height = h
  const c = lienzo.getContext('2d')
  if (!c) return null
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, w, h)
  c.drawImage(r.domElement, 0, 0, w, h)
  c.setTransform(densidad, 0, 0, densidad, 0, 0)
  return c
}

/** Un punto del mueble en el lienzo, en píxeles */
export function enPantalla(vista: Vista, x: number, y: number, z: number, ancho: number, alto: number): [number, number] {
  const p = new THREE.Vector3(x, y, z).project(vista.camara)
  return [((p.x + 1) / 2) * ancho, ((1 - p.y) / 2) * alto]
}

/** El nivel o casilla que se tocó */
export function tocar(vista: Vista, px: number, py: number): Parte | null {
  const rayo = new THREE.Raycaster()
  rayo.setFromCamera(new THREE.Vector2(px * 2 - 1, 1 - py * 2), vista.camara)
  let cerca: { parte: Parte; d: number } | null = null
  const punto = new THREE.Vector3()
  for (const parte of vista.partes) {
    if (!rayo.ray.intersectBox(parte.caja, punto)) continue
    const d = punto.distanceTo(vista.camara.position)
    if (!cerca || d < cerca.d) cerca = { parte, d }
  }
  return cerca?.parte ?? null
}
