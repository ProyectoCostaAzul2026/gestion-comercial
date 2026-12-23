'use client'

// Visor del mapa del local con three.js: vista 3D (se gira con el dedo o el ratón) y vista por plantas desde arriba.
// Coordenadas del modelo (src/lib/mapa.ts): x a lo ancho, y hacia el fondo, z hacia arriba. En three.js el fondo va hacia
// -z (la calle queda en +z): así el modelo no sale en espejo (pasar y a +z cambiaría la mano de los ejes).
// Los muebles los arma src/lib/muebles-3d.ts, con sus entrepaños, casillas y gavetas.
// Se carga solo en el navegador (mapa-visor.tsx lo importa con next/dynamic y ssr: false).

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  anchoFrente, cajaUbicacion, cuelga, esMueble, hijosPorPadre, huella, indexar, muebleDe, pisoDe,
  type Estructura, type Planta, type Tramo, type Ubicacion,
} from '@/lib/mapa'
import { armarMueble, direccionFrente, nivelEnPunto } from '@/lib/muebles-3d'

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
  /** Pararse frente al mueble resaltado, en vez de verlo desde arriba con su camino */
  deFrente?: boolean
  onSeleccionar?: (id: string | null) => void
  className?: string
}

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

interface Pieza { opaco: THREE.Mesh | null; vidrio: THREE.Mesh | null; colgado: boolean }

function pintarPieza(pieza: Pieza, materiales: Estado['materiales'], tenue: boolean, visible: boolean) {
  for (const m of [pieza.opaco, pieza.vidrio]) if (m) m.visible = visible
  if (pieza.opaco) pieza.opaco.material = tenue ? materiales.tenue : materiales.opaco
  if (pieza.vidrio) pieza.vidrio.material = tenue ? materiales.vidrioTenue : materiales.vidrio
}

const mostrar = (o: THREE.Object3D, visible: boolean) => { o.visible = visible }

function aclarar(m: THREE.MeshStandardMaterial, clara: boolean) {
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
  seleccionables: THREE.Object3D[]
  piezas: Map<string, Pieza>
  plantas: Map<string, THREE.Group>
  losas: Map<string, THREE.MeshStandardMaterial>
  materiales: Record<'opaco' | 'tenue' | 'vidrio' | 'vidrioTenue', THREE.MeshStandardMaterial>
  pulsos: THREE.MeshStandardMaterial[]
  flechas: THREE.Object3D[]
  caminante: { malla: THREE.Object3D; curva: THREE.CurvePath<THREE.Vector3> } | null
  destino: { objetivo: THREE.Vector3; posicion: THREE.Vector3; zoom: number } | null
  bases: Map<string, number>
  /** Hay que volver a dibujar */
  sucio: boolean
}

