'use client'

// Lienzo del mueble en 3D (frente-mueble.tsx). Dibuja solo cuando algo cambia: al abrirse, al girarlo o al cambiar lo
// señalado. El dibujante de WebGL es uno para toda la página (estudio-3d.ts), así caben varios muebles a la vez.

import { useEffect, useRef } from 'react'
import { crearVista, encuadrar, enPantalla, marcar, pintar, tocar, type Vista } from '@/lib/estudio-3d'
import { lugarCorto, type Ubicacion } from '@/lib/mapa'

const GIRO = 0.42, GIRO_MAX = 1.15, INCLINACION = 0.17

export default function Mueble3D({ mueble, hijos, resaltadas, cuantos, onElegir, alFallar }: {
  mueble: Ubicacion
  hijos: Map<string | null, Ubicacion[]>
  resaltadas: string[]
  cuantos?: (id: string) => number
  onElegir?: (u: Ubicacion) => void
  alFallar: () => void
}) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const estado = useRef<{ vista: Vista; giro: number; ids: Set<string>; pedir: () => void } | null>(null)
  const elegir = useRef(onElegir)
  useEffect(() => { elegir.current = onElegir })

  const niveles = (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel')
  const partes = niveles.flatMap(n => [n, ...(hijos.get(n.id) ?? [])])
  // Lo que cambia el dibujo, en texto: quien lo usa arma listas y funciones nuevas en cada vuelta
  const vacias = cuantos ? partes.filter(u => cuantos(u.id) === 0).map(u => u.id).join() : null
  const marcadas = resaltadas.join()

  useEffect(() => {
    const canvas = lienzo.current
    if (!canvas) return
    const sinProductos = vacias === null ? null : new Set(vacias.split(','))
    let vista: Vista
    try {
      vista = crearVista(mueble, hijos, sinProductos ? (u, nivel) => sinProductos.has(u.id) && sinProductos.has(nivel.id) : undefined)
    } catch {
      alFallar()
      return
    }
    let cuadro = 0
    const dibujar = () => {
      cuadro = 0
      const w = canvas.clientWidth, h = canvas.clientHeight, s = estado.current
      if (!w || !h || !s) return
      encuadrar(vista, s.giro, INCLINACION, w / h)
      try {
        const c = pintar(vista, canvas, w, h, Math.min(2, window.devicePixelRatio || 1))
        if (c) rotular(c, vista, s.ids, s.giro, w, h, getComputedStyle(canvas).color)
      } catch {
        alFallar()
      }
    }
    const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(dibujar) }
    estado.current = { vista, giro: estado.current?.giro ?? GIRO, ids: new Set(), pedir }

    let toque: { x: number; y: number; giro: number; movido: boolean } | null = null
    const bajar = (e: PointerEvent) => { if (e.isPrimary && estado.current) toque = { x: e.clientX, y: e.clientY, giro: estado.current.giro, movido: false } }
    const mover = (e: PointerEvent) => {
      if (!toque || !e.isPrimary || !estado.current) return
      const dx = e.clientX - toque.x
      if (!toque.movido && Math.hypot(dx, e.clientY - toque.y) < 7) return
      if (!toque.movido) { toque.movido = true; canvas.setPointerCapture(e.pointerId) }
      estado.current.giro = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, toque.giro - dx * 0.008))
      pedir()
    }
    const subir = (e: PointerEvent) => {
      const t = toque
      toque = null
      if (!t || t.movido || !elegir.current) return
      const r = canvas.getBoundingClientRect()
      const parte = tocar(vista, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
      if (parte) elegir.current(parte.u)
    }
    const soltar = () => { toque = null }
    canvas.addEventListener('pointerdown', bajar)
    canvas.addEventListener('pointermove', mover)
    canvas.addEventListener('pointerup', subir)
    canvas.addEventListener('pointercancel', soltar)
    const observador = new ResizeObserver(pedir)
    observador.observe(canvas)
    // El color de los rótulos sale del tema
    const tema = new MutationObserver(pedir)
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      tema.disconnect()
      canvas.removeEventListener('pointerdown', bajar)
      canvas.removeEventListener('pointermove', mover)
      canvas.removeEventListener('pointerup', subir)
      canvas.removeEventListener('pointercancel', soltar)
      vista.soltar()
    }
  }, [mueble, hijos, vacias, alFallar])

  useEffect(() => {
    const s = estado.current
    if (!s) return
    s.ids = new Set(marcadas.split(','))
    marcar(s.vista, s.ids)
    s.pedir()
  }, [marcadas, mueble, hijos, vacias, alFallar])

  const lugares = partes.filter(u => resaltadas.includes(u.id)).map(u => lugarCorto(u, new Map(partes.concat(mueble).map(x => [x.id, x]))))
  return (
    <canvas ref={lienzo} tabIndex={0} role="img" data-mueble={mueble.codigo}
      aria-label={`${mueble.nombre}, en 3D${lugares.length ? `. Señalado: ${lugares.join('; ')}` : ''}. Las flechas izquierda y derecha lo giran.`}
      onKeyDown={e => {
        const s = estado.current
        if (!s || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
        e.preventDefault()
        s.giro = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, s.giro + (e.key === 'ArrowLeft' ? 0.15 : -0.15)))
        s.pedir()
      }}
      className={`block size-full touch-pan-y select-none rounded-xl text-tinta focus-visible:outline-2 focus-visible:outline-enlace ${onElegir ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`} />
  )
}

