'use client'

// Visor del mapa del local con three.js: vista 3D (se gira con el dedo o el ratón) y vista por plantas desde arriba.
// Coordenadas del modelo (src/lib/mapa.ts): x a lo ancho, y hacia el fondo, z hacia arriba. En three.js el fondo va hacia
// -z (la calle queda en +z): así el modelo no sale en espejo (pasar y a +z cambiaría la mano de los ejes).
// Se carga solo en el navegador (mapa-visor.tsx lo importa con next/dynamic y ssr: false).

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { cajaUbicacion, esMueble, indexar, pisoDe, type Estructura, type Planta, type Tramo, type Ubicacion } from '@/lib/mapa'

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
  onSeleccionar?: (id: string | null) => void
  className?: string
}

const SEPARACION_PISOS = 2.2 // metros de aire entre pisos en la vista 3D con todas las plantas
const MURO_3D = 1.15 // los muros se cortan a esta altura en 3D para ver adentro

const COLORES = {
  claro: { fondo: 0xf3f5f8, piso: 0xdde3ea, muro: 0xbfae98, puerta: 0x8a6a4a, escalera: 0x9aa7b4, columna: 0xa59a8c, texto: '#12263a' },
  oscuro: { fondo: 0x0f1620, piso: 0x263241, muro: 0x6f6456, puerta: 0x8a6a4a, escalera: 0x5d6b79, columna: 0x6c6358, texto: '#e8eef5' },
}
const COLOR_AREA = { almacen: 0x2f7fd0, bodega: 0xd98a2b }
const COLOR_MUEBLE = { almacen: 0x5d86b3, bodega: 0x9b7752 }
const AMARILLO = 0xffd21f
/** Del fondo del modelo (y) a three.js (z) */
const Z = (y: number) => -y

function esOscuro() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
}

/** Altura del piso de cada planta en el modelo 3D */
function bases(plantas: Planta[], separar: boolean): Map<string, number> {
  const orden = [...plantas].sort((a, b) => a.nivel - b.nivel)
  const mapa = new Map<string, number>()
  let y = 0
  for (const p of orden) {
    mapa.set(p.id, y)
    y += Number(p.altura_m) + (separar ? SEPARACION_PISOS : 0)
  }
  return mapa
}

function etiqueta(texto: string, clase: string): CSS2DObject {
  const div = document.createElement('div')
  div.className = clase
  div.textContent = texto
  return new CSS2DObject(div)
}

function liberar(objeto: THREE.Object3D) {
  objeto.traverse(o => {
    const m = o as THREE.Mesh
    m.geometry?.dispose?.()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach(x => x.dispose())
    else mat?.dispose?.()
    if (o instanceof CSS2DObject) o.element.remove()
  })
}

