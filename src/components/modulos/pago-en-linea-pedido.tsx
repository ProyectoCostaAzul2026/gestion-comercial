'use client'

// Pago en línea de un pedido web: estado del pago y "Enviar enlace de pago" por WhatsApp cuando la tienda ya aceptó.

import { useState } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { ETIQUETA_PAGO } from '@/lib/pagos/wompi'
import type { PedidoWeb } from '@/lib/pedidos-web'

const COLOR: Record<string, string> = {
  aprobado: 'text-entra', pendiente: 'text-aviso', rechazado: 'text-sale', anulado: 'text-sale', error: 'text-sale',
}

export function PagoEnLineaPedido({ pedido: p, disponible }: { pedido: PedidoWeb; disponible: boolean }) {
  const [ocupado, setOcupado] = useState(false)
  const estado = p.pago_estado ?? 'sin_pago'
  const puedeCobrar = disponible && p.tipo === 'pedido' && ['aceptado', 'alistamiento', 'listo'].includes(p.estado) && estado !== 'aprobado'
  if (estado === 'sin_pago' && !puedeCobrar) return null

  async function enviarEnlace() {
    setOcupado(true)
    try {
      const r = await fetch('/api/pagos/enlace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedidoId: p.id }) })
      const res = (await r.json().catch(() => ({}))) as { url?: string; mensaje?: string }
      if (!r.ok || !res.url) return toast.error('No se pudo crear el enlace', { description: res.mensaje ?? `Error ${r.status}` })
      const texto = `Hola ${p.nombre}, tu pedido ${p.codigo} por $${Number(p.total).toLocaleString('es-CO')} está confirmado. Puedes pagarlo en línea aquí: ${res.url}`
      const wa = enlaceWhatsApp(p.telefono, texto)
      if (wa) window.open(wa, '_blank', 'noopener,noreferrer')
      else {
        try {
          await navigator.clipboard.writeText(res.url)
          toast.success('Enlace copiado')
        } catch {
          toast.error('No se pudo copiar el enlace. Revisa los permisos del portapapeles.')
        }
      }
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-superficie p-4">
      <p className={`text-sm font-semibold ${COLOR[estado] ?? 'text-suave'}`}>
        <CreditCard className="mr-1.5 inline size-4" aria-hidden />{ETIQUETA_PAGO[estado]}
        {estado === 'aprobado' && p.pago_monto ? ` · $${Number(p.pago_monto).toLocaleString('es-CO')}` : ''}
      </p>
      {puedeCobrar && (
        <button type="button" disabled={ocupado} onClick={enviarEnlace}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accion px-3 text-sm font-semibold text-sobre-accion sm:w-auto disabled:opacity-50">
          {ocupado && <Loader2 className="size-4 animate-spin" aria-hidden />}Enviar enlace de pago
        </button>
      )}
    </section>
  )
}
