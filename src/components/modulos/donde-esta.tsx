'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { Map as MapaIcono, MapPin } from 'lucide-react'
import { FrenteMueble, mueblesDe } from './frente-mueble'
import { NOMBRE_AREA, alturaEnPalabras, cajaUbicacion, hijosPorPadre, indexar, rutaUbicacion, type Ubicacion } from '@/lib/mapa'
import type { UbicacionesProducto } from '@/lib/mapa-servidor'

/** Bloque «¿Dónde está?» del detalle del producto: sus ubicaciones, el mueble visto de frente y el botón al mapa */
export function DondeEsta({ productoId, datos }: { productoId: string; datos: UbicacionesProducto }) {
  const porId = useMemo(() => indexar(datos.ubicaciones), [datos.ubicaciones])
  const hijos = useMemo(() => hijosPorPadre(datos.ubicaciones), [datos.ubicaciones])
  const lista = datos.asignadas
    .map(a => ({ u: porId.get(a.ubicacion_id), porConfirmar: a.estado === 'por_confirmar' }))
    .filter((x): x is { u: Ubicacion; porConfirmar: boolean } => !!x.u)
    .sort((a, b) => a.u.area.localeCompare(b.u.area) || a.u.codigo.localeCompare(b.u.codigo))
  const ids = lista.map(x => x.u.id)

  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <h2 className="text-lg font-bold text-tinta">¿Dónde está?</h2>
      {lista.length === 0 ? (
        <p className="text-[15px] text-suave">Todavía no tiene ubicación. Se elige al revisar el producto.</p>
      ) : (
        <ul className="divide-y divide-linea">
          {lista.map(({ u, porConfirmar }) => {
            const caja = u.tipo === 'nivel' || u.tipo === 'casilla' ? cajaUbicacion(u, porId) : null
            return (
              <li key={u.id} className="flex items-start gap-2 py-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{rutaUbicacion(u, porId)}</span>
                  <span className="block text-sm text-suave">
                    {u.codigo} · {datos.plantas.find(p => p.id === u.planta_id)?.nombre ?? u.planta_id} · {NOMBRE_AREA[u.area]}{caja ? ` · ${alturaEnPalabras(Number(caja.z), Number(caja.alto))}` : ''}
                  </span>
                </span>
                {porConfirmar && <span className="shrink-0 rounded-full bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-2 py-0.5 text-xs font-semibold text-aviso">Por confirmar</span>}
              </li>
            )
          })}
        </ul>
      )}
      {mueblesDe(ids, porId).slice(0, 2).map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={ids} className="mx-auto max-w-sm" />)}
      {lista.length > 0 && (
        <Link href={`/dashboard/mapa?producto=${productoId}`}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 px-4 text-[15px] font-semibold text-tinta hover:brightness-105">
          <MapaIcono className="size-[18px]" aria-hidden />Ver el recorrido en el mapa
        </Link>
      )}
    </section>
  )
}