export default function Mapa3D({ plantas, estructura, ubicaciones, vista, planta, resaltadas, camino, deFrente, onSeleccionar, className }: Mapa3DProps) {
  const contenedor = useRef<HTMLDivElement>(null)
  const estado = useRef<Estado | null>(null)
  const alSeleccionar = useRef(onSeleccionar)
  useEffect(() => { alSeleccionar.current = onSeleccionar }, [onSeleccionar])
  const datos = useRef<{ porId: Map<string, Ubicacion>; hijos: Map<string | null, Ubicacion[]> }>({ porId: new Map(), hijos: new Map() })

  // 1. Montaje: renderizadores, cámaras, controles, ciclo de dibujo y toques
  useEffect(() => {
    const el = contenedor.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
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

    const compartido = (o: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, ...o })
      m.userData.compartido = true
      return m
    }
    const materiales = {
      opaco: compartido({}),
      // Escribe profundidad: así de cada mueble tenue se ve solo su cara y no todos sus entrepaños encimados
      tenue: compartido({ transparent: true, opacity: 0.2 }),
      vidrio: compartido({ transparent: true, opacity: 0.26, roughness: 0.2, depthWrite: false }),
      vidrioTenue: compartido({ transparent: true, opacity: 0.08, roughness: 0.2, depthWrite: false }),
    }

    const perspectiva = new THREE.PerspectiveCamera(45, 1, 0.05, 200)
    const orto = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    const controles = new OrbitControls(perspectiva, renderer.domElement)
    controles.enableDamping = true
    controles.maxPolarAngle = Math.PI / 2.02
    controles.minDistance = 0.6
    controles.maxDistance = 45

    const s: Estado = {
      renderer, etiquetas, escena, contenido, resaltado, perspectiva, orto, camara: perspectiva, controles, seleccionables: [],
      piezas: new Map(), plantas: new Map(), losas: new Map(), materiales, pulsos: [], flechas: [], caminante: null, destino: null, bases: new Map(), sucio: true,
    }
    estado.current = s
    controles.addEventListener('change', () => { s.sucio = true })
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
      s.sucio = true
    }
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    medir()

    // Un toque (sin arrastrar) elige la casilla, el nivel o el mueble que está debajo
    let inicio: { x: number; y: number } | null = null
    const bajar = (e: PointerEvent) => { inicio = { x: e.clientX, y: e.clientY } }
    const subir = (e: PointerEvent) => {
      if (!inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 6) return
      const r = renderer.domElement.getBoundingClientRect()
      const rayo = new THREE.Raycaster()
      rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), s.camara)
      const golpe = rayo.intersectObjects(s.seleccionables.filter(o => o.visible && o.parent?.visible), false)[0]
      const { porId, hijos } = datos.current
      const mueble = porId.get(golpe?.object.userData.ubicacionId as string)
      if (!golpe || !mueble) { alSeleccionar.current?.(null); return }
      const niveles = (hijos.get(mueble.id) ?? []).filter(h => h.tipo === 'nivel')
      const toque = nivelEnPunto(mueble, niveles, golpe.object.worldToLocal(golpe.point.clone()))
      const casilla = toque && (hijos.get(toque.nivel.id) ?? []).find(c => c.orden === toque.columna)
      alSeleccionar.current?.(s.camara === s.orto ? mueble.id : casilla?.id ?? toque?.nivel.id ?? mueble.id)
    }
    renderer.domElement.addEventListener('pointerdown', bajar)
    renderer.domElement.addEventListener('pointerup', subir)

    // Etiquetas montadas: gana la de mayor prioridad
    const despejar = () => {
      const lista: { el: HTMLElement; p: number; r: DOMRect }[] = []
      escena.traverseVisible(o => {
        if (!(o instanceof CSS2DObject) || o.element.style.display === 'none') return
        lista.push({ el: o.element, p: o.userData.prioridad ?? 0, r: o.element.getBoundingClientRect() })
      })
      lista.sort((a, b) => b.p - a.p)
      const puestas: DOMRect[] = []
      for (const { el: e, r } of lista) {
        const choca = puestas.some(q => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 1 && r.bottom > q.top - 1)
        e.style.opacity = choca ? '0' : '1'
        if (!choca) puestas.push(r)
      }
    }

    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let cuadro = 0, reloj = 0, desdeDespeje = 100
    let antes = performance.now()
    const dibujar = (ahora = performance.now()) => {
      cuadro = requestAnimationFrame(dibujar)
      const paso = Math.min(0.25, Math.max(0, ahora - antes) / 1000) // por tiempo y no por cuadro: igual en un celular lento
      antes = ahora
      if (!quieto) {
        reloj += paso
        for (const m of s.pulsos) m.emissiveIntensity = 0.45 + 0.3 * Math.sin(reloj * 5)
        for (const f of s.flechas) f.position.y = f.userData.y + 0.12 * Math.sin(reloj * 4)
        if (s.caminante) s.caminante.malla.position.copy(s.caminante.curva.getPointAt((reloj / 5) % 1))
        if (s.pulsos.length || s.caminante) s.sucio = true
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
        s.sucio = true
      }
      s.controles.update()
      if (!s.sucio) return
      s.sucio = false
      s.renderer.render(s.escena, s.camara)
      s.etiquetas.render(s.escena, s.camara)
      if (++desdeDespeje > 8) { desdeDespeje = 0; despejar() }
    }
    dibujar()
    // Al quedarse quieta la cámara, un último repaso de etiquetas
    const repaso = setInterval(() => { if (desdeDespeje > 0) { desdeDespeje = 0; despejar() } }, 400)

    return () => {
      cancelAnimationFrame(cuadro)
      clearInterval(repaso)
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
    s.seleccionables = []
    s.piezas = new Map()
    s.plantas = new Map()
    s.losas = new Map()

    const enPlanta = vista === 'planta'
    const plantaVista = enPlanta && planta === 'todas' ? [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id : planta
    const visibles = plantas.filter(p => plantaVista === 'todas' || p.id === plantaVista)
    const separar = !enPlanta && plantaVista === 'todas'
    s.bases = bases(plantas, separar)
    const porId = indexar(ubicaciones)
    const hijos = hijosPorPadre(ubicaciones)
    datos.current = { porId, hijos }
    const clase = `mapa-etiqueta ${oscuro ? 'mapa-etiqueta-oscura' : ''}`
    const calle = [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id

    for (const p of visibles) {
      const grupo = new THREE.Group()
      grupo.position.y = plantaVista === 'todas' ? s.bases.get(p.id) ?? 0 : 0
      s.contenido.add(grupo)
      s.plantas.set(p.id, grupo)
      const bloque = (t: Rect, desde: number, hasta: number, material: THREE.Material) => {
        const malla = new THREE.Mesh(new THREE.BoxGeometry(t.x2 - t.x1, Math.max(hasta - desde, 0.01), t.y2 - t.y1), material)
        malla.position.set((t.x1 + t.x2) / 2, (desde + hasta) / 2, Z((t.y1 + t.y2) / 2))
        grupo.add(malla)
        return malla
      }

      // Piso
      const rect = pisoDe(p)
      const losa = new THREE.MeshStandardMaterial({ color: tema.piso, roughness: 1 })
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
      const muro = new THREE.MeshStandardMaterial({ color: tema.muro, roughness: 0.95, transparent: !enPlanta, opacity: enPlanta ? 1 : 0.16, depthWrite: enPlanta })
      const zocalo = new THREE.MeshStandardMaterial({ color: tema.muro, roughness: 0.95 })
      for (const e of aqui) {
        const h = huella(e)
        if (e.tipo === 'muro') {
          for (const t of trozosMuro(e, vanos)) {
            if (t.desde === 0) bloque(t, 0, enPlanta ? 0.3 : 0.12, zocalo)
            if (!enPlanta) bloque(t, t.desde || 0.12, t.hasta, muro)
          }
        } else if (e.tipo === 'escalera') {
          const pasos = 14, giro = THREE.MathUtils.degToRad(Number(e.rotacion)), alto = Number(e.alto)
          const escalera = new THREE.Group()
          const material = new THREE.MeshStandardMaterial({ color: tema.escalera, roughness: 0.9 })
          for (let i = 0; i < pasos; i++) {
            // Escalones con el hueco de abajo libre: ahí también se guarda mercancía
            const sube = (alto / pasos) * (i + 1), grueso = Math.min(sube, 0.3)
            const paso = new THREE.Mesh(new THREE.BoxGeometry(e.ancho, enPlanta ? 0.02 + i * 0.01 : grueso, e.fondo / pasos), material)
            paso.position.set(0, enPlanta ? 0.02 : sube - grueso / 2, e.fondo / 2 - (e.fondo / pasos) * (i + 0.5))
            escalera.add(paso)
          }
          escalera.position.set((h.x1 + h.x2) / 2, 0, Z((h.y1 + h.y2) / 2))
          escalera.rotation.y = giro
          grupo.add(escalera)
          if (enPlanta || !separar) {
            const t = etiqueta(`${/servicio/i.test(e.nombre ?? '') ? 'Escalera de servicio' : 'Escalera'} · sube`, `${clase} mapa-etiqueta-chica`, 50)
            t.position.set((h.x1 + h.x2) / 2, 0.6, Z((h.y1 + h.y2) / 2))
            grupo.add(t)
          }
        } else if (e.tipo === 'puerta') {
          // El vano queda abierto: una franja en el piso y, si es una reja, el cajón de arriba
          const material = new THREE.MeshStandardMaterial({ color: tema.puerta, roughness: 0.8 })
          bloque(h, 0, enPlanta ? 0.05 : 0.015, material)
          const reja = /reja|persiana/i.test(e.nombre ?? '')
          if (reja && !enPlanta) bloque(h, Number(e.alto) - 0.22, Number(e.alto), new THREE.MeshStandardMaterial({ color: 0xb5332b, roughness: 0.7 }))
          if (e.nombre && (enPlanta || !separar)) {
            const t = etiqueta(e.nombre.replace(/\s*\([^)]*\)/g, ''), `${clase} mapa-etiqueta-chica`, reja ? 40 : 20)
            t.position.set((h.x1 + h.x2) / 2, 0.2, Z((h.y1 + h.y2) / 2))
            grupo.add(t)
          }
        } else if (e.tipo === 'columna') {
          bloque(h, 0, enPlanta ? 0.35 : Number(e.alto), new THREE.MeshStandardMaterial({ color: /azul/i.test(e.nombre ?? '') ? 0x1f7ec2 : tema.columna, roughness: 0.7 }))
        } else if (e.tipo === 'baranda') {
          bloque(h, 0, enPlanta ? 0.2 : Math.max(Number(e.alto), 0.05), new THREE.MeshStandardMaterial({ color: 0x2ba0b5, roughness: 0.6, transparent: true, opacity: 0.55 }))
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
            const zona = new THREE.Mesh(
              new THREE.PlaneGeometry(caja.ancho - 0.04, caja.fondo - 0.04),
              new THREE.MeshBasicMaterial({ color: COLOR_AREA[u.area], transparent: true, opacity: 0.13, depthWrite: false }),
            )
            zona.rotation.x = -Math.PI / 2
            zona.position.set(centro.x, 0.012, centro.z)
            grupo.add(zona)
          }
          // Con todos los pisos se nombra lo grande; con uno solo, cada zona
          if (separar ? !u.padre_id : !conHijas) {
            const t = etiqueta(u.nombre, clase, separar ? 70 : 45)
            t.position.set(centro.x, separar ? 2.6 : enPlanta ? 3.5 : 1.2, centro.z)
            grupo.add(t)
          }
          continue
        }
        if (!esMueble(u) || u.x == null) continue
        const niveles = (hijos.get(u.id) ?? []).filter(n => n.tipo === 'nivel')
        const colgado = cuelga(u, niveles)
        const { opaco, vidrio } = armarMueble(u, niveles)
        const pieza: Pieza = { opaco: null, vidrio: null, colgado }
        for (const [clave, geometria] of [['opaco', opaco], ['vidrio', vidrio]] as const) {
          if (!geometria) continue
          const malla = new THREE.Mesh(geometria, s.materiales[clave])
          malla.userData.ubicacionId = u.id
          pieza[clave] = malla
          grupo.add(malla)
          s.seleccionables.push(malla)
        }
        s.piezas.set(u.id, pieza)
        if (enPlanta && !colgado) {
          const t = etiqueta(u.codigo.split('-').slice(-1)[0], `${clase} mapa-etiqueta-chica`, 30)
          t.position.set(Number(u.x) + Number(u.ancho) / 2, Number(u.alto ?? 1) + 0.3, Z(Number(u.y) + Number(u.fondo) / 2))
          grupo.add(t)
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
    s.sucio = true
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
    const { porId, hijos } = datos.current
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
    const hay = elegidas.length > 0, alFrente = !!deFrente && !enPlanta && muebles.size > 0
    s.etiquetas.domElement.classList.toggle('mapa-solo-resaltada', alFrente)
    for (const [id, pieza] of s.piezas) {
      const tenue = hay ? !muebles.has(id) : enPlanta && pieza.colgado
      // Parado de frente, lo que queda entre la persona y el mueble no se dibuja
      pintarPieza(pieza, s.materiales, tenue, !(alFrente && tenue))
    }
    const intervienen = new Set([...elegidas.map(u => u.planta_id), ...(camino ?? []).map(t => t.planta_id)])
    for (const [id, grupo] of s.plantas) mostrar(grupo, !hay || intervienen.has(id) || !visible(elegidas[0].planta_id))
    // Si el recorrido pasa por debajo, el piso de arriba se deja ver a través
    const niveles = plantas.filter(p => intervienen.has(p.id)).map(p => p.nivel)
    for (const p of plantas) {
      const losa = s.losas.get(p.id)
      if (losa) aclarar(losa, hay && plantaVista === 'todas' && niveles.some(n => n < p.nivel))
    }

    let primero: { u: Ubicacion; centro: THREE.Vector3; cima: THREE.Vector3; tam: number } | null = null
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
      const material = new THREE.MeshStandardMaterial({ color: AMARILLO, emissive: AMARILLO, emissiveIntensity: 0.5, transparent: true, opacity: esZona ? 0.45 : dentro ? 0.82 : 0.22, depthWrite: dentro })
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
      if (!primero) primero = { u, centro: marca.position.clone(), cima: t.position.clone(), tam: Math.max(h.x2 - h.x1, h.y2 - h.y1, dentro ? 0 : tope * 0.7) }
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
      const { u, centro, tam } = primero
      const mueble = muebleDe(u, porId)
      const mira = direccionFrente(mueble?.frente)
      const el = contenedor.current
      const proporcion = el ? (el.clientWidth || 1) / (el.clientHeight || 1) : 1
      if (s.camara === s.orto) {
        const medio = encuadre.getCenter(new THREE.Vector3()), medida = encuadre.getSize(new THREE.Vector3())
        const mitad = Math.max((medida.z + 2.6) / 2, (medida.x + 2.6) / 2 / proporcion)
        s.destino = { objetivo: new THREE.Vector3(medio.x, 0, medio.z), posicion: new THREE.Vector3(medio.x, 40, medio.z), zoom: Math.min(2.2, Math.max(1, s.orto.top / mitad)) }
      } else if (deFrente && mueble) {
        // De pie frente al mueble: se ve la casilla y sus vecinas
        const lejos = Math.min(Math.max(1.5, tam * 1.6, anchoFrente(mueble) * 0.75) / Math.min(1, proporcion), 5)
        s.destino = { objetivo: centro, posicion: centro.clone().addScaledVector(mira, lejos).add(new THREE.Vector3(0, 0.3, 0)), zoom: 1 }
      } else {
        // Desde arriba, con todo el recorrido a la vista
        const medio = encuadre.getCenter(new THREE.Vector3()), radio = Math.max(encuadre.getSize(new THREE.Vector3()).length() / 2, tam * 0.8, 1.6)
        const lejos = (radio / Math.sin(THREE.MathUtils.degToRad(22.5))) * Math.max(1, 0.95 / proporcion) * 1.1
        // Siempre mirando desde la calle hacia el fondo, igual que el plano: así no se pierde la orientación
        const hacia = new THREE.Vector3(0.12, 1.15, 0.7).normalize()
        s.destino = { objetivo: medio, posicion: medio.clone().addScaledVector(hacia, lejos), zoom: 1 }
      }
    }
    s.sucio = true
  }, [resaltadas, camino, deFrente, ubicaciones, estructura, plantas, vista, planta])

  return (
    <div
      ref={contenedor}
      className={`relative overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={vista === '3d' ? 'Mapa 3D del local' : 'Plano del local desde arriba'}
    />
  )
}
