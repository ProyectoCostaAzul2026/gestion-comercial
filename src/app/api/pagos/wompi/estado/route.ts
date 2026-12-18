import { NextResponse } from 'next/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { consultarTransaccion, estadoDesdeWompi, tokenValido, type AmbientePago } from '@/lib/pagos/wompi'

export const dynamic = 'force-dynamic'

/**
 * Estado del pago de un pedido (página de resultado de la tienda). Si el evento de Wompi todavía no llegó y viene el
 * identificador de la transacción, la consulta en la API de Wompi y la anota si es de este pedido.
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const codigo = p.get('codigo') ?? ''
  const transaccion = p.get('id')
  const servicio = clienteServicio()
  if (!servicio || !/^W-[2-9A-HJ-NP-Z]{5}$/.test(codigo)) return NextResponse.json({ ok: false }, { status: 400 })
  const pagos = await leerPagos(servicio)
  if (!(await tokenValido(pagos.secretos.pagos_enlaces ?? '', codigo, p.get('t')))) return NextResponse.json({ ok: false }, { status: 403 })

  const leer = () => servicio.from('pedidos_web').select('pago_estado, pago_referencia, pago_ambiente, total').eq('codigo', codigo).maybeSingle()
  let { data: pedido } = await leer()
  if (!pedido) return NextResponse.json({ ok: false }, { status: 404 })
  if (transaccion && /^[\w-]{5,80}$/.test(transaccion) && pedido.pago_estado !== 'aprobado' && pedido.pago_ambiente) {
    const tx = await consultarTransaccion(pedido.pago_ambiente as AmbientePago, transaccion).catch(() => null)
    if (tx && tx.reference === pedido.pago_referencia) {
      await servicio.rpc('registrar_evento_pago', {
        p_evento: { consulta: tx } as never, p_valido: true, p_ambiente: pedido.pago_ambiente, p_referencia: tx.reference,
        p_transaccion: tx.id, p_estado: estadoDesdeWompi(tx.status), p_monto_centavos: Number(tx.amount_in_cents), p_metodo: tx.payment_method_type ?? null,
      })
      ;({ data: pedido } = await leer())
    }
  }
  return NextResponse.json({ ok: true, estado: pedido?.pago_estado ?? 'sin_pago', total: Number(pedido?.total ?? 0) })
}
