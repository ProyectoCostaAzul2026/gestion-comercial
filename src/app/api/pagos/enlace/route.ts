import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { tokenEnlace, urlEnlacePago } from '@/lib/pagos/wompi'

export const dynamic = 'force-dynamic'

/** Enlace de pago firmado de un pedido web aceptado (para mandarlo al cliente por WhatsApp) */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ mensaje: 'Inicia sesión' }, { status: 401 })
  const { pedidoId } = (await req.json().catch(() => ({}))) as { pedidoId?: string }
  if (!pedidoId || !/^[0-9a-f-]{36}$/i.test(pedidoId)) return NextResponse.json({ mensaje: 'Pedido no válido' }, { status: 400 })
  // Con la sesión de quien pide: la base decide si puede ver el pedido
  const { data: pedido } = await supabase.from('pedidos_web').select('codigo, tipo, estado').eq('id', pedidoId).maybeSingle()
  if (!pedido) return NextResponse.json({ mensaje: 'No encontré el pedido' }, { status: 404 })
  if (pedido.tipo !== 'pedido' || !['aceptado', 'alistamiento', 'listo'].includes(pedido.estado)) {
    return NextResponse.json({ mensaje: 'Primero acepta el pedido' }, { status: 400 })
  }
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ mensaje: 'Falta la clave de servicio en el servidor' }, { status: 503 })
  const pagos = await leerPagos(servicio)
  if (!pagos.disponible || !pagos.tienda) {
    return NextResponse.json({ mensaje: `Pago en línea no disponible todavía. Falta: ${[...pagos.falta, ...(pagos.tienda ? [] : ['la dirección de la tienda web'])].join('; ')}.` }, { status: 503 })
  }
  const token = await tokenEnlace(pagos.secretos.pagos_enlaces!, pedido.codigo)
  return NextResponse.json({ url: urlEnlacePago(pagos.tienda, pedido.codigo, token) })
}
