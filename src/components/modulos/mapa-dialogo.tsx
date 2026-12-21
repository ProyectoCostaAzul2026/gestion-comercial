'use client'

// «¿Dónde está?» en una ventana: el mapa 3D con las ubicaciones del producto resaltadas y el camino desde la entrada.
// Se usa donde no conviene salir de la página (por ejemplo, en una venta). Carga el mapa al abrirse.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { MapaVisor } from './mapa-visor'
import { createClient } from '@/lib/supabase/client'
import { cargarMapa, type DatosMapa } from '@/lib/mapa-servidor'
import { NOMBRE_AREA, caminoHasta, indexar, largoCamino, rutaUbicacion, type Ubicacion } from '@/lib/mapa'

export function MapaDialogo({ productoId, nombre, abierto, alCambiar }: {
  productoId: string
  nombre: string
  abierto: boolean
  alCambiar: (abierto: boolean) => void
}) {
  const [datos, setDatos] = useState<{ mapa: DatosMapa; ids: string[]; producto: string } | null>(null)
  useEffect(() => {
    if (!abierto || datos?.producto === productoId) return
    let vigente = true
    const supabase = createClient()
    Promise.all([cargarMapa(supabase), supabase.from('producto_ubicaciones').select('ubicacion_id').eq('producto_id', productoId)])
      .then(([mapa, asignadas]) => { if (vigente) setDatos({ mapa, ids: (asignadas.data ?? []).map(a => a.ubicacion_id), producto: productoId }) })
    return () => { vigente = false }
  }, [abierto, productoId, datos?.producto])

  const actual = datos?.producto === productoId ? datos : null
  const porId = useMemo(() => indexar(actual?.mapa.ubicaciones ?? []), [actual])
  const destino = useMemo(() => {
    const lista = (actual?.ids ?? []).map(id => porId.get(id)).filter((u): u is Ubicacion => !!u && u.tipo !== 'zona')
    return lista.sort((a, b) => a.area.localeCompare(b.area))[0] ?? null
  }, [actual, porId])
  const camino = useMemo(
    () => (actual && destino ? caminoHasta(destino, actual.mapa.plantas, actual.mapa.estructura, actual.mapa.ubicaciones, porId) : null),
    [actual, destino, porId],
  )
  const largo = camino ? Math.max(1, Math.round(camino.reduce((s, t) => s + largoCamino(t.puntos), 0))) : 0

  return (
    <Dialogo abierto={abierto} alCambiar={alCambiar} titulo="¿Dónde está?" descripcion={nombre} className="max-w-3xl">
      {!actual ? (
        <p className="py-8 text-center text-sm text-suave">Cargando el mapa…</p>
      ) : actual.mapa.error || actual.mapa.plantas.length === 0 ? (
        <p className="py-4 text-[15px] text-suave">El mapa del local todavía no está disponible.</p>
      ) : actual.ids.length === 0 ? (
        <p className="py-4 text-[15px] text-suave">Este producto todavía no tiene ubicación en el mapa.</p>
      ) : (
        <div className="space-y-3">
          <div className="h-[50vh] min-h-[280px] overflow-hidden rounded-xl bg-superficie-2">
            <MapaVisor className="h-full w-full" plantas={actual.mapa.plantas} estructura={actual.mapa.estructura} ubicaciones={actual.mapa.ubicaciones}
              vista="3d" planta="todas" resaltadas={actual.ids} camino={camino} />
          </div>
          <ul className="space-y-1">
            {actual.ids.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u).map(u => (
              <li key={u.id} className="flex items-start gap-2 text-[15px]">
                <MapPin className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
                <span><span className="font-semibold text-tinta">{rutaUbicacion(u, porId)}</span> <span className="text-suave">· {u.codigo} · {NOMBRE_AREA[u.area]}</span></span>
              </li>
            ))}
          </ul>
          {camino && <p className="text-sm text-suave">El camino verde sale de la entrada: unos {largo} m{camino.length > 1 ? ', subiendo la escalera' : ''}.</p>}
          <Link href={`/dashboard/mapa?producto=${productoId}`} target="_blank" className="text-sm font-semibold text-enlace">Abrir el mapa completo en otra pestaña</Link>
        </div>
      )}
    </Dialogo>
  )
}
