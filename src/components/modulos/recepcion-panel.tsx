'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw, ReceiptText, Tags, ClipboardList, ClipboardCheck } from 'lucide-react'
import { ETIQUETA_ESTADO_RECEPCION } from '@/lib/recepcion'
import { RecepcionRenglones } from './recepcion-renglones'
import { RecepcionConteo } from './recepcion-conteo'
import { RecepcionPrecios } from './recepcion-precios'
import { RecepcionCierre } from './recepcion-cierre'
import { BorrarRecepcion } from './borrar-recepcion'
import { RecepcionAdjuntos } from './recepcion-adjuntos'
import { CLASE_ESTADO_RECEPCION, type DatosAdminRecepcion, type ProductoDelProveedor, type RecepcionVista, type RenglonVista } from './recepcion-tipos'

type Pestana = 'factura' | 'conteo' | 'precios' | 'cierre'

/** Detalle de una recepción: Factura (renglones), Precios (administrador, antes del conteo), Conteo y Cierre (administrador) */
export function RecepcionPanel({ recepcion, renglones, productosProveedor, esAdmin, datosAdmin, usuarioId }: {
  recepcion: RecepcionVista
  renglones: RenglonVista[]
  productosProveedor: ProductoDelProveedor[]
  esAdmin: boolean
  datosAdmin: DatosAdminRecepcion | null
  usuarioId: string
}) {
  const router = useRouter()
  const contados = renglones.filter(r => r.cantidad_contada != null).length
  // Flujo: transcribir → aprobar precios (administrador) → contar → cerrar
  const faltaPrecio = renglones.some(r => r.producto_id && r.precio_aprobado == null)
  const inicial: Pestana = esAdmin && recepcion.estado !== 'abierta' ? 'cierre'
    : renglones.length === 0 ? 'factura'
    : esAdmin && datosAdmin && faltaPrecio ? 'precios' : 'conteo'
  const [pestana, setPestana] = useState<Pestana>(inicial)
  const [actualizando, setActualizando] = useState(false)

  const pestanas: { id: Pestana; etiqueta: string; Icono: typeof Tags }[] = [
    { id: 'factura', etiqueta: 'Factura', Icono: ReceiptText },
    ...(esAdmin && datosAdmin ? [{ id: 'precios' as const, etiqueta: 'Precios', Icono: Tags }] : []),
    { id: 'conteo', etiqueta: 'Conteo', Icono: ClipboardList },
    ...(esAdmin && datosAdmin ? [{ id: 'cierre' as const, etiqueta: 'Cierre', Icono: ClipboardCheck }] : []),
  ]

  const actualizar = () => {
    setActualizando(true)
    router.refresh()
    setTimeout(() => setActualizando(false), 800)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold wrap-anywhere text-tinta"><Link href={`/dashboard/proveedores/${recepcion.proveedor_id}`} className="underline-offset-2 hover:text-enlace hover:underline">{recepcion.proveedor_nombre}</Link></h1>
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CLASE_ESTADO_RECEPCION[recepcion.estado]}`}>
              {ETIQUETA_ESTADO_RECEPCION[recepcion.estado]}
            </span>
          </div>
          <p className="text-sm wrap-anywhere text-suave">
            {recepcion.numero_factura ? `Factura ${recepcion.numero_factura}` : 'Factura sin número'}, {recepcion.fecha_factura}, costos {recepcion.costos_con_iva ? 'con IVA' : 'sin IVA'}
          </p>
        </div>
        <button type="button" onClick={actualizar} aria-label="Actualizar"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-linea text-suave hover:bg-velo/5 hover:text-tinta">
          <RefreshCw className={`size-5 ${actualizando ? 'animate-spin' : ''}`} strokeWidth={1.75} />
        </button>
      </div>

      <RecepcionAdjuntos recepcionId={recepcion.id} abierta={recepcion.estado === 'abierta'} esAdmin={esAdmin}
        usuarioId={usuarioId} iniciales={recepcion.adjuntos} />

      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-linea bg-superficie p-1" role="tablist" aria-label="Recepción">
        {pestanas.map(({ id, etiqueta, Icono }) => (
          <button key={id} type="button" role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)}
            className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[13px] leading-tight font-semibold transition-colors min-[360px]:text-sm sm:flex-row sm:gap-2 sm:text-[15px] ${pestana === id ? 'bg-tinta text-fondo' : 'text-suave hover:bg-velo/5 hover:text-tinta'}`}>
            <Icono className="size-[18px]" aria-hidden />{etiqueta}
            {id === 'precios' && faltaPrecio && <span className="absolute top-1.5 right-2 size-2 rounded-full bg-aviso"><span className="sr-only">Pendientes</span></span>}
          </button>
        ))}
      </div>
      {renglones.length > 0 && (
        <div className="flex items-center gap-3 text-sm font-semibold text-suave">
          <span>{contados} de {renglones.length} renglones contados</span>
          <div className="h-1.5 flex-1 rounded-full bg-realce" aria-hidden>
            <div className="h-full rounded-full bg-entra" style={{ width: `${100 * contados / renglones.length}%` }} />
          </div>
        </div>
      )}

      {pestana === 'factura' && (
        <RecepcionRenglones recepcion={recepcion} renglones={renglones} productosProveedor={productosProveedor}
          esAdmin={esAdmin} unidades={datosAdmin?.unidades ?? []} />
      )}
      {pestana === 'conteo' && <RecepcionConteo recepcion={recepcion} renglones={renglones} esAdmin={esAdmin} />}
      {pestana === 'precios' && datosAdmin && (
        <RecepcionPrecios recepcion={recepcion} renglones={renglones} margenDefault={datosAdmin.margenDefault} usuarioId={usuarioId} />
      )}
      {pestana === 'cierre' && datosAdmin && (
        <RecepcionCierre recepcion={recepcion} renglones={renglones} totalFactura={datosAdmin.totalFactura} estadoPago={datosAdmin.estadoPago} />
      )}

      {esAdmin && (
        <BorrarRecepcion recepcionId={recepcion.id} terminada={recepcion.estado !== 'abierta'} unidades={renglones.reduce((s, r) => s + r.stock_ingresado, 0)}
          preciosAprobados={renglones.some(r => r.precio_aprobado != null)} />
      )}
    </div>
  )
}