export default function Mapa3D({ plantas, estructura, ubicaciones, vista, planta, resaltadas, camino, onSeleccionar, className }: Mapa3DProps) {
  const contenedor = useRef<HTMLDivElement>(null)
  const estado = useRef<{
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
    pulsos: THREE.MeshStandardMaterial[]
    destino: { objetivo: THREE.Vector3; posicion: THREE.Vector3; zoom: number } | null
    bases: Map<string, number>
  } | null>(null)
  const alSeleccionar = useRef(onSeleccionar)
  useEffect(() => { alSeleccionar.current = onSeleccionar }, [onSeleccionar])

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
    escena.add(new THREE.HemisphereLight(0xffffff, 0x8a96a3, 1.4))
    const sol = new THREE.DirectionalLight(0xffffff, 1.3)
    sol.position.set(6, 14, 8)
    escena.add(sol)
    const contenido = new THREE.Group()
    const resaltado = new THREE.Group()
    escena.add(contenido, resaltado)

    const perspectiva = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
    const orto = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    const controles = new OrbitControls(perspectiva, renderer.domElement)
    controles.enableDamping = true
    controles.maxPolarAngle = Math.PI / 2.05

    estado.current = {
      renderer, etiquetas, escena, contenido, resaltado, perspectiva, orto, camara: perspectiva, controles,
      seleccionables: [], pulsos: [], destino: null, bases: new Map(),
    }

    const medir = () => {
      const s = estado.current
      if (!s) return
      const ancho = el.clientWidth || 1, alto = el.clientHeight || 1
      renderer.setSize(ancho, alto)
      etiquetas.setSize(ancho, alto)
      s.perspectiva.aspect = ancho / alto
      s.perspectiva.updateProjectionMatrix()
      const mitadAlto = (s.orto.top - s.orto.bottom) / 2
      s.orto.left = -mitadAlto * (ancho / alto)
      s.orto.right = mitadAlto * (ancho / alto)
      s.orto.updateProjectionMatrix()
    }
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    medir()

    // Un toque (sin arrastrar) elige el mueble o el nivel que está debajo
    let inicio: { x: number; y: number } | null = null
    const bajar = (e: PointerEvent) => { inicio = { x: e.clientX, y: e.clientY } }
    const subir = (e: PointerEvent) => {
      const s = estado.current
      if (!s || !inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 6) return
      const r = renderer.domElement.getBoundingClientRect()
      const puntero = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      const rayo = new THREE.Raycaster()
      rayo.setFromCamera(puntero, s.camara)
      const golpe = rayo.intersectObjects(s.seleccionables, false)[0]
      alSeleccionar.current?.((golpe?.object.userData.ubicacionId as string | undefined) ?? null)
    }
    renderer.domElement.addEventListener('pointerdown', bajar)
    renderer.domElement.addEventListener('pointerup', subir)

    let cuadro = 0
    let reloj = 0
    const dibujar = () => {
      cuadro = requestAnimationFrame(dibujar)
      const s = estado.current
      if (!s) return
      reloj += 0.05
      for (const m of s.pulsos) m.emissiveIntensity = 0.35 + 0.35 * (1 + Math.sin(reloj * 2))
      if (s.destino) {
        // Acercamiento suave hacia lo resaltado
        s.controles.target.lerp(s.destino.objetivo, 0.12)
        s.camara.position.lerp(s.destino.posicion, 0.12)
        if (s.camara === s.orto) {
          s.orto.zoom += (s.destino.zoom - s.orto.zoom) * 0.12
          s.orto.updateProjectionMatrix()
        }
        if (s.controles.target.distanceTo(s.destino.objetivo) < 0.01 && s.camara.position.distanceTo(s.destino.posicion) < 0.01) s.destino = null
      }
      s.controles.update()
      s.renderer.render(s.escena, s.camara)
      s.etiquetas.render(s.escena, s.camara)
    }
    dibujar()

    return () => {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      renderer.domElement.removeEventListener('pointerdown', bajar)
      renderer.domElement.removeEventListener('pointerup', subir)
      controles.dispose()
      liberar(escena)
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

    const enPlanta = vista === 'planta'
    const plantaVista = enPlanta && planta === 'todas' ? [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id : planta
    const visibles = plantas.filter(p => plantaVista === 'todas' || p.id === plantaVista)
    const separar = !enPlanta && plantaVista === 'todas'
    s.bases = bases(plantas, separar)
    const porId = indexar(ubicaciones)
    const claseEtiqueta = `mapa-etiqueta ${oscuro ? 'mapa-etiqueta-oscura' : ''}`

    for (const p of visibles) {
      const base = plantaVista === 'todas' ? s.bases.get(p.id) ?? 0 : 0
      const grupo = new THREE.Group()
      grupo.position.y = base
      s.contenido.add(grupo)

      // Piso
      const rect = pisoDe(p)
      const piso = new THREE.Mesh(new THREE.BoxGeometry(rect.ancho, 0.06, rect.fondo), new THREE.MeshStandardMaterial({ color: tema.piso }))
      piso.position.set(rect.x + rect.ancho / 2, -0.03, Z(rect.y + rect.fondo / 2))
      grupo.add(piso)
      if (!enPlanta && plantaVista === 'todas') {
        const nombre = etiqueta(p.nombre, `${claseEtiqueta} mapa-etiqueta-planta`)
        nombre.position.set(-0.4, 0.3, Z(p.fondo_m / 2))
        grupo.add(nombre)
      }

      // Estructura
      for (const e of estructura.filter(x => x.planta_id === p.id)) {
        const color = e.tipo === 'puerta' ? tema.puerta : e.tipo === 'escalera' ? tema.escalera : e.tipo === 'columna' ? tema.columna : tema.muro
        if (e.tipo === 'escalera') {
          const pasos = 12
          const giro = THREE.MathUtils.degToRad(Number(e.rotacion))
          const escalera = new THREE.Group()
          for (let i = 0; i < pasos; i++) {
            const paso = new THREE.Mesh(
              new THREE.BoxGeometry(e.ancho, (Number(e.alto) / pasos) * (i + 1), e.fondo / pasos),
              new THREE.MeshStandardMaterial({ color }),
            )
            paso.position.set(0, (Number(e.alto) / pasos) * (i + 1) / 2, e.fondo / 2 - (e.fondo / pasos) * (i + 0.5))
            escalera.add(paso)
          }
          escalera.position.set(Number(e.x) + e.ancho / 2, 0, Z(Number(e.y) + e.fondo / 2))
          escalera.rotation.y = giro
          grupo.add(escalera)
          if (e.nombre) {
            const t = etiqueta(e.nombre, `${claseEtiqueta} mapa-etiqueta-chica`)
            t.position.set(Number(e.x) + e.ancho / 2, 0.4, Z(Number(e.y) + e.fondo / 2))
            grupo.add(t)
          }
          continue
        }
        const alto = e.tipo === 'puerta' ? 0.04 : enPlanta ? 0.3 : Math.min(Number(e.alto), MURO_3D)
        const caja = new THREE.Mesh(new THREE.BoxGeometry(e.ancho, Math.max(alto, 0.02), e.fondo), new THREE.MeshStandardMaterial({ color }))
        caja.position.set(Number(e.x) + e.ancho / 2, Math.max(alto, 0.02) / 2, Z(Number(e.y) + e.fondo / 2))
        caja.rotation.y = THREE.MathUtils.degToRad(Number(e.rotacion))
        grupo.add(caja)
        if (e.tipo === 'puerta' && e.nombre) {
          const t = etiqueta(e.nombre, `${claseEtiqueta} mapa-etiqueta-chica`)
          t.position.set(Number(e.x) + e.ancho / 2, 0.2, Z(Number(e.y) + e.fondo / 2))
          grupo.add(t)
        }
      }

      // Zonas (áreas teñidas en el piso) y muebles con sus niveles
      for (const u of ubicaciones.filter(x => x.planta_id === p.id && x.activo)) {
        const caja = cajaUbicacion(u, porId)
        if (!caja) continue
        const centro = new THREE.Vector3(caja.x + caja.ancho / 2, 0, Z(caja.y + caja.fondo / 2))
        const giro = THREE.MathUtils.degToRad(caja.rotacion)
        if (u.tipo === 'zona') {
          const zona = new THREE.Mesh(
            new THREE.PlaneGeometry(caja.ancho, caja.fondo),
            new THREE.MeshBasicMaterial({ color: COLOR_AREA[u.area], transparent: true, opacity: 0.14, depthWrite: false }),
          )
          zona.rotation.x = -Math.PI / 2
          zona.position.set(centro.x, 0.01, centro.z)
          grupo.add(zona)
          if (!separar || !u.padre_id) {
            const t = etiqueta(u.nombre, claseEtiqueta)
            t.position.set(centro.x, 0.05, centro.z)
            grupo.add(t)
          }
          continue
        }
        if (esMueble(u)) {
          const alto = Math.max(Number(caja.alto) || 1, 0.3)
          const mueble = new THREE.Mesh(
            new THREE.BoxGeometry(caja.ancho, alto, caja.fondo),
            new THREE.MeshStandardMaterial({
              color: u.tipo === 'vitrina' ? 0x9fd4e6 : COLOR_MUEBLE[u.area],
              transparent: true, opacity: u.tipo === 'vitrina' ? 0.45 : 0.82,
            }),
          )
          mueble.position.set(centro.x, alto / 2, centro.z)
          mueble.rotation.y = giro
          mueble.userData.ubicacionId = u.id
          mueble.userData.mueble = true
          grupo.add(mueble)
          s.seleccionables.push(mueble)
          const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(mueble.geometry), new THREE.LineBasicMaterial({ color: 0x1d2a38, transparent: true, opacity: 0.35 }))
          bordes.position.copy(mueble.position)
          bordes.rotation.copy(mueble.rotation)
          grupo.add(bordes)
          if (enPlanta) {
            const t = etiqueta(u.codigo.split('-').slice(-1)[0], `${claseEtiqueta} mapa-etiqueta-chica`)
            t.position.set(centro.x, alto + 0.05, centro.z)
            grupo.add(t)
          }
          continue
        }
        // Nivel, cajón o piso dentro de un mueble: un entrepaño fino que sobresale un poco
        const entrepano = new THREE.Mesh(
          new THREE.BoxGeometry(caja.ancho * 1.02, 0.035, caja.fondo * 1.06),
          new THREE.MeshStandardMaterial({ color: oscuro ? 0xc9d3dd : 0xf1f4f7 }),
        )
        entrepano.position.set(centro.x, Number(caja.z) + 0.02, centro.z)
        entrepano.rotation.y = giro
        entrepano.userData.ubicacionId = u.id
        grupo.add(entrepano)
        s.seleccionables.push(entrepano)
      }
    }

    // Encuadre inicial
    const ancho = Math.max(...visibles.map(p => Number(p.ancho_m)), 1)
    const fondo = Math.max(...visibles.map(p => Number(p.fondo_m)), 1)
    const altoTotal = separar ? Math.max(...visibles.map(p => (s.bases.get(p.id) ?? 0) + Number(p.altura_m)), 3) : 0
    const centro = new THREE.Vector3(ancho / 2, altoTotal / 3, Z(fondo / 2))
    s.destino = null
    if (enPlanta) {
      s.camara = s.orto
      s.controles.object = s.orto
      s.controles.enableRotate = false
      s.controles.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }
      s.controles.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      const el = contenedor.current
      const proporcion = el ? (el.clientWidth || 1) / (el.clientHeight || 1) : 1
      const mitad = Math.max(fondo / 2, ancho / 2 / proporcion) * 1.08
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
      // Desde la calle, un poco a la derecha y en alto: así se entra al local
      const lejos = Math.max(ancho, fondo) * 0.85 + altoTotal * 0.6
      s.perspectiva.position.set(centro.x + ancho * 0.3, centro.y + lejos * 0.8, centro.z + fondo / 2 + lejos * 0.75)
      s.controles.target.copy(centro)
      s.perspectiva.lookAt(centro)
    }
    s.controles.update()
  }, [plantas, estructura, ubicaciones, vista, planta])

  // 3. Resaltado y camino (sin mover el encuadre salvo para acercarse a lo resaltado)
  useEffect(() => {
    const s = estado.current
    if (!s) return
    liberar(s.resaltado)
    s.resaltado.clear()
    s.pulsos = []
    const porId = indexar(ubicaciones)
    const enPlanta = vista === 'planta'
    const plantaVista = enPlanta && planta === 'todas' ? [...plantas].sort((a, b) => a.nivel - b.nivel)[0]?.id : planta
    const visible = (plantaId: string) => plantaVista === 'todas' || plantaId === plantaVista
    const baseDe = (plantaId: string) => (plantaVista === 'todas' ? s.bases.get(plantaId) ?? 0 : 0)
    const hayResaltado = resaltadas.length > 0

    // Atenuar lo que no está resaltado
    const marcadas = new Set<string>()
    for (const id of resaltadas) {
      const u = porId.get(id)
      if (!u) continue
      marcadas.add(u.id)
      if (u.padre_id) marcadas.add(u.padre_id)
    }
    s.contenido.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.userData?.ubicacionId || !(m.material instanceof THREE.MeshStandardMaterial)) return
      const mat = m.material
      if (m.userData.mueble) mat.opacity = !hayResaltado || marcadas.has(m.userData.ubicacionId) ? (mat.color.getHex() === 0x9fd4e6 ? 0.45 : 0.82) : 0.22
    })

    let primero: THREE.Vector3 | null = null
    for (const id of resaltadas) {
      const u = porId.get(id)
      if (!u || !visible(u.planta_id)) continue
      const caja = cajaUbicacion(u, porId)
      if (!caja) continue
      const base = baseDe(u.planta_id)
      const esNivel = !esMueble(u) && u.tipo !== 'zona'
      const alto = esNivel ? Math.max(Number(caja.alto) || 0.25, 0.12) : Math.max(Number(caja.alto) || 1, 0.3)
      const y = esNivel ? Number(caja.z) + alto / 2 : u.tipo === 'zona' ? 0.05 : alto / 2
      const material = new THREE.MeshStandardMaterial({ color: AMARILLO, emissive: AMARILLO, emissiveIntensity: 0.5, transparent: true, opacity: u.tipo === 'zona' ? 0.35 : 0.9 })
      s.pulsos.push(material)
      const marca = new THREE.Mesh(new THREE.BoxGeometry(caja.ancho * 1.04, u.tipo === 'zona' ? 0.04 : alto, caja.fondo * 1.08), material)
      marca.position.set(caja.x + caja.ancho / 2, base + y, Z(caja.y + caja.fondo / 2))
      marca.rotation.y = THREE.MathUtils.degToRad(caja.rotacion)
      s.resaltado.add(marca)
      const t = etiqueta(`${u.codigo}`, 'mapa-etiqueta mapa-etiqueta-resaltada')
      t.position.set(caja.x + caja.ancho / 2, base + (u.tipo === 'zona' ? 0.3 : Math.max(Number(caja.z) + alto, 1) + 0.35), Z(caja.y + caja.fondo / 2))
      s.resaltado.add(t)
      if (!primero) primero = marca.position.clone()
    }

    // Camino desde la entrada
    for (const tramo of camino ?? []) {
      if (!visible(tramo.planta_id) || tramo.puntos.length < 2) continue
      const base = baseDe(tramo.planta_id) + 0.06
      const curva = new THREE.CurvePath<THREE.Vector3>()
      for (let i = 1; i < tramo.puntos.length; i++) {
        const a = tramo.puntos[i - 1], b = tramo.puntos[i]
        curva.add(new THREE.LineCurve3(new THREE.Vector3(a.x, base, Z(a.y)), new THREE.Vector3(b.x, base, Z(b.y))))
      }
      const tubo = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.max(16, tramo.puntos.length * 8), 0.07, 8, false), new THREE.MeshBasicMaterial({ color: 0x18a058 }))
      s.resaltado.add(tubo)
      const inicio = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), new THREE.MeshBasicMaterial({ color: 0x18a058 }))
      inicio.position.set(tramo.puntos[0].x, base + 0.1, Z(tramo.puntos[0].y))
      s.resaltado.add(inicio)
    }

    // Acercarse a lo resaltado
    if (primero) {
      if (s.camara === s.orto) {
        s.destino = { objetivo: new THREE.Vector3(primero.x, 0, primero.z), posicion: new THREE.Vector3(primero.x, 40, primero.z), zoom: 1.6 }
      } else {
        const objetivo = primero.clone()
        s.destino = { objetivo, posicion: objetivo.clone().add(new THREE.Vector3(2.5, 5.5, 6.5)), zoom: 1 }
      }
    }
  }, [resaltadas, camino, ubicaciones, plantas, vista, planta])

  return (
    <div
      ref={contenedor}
      className={`relative overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={vista === '3d' ? 'Mapa 3D del local' : 'Plano del local desde arriba'}
    />
  )
}
