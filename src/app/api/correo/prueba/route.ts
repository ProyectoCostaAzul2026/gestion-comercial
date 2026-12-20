import { NextResponse } from 'next/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { correoPrueba, correoValido } from '@/lib/correo/mensaje'
import { enviarCorreo, leerCorreo } from '@/lib/correo/servidor'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** Correo de prueba (solo administrador): al correo que se escriba o al de quien lo pide */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ ok: false, mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false, mensaje: 'Inicia sesión' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo || perfil.rol !== 'administrador') return NextResponse.json({ ok: false, mensaje: 'Solo un administrador' }, { status: 403 })

  const cuerpo = (await req.json().catch(() => null)) as { correo?: unknown } | null
  const para = typeof cuerpo?.correo === 'string' && cuerpo.correo.trim() ? cuerpo.correo.trim() : (user.email ?? '')
  if (!correoValido(para)) return NextResponse.json({ ok: false, mensaje: 'Escribe un correo válido' }, { status: 400 })
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ ok: false, mensaje: 'Falta la clave de servicio de Supabase en el servidor' }, { status: 503 })
  const { listo, falta } = await leerCorreo(servicio)
  if (!listo) return NextResponse.json({ ok: false, mensaje: `Falta: ${falta.join('; ')}.` }, { status: 400 })
  const { data: negocio } = await servicio.from('configuracion_negocio').select('nombre').limit(1).maybeSingle()
  try {
    await enviarCorreo(listo, para, correoPrueba((negocio as { nombre?: string } | null)?.nombre ?? 'la ferretería'))
    return NextResponse.json({ ok: true, mensaje: `Correo de prueba enviado a ${para}` })
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : 'El correo no salió' }, { status: 400 })
  }
}