/** Números de los niveles al lado del mueble y el de la casilla señalada encima de ella */
function rotular(c: CanvasRenderingContext2D, vista: Vista, ids: Set<string>, giro: number, w: number, h: number, color: string) {
  c.textBaseline = 'middle'
  const ficha = (texto: string, x: number, y: number, tam: number) => {
    c.font = `800 ${tam}px system-ui, sans-serif`
    const a = c.measureText(texto).width + tam * 0.9, x0 = Math.min(Math.max(x - a / 2, 1), w - a - 1)
    c.fillStyle = '#ffd21f'
    c.strokeStyle = '#12263a'
    c.lineWidth = 1
    c.beginPath()
    c.roundRect(x0, y - tam * 0.75, a, tam * 1.5, tam * 0.5)
    c.fill()
    c.stroke()
    c.fillStyle = '#12263a'
    c.textAlign = 'center'
    c.fillText(texto, x0 + a / 2, y + 0.5)
  }
  const marcadas = vista.partes.filter(p => ids.has(p.u.id) || ids.has(p.nivel.id))
  const porNivel = new Set(marcadas.map(p => p.nivel.id))
  // Pegados al borde izquierdo del dibujo: la esquina de atrás cuando el mueble gira hacia ese lado
  const izquierda = vista.partes.length ? Math.min(...vista.partes.map(p => p.caja.min.x)) : 0
  const atras = vista.partes.length ? vista.partes[0].caja.min.z : 0
  let ultimo = Infinity
  for (const n of [...vista.niveles].sort((a, b) => a.v - b.v)) {
    const [x, y] = enPantalla(vista, izquierda - 0.03, n.v + n.h / 2, giro < 0 ? atras : 0, w, h)
    const marcado = porNivel.has(n.u.id)
    if (!marcado && ultimo - y < 11) continue // muy juntos: se salta uno
    ultimo = y
    if (marcado) ficha(`N${n.u.orden}`, x - 13, y, 11)
    else {
      c.font = '600 11px system-ui, sans-serif'
      c.textAlign = 'right'
      c.fillStyle = color
      c.globalAlpha = 0.75
      c.fillText(`N${n.u.orden}`, Math.max(x - 4, 20), y)
      c.globalAlpha = 1
    }
  }
  for (const p of marcadas) {
    if (p.u.tipo !== 'casilla' || !ids.has(p.u.id)) continue
    const [x, y] = enPantalla(vista, (p.caja.min.x + p.caja.max.x) / 2, p.caja.max.y, 0, w, h)
    ficha(String(p.u.orden), x, y - 7, 11)
  }
}
