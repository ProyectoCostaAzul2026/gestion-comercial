'use client'

// «¿Dónde está?» en una ventana: el mapa 3D con las ubicaciones del producto resaltadas y el camino desde el almacén
// (o desde donde se elija).
// Se usa donde no conviene salir de la página (por ejemplo, en una venta). Carga el mapa al abrirse.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { Dialogo } from '@/components/ui/dialogo'
import { MapaVisor } from './mapa-visor'
import { createClient } from '@/lib/supabase/client'
import { cargarMapa, type DatosMapa } from '@/lib/mapa-servidor'
import { NOMBRE_AREA, hijosPorPadre, indexar, rutaUbicacion, type Ubicacion } from '@/lib/mapa'
import { FrenteMueble, mueblesDe } from './frente-mueble'
import { Recorrido, useRecorrido } from './recorrido-mapa'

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
  const hijos = useMemo(() => hijosPorPadre(actual?.mapa.ubicaciones ?? []), [actual])
  const [origen, setOrigen] = useState<Ubicacion | null>(null)
  const [deFrente, setDeFrente] = useState(false)
  const ids = useMemo(() => actual?.ids ?? [], [actual])
  const { destino, camino } = useRecorrido(actual?.mapa ?? null, porId, ids, origen)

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
          <div className="relative h-[42vh] min-h-[260px] overflow-hidden rounded-xl bg-superficie-2">
            <MapaVisor className="h-full w-full" plantas={actual.mapa.plantas} estructura={actual.mapa.estructura} ubicaciones={actual.mapa.ubicaciones}
              vista="3d" planta="todas" resaltadas={ids} camino={camino} deFrente={deFrente} />
            <button type="button" onClick={() => setDeFrente(v => !v)} className="absolute right-2 bottom-2 min-h-10 rounded-full bg-accion px-4 text-sm font-semibold text-sobre-accion">
              {deFrente ? 'Ver el recorrido' : 'Ver de frente'}
            </button>
          </div>
          <ul className="space-y-1">
            {ids.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u).map(u => (
              <li key={u.id} className="flex items-start gap-2 text-[15px]">
                <MapPin className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
                <span><span className="font-semibold text-tinta">{rutaUbicacion(u, porId)}</span> <span className="text-suave">· {u.codigo} · {NOMBRE_AREA[u.area]}</span></span>
              </li>
            ))}
          </ul>
          {destino && <Recorrido mapa={actual.mapa} porId={porId} destino={destino} camino={camino} origen={origen} onOrigen={setOrigen} />}
          {mueblesDe(destino ? [destino.id] : [], porId).map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={ids} className="mx-auto max-w-sm" />)}
          <Link href={`/dashboard/mapa?producto=${productoId}`} target="_blank" className="text-sm font-semibold text-enlace">Abrir el mapa completo en otra pestaña</Link>
        </div>
      )}
    </Dialogo>
  )
}
