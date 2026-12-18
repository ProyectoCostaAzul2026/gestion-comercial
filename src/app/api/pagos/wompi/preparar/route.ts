import { NextResponse } from 'next/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { firmaIntegridad, tokenValido, urlCheckout } from '@/lib/pagos/wompi'

export const dynamic = 'force-dynamic'

/**
 * La tienda pide los datos para pagar un pedido (desde su servidor, con el enlace firmado que recibió el cliente).
 * El monto sale de la base y la firma de integridad se calcula aquí: el navegador nunca ve el secreto.
 */
export async function POST(req: Request) {
  const { codigo, token } = (await req.json().catch(() => ({}))) as { codigo?: string; token?: string }
  if (!codigo || !/^W-[2-9A-HJ-NP-Z]{5}$/.test(codigo)) return NextResponse.json({ ok: false, mensaje: 'Enlace de pago no válido.' }, { status: 400 })
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ ok: false, mensaje: 'Pago en línea no disponible todavía.' }, { status: 503 })
  const pagos = await leerPagos(servicio)
  if (!(await tokenValido(pagos.secretos.pagos_enlaces ?? '', codigo, token))) {
    return NextResponse.json({ ok: false, mensaje: 'Enlace de pago no válido.' }, { status: 403 })
  }
  if (!pagos.disponible || !pagos.ambiente || !pagos.tienda) {
    return NextResponse.json({ ok: false, noDisponible: true, mensaje: 'El pago en línea no está disponible todavía. Puedes pagar al recibir o en la tienda.' })
  }
  const { data, error } = await servicio.rpc('preparar_pago_pedido', { p_codigo: codigo, p_ambiente: pagos.ambiente })
  const p = data as { ok: boolean; mensaje?: string; pagado?: boolean; referencia?: string; monto_centavos?: number; nombre?: string; telefono?: string; correo?: string | null; total?: number; subtotal?: number; costo_domicilio?: number | null; entrega?: string; items?: { nombre: string; cantidad: number; total: number }[] } | null
  if (error || !p) return NextResponse.json({ ok: false, mensaje: 'No se pudo preparar el pago. Intenta en unos minutos.' }, { status: 500 })
  if (!p.ok) return NextResponse.json({ ok: false, pagado: !!p.pagado, mensaje: p.mensaje })

  const firma = await firmaIntegridad(p.referencia!, p.monto_centavos!, pagos.secretos.wompi_integridad!)
  const regreso = `${pagos.tienda.replace(/\/$/, '')}/pagar/${encodeURIComponent(codigo)}/resultado?t=${token}`
  return NextResponse.json({
    ok: true,
    ambiente: pagos.ambiente,
    checkout: urlCheckout({
      llavePublica: pagos.config!.llave_publica!, referencia: p.referencia!, montoCentavos: p.monto_centavos!, firma,
      urlRegreso: regreso, cliente: { correo: p.correo, nombre: p.nombre, telefono: p.telefono },
    }),
    resumen: {
      codigo, nombre: p.nombre, entrega: p.entrega, subtotal: p.subtotal, domicilio: p.costo_domicilio ?? 0, total: p.total,
      items: (p.items ?? []).map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, total: i.total })),
    },
  })
}
