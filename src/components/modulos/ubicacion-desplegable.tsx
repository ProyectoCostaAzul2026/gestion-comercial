'use client'

import { useState } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { MapaDialogo } from './mapa-dialogo'

/** Dónde se guarda un producto, escondido detrás de «Ver ubicación»: el texto de las ubicaciones es largo y llenaba los
 * resultados de la búsqueda y las líneas de la venta. Con `onMapa` ofrece abrir el mapa. */
export function UbicacionDesplegable({ ubicacion, onMapa, className = '' }: { ubicacion: string | null; onMapa?: () => void; className?: string }) {
  const lugares = (ubicacion ?? '').split(' / ').map(l => l.trim()).filter(Boolean)
  if (!lugares.length) return null
  return (
    <details className={`group text-sm ${className}`}>
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 font-semibold text-enlace [&::-webkit-details-marker]:hidden">
        <MapPin className="size-3.5" aria-hidden />Ver ubicación
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-1 pb-1.5 pr-2 text-suave [overflow-wrap:anywhere]">
        {lugares.map(l => <li key={l}>{l}</li>)}
      </ul>
      {onMapa && (
        <button type="button" onClick={onMapa} className="mb-1 inline-flex min-h-9 items-center rounded-lg border border-linea px-3 font-semibold text-enlace hover:bg-velo/5">
          Ver en el mapa
        </button>
      )}
    </details>
  )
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
      <UbicacionDesplegable ubicacion={producto.ubicacion} onMapa={() => setEnMapa(true)} className={className} />
      {enMapa && <MapaDialogo productoId={producto.id} nombre={producto.nombre} abierto alCambiar={setEnMapa} />}
    </>
  )
}
