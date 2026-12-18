'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Bike, FileText, MapPin, MessageCircle, Package, ShoppingCart, Store } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { createClient } from '@/lib/supabase/client'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { enlaceMapa } from '@/lib/tienda-web'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { confirmar } from '@/components/ui/confirmar'
import { PagoEnLineaPedido } from './pago-en-linea-pedido'
import {
  ESTADOS_PARA_VENDER, ETIQUETA_ESTADO, TEXTO_PASO, textoPaso, cantidadTexto, diferenciaConCliente, grupoDe, pasosPosibles, pesosWeb,
  textoClientePedidoWeb, descuentoCuponPedido, type EstadoPedidoWeb, type GrupoBandeja, type PedidoWeb,
} from '@/lib/pedidos-web'

interface Props {
  pedidos: PedidoWeb[]
  esAdmin: boolean
  negocio: string
  /** Wompi configurado y activo (Configuración › Pago en línea) */
  pagoEnLinea?: boolean
}

const GRUPOS: { valor: GrupoBandeja; etiqueta: string }[] = [
  { valor: 'revisar', etiqueta: 'Por revisar' },
  { valor: 'alistar', etiqueta: 'Alistando' },
  { valor: 'listos', etiqueta: 'Listos' },
  { valor: 'cerrados', etiqueta: 'Cerrados' },
]

const COLOR_ESTADO: Record<EstadoPedidoWeb, string> = {
  recibido: 'bg-[color-mix(in_oklab,var(--aviso)_16%,transparent)] text-tinta',
  cotizada: 'bg-[color-mix(in_oklab,var(--enlace)_14%,transparent)] text-tinta',
  aceptado: 'bg-[color-mix(in_oklab,var(--enlace)_14%,transparent)] text-tinta',
  alistamiento: 'bg-[color-mix(in_oklab,var(--enlace)_14%,transparent)] text-tinta',
  listo: 'bg-[color-mix(in_oklab,var(--entra)_16%,transparent)] text-tinta',
  entregado: 'bg-velo/5 text-suave',
  cancelado: 'bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] text-suave',
  venta_anulada: 'bg-[color-mix(in_oklab,var(--sale)_16%,transparent)] text-tinta',
}

const hora = (iso: string) => new Date(iso).toLocaleString('es-CO', {
  timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
})

