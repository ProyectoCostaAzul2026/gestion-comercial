import Link from 'next/link'
import { Map as MapaIcono, MapPin } from 'lucide-react'

export interface UbicacionDelProducto {
  ruta: string
  codigo: string
  planta: string
  area: string
  porConfirmar: boolean
}

/** Bloque «¿Dónde está?» del detalle del producto: sus ubicaciones y el botón al mapa del local */
export function DondeEsta({ productoId, ubicaciones }: { productoId: string; ubicaciones: UbicacionDelProducto[] }) {
  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <h2 className="text-lg font-bold text-tinta">¿Dónde está?</h2>
      {ubicaciones.length === 0 ? (
        <p className="text-[15px] text-suave">Todavía no tiene ubicación. Se elige al revisar el producto.</p>
      ) : (
        <ul className="divide-y divide-linea">
          {ubicaciones.map(u => (
            <li key={u.codigo} className="flex items-start gap-2 py-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{u.ruta}</span>
                <span className="block text-sm text-suave">{u.codigo} · {u.planta} · {u.area}</span>
              </span>
              {u.porConfirmar && (
                <span className="shrink-0 rounded-full bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-2 py-0.5 text-xs font-semibold text-aviso">Por confirmar</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {ubicaciones.length > 0 && (
        <Link href={`/dashboard/mapa?producto=${productoId}`}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 px-4 text-[15px] font-semibold text-tinta hover:brightness-105">
          <MapaIcono className="size-[18px]" aria-hidden />Ver en el mapa del local
        </Link>
      )}
    </section>
  )
}
