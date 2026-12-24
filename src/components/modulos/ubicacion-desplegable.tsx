'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ubicacionesDelProducto, type UbicacionesProducto } from '@/lib/mapa-servidor'
import { hijosPorPadre, indexar } from '@/lib/mapa'
import { FrenteMueble, mueblesDe } from './frente-mueble'
import { MapaDialogo } from './mapa-dialogo'

/** Dónde se guarda un producto, escondido detrás de «Ver ubicación»: el texto de las ubicaciones es largo y llenaba los
 * resultados de la búsqueda y las líneas de la venta. Al abrirlo muestra el estante en 3D con la casilla señalada; con
 * `onMapa` ofrece abrir el mapa. */
export function UbicacionDesplegable({ productoId, ubicacion, onMapa, className = '' }: { productoId?: string; ubicacion: string | null; onMapa?: () => void; className?: string }) {
  const lugares = (ubicacion ?? '').split(' / ').map(l => l.trim()).filter(Boolean)
  const [abierto, setAbierto] = useState(false)
  if (!lugares.length) return null
  return (
    <details className={`group text-sm ${className}`} onToggle={e => setAbierto(e.currentTarget.open)}>
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 font-semibold text-enlace [&::-webkit-details-marker]:hidden">
        <MapPin className="size-3.5" aria-hidden />Ver ubicación
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-1 pb-1.5 pr-2 text-suave [overflow-wrap:anywhere]">
        {lugares.map(l => <li key={l}>{l}</li>)}
      </ul>
      {abierto && productoId && <Estantes key={productoId} productoId={productoId} />}
      {onMapa && (
        <button type="button" onClick={onMapa} className="mb-1 inline-flex min-h-9 items-center rounded-lg border border-linea px-3 font-semibold text-enlace hover:bg-velo/5">
          Ver en el mapa
        </button>
      )}
    </details>
  )
}

/** Los muebles donde está el producto: se piden al abrir el desplegable, solo los suyos */
function Estantes({ productoId }: { productoId: string }) {
  const [datos, setDatos] = useState<UbicacionesProducto | null>(null)
  useEffect(() => {
    let vigente = true
    ubicacionesDelProducto(createClient(), productoId).then(d => { if (vigente) setDatos(d) })
    return () => { vigente = false }
  }, [productoId])
  const porId = useMemo(() => indexar(datos?.ubicaciones ?? []), [datos])
  const hijos = useMemo(() => hijosPorPadre(datos?.ubicaciones ?? []), [datos])
  const ids = (datos?.asignadas ?? []).map(a => a.ubicacion_id)
  if (!datos) return <div className="mb-2 h-64 max-w-xs animate-pulse rounded-xl bg-superficie-2" />
  return mueblesDe(ids, porId).slice(0, 2).map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={ids} className="mb-2 max-w-xs" />)
}

/** «Ver ubicación» de la tarjeta de un producto, con el mapa en una ventana (sin salir de la página) */
export function UbicacionProducto({ producto, className, sinUbicacion }: {
  producto: { id: string; nombre: string; ubicacion?: string | null }
  className?: string
  /** Texto cuando el producto todavía no tiene lugar; sin él, no se muestra nada */
  sinUbicacion?: string
}) {
  const [enMapa, setEnMapa] = useState(false)
  if (!producto.ubicacion?.trim()) return sinUbicacion ? <p className={`text-sm text-suave ${className ?? ''}`}>{sinUbicacion}</p> : null
  return (
    <>
      <UbicacionDesplegable productoId={producto.id} ubicacion={producto.ubicacion} onMapa={() => setEnMapa(true)} className={className} />
      {enMapa && <MapaDialogo productoId={producto.id} nombre={producto.nombre} abierto alCambiar={setEnMapa} />}
    </>
  )
}
