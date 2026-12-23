'use client'

// Un mueble abierto en 3D y con sus cubículos en grande: cada uno muestra lo que tiene, y al tocarlo se ven sus
// productos y se asignan o se quitan (productos-ubicacion.tsx). Se abre al tocar el mueble en el mapa.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowLeft, Box, Footprints, Plus, RotateCcw, RotateCw, PanelsTopLeft, LayoutGrid, ZoomIn, Scan } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { FotoInventario } from '@/components/ui/foto-inventario'
import { lugarCorto, rutaUbicacion, type Ubicacion } from '@/lib/mapa'
import { FotoMueble } from './editar-ubicacion'
import { ProductosUbicacion, leerProductosDe, type FilaUbicacion } from './productos-ubicacion'

const Estante3D = dynamic(() => import('./estante-3d'), { ssr: false })

export function MuebleAbierto({ mueble, elegida, abierto, alCambiar, porId, hijos, ubicaciones, plantas, onElegir, onComoLlegar, onCambio }: {
  mueble: Ubicacion
  /** El mueble, uno de sus niveles o una de sus casillas */
  elegida: Ubicacion
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  porId: Map<string, Ubicacion>
  hijos: Map<string | null, Ubicacion[]>
  ubicaciones: Ubicacion[]
  plantas: { id: string; nombre: string }[]
  onElegir: (u: Ubicacion) => void
  onComoLlegar: () => void
  onCambio: () => void
}) {
  const [cargadas, setCargadas] = useState<{ mueble: string; filas: FilaUbicacion[] } | null>(null)
  const filas = cargadas?.mueble === mueble.id ? cargadas.filas : null
  const cargar = useCallback(() => leerProductosDe({ codigo: mueble.codigo }).then(f => ({ mueble: mueble.id, filas: f })), [mueble.id, mueble.codigo])
  useEffect(() => {
    if (!abierto) return
    let vigente = true
    cargar().then(c => { if (vigente) setCargadas(c) })
    return () => { vigente = false }
  }, [abierto, cargar])
  const cambio = useCallback(() => { cargar().then(setCargadas); onCambio() }, [cargar, onCambio])

  const porUbicacion = useMemo(() => {
    const m = new Map<string, FilaUbicacion[]>()
    for (const f of filas ?? []) m.set(f.ubicacion_id, [...(m.get(f.ubicacion_id) ?? []), f])
    return m
  }, [filas])

  // De arriba abajo, como se ve
  const niveles = useMemo(() => (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel')
    .sort((a, b) => Number(b.z) - Number(a.z)), [hijos, mueble.id])
  const frente = useRef<HTMLDivElement>(null)
  const [lado, setLado] = useState(1)
  const [sinWebGL, setSinWebGL] = useState(false)
  const usarPlano = useCallback(() => setSinWebGL(true), [])
  const columnas = Math.max(1, ...niveles.map(n => (hijos.get(n.id) ?? []).length))
  const minimo = 44 + 32 + columnas * 48
  const [ampliado, setAmpliado] = useState(false)
  const [ajuste, setAjuste] = useState(1)
  // Mostrar el mueble entero al abrir, incluso si tiene muchas columnas. Ampliar
  // recupera los botones a tamaño táctil y deja fijos los números de nivel.
  const medir = useCallback((marco: HTMLDivElement | null) => {
    if (!marco) return
    const ajustar = () => {
      if (!marco.clientWidth) return
      const disponible = Math.max(150, window.innerHeight - 288)
      const alto = 48 + (frente.current?.offsetHeight ?? 0)
      setAjuste(Math.min(1, marco.clientWidth / minimo, disponible / alto))
    }
    const observador = new ResizeObserver(ajustar)
    observador.observe(marco)
    window.addEventListener('resize', ajustar)
    ajustar()
    return () => {
      observador.disconnect()
      window.removeEventListener('resize', ajustar)
    }
  }, [minimo])
  const enCasilla = elegida.tipo === 'casilla'
  const planta = plantas.find(p => p.id === mueble.planta_id)?.nombre ?? mueble.planta_id

  return (
    <Dialogo abierto={abierto} alCambiar={v => { if (!v) setAmpliado(false); alCambiar(v) }} titulo={mueble.nombre} className="max-w-5xl max-lg:h-[calc(100dvh-3rem-env(safe-area-inset-bottom))]" contenidoDesplazable
      descripcion={`${mueble.codigo} · ${mueble.padre_id ? `${rutaUbicacion(porId.get(mueble.padre_id) ?? mueble, porId)} · ` : ''}${planta}`}>
      <div className={niveles.length ? 'space-y-4 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0' : 'space-y-4'}>
        {niveles.length > 0 && (
          <div className={`min-w-0 space-y-2 ${enCasilla ? 'max-lg:hidden' : ''}`}>
            <div className="flex items-center justify-between gap-1">
              {ajuste < 1 ? (
                <button type="button" onClick={() => setAmpliado(a => !a)} className="flex min-h-11 items-center gap-1 text-sm font-bold text-enlace">
                  {ampliado ? <><Scan className="size-4" aria-hidden />Ajustar</> : <><ZoomIn className="size-4" aria-hidden />Ampliar</>}
                </button>
              ) : (
                <p className="flex items-center gap-1.5 text-sm font-bold text-tinta">
                  <Box className="size-4 text-enlace" aria-hidden />
                  {sinWebGL ? 'Vista frontal' : 'Vista 3D'}
                </p>
              )}
              {!sinWebGL && (
                <div role="group" aria-label="Ángulo del estante" className="flex rounded-xl border border-linea bg-superficie-2 p-0.5">
                  {[
                    { valor: -1, Icono: RotateCcw, texto: 'Ver lado izquierdo' },
                    { valor: 0, Icono: PanelsTopLeft, texto: 'Ver de frente' },
                    { valor: 1, Icono: RotateCw, texto: 'Ver lado derecho' },
                  ].map(({ valor, Icono, texto }) => (
                    <button key={valor} type="button" aria-pressed={valor === lado} aria-label={texto} title={texto}
                      onClick={() => setLado(valor)}
                      className="flex min-h-11 min-w-11 focus-visible:-outline-offset-4 focus-visible:outline-2 items-center justify-center gap-1.5 rounded-[9px] px-2 text-sm font-semibold text-suave hover:text-tinta aria-pressed:bg-accion aria-pressed:text-sobre-accion">
                      <Icono className="size-4" aria-hidden />{!valor && 'Frente'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div ref={medir} className="overflow-x-auto overscroll-x-contain rounded-2xl border border-linea bg-superficie-2" role="group" aria-label={mueble.nombre}>
              <div className="relative flex items-center bg-[radial-gradient(ellipse_at_top,rgba(140,172,204,0.22),transparent_80%)]"
                style={{ minWidth: minimo, zoom: ampliado ? 1 : ajuste }}>
                <div className="sticky left-0 z-10 w-11 shrink-0 border-r border-linea bg-superficie-2">
                  {niveles.map(n => {
                    const enTodo = hijos.get(n.id)?.length ? porUbicacion.get(n.id)?.length ?? 0 : 0
                    return (
                      <button key={n.id} type="button" onClick={() => onElegir(n)} aria-pressed={elegida.id === n.id}
                        aria-label={`${n.nombre} completo${enTodo ? `, ${enTodo} sin casilla` : ''}`} style={{ height: altoFila(n, niveles.length) }}
                        className="flex w-11 flex-col items-center justify-center border-b border-linea text-sm font-bold text-suave last:border-b-0 hover:text-tinta aria-pressed:bg-letrero aria-pressed:text-tinta-fija">
                        N{n.orden}{enTodo > 0 && <span className="mt-0.5 rounded-full bg-accion px-1.5 text-[11px] leading-4 text-sobre-accion">{enTodo}</span>}
                      </button>
                    )
                  })}
                </div>
                <div className="relative min-w-0 flex-1 px-4 py-6">
                  <div aria-hidden className="absolute inset-x-4 bottom-2 h-5 rounded-[50%] bg-black/25 blur-md" />
                  {!sinWebGL && <Estante3D mueble={mueble} niveles={niveles} frente={frente} lado={lado} alFallar={usarPlano} />}
                  <div ref={frente} className="relative bg-superficie ring-4 ring-linea data-[modelo]:bg-transparent data-[modelo]:ring-0">
                    {niveles.map(n => {
                      const casillas = (hijos.get(n.id) ?? []).filter(c => c.tipo === 'casilla')
                      return (
                        <div key={n.id} className="flex" style={{ height: altoFila(n, niveles.length) }}>
                          {(casillas.length ? casillas : [n]).map(c => (
                            <Cubiculo key={c.id} ubicacion={c} filas={porUbicacion.get(c.id) ?? []} elegido={elegida.id === c.id || elegida.id === n.id}
                              nombre={c === n ? n.nombre : `${n.nombre}, ${c.nombre.toLowerCase()}`} onElegir={() => onElegir(c)} />
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
            {elegida.id === mueble.id && (
              <p className="text-sm text-suave">{filas === null ? 'Cargando productos…' : 'Toca una casilla o un nivel para ver sus productos.'}</p>
            )}
          </div>
        )}
        <div className="min-w-0 space-y-3">
          {enCasilla && (
            <button type="button" className="flex min-h-11 items-center gap-2 text-[15px] font-bold text-enlace lg:hidden" onClick={() => onElegir(mueble)}>
              <ArrowLeft className="size-4" aria-hidden />Volver al estante
            </button>
          )}
          <div className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 ${enCasilla ? 'bg-letrero text-tinta-fija' : 'bg-superficie-2 text-tinta'}`}>
            <p className="text-[15px] font-bold" aria-live="polite">{elegida.id === mueble.id ? 'Todo el mueble' : capital(lugarCorto(elegida, porId).replace(`${mueble.nombre}, `, ''))}</p>
            {elegida.id !== mueble.id && <button type="button" onClick={() => onElegir(mueble)} aria-label="Ver todo el mueble" className={`flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-bold ${enCasilla ? 'max-lg:hidden' : 'text-enlace'}`}><LayoutGrid className="size-4" aria-hidden />Ver todo</button>}
          </div>
          <ProductosUbicacion key={elegida.id} ubicacion={elegida} porId={porId} ubicaciones={ubicaciones} plantas={plantas} filas={filas} onCambio={cambio} />
          <button type="button" onClick={onComoLlegar} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 text-[15px] font-semibold text-tinta">
            <Footprints className="size-4" aria-hidden />Cómo llegar
          </button>
          {abierto && <FotoMueble mueble={mueble} />}
        </div>
      </div>
    </Dialogo>
  )
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// Mantener filas táctiles incluso si hay que desplazar un mueble excepcionalmente alto.
function altoFila(n: Ubicacion, cantidad: number) {
  const tope = Math.min(96, Math.max(68, Number(n.alto ?? 0.3) * 190))
  return `clamp(48px, ${48 / cantidad}dvh, ${tope}px)`
}

/** Un hueco del mueble: la foto del primer producto, cuántos tiene y su número */
function Cubiculo({ ubicacion, filas, elegido, nombre, onElegir }: {
  ubicacion: Ubicacion
  filas: FilaUbicacion[]
  elegido: boolean
  nombre: string
  onElegir: () => void
}) {
  const primero = filas.find(f => f.producto.imagen_url) ?? filas[0]
  return (
    <button type="button" onClick={onElegir} aria-pressed={elegido}
      aria-label={`${nombre}: ${filas.length ? `${filas.length} producto${filas.length === 1 ? '' : 's'}` : 'vacío'}`}
      className={`relative flex min-w-0 flex-1 items-center justify-center rounded-md border border-tinta/10 pb-1 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-enlace ${elegido ? 'z-[1] bg-letrero/35 ring-3 ring-inset ring-letrero' : 'hover:bg-enlace/15'}`}>
      {primero
        ? <span className="flex h-[70%] max-h-14 aspect-square max-w-[76%] items-center justify-center overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-black/10"><FotoInventario src={primero.producto.imagen_url} alt="" className="size-full p-0.5" icono="size-5" /></span>
        : <span className="rounded-full bg-superficie/90 p-1 text-enlace"><Plus className="size-4" aria-hidden /></span>}
      {ubicacion.tipo === 'casilla' && <span className={`absolute top-0.5 left-0.5 min-w-4 rounded px-1 text-[11px] leading-4 font-bold ${elegido ? 'bg-letrero text-tinta-fija' : 'bg-[#10283f] text-white'}`}>{ubicacion.orden}</span>}
      {filas.length > 1 && <span className="absolute right-0.5 bottom-1.5 rounded-full bg-letrero px-1.5 text-[11px] leading-4 font-bold text-tinta-fija shadow">{filas.length}</span>}
    </button>
  )
}
