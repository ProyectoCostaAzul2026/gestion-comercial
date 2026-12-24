'use client'

import { useEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { armarMueble, baseMueble } from '@/lib/muebles-3d'
import type { Ubicacion } from '@/lib/mapa'

/**
 * El mismo modelo del mapa, orientado hacia el usuario. En esta vista se ajusta la
 * escala a las filas táctiles. La cámara ortográfica permite proyectar los botones
 * HTML sobre el frente sin convertir los clics a coordenadas de WebGL.
 */
export default function Estante3D({ mueble, niveles, frente, lado, alFallar }: {
  mueble: Ubicacion
  niveles: Ubicacion[]
  frente: RefObject<HTMLDivElement | null>
  lado: number
  alFallar: () => void
}) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const orientar = useRef<(lado: number) => void>(() => {})

  useEffect(() => {
    const canvas = lienzo.current, plano = frente.current
    if (!plano || !canvas) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch {
      alFallar()
      return
    }
    const escena = new THREE.Scene()
    const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000)
    camara.position.z = 1500
    const sol = new THREE.DirectionalLight(0xfff6e7, 2.2)
    sol.position.set(-3, 6, 4)
    const modelo = new THREE.Group()
    escena.add(modelo, new THREE.HemisphereLight(0xf4faff, 0x738498, 1.65), sol)
    const metal = new THREE.MeshLambertMaterial({ vertexColors: true })
    const cristal = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.26, depthWrite: false })
    const limpiar = () => {
      for (const pieza of modelo.children) if (pieza instanceof THREE.Mesh) pieza.geometry.dispose()
      modelo.clear()
    }
    // Medidas de la vista en píxeles CSS. La profundidad se acota para no tapar
    // las filas vecinas al cambiar el ángulo en un teléfono.
    const { W, D } = baseMueble(mueble)
    const escala = 168
    let fondo = 68
    let ladoActual = 1
    const dibujar = () => {
      const giro = -ladoActual * 0.34
      const inclinacion = ladoActual ? Math.min(0.22, 78 / plano.clientWidth) : 0
      const c = Math.cos(giro), s = Math.sin(giro), a = Math.cos(inclinacion), b = Math.sin(inclinacion)
      modelo.rotation.set(inclinacion, giro, 0, 'XYZ')
      modelo.position.set(s * fondo / 2, -b * c * fondo / 2, 0)
      // Misma rotación que el modelo, restringida a z=0. En CSS el eje Y baja.
      plano.style.transform = `matrix(${c},${-b * s},0,${a},${modelo.position.x},${-modelo.position.y})`
      renderer.render(escena, camara)
      plano.dataset.modelo = 'listo'
    }
    orientar.current = valor => { ladoActual = valor; dibujar() }
    const ajustar = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (!w || !h || !plano.clientWidth) return
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio, 4096 / Math.max(w, h)))
      renderer.setSize(w, h, false)
      Object.assign(camara, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
      camara.updateProjectionMatrix()
      // El frente puede estar en cualquiera de las cuatro caras. Conservar su
      // ancho y su fondo originales al construir las divisiones del modelo.
      const ancho = W || plano.clientWidth / escala, alto = plano.clientHeight / escala
      const profundidad = D || 0.4
      fondo = Math.min(78, Math.max(36, plano.clientWidth * profundidad / ancho))
      const filas = niveles.map((n, i) => {
        const fila = plano.children[i] as HTMLElement
        return { ...n, z: alto - (fila.offsetTop + fila.offsetHeight - 5) / escala, alto: fila.offsetHeight / escala, columnas: n.columnas || fila.childElementCount }
      }).reverse()
      limpiar()
      const piezas = armarMueble({ ...mueble, x: 0, y: 0, frente: 'fachada', ancho, alto, fondo: profundidad }, filas, { mercancia: false, fino: true })
      for (const geometria of [piezas.opaco, piezas.vidrio]) {
        if (!geometria) continue
        geometria.translate(-ancho / 2, -alto / 2, 0).scale(plano.clientWidth / ancho, escala, fondo / profundidad)
        modelo.add(new THREE.Mesh(geometria, geometria === piezas.vidrio ? cristal : metal))
      }
      dibujar()
    }
    const observador = new ResizeObserver(ajustar)
    observador.observe(plano)
    canvas.addEventListener('webglcontextlost', alFallar)
    return () => {
      observador.disconnect()
      canvas.removeEventListener('webglcontextlost', alFallar)
      orientar.current = () => {}
      plano.style.removeProperty('transform')
      delete plano.dataset.modelo
      limpiar()
      metal.dispose()
      cristal.dispose()
      renderer.dispose()
    }
  }, [mueble, niveles, frente, alFallar])

  useEffect(() => { orientar.current(lado) }, [lado, mueble, niveles])
  return <canvas ref={lienzo} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
}
