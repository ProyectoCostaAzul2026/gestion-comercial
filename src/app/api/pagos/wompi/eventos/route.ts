import { NextResponse } from 'next/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { estadoDesdeWompi, eventoValido, type EventoWompi } from '@/lib/pagos/wompi'

export const dynamic = 'force-dynamic'

/**
 * Eventos de Wompi (URL de eventos del panel de Wompi). Solo un evento con el checksum correcto cambia el pago; todos
 * quedan anotados. Responde 200 siempre que lo pudo leer, para que Wompi no lo reintente sin fin.
 */
export async function POST(req: Request) {
  const evento = (await req.json().catch(() => null)) as EventoWompi | null
  if (!evento?.event) return NextResponse.json({ estado: 'ignorado' }, { status: 400 })
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ estado: 'sin_clave_servicio' }, { status: 503 })
  const tx = evento.data?.transaction
  if (evento.event !== 'transaction.updated' || !tx) return NextResponse.json({ estado: 'ignorado' })
  const pagos = await leerPagos(servicio)
  const valido = await eventoValido(evento, pagos.secretos.wompi_eventos ?? '')
  const { data } = await servicio.rpc('registrar_evento_pago', {
    p_evento: evento as never,
    p_valido: valido,
    p_ambiente: evento.environment === 'prod' ? 'produccion' : 'pruebas',
    p_referencia: tx.reference,
    p_transaccion: tx.id,
    p_estado: estadoDesdeWompi(tx.status),
    p_monto_centavos: Number(tx.amount_in_cents),
    p_metodo: tx.payment_method_type ?? null,
  })
  return NextResponse.json({ estado: data ?? 'anotado' })
}
