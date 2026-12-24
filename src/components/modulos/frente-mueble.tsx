'use client'

// El mueble de una ubicación en 3D, parecido al real, con la casilla que se busca señalada. Sirve de mapa cercano: el mapa
// lleva hasta el mueble y esto dice en qué hueco mirar. Se gira arrastrando con el dedo y, con `onElegir`, se toca una
// casilla para elegirla. three.js se baja solo al mostrarlo; sin WebGL queda el dibujo plano.

import { useCallback, useState } from 'react'
import dynamic from 'next/dynamic'
import { anchoFrente, muebleDe, type Ubicacion } from '@/lib/mapa'
import { FrentePlano } from './frente-plano'

const Mueble3D = dynamic(() => import('./mueble-3d'), { ssr: false, loading: () => <div className="size-full animate-pulse rounded-xl bg-superficie-2" /> })

export function FrenteMueble({ mueble, hijos, resaltadas, cuantos, onElegir, className }: {
  mueble: Ubicacion
  hijos: Map<string | null, Ubicacion[]>
  resaltadas: string[]
  /** Productos en cada nivel o casilla: los huecos sin productos se dibujan vacíos */
  cuantos?: (id: string) => number
  onElegir?: (u: Ubicacion) => void
  className?: string
}) {
  const [plano, setPlano] = useState(false)
  const usarPlano = useCallback(() => setPlano(true), [])
  if (plano) return <FrentePlano mueble={mueble} hijos={hijos} resaltadas={resaltadas} cuantos={cuantos} onElegir={onElegir} className={className} />

  // El alto se sabe antes de cargar el 3D, para que la página no salte
  const niveles = (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel')
  const W = Math.max(anchoFrente(mueble), 0.2), D = Number(mueble.ancho) + Number(mueble.fondo) - anchoFrente(mueble)
  const H = Math.max(Number(mueble.alto ?? 1), ...niveles.map(n => Number(n.z) + Number(n.alto ?? 0.3)))
  const desde = niveles.length ? Math.min(...niveles.map(n => Number(n.z))) : 0
  const proporcion = Math.min(1.25, Math.max(0.62, (H - (desde > 0.3 ? desde : 0) + 0.25) / (W + D * 0.4 + 0.3)))
  return (
    <figure className={`w-full space-y-1 ${className ?? ''}`}>
      <div className="w-full" style={{ aspectRatio: 1 / proporcion }}>
        <Mueble3D mueble={mueble} hijos={hijos} resaltadas={resaltadas} cuantos={cuantos} onElegir={onElegir} alFallar={usarPlano} />
      </div>
      <figcaption className="text-center text-xs text-suave">{onElegir ? 'Arrastra para girarlo. Toca una casilla para elegirla.' : 'Arrastra para girarlo.'}</figcaption>
    </figure>
  )
}

/** Los muebles de una lista de ubicaciones, sin repetir */
export function mueblesDe(ids: string[], porId: Map<string, Ubicacion>): Ubicacion[] {
  const vistos = new Map<string, Ubicacion>()
  for (const id of ids) {
    const u = porId.get(id), m = u && muebleDe(u, porId)
    if (m) vistos.set(m.id, m)
  }
  return [...vistos.values()]
}
