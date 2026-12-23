'use client'

// Un mueble abierto solo, de frente y con sus cubículos en grande: cada uno muestra lo que tiene, y al tocarlo se ven sus
// productos y se asignan o se quitan (productos-ubicacion.tsx). Se abre al tocar el mueble en el mapa.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Footprints, Plus } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { FotoInventario } from '@/components/ui/foto-inventario'
import { lugarCorto, rutaUbicacion, type Ubicacion } from '@/lib/mapa'
import { FotoMueble } from './editar-ubicacion'
import { ProductosUbicacion, leerProductosDe, type FilaUbicacion } from './productos-ubicacion'

/** Qué se ve en el frente de cada tipo de cubículo: gaveta, cajón, bandeja… */
const BORDE_FORMA: Partial<Record<NonNullable<Ubicacion['forma']>, string>> = {
  gavetas: 'border-b-[10px] border-b-[#c9382e]', cajones: 'border-b-[10px] border-b-[#6b7a8a]', bandeja: 'border-b-[8px] border-b-[#9aa7b4]',
}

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
  const niveles = (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel').sort((a, b) => Number(b.z) - Number(a.z))
  const columnas = Math.max(1, ...niveles.map(n => (hijos.get(n.id) ?? []).length))
  const detalle = useRef<HTMLDivElement>(null)
  const elegir = (u: Ubicacion) => {
    onElegir(u)
    // En el celular los productos quedan debajo del mueble
    requestAnimationFrame(() => detalle.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }
  const color = mueble.color ?? '#8aa4bd'
  const planta = plantas.find(p => p.id === mueble.planta_id)?.nombre ?? mueble.planta_id

  return (
    <Dialogo abierto={abierto} alCambiar={alCambiar} titulo={mueble.nombre} className="max-w-5xl"
      descripcion={`${mueble.codigo} · ${mueble.padre_id ? `${rutaUbicacion(porId.get(mueble.padre_id) ?? mueble, porId)} · ` : ''}${planta}`}>
      <div className={niveles.length ? 'space-y-4 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0' : 'space-y-4'}>
        {niveles.length > 0 && (
          <div className="space-y-2">
            <div className="overflow-x-auto overscroll-x-contain rounded-xl border-[6px] bg-superficie-2" style={{ borderColor: color }} role="group" aria-label={`${mueble.nombre}, visto de frente`}>
              <div style={{ minWidth: `${2.5 + columnas * 2.75}rem` }}>
                {niveles.map(n => {
                  const casillas = (hijos.get(n.id) ?? []).filter(c => c.tipo === 'casilla')
                  const enTodo = casillas.length ? porUbicacion.get(n.id)?.length ?? 0 : 0
                  return (
                    <div key={n.id} className="flex border-b-4 last:border-b-0" style={{ borderColor: color }}>
                      <button type="button" onClick={() => elegir(n)} aria-pressed={elegida.id === n.id} aria-label={`${n.nombre} completo${enTodo ? `, ${enTodo} sin casilla` : ''}`}
                        className={`sticky left-0 z-[1] grid w-10 shrink-0 place-content-center border-r border-linea text-center text-xs font-bold ${elegida.id === n.id ? 'bg-accion text-sobre-accion' : 'bg-superficie text-suave hover:text-tinta'}`}>
                        N{n.orden}{enTodo > 0 && <span className="mt-0.5 rounded-full bg-accion px-1.5 text-[11px] leading-4 text-sobre-accion">{enTodo}</span>}
                      </button>
                      <div className="flex min-w-0 flex-1 divide-x divide-linea">
                        {(casillas.length ? casillas : [n]).map(c => (
                          <Cubiculo key={c.id} ubicacion={c} forma={n.forma} filas={porUbicacion.get(c.id) ?? []} elegido={elegida.id === c.id || elegida.id === n.id}
                            alto={Math.min(88, Math.max(52, Number(n.alto ?? 0.3) * 130))} nombre={c === n ? n.nombre : `${n.nombre}, ${c.nombre.toLowerCase()}`} onElegir={() => elegir(c)} />
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-suave">{filas === null ? 'Cargando lo que tiene…' : 'Toca un cubículo para ver, asignar o quitar productos, o el número del nivel para todo el nivel.'}</p>
              {elegida.id !== mueble.id && <button type="button" onClick={() => onElegir(mueble)} className="min-h-9 text-sm font-semibold text-enlace">Ver todo el mueble</button>}
            </div>
          </div>
        )}
        <div ref={detalle} className="scroll-mb-5 space-y-3">
          <p className="text-[15px] font-bold text-tinta" aria-live="polite">{elegida.id === mueble.id ? 'Todo el mueble' : capital(lugarCorto(elegida, porId).replace(`${mueble.nombre}, `, ''))}</p>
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

/** Un hueco del mueble: la foto del primer producto, cuántos tiene y su número */
function Cubiculo({ ubicacion, forma, filas, elegido, alto, nombre, onElegir }: {
  ubicacion: Ubicacion
  forma: Ubicacion['forma']
  filas: FilaUbicacion[]
  elegido: boolean
  alto: number
  nombre: string
  onElegir: () => void
}) {
  const primero = filas.find(f => f.producto.imagen_url) ?? filas[0]
  return (
    <button type="button" onClick={onElegir} aria-pressed={elegido} style={{ height: alto }}
      aria-label={`${nombre}: ${filas.length ? `${filas.length} producto${filas.length === 1 ? '' : 's'}` : 'vacío'}`}
      className={`relative flex min-w-11 flex-1 items-center justify-center overflow-hidden ${BORDE_FORMA[forma ?? 'entrepano'] ?? ''} ${elegido ? 'z-[1] bg-letrero ring-3 ring-inset ring-accion' : 'bg-superficie hover:bg-superficie-2'}`}>
      {primero
        ? <span className="flex h-full max-w-20 items-center justify-center bg-white p-0.5"><FotoInventario src={primero.producto.imagen_url} alt="" className="h-full w-auto max-w-full object-contain" icono="size-6" /></span>
        : <Plus className={`size-4 ${elegido ? 'text-tinta-fija' : 'text-tenue'}`} aria-hidden />}
      {ubicacion.tipo === 'casilla' && <span className="absolute left-0.5 top-0.5 rounded bg-superficie/85 px-1 text-[11px] font-bold leading-4 text-suave">{ubicacion.orden}</span>}
      {filas.length > 1 && <span className="absolute bottom-0.5 right-0.5 rounded-full bg-accion px-1.5 text-[11px] font-bold leading-4 text-sobre-accion">{filas.length}</span>}
    </button>
  )
}
