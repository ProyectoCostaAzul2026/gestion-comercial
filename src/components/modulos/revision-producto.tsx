import Link from 'next/link'
import { CheckCheck, CircleDashed, Clock3, ClipboardCheck } from 'lucide-react'
import { fechaRevision, textoRevision, textoTramo, tramoRevision, type TramoRevision } from '@/lib/revision'

const ESTILO: Record<TramoRevision, { clase: string; Icono: typeof CheckCheck }> = {
  hoy: { clase: 'bg-[color-mix(in_oklab,var(--entra)_13%,transparent)] text-entra', Icono: CheckCheck },
  semana: { clase: 'bg-[color-mix(in_oklab,var(--entra)_13%,transparent)] text-entra', Icono: CheckCheck },
  mes: { clase: 'bg-[color-mix(in_oklab,var(--entra)_13%,transparent)] text-entra', Icono: CheckCheck },
  trimestre: { clase: 'bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] text-aviso', Icono: Clock3 },
  antiguo: { clase: 'bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] text-sale', Icono: Clock3 },
  sin_revisar: { clase: 'bg-superficie-2 text-suave', Icono: CircleDashed },
}

/** Etiqueta del tiempo desde la última revisión: Revisado hoy, Últimos 7 días, ..., Más de 3 meses o Sin revisar */
export function EtiquetaRevision({ revisadoEn }: { revisadoEn: string | null }) {
  const tramo = tramoRevision(revisadoEn)
  const { clase, Icono } = ESTILO[tramo]
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold ${clase}`}>
      <Icono className="size-3.5" strokeWidth={2.5} aria-hidden />{textoTramo(tramo)}
    </span>
  )
}

/** Enlace a la revisión: el formulario completo del producto con «Revisado» al final */
export function rutaRevisar(productoId: string, volver?: 'revision') {
  return `/dashboard/inventario/${productoId}/editar?revisar=1${volver ? `&volver=${volver}` : ''}`
}

/** Bloque «Estado» del detalle del producto: cuándo y quién lo revisó, y el botón para revisarlo */
export function EstadoRevisionProducto({ productoId, revisadoEn, revisor }: { productoId: string; revisadoEn: string | null; revisor: string | null }) {
  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-tinta">Última revisión</h2>
        <EtiquetaRevision revisadoEn={revisadoEn} />
      </div>
      {revisadoEn && (
        <div className="wrap-anywhere">
          <p className="text-[15px] text-tinta">{textoRevision(revisadoEn, revisor)}</p>
          <p className="text-sm text-suave">{fechaRevision(revisadoEn)}</p>
        </div>
      )}
      <p className="text-sm text-suave">
        Comprueba los datos del producto y toca «Revisado» al final del formulario.
      </p>
      <Link href={rutaRevisar(productoId)}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accion px-4 text-[15px] font-semibold text-sobre-accion hover:brightness-105">
        <ClipboardCheck className="size-[18px]" strokeWidth={2.25} aria-hidden />Revisar producto
      </Link>
    </section>
  )
}
