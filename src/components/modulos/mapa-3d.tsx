'use client'

// Visor del mapa del local con three.js: vista 3D (se gira con el dedo o el ratón) y vista por plantas desde arriba.
// Coordenadas del modelo (src/lib/mapa.ts): x a lo ancho, y hacia el fondo, z hacia arriba. En three.js el fondo va hacia
// -z (la calle queda en +z): así el modelo no sale en espejo (pasar y a +z cambiaría la mano de los ejes).
// Los muebles los arma src/lib/muebles-3d.ts, con sus entrepaños, casillas y gavetas.
//
// Para que vaya liviano en un celular: los muebles de cada piso van unidos en una sola malla por material (y se guardan
// armados mientras no cambie el mapa); lo resaltado se dibuja aparte, encima; tocar un mueble se resuelve con cajas y no con
// la malla; y solo se dibuja cuando algo cambia (sin tocarlo, el mapa no gasta batería).
// Se carga solo en el navegador (mapa-visor.tsx lo importa con next/dynamic y ssr: false).

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  cajaUbicacion, cuelga, esMueble, hijosPorPadre, huella, indexar, muebleDe, pisoDe,
  type Estructura, type Planta, type Tramo, type Ubicacion,
} from '@/lib/mapa'
import { armarMueble } from '@/lib/muebles-3d'

export type VistaMapa = '3d' | 'planta'

export interface Mapa3DProps {
  plantas: Planta[]
  estructura: Estructura[]
  ubicaciones: Ubicacion[]
  vista: VistaMapa
  /** Planta que se muestra; «todas» apila los pisos (en la vista por plantas se usa la primera) */
  planta: string
  /** Ubicaciones que se resaltan (las de un producto, o la elegida) */
  resaltadas: string[]
  camino?: Tramo[] | null
  /** El mueble que se tocó, o null si se tocó el piso */
  onSeleccionar?: (id: string | null) => void
  className?: string
}

/** Segundos que se anima lo resaltado: tres vueltas de la bolita */
const DURACION = 15
const SEPARACION_PISOS = 2.2 // metros de aire entre pisos en la vista 3D con todas las plantas

const COLORES = {
  claro: { fondo: 0xeef1f5, piso: 0xd9d2c7, borde: 0xb9b0a2, muro: 0x8f9aa6, puerta: 0xc98a3f, escalera: 0xa7a39a, columna: 0xd2a72c },
  oscuro: { fondo: 0x0f1620, piso: 0x2a3440, borde: 0x46525f, muro: 0x8a97a5, puerta: 0xc98a3f, escalera: 0x707a84, columna: 0xc79c26 },
}
const COLOR_AREA = { almacen: 0x2f7fd0, bodega: 0xd98a2b }
const AMARILLO = 0xffd21f
const VERDE = 0x18a058
/** Del fondo del modelo (y) a three.js (z) */
const Z = (y: number) => -y

function esOscuro() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
}

/** Altura del piso de cada planta en el modelo 3D */
function bases(plantas: Planta[], separar: boolean): Map<string, number> {
  const mapa = new Map<string, number>()
  let y = 0
  for (const p of [...plantas].sort((a, b) => a.nivel - b.nivel)) {
    mapa.set(p.id, y)
    y += Number(p.altura_m) + (separar ? SEPARACION_PISOS : 0)
  }
  return mapa
}

/** Etiqueta con prioridad: si dos se montan, queda la de mayor prioridad */
function etiqueta(texto: string, clase: string, prioridad: number): CSS2DObject {
  const div = document.createElement('div')
  div.className = clase
  div.textContent = texto
  const o = new CSS2DObject(div)
  o.userData.prioridad = prioridad
  return o
}

function liberar(objeto: THREE.Object3D) {
  objeto.traverse(o => {
    const m = o as THREE.Mesh
    m.geometry?.dispose?.()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) if (!x.userData.compartido) x.dispose()
    if (o instanceof CSS2DObject) o.element.remove()
  })
}

type Rect = { x1: number; y1: number; x2: number; y2: number }
interface Trozo extends Rect { desde: number; hasta: number }

