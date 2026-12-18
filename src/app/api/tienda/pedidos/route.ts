import { NextResponse } from 'next/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { tokenEnlace, urlEnlacePago } from '@/lib/pagos/wompi'
import { claveValida, codigoValido } from '@/lib/pagos/clave-pedido'

export const dynamic = 'force-dynamic'

/**
 * Lo pide el servidor de la tienda con la clave secreta que el cliente tiene de cada pedido (nunca con datos
 * personales): 'estado' devuelve cómo van sus pedidos (Mis pedidos) y 'pagar' el enlace de pago firmado cuando el pedido
 * se puede pagar ya (al enviarlo, si todo está claro, o después de aceptado). La base compara la huella de la clave.
 */
export async function POST(req: Request) {
  const cuerpo = await req.text()
  if (cuerpo.length > 12000) return NextResponse.json({ mensaje: 'Petición muy grande' }, { status: 413 })
  let d: { accion?: unknown; pedidos?: unknown; codigo?: unknown; clave?: unknown }
  try { d = JSON.parse(cuerpo) } catch { return NextResponse.json({ mensaje: 'Petición no válida' }, { status: 400 }) }
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ mensaje: 'No disponible todavía' }, { status: 503 })
  const sinCache = { headers: { 'Cache-Control': 'no-store' } }

  if (d.accion === 'estado') {
    const lista = Array.isArray(d.pedidos) ? d.pedidos.slice(0, 50) : []
    const pedidos = lista
      .map((p) => p as { codigo?: unknown; clave?: unknown })
      .filter((p) => codigoValido(p.codigo) && claveValida(p.clave))
      .map((p) => ({ codigo: p.codigo as string, clave: p.clave as string }))
    if (!pedidos.length) return NextResponse.json({ pedidos: [] }, sinCache)
    const { data, error } = await servicio.rpc('estado_pedidos_cliente', { p_pedidos: pedidos })
    if (error) return NextResponse.json({ mensaje: 'No se pudo consultar' }, { status: 503 })
    return NextResponse.json({ pedidos: data ?? [] }, sinCache)
  }

  if (d.accion === 'pagar') {
    if (!codigoValido(d.codigo) || !claveValida(d.clave)) return NextResponse.json({ mensaje: 'No encontramos ese pedido.' }, { status: 404 })
    const { data, error } = await servicio.rpc('verificar_pago_cliente', { p_codigo: d.codigo, p_clave: d.clave })
    const v = data as { ok?: boolean; mensaje?: string | null } | null
    if (error || !v) return NextResponse.json({ mensaje: 'No se pudo revisar el pedido' }, { status: 503 })
    if (!v.ok) return NextResponse.json({ ok: false, mensaje: v.mensaje }, sinCache)
    const pagos = await leerPagos(servicio)
    if (!pagos.disponible || !pagos.tienda || !pagos.secretos.pagos_enlaces) {
      return NextResponse.json({ ok: false, mensaje: 'El pago en línea no está disponible todavía. Te escribimos por WhatsApp para coordinar el pago.' }, sinCache)
    }
    const token = await tokenEnlace(pagos.secretos.pagos_enlaces, d.codigo as string)
    return NextResponse.json({ ok: true, url: urlEnlacePago(pagos.tienda, d.codigo as string, token) }, sinCache)
  }

  return NextResponse.json({ mensaje: 'Acción no válida' }, { status: 400 })
}
