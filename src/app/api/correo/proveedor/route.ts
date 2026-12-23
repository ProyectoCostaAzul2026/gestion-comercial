import { NextResponse } from 'next/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { correoProveedor, correoValido } from '@/lib/correo/mensaje'
import { enviarCorreo, leerCorreo } from '@/lib/correo/servidor'
import { MAX_MENSAJE } from '@/lib/mensaje-proveedor'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reclamación o garantía al vendedor de un proveedor, desde el correo del sistema. Un administrador puede escribir el
 * correo; un empleado solo puede mandarlo al que está en la ficha del proveedor.
 */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ ok: false, mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false, mensaje: 'Inicia sesión' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo) return NextResponse.json({ ok: false, mensaje: 'Tu usuario está inactivo' }, { status: 403 })

  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const texto = typeof c?.texto === 'string' ? c.texto.trim() : ''
  const asunto = typeof c?.asunto === 'string' ? c.asunto.trim() : ''
  const para = typeof c?.correo === 'string' ? c.correo.trim() : ''
  if (typeof c?.proveedorId !== 'string' || !uuid.test(c.proveedorId) || !texto || texto.length > MAX_MENSAJE || !asunto) {
    return NextResponse.json({ ok: false, mensaje: 'Mensaje no válido' }, { status: 400 })
  }
  if (!correoValido(para)) return NextResponse.json({ ok: false, mensaje: 'Escribe un correo válido' }, { status: 400 })

  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ ok: false, sinCorreo: true, mensaje: 'Falta la clave de servicio de Supabase en el servidor' }, { status: 503 })
  const { data: proveedor } = await servicio.from('proveedores').select('email').eq('id', c.proveedorId).maybeSingle()
  if (!proveedor) return NextResponse.json({ ok: false, mensaje: 'El proveedor no existe' }, { status: 404 })
  if (perfil.rol !== 'administrador' && ((proveedor as { email: string | null }).email ?? '').trim().toLowerCase() !== para.toLowerCase()) {
    return NextResponse.json({ ok: false, mensaje: 'Solo un administrador puede enviarlo a un correo que no está en la ficha del proveedor' }, { status: 403 })
  }

  const { listo, falta } = await leerCorreo(servicio)
  if (!listo) return NextResponse.json({ ok: false, sinCorreo: true, mensaje: `Falta: ${falta.join('; ')}.` }, { status: 400 })
  const { data: negocio } = await servicio.from('configuracion_negocio').select('nombre').limit(1).maybeSingle()
  try {
    await enviarCorreo(listo, para, correoProveedor((negocio as { nombre?: string } | null)?.nombre ?? 'La ferretería', asunto, texto))
    return NextResponse.json({ ok: true, mensaje: `Enviado a ${para}` })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : 'El correo no salió' }, { status: 400 })
  }
}