/** Parte un muro donde hay puertas (abiertas hasta su alto) y ventanas (desde 1,4 m) */
function trozosMuro(muro: Estructura, vanos: Estructura[]): Trozo[] {
  const m = huella(muro), alto = Number(muro.alto), aLoAncho = m.x2 - m.x1 >= m.y2 - m.y1
  const corte = (a: number, b: number, desde: number, hasta: number): Trozo =>
    aLoAncho ? { x1: a, x2: b, y1: m.y1, y2: m.y2, desde, hasta } : { x1: m.x1, x2: m.x2, y1: a, y2: b, desde, hasta }
  const cortes = vanos
    .map(v => ({ v, h: huella(v) }))
    .filter(({ h }) => h.x1 < m.x2 && h.x2 > m.x1 && h.y1 < m.y2 && h.y2 > m.y1 && (h.x2 - h.x1 >= h.y2 - h.y1) === aLoAncho)
    .map(({ v, h }) => ({ a: aLoAncho ? h.x1 : h.y1, b: aLoAncho ? h.x2 : h.y2, bajo: v.tipo === 'ventana' ? 1.4 : 0, tope: Number(v.alto) }))
    .sort((p, q) => p.a - q.a)
  const trozos: Trozo[] = []
  let c = aLoAncho ? m.x1 : m.y1
  const fin = aLoAncho ? m.x2 : m.y2
  for (const { a, b, bajo, tope } of cortes) {
    if (a > c) trozos.push(corte(c, a, 0, alto))
    if (tope < alto) trozos.push(corte(Math.max(a, c), b, tope, alto))
    if (bajo) trozos.push(corte(Math.max(a, c), b, 0, bajo))
    c = Math.max(c, b)
  }
  if (c < fin) trozos.push(corte(c, fin, 0, alto))
  return trozos.filter(t => t.x2 - t.x1 > 0.01 && t.y2 - t.y1 > 0.01)
}

interface Geometrias { opaco: THREE.BufferGeometry | null; vidrio: THREE.BufferGeometry | null }
interface Lote extends Geometrias { planta: string; colgado: boolean }
interface Armado {
  porId: Map<string, Ubicacion>
  hijos: Map<string | null, Ubicacion[]>
  /** Cada mueble por separado (para resaltarlo) y la caja que ocupa (para tocarlo) */
  muebles: Map<string, Geometrias & { planta: string; colgado: boolean; caja: THREE.Box3 }>
  /** Todos los de un piso en una malla; los que cuelgan, aparte (en el plano van tenues) */
  lotes: Lote[]
}

const unir = (lista: THREE.BufferGeometry[]) => (lista.length > 1 ? mergeGeometries(lista) : lista[0] ?? null)

// Armar los muebles es lo más pesado: se hace una vez por mapa y sirve al cambiar de vista, de piso o de ventana
const armados = new WeakMap<Ubicacion[], Armado>()
function armar(ubicaciones: Ubicacion[]): Armado {
  const hecho = armados.get(ubicaciones)
  if (hecho) return hecho
  const porId = indexar(ubicaciones), hijos = hijosPorPadre(ubicaciones)
  const muebles: Armado['muebles'] = new Map()
  for (const u of ubicaciones) {
    if (!u.activo || !esMueble(u) || u.x == null) continue
    const niveles = (hijos.get(u.id) ?? []).filter(n => n.tipo === 'nivel')
    const geometrias = armarMueble(u, niveles)
    const caja = new THREE.Box3()
    for (const g of [geometrias.opaco, geometrias.vidrio]) if (g) { g.computeBoundingBox(); caja.union(g.boundingBox!) }
    muebles.set(u.id, { ...geometrias, planta: u.planta_id, colgado: cuelga(u, niveles), caja })
  }
  const lotes: Lote[] = []
  for (const planta of new Set([...muebles.values()].map(m => m.planta))) for (const colgado of [false, true]) {
    const suyos = [...muebles.values()].filter(m => m.planta === planta && m.colgado === colgado)
    const de = (k: 'opaco' | 'vidrio') => unir(suyos.map(m => m[k]).filter((g): g is THREE.BufferGeometry => !!g))
    if (suyos.length > 0) lotes.push({ planta, colgado, opaco: de('opaco'), vidrio: de('vidrio') })
  }
  const armado = { porId, hijos, muebles, lotes }
  armados.set(ubicaciones, armado)
  return armado
}

const pintar = (malla: THREE.Mesh, material: THREE.Material) => { malla.material = material }
const mostrar = (o: THREE.Object3D, visible: boolean) => { o.visible = visible }

function aclarar(m: THREE.MeshLambertMaterial, clara: boolean) {
  m.transparent = clara
  m.opacity = clara ? 0.25 : 1
  m.depthWrite = !clara
  m.needsUpdate = true
}

interface Estado {
  renderer: THREE.WebGLRenderer
  etiquetas: CSS2DRenderer
  escena: THREE.Scene
  contenido: THREE.Group
  resaltado: THREE.Group
  perspectiva: THREE.PerspectiveCamera
  orto: THREE.OrthographicCamera
  camara: THREE.Camera
  controles: OrbitControls
  lotes: { malla: THREE.Mesh; clave: 'opaco' | 'vidrio'; colgado: boolean }[]
  plantas: Map<string, THREE.Group>
  losas: Map<string, THREE.MeshLambertMaterial>
  materiales: Record<'opaco' | 'tenue' | 'vidrio' | 'vidrioTenue', THREE.MeshLambertMaterial>
  pulsos: THREE.MeshLambertMaterial[]
  flechas: THREE.Object3D[]
  caminante: { malla: THREE.Object3D; curva: THREE.CurvePath<THREE.Vector3> } | null
  destino: { objetivo: THREE.Vector3; posicion: THREE.Vector3; zoom: number } | null
  bases: Map<string, number>
  /** Segundos de animación: el pulso y la bolita paran a los DURACION, para no dibujar sin fin */
  reloj: number
  pedir: () => void
}

