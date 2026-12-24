'use client'

// Ventana para elegir una ubicación del mapa: buscando por código o nombre, o entrando por zona › mueble › nivel › casilla.
// La usan el producto (dónde está), mover productos de un mueble a otro y el punto de partida del recorrido.

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { FrenteMueble } from './frente-mueble'
import { buscarUbicaciones, hijosPorPadre, indexar, muebleDe, rutaUbicacion, type Ubicacion } from '@/lib/mapa'

export function ElegirUbicacion({ abierto, alCambiar, titulo, descripcion, ubicaciones, plantas, elegidas = [], onElegir, children }: {
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  titulo: string
  descripcion?: string
  ubicaciones: Ubicacion[]
  plantas: { id: string; nombre: string }[]
  elegidas?: string[]
  onElegir: (u: Ubicacion) => void
  /** Opciones propias de quien la abre, encima de la lista */
  children?: React.ReactNode
}) {
  const porId = useMemo(() => indexar(ubicaciones), [ubicaciones])
  const hijos = useMemo(() => hijosPorPadre(ubicaciones), [ubicaciones])
  const [texto, setTexto] = useState('')
  const [actual, setActual] = useState<string | null>(null)
  const plantaNombre = (id: string) => plantas.find(p => p.id === id)?.nombre ?? id
  const buscando = !!texto.trim()
  const lista = buscando ? buscarUbicaciones(texto, ubicaciones, porId).slice(0, 40) : (hijos.get(actual) ?? [])
  const nodo = actual ? porId.get(actual) : null
  const mueble = nodo ? muebleDe(nodo, porId) : null
  const elegir = (u: Ubicacion) => {
    onElegir(u)
    alCambiar(false)
    setTexto('')
    setActual(null)
  }

  return (
    <Dialogo abierto={abierto} alCambiar={alCambiar} titulo={titulo} descripcion={descripcion}>
      <div className="space-y-3">
        {children}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Código, o algo como estante tornillos" aria-label="Buscar ubicación"
            className="h-11 w-full rounded-xl border border-linea bg-superficie-2 pl-9 pr-3 text-[16px] text-tinta placeholder:text-tenue" />
        </div>
        {!buscando && nodo && (
          <>
            <button type="button" onClick={() => setActual(nodo.padre_id)} className="flex min-h-9 items-center gap-1 text-sm font-semibold text-enlace">
              <ChevronLeft className="size-4" aria-hidden />{nodo.padre_id ? porId.get(nodo.padre_id)?.nombre : 'Todas las zonas'}
            </button>
            <button type="button" onClick={() => elegir(nodo)} className="flex min-h-11 w-full items-center justify-center rounded-xl bg-accion px-3 py-2 text-[15px] font-semibold text-sobre-accion">
              Elegir {nodo.tipo === 'casilla' ? `${porId.get(nodo.padre_id!)?.nombre}, ${nodo.nombre.toLowerCase()}` : nodo.nombre}
            </button>
            {/* El mueble en 3D: tocar una casilla la señala y el botón de arriba la elige */}
            {mueble && <FrenteMueble key={mueble.id} mueble={mueble} hijos={hijos} resaltadas={nodo.id === mueble.id ? elegidas : [nodo.id]} onElegir={u => setActual(u.id)} className="mx-auto max-w-xs" />}
          </>
        )}
        {(buscando || !nodo || lista.length > 0) && <ul className="max-h-[46vh] divide-y divide-linea overflow-y-auto rounded-xl border border-linea">
          {lista.map(u => {
            const entra = !buscando && (hijos.get(u.id) ?? []).length > 0
            return (
              <li key={u.id}>
                {/* Con contenido por dentro, tocar entra; adentro está el botón para elegirla completa */}
                <button type="button" onClick={() => (entra ? setActual(u.id) : elegir(u))} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-superficie-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{buscando ? rutaUbicacion(u, porId) : u.nombre}</span>
                    <span className="block text-xs text-suave">{u.codigo} · {plantaNombre(u.planta_id)}{elegidas.includes(u.id) ? ' · ya elegida' : ''}</span>
                  </span>
                  {entra && <ChevronRight className="size-5 shrink-0 text-suave" aria-hidden />}
                </button>
              </li>
            )
          })}
          {lista.length === 0 && <li className="p-4 text-center text-sm text-suave">Sin resultados.</li>}
        </ul>}
      </div>
    </Dialogo>
  )
}
