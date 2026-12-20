import { NextResponse } from 'next/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { correoValido } from '@/lib/correo/mensaje'
import { enviarFacturaPorCorreo } from '@/lib/correo/servidor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Envía (o reenvía) por correo una factura o nota aceptada, al correo del cliente o al que se escriba */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ ok: false, mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false, mensaje: 'Inicia sesión' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo) return NextResponse.json({ ok: false, mensaje: 'Tu usuario está inactivo' }, { status: 403 })

  const cuerpo = (await req.json().catch(() => null)) as { facturaId?: unknown; correo?: unknown } | null
  const facturaId = typeof cuerpo?.facturaId === 'string' && uuid.test(cuerpo.facturaId) ? cuerpo.facturaId : null
  const correo = typeof cuerpo?.correo === 'string' && cuerpo.correo.trim() ? cuerpo.correo.trim() : null
  if (!facturaId) return NextResponse.json({ ok: false, mensaje: 'Pedido no válido' }, { status: 400 })
  if (correo && !correoValido(correo)) return NextResponse.json({ ok: false, mensaje: 'Ese correo no es válido' }, { status: 400 })

  // La factura debe poder verla quien pide (sus políticas); el envío usa la clave de servicio
  const { data: visible } = await supabase.from('facturas_electronicas').select('id').eq('id', facturaId).maybeSingle()
  if (!visible) return NextResponse.json({ ok: false, mensaje: 'La factura no existe' }, { status: 404 })
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ ok: false, mensaje: 'Falta la clave de servicio de Supabase en el servidor' }, { status: 503 })
  const r = await enviarFacturaPorCorreo(servicio, facturaId, correo)
  return NextResponse.json(r, { status: r.ok ? 200 : 400 })
}
