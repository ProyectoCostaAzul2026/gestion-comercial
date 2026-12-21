'use client'

// Selector de ubicaciones del producto (Editar y Revisar producto): las elegidas como fichas y una ventana para buscar
// o recorrer zona › mueble › nivel. Un producto puede estar en varias (por ejemplo, en el almacén y en la bodega).

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, MapPin, Plus, Search, X } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { NOMBRE_AREA, buscarUbicaciones, hijosPorPadre, indexar, rutaUbicacion, type Ubicacion } from '@/lib/mapa'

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
  const porConfirmar = useMemo(() => new Set(datos.asignadas.filter(a => a.estado === 'por_confirmar').map(a => a.ubicacion_id)), [datos.asignadas])
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [actual, setActual] = useState<string | null>(null)
  const plantaNombre = (id: string) => datos.plantas.find(p => p.id === id)?.nombre ?? id

  const lista = texto.trim()
    ? buscarUbicaciones(texto, datos.ubicaciones, porId).slice(0, 40)
    : (hijos.get(actual) ?? [])
  const elegir = (u: Ubicacion) => {
    if (!elegidas.includes(u.id)) onCambio([...elegidas, u.id])
    setAbierto(false)
    setTexto('')
    setActual(null)
  }
  const nodoActual = actual ? porId.get(actual) : null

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
      <button type="button" onClick={() => setAbierto(true)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-linea text-[15px] font-semibold text-enlace">
        <Plus className="size-4" aria-hidden />Agregar ubicación
      </button>

      <Dialogo abierto={abierto} alCambiar={setAbierto} titulo="Elegir ubicación" descripcion="Busca por código o nombre, o entra por zona, mueble y nivel.">
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
            <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ej. ALM-A-E03 o pasillo estante 3" aria-label="Buscar ubicación"
              className="h-11 w-full rounded-xl border border-linea bg-superficie-2 pl-9 pr-3 text-[16px] text-tinta placeholder:text-tenue" />
          </div>
          {!texto.trim() && nodoActual && (
            <button type="button" onClick={() => setActual(nodoActual.padre_id)} className="flex items-center gap-1 text-sm font-semibold text-enlace">
              <ChevronLeft className="size-4" aria-hidden />{nodoActual.padre_id ? porId.get(nodoActual.padre_id)?.nombre : 'Todas las zonas'}
            </button>
          )}
          {!texto.trim() && nodoActual && (
            <button type="button" onClick={() => elegir(nodoActual)} className="flex h-11 w-full items-center justify-center rounded-xl bg-accion text-[15px] font-semibold text-sobre-accion">
              Elegir {nodoActual.nombre} completo
            </button>
          )}
          <ul className="max-h-[50vh] divide-y divide-linea overflow-y-auto rounded-xl border border-linea">
            {lista.map(u => {
              const tieneHijos = (hijos.get(u.id) ?? []).length > 0
              return (
                <li key={u.id} className="flex items-center">
                  <button type="button" onClick={() => elegir(u)} className="min-w-0 flex-1 px-3 py-2.5 text-left hover:bg-superficie-2">
                    <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{texto.trim() ? rutaUbicacion(u, porId) : u.nombre}</span>
                    <span className="block text-xs text-suave">{u.codigo} · {plantaNombre(u.planta_id)}{elegidas.includes(u.id) ? ' · ya elegida' : ''}</span>
                  </button>
                  {!texto.trim() && tieneHijos && (
                    <button type="button" onClick={() => setActual(u.id)} aria-label={`Entrar a ${u.nombre}`}
                      className="grid h-12 w-12 shrink-0 place-items-center border-l border-linea text-suave hover:bg-superficie-2">
                      <ChevronRight className="size-5" />
                    </button>
                  )}
                </li>
              )
            })}
            {lista.length === 0 && <li className="p-4 text-center text-sm text-suave">Sin resultados.</li>}
          </ul>
        </div>
      </Dialogo>
    </div>
  )
}
