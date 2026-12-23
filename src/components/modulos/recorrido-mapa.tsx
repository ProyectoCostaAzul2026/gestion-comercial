'use client'

// El recorrido a pie hasta una ubicación: de dónde se sale (por defecto, el punto de partida del mapa; se puede elegir
// cualquier otra ubicación), a cuántos metros queda, por dónde se pasa y a qué altura mirar.

import { useMemo, useState } from 'react'
import { Flag, Footprints, MapPin, RotateCcw } from 'lucide-react'
import { ElegirUbicacion } from './elegir-ubicacion'
import {
  alturaEnPalabras, cajaUbicacion, caminoHasta, largoCamino, lugarCorto, muebleDe, pasosDelCamino, puntoPartida,
  type Estructura, type Planta, type Tramo, type Ubicacion,
} from '@/lib/mapa'

interface Mapa { plantas: Planta[]; estructura: Estructura[]; ubicaciones: Ubicacion[] }

/** Calcula el camino a la primera ubicación (el almacén va primero) desde el origen elegido */
export function useRecorrido(mapa: Mapa | null, porId: Map<string, Ubicacion>, resaltadas: string[], origen: Ubicacion | null) {
  const destino = useMemo(() => {
    const lista = resaltadas.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u && u.tipo !== 'zona')
    return lista.sort((a, b) => a.area.localeCompare(b.area) || a.codigo.localeCompare(b.codigo))[0] ?? null
  }, [resaltadas, porId])
  const camino = useMemo(
    () => (mapa && destino ? caminoHasta(destino, mapa.plantas, mapa.estructura, mapa.ubicaciones, porId, origen) : null),
    [mapa, destino, porId, origen],
  )
  return { destino, camino }
}

export function Recorrido({ mapa, porId, destino, camino, origen, onOrigen }: {
  mapa: Mapa
  porId: Map<string, Ubicacion>
  destino: Ubicacion
  camino: Tramo[] | null
  origen: Ubicacion | null
  onOrigen: (u: Ubicacion | null) => void
}) {
  const [eligiendo, setEligiendo] = useState(false)
  const partida = useMemo(() => puntoPartida(mapa.ubicaciones), [mapa.ubicaciones])
  const sale = origen ?? partida
  const deFabrica = partida?.area === 'bodega' ? 'la bodega' : 'el almacén'
  const largo = camino ? Math.round(camino.reduce((s, t) => s + largoCamino(t.puntos), 0)) : 0
  const pasos = camino ? pasosDelCamino(camino, mapa.estructura).map(p => p.replace(/\s*\([^)]*\)/g, '')) : []
  const caja = destino.tipo === 'nivel' || destino.tipo === 'casilla' ? cajaUbicacion(destino, porId) : null
  const planta = mapa.plantas.find(p => p.id === destino.planta_id)?.nombre ?? destino.planta_id

  return (
    <div className="space-y-2 rounded-xl bg-superficie-2 p-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-[15px]">
        <Flag className="size-4 text-entra" aria-hidden />
        <button type="button" onClick={() => setEligiendo(true)} className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-linea bg-superficie px-3 text-left">
          <span className="min-w-0 truncate"><span className="text-suave">Desde </span><span className="font-semibold text-tinta">{sale ? (origen ? lugarCorto(sale, porId) : deFabrica) : 'la entrada'}</span></span>
          <span className="shrink-0 text-sm font-semibold text-enlace">Cambiar</span>
        </button>
        <MapPin className="size-4 text-aviso" aria-hidden />
        <p className="min-w-0 px-1 text-tinta"><span className="text-suave">Hasta </span><span className="font-semibold">{lugarCorto(destino, porId)}</span><span className="text-suave"> · {planta}</span></p>
      </div>
      <p className="flex items-start gap-2 text-[15px] text-tinta">
        <Footprints className="mt-0.5 size-4 shrink-0 text-suave" aria-hidden />
        {camino
          ? <span>{largo < 1 ? 'Está ahí mismo.' : largo === 1 ? 'A un metro.' : `Unos ${largo} metros.`}{pasos.length > 0 && <span className="text-suave"> Pasa por: {pasos.join(', ')}.</span>}</span>
          : <span className="text-suave">No hay un paso libre marcado en el mapa hasta ahí.</span>}
      </p>
      {caja && <p className="text-[15px] text-suave">{capital(alturaEnPalabras(Number(caja.z), Number(caja.alto)))}.</p>}

      <ElegirUbicacion abierto={eligiendo} alCambiar={setEligiendo} titulo="¿Desde dónde sales?" descripcion="El mapa marca el camino desde ahí hasta lo que buscas."
        ubicaciones={mapa.ubicaciones.filter(u => u.tipo !== 'nivel' && u.tipo !== 'casilla')} plantas={mapa.plantas}
        onElegir={u => onOrigen(muebleDe(u, porId) ?? u)}>
        {origen && (
          <button type="button" onClick={() => { onOrigen(null); setEligiendo(false) }} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 text-[15px] font-semibold text-tinta">
            <RotateCcw className="size-4" aria-hidden />Volver a salir desde {partida ? deFabrica : 'la entrada'}
          </button>
        )}
      </ElegirUbicacion>
    </div>
  )
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
