'use client'

// Selector de ubicaciones del producto (Editar y Revisar producto): las elegidas como fichas y una ventana para buscar
// o recorrer zona › mueble › nivel. Un producto puede estar en varias (por ejemplo, en el almacén y en la bodega).

import { useMemo, useState } from 'react'
import { MapPin, Plus, X } from 'lucide-react'
import { ElegirUbicacion } from './elegir-ubicacion'
import { FrenteMueble, mueblesDe } from './frente-mueble'
import { NOMBRE_AREA, hijosPorPadre, indexar, rutaUbicacion, type Ubicacion } from '@/lib/mapa'

export interface DatosSelectorUbicaciones {
  ubicaciones: Ubicacion[]
  plantas: { id: string; nombre: string }[]
  /** Las que ya tenía el producto, con su estado */
  asignadas: { ubicacion_id: string; estado: string }[]
}

export function SelectorUbicaciones({ datos, elegidas, onCambio }: {
  datos: DatosSelectorUbicaciones
  elegidas: string[]
  onCambio: (ids: string[]) => void
}) {
  const porId = useMemo(() => indexar(datos.ubicaciones), [datos.ubicaciones])
  const hijos = useMemo(() => hijosPorPadre(datos.ubicaciones), [datos.ubicaciones])
  const muebles = mueblesDe(elegidas, porId).slice(0, 2)
  const porConfirmar = useMemo(() => new Set(datos.asignadas.filter(a => a.estado === 'por_confirmar').map(a => a.ubicacion_id)), [datos.asignadas])
  const [abierto, setAbierto] = useState(false)
  const plantaNombre = (id: string) => datos.plantas.find(p => p.id === id)?.nombre ?? id

  const elegir = (u: Ubicacion) => { if (!elegidas.includes(u.id)) onCambio([...elegidas, u.id]) }

  return (
    <div className="space-y-2">
      {elegidas.length === 0 ? (
        <p className="text-sm text-suave">Sin ubicación. Agrega dónde está en el almacén y, si hay, dónde está en la bodega.</p>
      ) : (
        <ul className="space-y-1.5">
          {elegidas.map(id => {
            const u = porId.get(id)
            if (!u) return null
            return (
              <li key={id} className="flex items-start gap-2 rounded-xl bg-superficie-2 px-3 py-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{rutaUbicacion(u, porId)}</span>
                  <span className="block text-xs text-suave">
                    {u.codigo} · {plantaNombre(u.planta_id)} · {NOMBRE_AREA[u.area]}
                    {porConfirmar.has(id) && ' · por confirmar'}
                  </span>
                </span>
                <button type="button" onClick={() => onCambio(elegidas.filter(x => x !== id))} aria-label={`Quitar ${u.codigo}`}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-suave hover:bg-superficie">
                  <X className="size-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {muebles.length > 0 && (
        <div className={muebles.length > 1 ? 'grid gap-3 sm:grid-cols-2' : ''}>
          {muebles.map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={elegidas} className="mx-auto max-w-xs" />)}
        </div>
      )}
      <button type="button" onClick={() => setAbierto(true)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-linea text-[15px] font-semibold text-enlace">
        <Plus className="size-4" aria-hidden />Agregar ubicación
      </button>

      <ElegirUbicacion abierto={abierto} alCambiar={setAbierto} titulo="Elegir ubicación" descripcion="Busca por código o nombre, o entra por zona, mueble, nivel y casilla."
        ubicaciones={datos.ubicaciones} plantas={datos.plantas} elegidas={elegidas} onElegir={elegir} />
    </div>
  )
}