export function PedidosWebPanel({ pedidos, esAdmin, negocio, pagoEnLinea = false }: Props) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const cuenta = (g: GrupoBandeja) => pedidos.filter(p => grupoDe(p.estado) === g).length
  const [grupo, setGrupo] = useState<GrupoBandeja>(() =>
    esAdmin && cuenta('revisar') > 0 ? 'revisar' : cuenta('alistar') > 0 ? 'alistar' : cuenta('listos') > 0 ? 'listos' : esAdmin ? 'revisar' : 'alistar')
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const grupos = esAdmin ? GRUPOS : GRUPOS.filter(g => g.valor !== 'revisar')
  const lista = pedidos.filter(p => grupoDe(p.estado) === grupo)
  const abierto = pedidos.find(p => p.id === abiertoId) ?? null

  const cambiar = async (p: PedidoWeb, estado: EstadoPedidoWeb, motivoCambio?: string) => {
    if (estado === 'entregado' && !(await confirmar({
      titulo: '¿Entregar sin registrar la venta?',
      mensaje: 'Úsalo solo si la venta ya se registró aparte. Lo normal es tocar Convertir en venta.',
      tono: 'aviso', textoConfirmar: 'Marcar entregado',
    }))) return
    setOcupado(true)
    const { error } = await supabase.rpc('cambiar_estado_pedido_web', {
      p_id: p.id, p_estado: estado, p_motivo: motivoCambio ?? undefined,
    })
    setOcupado(false)
    if (error) { toast.error(error.message); return }
    toast.success(`${p.codigo}: ${ETIQUETA_ESTADO[estado].toLowerCase()}`)
    setCancelando(false)
    setMotivo('')
    if (estado === 'cancelado' || estado === 'entregado') setAbiertoId(null)
    router.refresh()
  }

  const tarjeta = (p: PedidoWeb) => {
    const unidades = p.items.length
    return (
      <li key={p.id}>
        <button type="button" onClick={() => setAbiertoId(p.id)}
          className="flex w-full items-start gap-3 rounded-2xl border border-linea bg-superficie p-4 text-left hover:border-linea-fuerte">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-velo/5 text-suave" aria-hidden>
            {p.tipo === 'cotizacion' ? <FileText className="h-5 w-5" /> : p.entrega === 'domicilio' ? <Bike className="h-5 w-5" /> : <Store className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold wrap-anywhere text-tinta">{p.nombre}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ESTADO[p.estado]}`}>{ETIQUETA_ESTADO[p.estado]}</span>
            </span>
            <span className="mt-0.5 block text-sm text-suave">
              {p.tipo === 'cotizacion' ? 'Cotización' : p.entrega === 'domicilio' ? `Domicilio a ${p.barrio ?? 'sin barrio'}` : 'Recoge en la tienda'}
              {' · '}{unidades === 1 ? '1 producto' : `${unidades} productos`} · {p.codigo}
            </span>
            <span className="mt-0.5 block text-xs text-suave">{hora(p.creado_en)}</span>
          </span>
          <span className="shrink-0 text-right font-bold text-tinta">{pesosWeb(p.total)}</span>
        </button>
      </li>
    )
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Estado de los pedidos" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {grupos.map(g => {
          const n = cuenta(g.valor)
          const activo = grupo === g.valor
          return (
            <button key={g.valor} type="button" role="tab" aria-selected={activo} onClick={() => setGrupo(g.valor)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-full border px-2 sm:px-4 text-sm font-semibold ${
                activo ? 'border-brand-yellow bg-brand-yellow text-steel-900' : 'border-linea bg-superficie text-tinta hover:border-linea-fuerte'}`}>
              {g.etiqueta}
              {g.valor !== 'cerrados' && n > 0 && (
                <span className={`rounded-full px-1.5 text-xs ${activo ? 'bg-steel-900/15' : 'bg-velo/10'}`}>{n}</span>
              )}
            </button>
          )
        })}
      </div>

      {lista.length === 0 ? (
        <div className="rounded-2xl bg-superficie p-8 text-center">
          <Package className="mx-auto h-8 w-8 text-suave" aria-hidden />
          <p className="mt-2 font-semibold text-tinta">
            {grupo === 'revisar' ? 'No hay pedidos nuevos' : grupo === 'alistar' ? 'Nada por alistar' : grupo === 'listos' ? 'Nada listo por entregar' : 'Nada cerrado en los últimos 30 días'}
          </p>
          {grupo === 'revisar' && <p className="mt-1 text-sm text-suave">Cuando un cliente envíe su lista desde la página, aparece aquí.</p>}
        </div>
      ) : (
        <ul className="space-y-2">{lista.map(tarjeta)}</ul>
      )}

      {abierto && (
        <Sheet open onOpenChange={a => { if (!a && !ocupado) { setAbiertoId(null); setCancelando(false); setMotivo('') } }}>
          <SheetContent side="right" className="data-[side=right]:w-full overflow-y-auto p-0 data-[side=right]:sm:max-w-lg">
            <Detalle pedido={abierto} esAdmin={esAdmin} negocio={negocio} pagoEnLinea={pagoEnLinea} ocupado={ocupado} onCambiar={cambiar}
              onCancelar={() => setCancelando(true)} />
          </SheetContent>
        </Sheet>
      )}

      {abierto && cancelando && (
        <Sheet open onOpenChange={a => { if (!a && !ocupado) { setCancelando(false); setMotivo('') } }}>
          <SheetContent side="bottom" className="rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-lg">
            <SheetHeader className="p-0">
              <SheetTitle>¿Cancelar {abierto.tipo === 'cotizacion' ? 'la cotización' : 'el pedido'} {abierto.codigo}?</SheetTitle>
              <SheetDescription>El motivo queda en el historial y sirve para el mensaje al cliente.</SheetDescription>
            </SheetHeader>
            <label className="mt-3 block text-sm font-semibold text-tinta" htmlFor="motivo-cancelar">Motivo</label>
            <textarea id="motivo-cancelar" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={300} rows={3}
              placeholder="Ej.: no tenemos el cable en ese calibre"
              className="mt-1 w-full rounded-xl border border-linea bg-fondo p-3 text-sm text-tinta" />
            <button type="button" disabled={ocupado || motivo.trim().length < 3}
              onClick={() => cambiar(abierto, 'cancelado', motivo.trim())}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-xl bg-sale text-sm font-bold text-fondo hover:brightness-105 disabled:opacity-50">
              Cancelar {abierto.tipo === 'cotizacion' ? 'cotización' : 'pedido'}
            </button>
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

function Detalle({ pedido: p, esAdmin, negocio, pagoEnLinea, ocupado, onCambiar, onCancelar }: {
  pedido: PedidoWeb
  esAdmin: boolean
  negocio: string
  pagoEnLinea: boolean
  ocupado: boolean
  onCambiar: (p: PedidoWeb, estado: EstadoPedidoWeb) => void
  onCancelar: () => void
}) {
  const pasos = pasosPosibles(p, esAdmin)
  const diferencia = diferenciaConCliente(p)
  const whatsapp = enlaceWhatsApp(p.telefono, textoClientePedidoWeb(negocio, p))
  const puedeVender = p.tipo === 'pedido' && ESTADOS_PARA_VENDER.includes(p.estado) && !p.venta_id
  const avance = pasos.filter(e => e !== 'cancelado' && e !== 'entregado')
  const principal = avance[0]

  return (
    <div className="flex min-h-full flex-col">
      <SheetHeader className="border-b border-linea p-4">
        <SheetTitle className="flex items-center gap-2">
          {p.tipo === 'cotizacion' ? 'Cotización' : 'Pedido'} {p.codigo}
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ESTADO[p.estado]}`}>{ETIQUETA_ESTADO[p.estado]}</span>
        </SheetTitle>
        <SheetDescription>Llegó el {hora(p.creado_en)} desde la página web.</SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 p-4">
        <PagoEnLineaPedido pedido={p} disponible={pagoEnLinea} />
        <section className="rounded-2xl bg-superficie p-4">
          <p className="font-bold wrap-anywhere text-tinta">{p.nombre}</p>
          {p.empresa && <p className="text-sm text-suave">{p.empresa}</p>}
          <p className="text-sm text-suave">{p.telefono}{p.correo ? ` · ${p.correo}` : ''}</p>
          <p className="mt-2 text-sm text-tinta">
            {p.tipo === 'cotizacion' ? 'Pide una cotización.' : p.entrega === 'domicilio'
              ? `Domicilio: ${p.direccion ?? ''}, ${p.barrio ?? ''}${p.zona_hasta_km ? ` (hasta ${String(p.zona_hasta_km).replace('.', ',')} km)` : ''}`
              : 'Recoge en la tienda.'}
          </p>
          {p.entrega === 'domicilio' && p.cliente_lat != null && p.cliente_lng != null && (
            <p className="mt-1 text-sm text-suave">
              {p.zona_por === 'ubicacion' && p.distancia_km != null
                ? `Zona calculada con la ubicación del cliente: ${String(p.distancia_km).replace('.', ',')} km en línea recta.`
                : 'El cliente compartió su ubicación; la zona la eligió a mano.'}{' '}
              <a href={enlaceMapa({ lat: Number(p.cliente_lat), lng: Number(p.cliente_lng) })} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-tinta underline underline-offset-2">
                <MapPin className="h-3.5 w-3.5" aria-hidden />Ver en el mapa
              </a>
            </p>
          )}
          {p.notas && <p className="mt-2 rounded-xl bg-velo/5 p-3 text-sm text-tinta">“{p.notas}”</p>}
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-linea px-3 text-sm font-semibold text-tinta hover:border-linea-fuerte">
              <MessageCircle className="h-4 w-4" aria-hidden />Escribirle por WhatsApp
            </a>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-tinta">Productos</h3>
          <ul className="divide-y divide-linea rounded-2xl border border-linea">
            {p.items.map(i => (
              <li key={`${i.producto_id}-${i.modo}-${i.kit_id ?? ''}`} className="flex items-start justify-between gap-3 p-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-semibold text-tinta">{i.nombre}{i.medida ? ` ${i.medida}` : ''}</span>
                  <span className="block text-xs text-suave">{cantidadTexto(i)} × {pesosWeb(i.precio)}{i.codigo ? ` · ${i.codigo}` : ''}{i.kit ? ` · kit ${i.kit}` : ''}{i.cupon && i.precio_sin_cupon != null ? ` · con cupón, normal ${pesosWeb(i.precio_sin_cupon)}` : ''}</span>
                </span>
                <span className="shrink-0 font-semibold text-tinta">{pesosWeb(i.total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between text-suave"><dt>Productos</dt><dd>{pesosWeb(p.subtotal)}</dd></div>
            {descuentoCuponPedido(p.items) > 0 && (
              <div className="flex justify-between text-suave"><dt>Ya descontado con cupón</dt><dd>{pesosWeb(descuentoCuponPedido(p.items))}</dd></div>
            )}
            {p.entrega === 'domicilio' && (
              <div className="flex justify-between text-suave"><dt>Domicilio</dt><dd>{pesosWeb(p.costo_domicilio)}</dd></div>
            )}
            <div className="flex justify-between text-base font-bold text-tinta"><dt>Total</dt><dd>{pesosWeb(p.total)}</dd></div>
          </dl>
          {diferencia !== 0 && (
            <p className="mt-3 flex gap-2 rounded-xl bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] p-3 text-sm text-tinta">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-aviso" aria-hidden />
              El cliente vio {pesosWeb(p.total_cliente ?? 0)} en la página. Con los precios de hoy son {pesosWeb(diferencia > 0 ? diferencia : -diferencia)} {diferencia > 0 ? 'más' : 'menos'}. Avísale antes de cobrar.
            </p>
          )}
        </section>

        {p.estado === 'venta_anulada' && (
          <p className="flex gap-2 rounded-xl bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] p-3 text-sm text-tinta">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sale" aria-hidden />
            Se anuló la venta de este pedido. Cancélalo si ya no va, o vuelve a aceptarlo para registrar una venta nueva.
          </p>
        )}

        {p.motivo && (
          <p className="rounded-xl bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] p-3 text-sm text-tinta">Motivo: {p.motivo}</p>
        )}

        {p.venta_id && (
          <Link href={`/dashboard/ventas/${p.venta_id}`} className="block text-sm font-bold text-enlace hover:underline">Ver la venta</Link>
        )}

        <section>
          <h3 className="mb-2 text-sm font-bold text-tinta">Historial</h3>
          <ol className="space-y-1 text-xs text-suave">
            {[...p.historial].reverse().map((h, n) => (
              <li key={n}>{hora(h.en)}: {ETIQUETA_ESTADO[h.estado] ?? h.estado}{h.motivo ? ` (${h.motivo})` : ''}</li>
            ))}
          </ol>
        </section>
      </div>

      <div className="sticky bottom-0 space-y-2 border-t border-linea bg-fondo p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {puedeVender && (
          <Link href={`/dashboard/ventas/nueva?pedido=${p.id}`}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-yellow text-sm font-bold text-steel-900 hover:brightness-105">
            <ShoppingCart className="h-4 w-4" aria-hidden />Convertir en venta
          </Link>
        )}
        {esAdmin && p.tipo === 'cotizacion' && p.estado === 'recibido' && (
          <Link href={`/dashboard/ventas/cotizacion?pedido=${p.id}`}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-yellow text-sm font-bold text-steel-900 hover:brightness-105">
            <FileText className="h-4 w-4" aria-hidden />Hacer la cotización
          </Link>
        )}
        {principal && (
          <button type="button" disabled={ocupado} onClick={() => onCambiar(p, principal)}
            className={`flex h-12 w-full items-center justify-center rounded-xl text-sm font-bold disabled:opacity-50 ${
              puedeVender || (p.tipo === 'cotizacion' && p.estado === 'recibido')
                ? 'border border-linea text-tinta hover:border-linea-fuerte'
                : 'bg-brand-yellow text-steel-900 hover:brightness-105'}`}>
            {textoPaso(p, principal)}
          </button>
        )}
        <div className="flex flex-wrap gap-2">
          {avance.slice(1).map(e => (
            <button key={e} type="button" disabled={ocupado} onClick={() => onCambiar(p, e)}
              className="min-h-11 flex-1 rounded-xl border border-linea px-3 text-sm font-semibold text-tinta hover:border-linea-fuerte disabled:opacity-50">
              {textoPaso(p, e)}
            </button>
          ))}
          {pasos.includes('entregado') && (
            <button type="button" disabled={ocupado} onClick={() => onCambiar(p, 'entregado')}
              className="min-h-11 flex-1 rounded-xl border border-linea px-3 text-sm font-semibold text-suave hover:border-linea-fuerte disabled:opacity-50">
              {TEXTO_PASO.entregado}
            </button>
          )}
          {pasos.includes('cancelado') && (
            <button type="button" disabled={ocupado} onClick={onCancelar}
              className="min-h-11 flex-1 rounded-xl border border-linea px-3 text-sm font-semibold text-sale hover:border-linea-fuerte disabled:opacity-50">
              {TEXTO_PASO.cancelado}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