export default function Mapa3D({ plantas, estructura, ubicaciones, vista, planta, resaltadas, camino, onSeleccionar, className }: Mapa3DProps) {
  const contenedor = useRef<HTMLDivElement>(null)
  const estado = useRef<Estado | null>(null)
  const alSeleccionar = useRef(onSeleccionar)
  useEffect(() => { alSeleccionar.current = onSeleccionar }, [onSeleccionar])
  const tocables = useRef<Armado['muebles']>(new Map())

  // 1. Montaje: renderizadores, cámaras, controles, ciclo de dibujo y toques
  useEffect(() => {
    const el = contenedor.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    // Con el dedo, 1,5 puntos por pixel se ve igual de nítido y dibuja casi la mitad que con 2
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2))
    el.appendChild(renderer.domElement)
    renderer.domElement.style.touchAction = 'none'
    const etiquetas = new CSS2DRenderer()
    etiquetas.domElement.style.position = 'absolute'
    etiquetas.domElement.style.inset = '0'
    etiquetas.domElement.style.pointerEvents = 'none'
    el.appendChild(etiquetas.domElement)

    const escena = new THREE.Scene()
    escena.add(new THREE.HemisphereLight(0xffffff, 0x8a96a3, 1.7))
    const sol = new THREE.DirectionalLight(0xffffff, 1.5)
    sol.position.set(6, 14, 8)
    const relleno = new THREE.DirectionalLight(0xffffff, 0.5)
    relleno.position.set(-8, 6, -6)
    escena.add(sol, relleno)
    const contenido = new THREE.Group()
    const resaltado = new THREE.Group()
    escena.add(contenido, resaltado)

    const compartido = (o: THREE.MeshLambertMaterialParameters) => {
      const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o })
      m.userData.compartido = true
      return m
    }
    const materiales = {
      opaco: compartido({}),
      // Escribe profundidad: así de cada mueble tenue se ve solo su cara y no todos sus entrepaños encimados
      tenue: compartido({ transparent: true, opacity: 0.2 }),
      vidrio: compartido({ transparent: true, opacity: 0.26, depthWrite: false }),
      vidrioTenue: compartido({ transparent: true, opacity: 0.08, depthWrite: false }),
    }

    const perspectiva = new THREE.PerspectiveCamera(45, 1, 0.05, 200)
    const orto = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    const controles = new OrbitControls(perspectiva, renderer.domElement)
    controles.enableDamping = true
    controles.maxPolarAngle = Math.PI / 2.02
    controles.minDistance = 0.6
    controles.maxDistance = 45

    let cuadro = 0
    const s: Estado = {
      renderer, etiquetas, escena, contenido, resaltado, perspectiva, orto, camara: perspectiva, controles, lotes: [], plantas: new Map(),
      losas: new Map(), materiales, pulsos: [], flechas: [], caminante: null, destino: null, bases: new Map(), reloj: 0,
      pedir: () => { cuadro ||= requestAnimationFrame(dibujar) },
    }
    estado.current = s
    controles.addEventListener('change', s.pedir)
    // Si la persona mueve la cámara, se deja de acercar sola
    controles.addEventListener('start', () => { s.destino = null })

    const medir = () => {
      const ancho = el.clientWidth || 1, alto = el.clientHeight || 1
      renderer.setSize(ancho, alto)
      etiquetas.setSize(ancho, alto)
      s.perspectiva.aspect = ancho / alto
      s.perspectiva.updateProjectionMatrix()
      const mitadAlto = (s.orto.top - s.orto.bottom) / 2
      s.orto.left = -mitadAlto * (ancho / alto)
      s.orto.right = mitadAlto * (ancho / alto)
      s.orto.updateProjectionMatrix()
      s.pedir()
    }
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    medir()

    // Un toque (sin arrastrar) elige el mueble que está debajo del dedo
    let inicio: { x: number; y: number } | null = null
    const bajar = (e: PointerEvent) => { inicio = { x: e.clientX, y: e.clientY } }
    const subir = (e: PointerEvent) => {
      if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 6) return
      const r = renderer.domElement.getBoundingClientRect()
      const rayo = new THREE.Raycaster()
      rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), s.camara)
      const enPlanta = s.camara === s.orto
      let mejor: { id: string; lejos: number } | null = null
      const punto = new THREE.Vector3(), caja = new THREE.Box3()
      for (const [id, m] of tocables.current) {
        const grupo = s.plantas.get(m.planta)
        if (!grupo?.visible) continue
        caja.copy(m.caja).translate(grupo.position)
        if (!rayo.ray.intersectBox(caja, punto)) continue
        // En el plano, lo que cuelga queda detrás de lo que está en el piso
        const lejos = rayo.ray.origin.distanceTo(punto) + (enPlanta && m.colgado ? 100 : 0)
        if (!mejor || lejos < mejor.lejos) mejor = { id, lejos }
      }
      alSeleccionar.current?.(mejor?.id ?? null)
    }
    renderer.domElement.addEventListener('pointerdown', bajar)
    renderer.domElement.addEventListener('pointerup', subir)

    // Etiquetas montadas: gana la de mayor prioridad. El tamaño se mide una vez por etiqueta y el lugar se calcula, sin
    // preguntarle a la página en cada cuadro.
    const tamanos = new WeakMap<HTMLElement, { w: number; h: number }>()
    const lugar = new THREE.Vector3()
    const despejar = () => {
      const w = el.clientWidth / 2, h = el.clientHeight / 2
      const lista: { el: HTMLElement; p: number; x: number; y: number; w: number; h: number }[] = []
      escena.traverseVisible(o => {
        if (!(o instanceof CSS2DObject) || o.element.style.display === 'none') return
        let t = tamanos.get(o.element)
        if (!t) { t = { w: o.element.offsetWidth, h: o.element.offsetHeight }; if (t.w) tamanos.set(o.element, t) }
        lugar.setFromMatrixPosition(o.matrixWorld).project(s.camara)
        lista.push({ el: o.element, p: o.userData.prioridad ?? 0, x: lugar.x * w, y: -lugar.y * h, ...t })
      })
      lista.sort((a, b) => b.p - a.p)
      const puestas: typeof lista = []
      for (const e of lista) {
        const choca = puestas.some(q => Math.abs(e.x - q.x) < (e.w + q.w) / 2 + 2 && Math.abs(e.y - q.y) < (e.h + q.h) / 2 + 1)
        e.el.style.opacity = choca ? '0' : '1'
        if (!choca) puestas.push(e)
      }
    }

    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let antes = 0, despejado = 0, repaso: ReturnType<typeof setTimeout> | undefined
    // Dibuja un cuadro y pide otro solo si algo se está moviendo (el giro que frena, el acercamiento o la animación)
    function dibujar(ahora: number) {
      cuadro = 0
      const paso = Math.min(0.1, Math.max(0, ahora - antes) / 1000) // por tiempo y no por cuadro: igual en un celular lento
      antes = ahora
      if (!quieto && s.reloj < DURACION && (s.pulsos.length || s.caminante)) {
        s.reloj += paso
        for (const m of s.pulsos) m.emissiveIntensity = 0.45 + 0.3 * Math.sin(s.reloj * 5)
        for (const f of s.flechas) f.position.y = f.userData.y + 0.12 * Math.sin(s.reloj * 4)
        if (s.caminante) s.caminante.malla.position.copy(s.caminante.curva.getPointAt(s.reloj < DURACION ? (s.reloj / 5) % 1 : 1))
        s.pedir()
      }
      if (s.destino) {
        // Acercamiento suave hacia lo resaltado
        const k = quieto ? 1 : 1 - Math.exp(-6 * paso)
        s.controles.target.lerp(s.destino.objetivo, k)
        s.camara.position.lerp(s.destino.posicion, k)
        if (s.camara === s.orto) {
          s.orto.zoom += (s.destino.zoom - s.orto.zoom) * k
          s.orto.updateProjectionMatrix()
        }
        if (s.controles.target.distanceTo(s.destino.objetivo) < 0.01 && s.camara.position.distanceTo(s.destino.posicion) < 0.02) s.destino = null
        s.pedir()
      }
      s.controles.update() // si el giro todavía frena, avisa con «change» y se pide otro cuadro
      s.renderer.render(s.escena, s.camara)
      s.etiquetas.render(s.escena, s.camara)
      clearTimeout(repaso)
      if (ahora - despejado > 150) { despejado = ahora; despejar() }
      else repaso = setTimeout(despejar, 160) // al quedarse quieta la cámara, un último repaso
    }

    return () => {
      cancelAnimationFrame(cuadro)
      clearTimeout(repaso)
      observador.disconnect()
      renderer.domElement.removeEventListener('pointerdown', bajar)
      renderer.domElement.removeEventListener('pointerup', subir)
      controles.dispose()
      liberar(escena)
      Object.values(materiales).forEach(m => m.dispose())
      renderer.dispose()
      renderer.domElement.remove()
      etiquetas.domElement.remove()
      estado.current = null
    }
  }, [])

  // 2. Contenido: pisos, estructura, zonas y muebles de las plantas visibles; encuadre inicial
  useEffect(() => {
    const s = estado.current
    if (!s) return
    const oscuro = esOscuro()
    const tema = oscuro ? COLORES.oscuro : COLORES.claro
    s.renderer.setClearColor(tema.fondo)
    liberar(s.contenido)
    s.contenido.clear()
    s.lotes = []
    s.plantas = new Map()
    s.losas = new Map()

    const enPlanta = vista === 'planta'
    const plantaVista = enPlanta && planta === 'todas' ? [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id : planta
    const visibles = plantas.filter(p => plantaVista === 'todas' || p.id === plantaVista)
    const separar = !enPlanta && plantaVista === 'todas'
    s.bases = bases(plantas, separar)
    const { porId, hijos, muebles, lotes } = armar(ubicaciones)
    tocables.current = muebles
    const clase = `mapa-etiqueta ${oscuro ? 'mapa-etiqueta-oscura' : ''}`
    const calle = [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id

    for (const p of visibles) {
      const grupo = new THREE.Group()
      const colores = new Map<string, THREE.MeshLambertMaterial>()
      grupo.position.y = plantaVista === 'todas' ? s.bases.get(p.id) ?? 0 : 0
      s.contenido.add(grupo)
      s.plantas.set(p.id, grupo)
      // Lo del mismo material se junta en una sola malla al final
      const porMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>()
      const poner = (g: THREE.BufferGeometry, material: THREE.Material) => { porMaterial.set(material, [...(porMaterial.get(material) ?? []), g]) }
      const bloque = (t: Rect, desde: number, hasta: number, material: THREE.Material) =>
        poner(new THREE.BoxGeometry(t.x2 - t.x1, Math.max(hasta - desde, 0.01), t.y2 - t.y1).translate((t.x1 + t.x2) / 2, (desde + hasta) / 2, Z((t.y1 + t.y2) / 2)), material)
      const de = (color: number, mas: THREE.MeshLambertMaterialParameters = {}) => {
        const clave = `${color} ${JSON.stringify(mas)}`
        const m = colores.get(clave) ?? new THREE.MeshLambertMaterial({ color, ...mas })
        colores.set(clave, m)
        return m
      }

      // Piso
      const rect = pisoDe(p)
      const losa = new THREE.MeshLambertMaterial({ color: tema.piso })
      s.losas.set(p.id, losa)
      bloque({ x1: rect.x, y1: rect.y, x2: rect.x + rect.ancho, y2: rect.y + rect.fondo }, -0.12, 0, losa)
      if (separar) {
        const nombre = etiqueta(p.nombre, `${clase} mapa-etiqueta-planta`, 90)
        nombre.position.set(rect.x - 0.6, 0.3, Z(rect.y + rect.fondo / 2))
        grupo.add(nombre)
      }
      if (p.id === calle) {
        const t = etiqueta('Calle', `${clase} mapa-etiqueta-chica`, 60)
        t.position.set(p.ancho_m / 2, 0, Z(-0.7))
        grupo.add(t)
      }

      // Estructura
      const aqui = estructura.filter(x => x.planta_id === p.id)
      const vanos = aqui.filter(e => e.tipo === 'puerta' || e.tipo === 'ventana')
      const muro = new THREE.MeshLambertMaterial({ color: tema.muro, transparent: !enPlanta, opacity: enPlanta ? 1 : 0.16, depthWrite: enPlanta })
      const zocalo = new THREE.MeshLambertMaterial({ color: tema.muro })
      for (const e of aqui) {
        const h = huella(e)
        if (e.tipo === 'muro') {
          for (const t of trozosMuro(e, vanos)) {
            if (t.desde === 0) bloque(t, 0, enPlanta ? 0.3 : 0.12, zocalo)
            if (!enPlanta) bloque(t, t.desde || 0.12, t.hasta, muro)
          }
        } else if (e.tipo === 'escalera') {
          const pasos = 14, giro = THREE.MathUtils.degToRad(Number(e.rotacion)), alto = Number(e.alto)
          const lugar = new THREE.Matrix4().makeRotationY(giro).setPosition((h.x1 + h.x2) / 2, 0, Z((h.y1 + h.y2) / 2))
          for (let i = 0; i < pasos; i++) {
            // Escalones con el hueco de abajo libre: ahí también se guarda mercancía
            const sube = (alto / pasos) * (i + 1), grueso = Math.min(sube, 0.3)
            poner(new THREE.BoxGeometry(e.ancho, enPlanta ? 0.02 + i * 0.01 : grueso, e.fondo / pasos)
              .translate(0, enPlanta ? 0.02 : sube - grueso / 2, e.fondo / 2 - (e.fondo / pasos) * (i + 0.5)).applyMatrix4(lugar), de(tema.escalera))
          }
          if (enPlanta || !separar) {
            const t = etiqueta(`${/servicio/i.test(e.nombre ?? '') ? 'Escalera de servicio' : 'Escalera'} · sube`, `${clase} mapa-etiqueta-chica`, 50)
            t.position.set((h.x1 + h.x2) / 2, 0.6, Z((h.y1 + h.y2) / 2))
            grupo.add(t)
          }
        } else if (e.tipo === 'puerta') {
          // El vano queda abierto: una franja en el piso y, si es una reja, el cajón de arriba
          bloque(h, 0, enPlanta ? 0.05 : 0.015, de(tema.puerta))
          const reja = /reja|persiana/i.test(e.nombre ?? '')
          if (reja && !enPlanta) bloque(h, Number(e.alto) - 0.22, Number(e.alto), de(0xb5332b))
          if (e.nombre && (enPlanta || !separar)) {
            const t = etiqueta(e.nombre.replace(/\s*\([^)]*\)/g, ''), `${clase} mapa-etiqueta-chica`, reja ? 40 : 20)
            t.position.set((h.x1 + h.x2) / 2, 0.2, Z((h.y1 + h.y2) / 2))
            grupo.add(t)
          }
        } else if (e.tipo === 'columna') {
          bloque(h, 0, enPlanta ? 0.35 : Number(e.alto), de(/azul/i.test(e.nombre ?? '') ? 0x1f7ec2 : tema.columna))
        } else if (e.tipo === 'baranda') {
          bloque(h, 0, enPlanta ? 0.2 : Math.max(Number(e.alto), 0.05), de(0x2ba0b5, { transparent: true, opacity: 0.55 }))
        }
      }

      // Zonas (áreas teñidas en el piso) y muebles con sus niveles
      for (const u of ubicaciones) {
        if (u.planta_id !== p.id || !u.activo) continue
        if (u.tipo === 'zona') {
          const caja = cajaUbicacion(u, porId)
          const conHijas = (hijos.get(u.id) ?? []).some(x => x.tipo === 'zona')
          if (!caja) continue
          const centro = new THREE.Vector3(caja.x + caja.ancho / 2, 0.05, Z(caja.y + caja.fondo / 2))
          if (!conHijas) {
            poner(new THREE.PlaneGeometry(caja.ancho - 0.04, caja.fondo - 0.04).rotateX(-Math.PI / 2).translate(centro.x, 0.012, centro.z),
              de(COLOR_AREA[u.area], { transparent: true, opacity: 0.16, depthWrite: false }))
          }
          // Con todos los pisos se nombra lo grande; con uno solo, cada zona
          if (separar ? !u.padre_id : !conHijas) {
            const t = etiqueta(u.nombre, clase, separar ? 70 : 45)
            t.position.set(centro.x, separar ? 2.6 : enPlanta ? 3.5 : 1.2, centro.z)
            grupo.add(t)
          }
          continue
        }
        if (enPlanta && muebles.get(u.id)?.colgado === false) {
          const t = etiqueta(u.codigo.split('-').slice(-1)[0], `${clase} mapa-etiqueta-chica`, 30)
          t.position.set(Number(u.x) + Number(u.ancho) / 2, Number(u.alto ?? 1) + 0.3, Z(Number(u.y) + Number(u.fondo) / 2))
          grupo.add(t)
        }
      }
      for (const [material, geometrias] of porMaterial) {
        const g = unir(geometrias)
        if (g) grupo.add(new THREE.Mesh(g, material))
        if (geometrias.length > 1) for (const x of geometrias) x.dispose()
      }
      for (const lote of lotes) {
        if (lote.planta !== p.id) continue
        for (const clave of ['opaco', 'vidrio'] as const) {
          const g = lote[clave]
          if (!g) continue
          const malla = new THREE.Mesh(g, s.materiales[clave])
          grupo.add(malla)
          s.lotes.push({ malla, clave, colgado: lote.colgado })
        }
      }
    }

    // Encuadre inicial: el piso que se ve (un segundo piso puede ocupar solo una parte)
    const pisos = visibles.map(pisoDe)
    const x1 = Math.min(...pisos.map(r => r.x), 10), x2 = Math.max(...pisos.map(r => r.x + r.ancho), 1)
    const y1 = Math.min(...pisos.map(r => r.y), 10), y2 = Math.max(...pisos.map(r => r.y + r.fondo), 1)
    const ancho = x2 - x1, fondo = y2 - y1
    const altoTotal = separar ? Math.max(...visibles.map(p => (s.bases.get(p.id) ?? 0) + Number(p.altura_m)), 3) : 0
    const centro = new THREE.Vector3((x1 + x2) / 2, altoTotal / 3, Z((y1 + y2) / 2))
    s.destino = null
    const el = contenedor.current
    const proporcion = el ? (el.clientWidth || 1) / (el.clientHeight || 1) : 1
    if (enPlanta) {
      s.camara = s.orto
      s.controles.object = s.orto
      s.controles.enableRotate = false
      s.controles.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }
      s.controles.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      const mitad = Math.max(fondo / 2 + 0.6, (ancho / 2 + 0.3) / proporcion) * 1.04
      s.orto.top = mitad
      s.orto.bottom = -mitad
      s.orto.left = -mitad * proporcion
      s.orto.right = mitad * proporcion
      s.orto.zoom = 1
      s.orto.position.set(centro.x, 40, centro.z)
      s.orto.up.set(0, 0, -1) // el fondo arriba de la pantalla y la fachada abajo, sin espejo
      s.orto.lookAt(centro.x, 0, centro.z)
      s.orto.updateProjectionMatrix()
      s.controles.target.set(centro.x, 0, centro.z)
    } else {
      s.camara = s.perspectiva
      s.controles.object = s.perspectiva
      s.controles.enableRotate = true
      s.controles.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
      s.controles.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      // Desde la calle, un poco a la derecha y en alto: así se entra al local. En vertical, más lejos para que quepa.
      const lejos = (Math.max(ancho, fondo) * 0.72 + altoTotal * 0.45) * Math.max(1, 1.05 / proporcion)
      s.perspectiva.position.set(centro.x + ancho * 0.25, centro.y + lejos * 0.95, centro.z + fondo / 2 + lejos * 0.55)
      s.controles.target.copy(centro)
      s.perspectiva.lookAt(centro)
    }
    s.controles.update()
    s.pedir()
  }, [plantas, estructura, ubicaciones, vista, planta])

  // 3. Resaltado, camino y acercamiento
  useEffect(() => {
    const s = estado.current
    if (!s) return
    liberar(s.resaltado)
    s.resaltado.clear()
    s.pulsos = []
    s.flechas = []
    s.caminante = null
    s.reloj = 0
    const { porId, hijos, muebles: armadas } = armar(ubicaciones)
    const enPlanta = vista === 'planta'
    const plantaVista = enPlanta && planta === 'todas' ? [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id : planta
    const visible = (plantaId: string) => plantaVista === 'todas' || plantaId === plantaVista
    const baseDe = (plantaId: string) => (plantaVista === 'todas' ? s.bases.get(plantaId) ?? 0 : 0)
    const elegidas = resaltadas.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u)

    // Los muebles que no tienen que ver quedan tenues; un piso que no interviene se esconde
    const muebles = new Set<string>()
    for (const u of elegidas) {
      const m = muebleDe(u, porId)
      if (m) { muebles.add(m.id); continue }
      const juntar = (z: Ubicacion) => { for (const h of hijos.get(z.id) ?? []) { if (esMueble(h)) muebles.add(h.id); else if (h.tipo === 'zona') juntar(h) } }
      juntar(u)
    }
    const hay = elegidas.length > 0
    for (const { malla, clave, colgado } of s.lotes) {
      pintar(malla, hay || (enPlanta && colgado) ? s.materiales[clave === 'opaco' ? 'tenue' : 'vidrioTenue'] : s.materiales[clave])
    }
    // Los elegidos se dibujan enteros encima de su copia tenue
    for (const id of muebles) {
      const m = armadas.get(id)
      if (!m || !visible(m.planta)) continue
      for (const clave of ['opaco', 'vidrio'] as const) {
        const g = m[clave]
        if (!g) continue
        const malla = new THREE.Mesh(g, s.materiales[clave])
        malla.position.y = baseDe(m.planta)
        s.resaltado.add(malla)
      }
    }
    const intervienen = new Set([...elegidas.map(u => u.planta_id), ...(camino ?? []).map(t => t.planta_id)])
    for (const [id, grupo] of s.plantas) mostrar(grupo, !hay || intervienen.has(id) || !visible(elegidas[0].planta_id))
    // Si el recorrido pasa por debajo, el piso de arriba se deja ver a través
    const niveles = plantas.filter(p => intervienen.has(p.id)).map(p => p.nivel)
    for (const p of plantas) {
      const losa = s.losas.get(p.id)
      if (losa) aclarar(losa, hay && plantaVista === 'todas' && niveles.some(n => n < p.nivel))
    }

    let primero: { centro: THREE.Vector3; cima: THREE.Vector3; tam: number } | null = null
    for (const u of elegidas) {
      if (!visible(u.planta_id)) continue
      const caja = cajaUbicacion(u, porId)
      if (!caja) continue
      const base = baseDe(u.planta_id), h = huella(caja)
      const esZona = u.tipo === 'zona', dentro = u.tipo === 'nivel' || u.tipo === 'casilla'
      const mueble = muebleDe(u, porId)
      const tope = Number(mueble?.alto ?? 1)
      const z0 = dentro ? Number(caja.z) : 0
      const alto = esZona ? 0.04 : dentro ? Math.max(Number(caja.alto) || 0.25, 0.08) : Math.max(tope, 0.2)
      const material = new THREE.MeshLambertMaterial({ color: AMARILLO, emissive: AMARILLO, emissiveIntensity: 0.5, transparent: true, opacity: esZona ? 0.45 : dentro ? 0.82 : 0.22, depthWrite: dentro })
      s.pulsos.push(material)
      const m = 0.015
      const marca = new THREE.Mesh(new THREE.BoxGeometry(h.x2 - h.x1 + m, alto, h.y2 - h.y1 + m), material)
      marca.position.set((h.x1 + h.x2) / 2, base + z0 + alto / 2, Z((h.y1 + h.y2) / 2))
      s.resaltado.add(marca)
      if (!esZona) {
        // Borde siempre visible, aunque otro mueble lo tape
        const borde = new THREE.LineSegments(new THREE.EdgesGeometry(marca.geometry), new THREE.LineBasicMaterial({ color: 0xc98a00, depthTest: false, transparent: true }))
        borde.position.copy(marca.position)
        borde.renderOrder = 5
        s.resaltado.add(borde)
        // Flecha que baja sobre el mueble
        const flecha = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), new THREE.MeshBasicMaterial({ color: 0xe11d2e, depthTest: false, transparent: true }))
        flecha.rotation.x = Math.PI
        flecha.renderOrder = 6
        flecha.position.set(marca.position.x, base + tope + 0.45, marca.position.z)
        flecha.userData.y = flecha.position.y
        s.resaltado.add(flecha)
        s.flechas.push(flecha)
      }
      const t = etiqueta(u.codigo, 'mapa-etiqueta mapa-etiqueta-resaltada', 100)
      t.position.set(marca.position.x, base + (esZona ? 0.4 : tope + 1), marca.position.z)
      s.resaltado.add(t)
      if (!primero) primero = { centro: marca.position.clone(), cima: t.position.clone(), tam: Math.max(h.x2 - h.x1, h.y2 - h.y1, dentro ? 0 : tope * 0.7) }
    }

    // Camino desde el punto de partida, con una bolita que lo recorre
    const recorrido = new THREE.CurvePath<THREE.Vector3>()
    let anterior: THREE.Vector3 | null = null
    for (const tramo of camino ?? []) {
      if (!visible(tramo.planta_id)) { anterior = null; continue }
      const y = baseDe(tramo.planta_id) + 0.07
      for (const p of tramo.puntos) {
        const punto = new THREE.Vector3(p.x, y, Z(p.y))
        if (anterior && anterior.distanceTo(punto) > 0.01) recorrido.add(new THREE.LineCurve3(anterior, punto))
        anterior = punto
      }
    }
    if (recorrido.curves.length > 0) {
      const material = new THREE.MeshBasicMaterial({ color: VERDE })
      // Un tubo por tramo recto: así no se redondean las esquinas ni se cortan los muebles
      for (const c of recorrido.curves as THREE.LineCurve3[]) {
        const largo = c.v1.distanceTo(c.v2)
        const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, largo, 8), material)
        tubo.position.copy(c.v1).lerp(c.v2, 0.5)
        tubo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.v2.clone().sub(c.v1).normalize())
        const codo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), material)
        codo.position.copy(c.v2)
        s.resaltado.add(tubo, codo)
      }
      const inicio = (recorrido.curves[0] as THREE.LineCurve3).v1
      const punto = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), material)
      punto.position.copy(inicio)
      s.resaltado.add(punto)
      const t = etiqueta('Sales de aquí', 'mapa-etiqueta mapa-etiqueta-camino', 95)
      t.position.copy(inicio).add(new THREE.Vector3(0, 0.45, 0))
      s.resaltado.add(t)
      const malla = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }))
      malla.position.copy(inicio)
      s.resaltado.add(malla)
      s.caminante = { malla, curva: recorrido }
    }

    // La cámara va a lo resaltado: el recorrido completo o, sin él, la ubicación
    if (primero) {
      const encuadre = new THREE.Box3().setFromPoints([primero.centro, primero.cima, ...(recorrido.curves as THREE.LineCurve3[]).flatMap(c => [c.v1, c.v2])])
      const { tam } = primero
      const el = contenedor.current
      const proporcion = el ? (el.clientWidth || 1) / (el.clientHeight || 1) : 1
      if (s.camara === s.orto) {
        const medio = encuadre.getCenter(new THREE.Vector3()), medida = encuadre.getSize(new THREE.Vector3())
        const mitad = Math.max((medida.z + 2.6) / 2, (medida.x + 2.6) / 2 / proporcion)
        s.destino = { objetivo: new THREE.Vector3(medio.x, 0, medio.z), posicion: new THREE.Vector3(medio.x, 40, medio.z), zoom: Math.min(2.2, Math.max(1, s.orto.top / mitad)) }
      } else {
        // Desde arriba, con todo el recorrido a la vista
        const medio = encuadre.getCenter(new THREE.Vector3()), radio = Math.max(encuadre.getSize(new THREE.Vector3()).length() / 2, tam * 0.8, 1.6)
        const lejos = (radio / Math.sin(THREE.MathUtils.degToRad(22.5))) * Math.max(1, 0.95 / proporcion) * 1.1
        // Siempre mirando desde la calle hacia el fondo, igual que el plano: así no se pierde la orientación
        const hacia = new THREE.Vector3(0.12, 1.15, 0.7).normalize()
        s.destino = { objetivo: medio, posicion: medio.clone().addScaledVector(hacia, lejos), zoom: 1 }
      }
    }
    s.pedir()
  }, [resaltadas, camino, ubicaciones, estructura, plantas, vista, planta])

  return (
    <div
      ref={contenedor}
      className={`relative isolate overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={vista === '3d' ? 'Mapa 3D del local' : 'Plano del local desde arriba'}
    />
  )
}
