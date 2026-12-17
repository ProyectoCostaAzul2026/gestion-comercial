import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio, enviarAvisos, obtenerClavesVapid, type Suscripcion } from '@/lib/avisos/enviar'

export const dynamic = 'force-dynamic'

/** Manda un aviso de prueba a los celulares de quien lo pide (solo administradores) */
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ estado: 'no_autorizado' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).maybeSingle()
  if (perfil?.rol !== 'administrador' || !perfil.activo) return NextResponse.json({ estado: 'no_autorizado' }, { status: 403 })

  const servicio = clienteServicio()
  if (!servicio || !(await obtenerClavesVapid(servicio))) return NextResponse.json({ estado: 'no_configurado' }, { status: 503 })

  // Con la sesión de quien pide: la base solo le deja ver sus propias suscripciones
  const { data: suscripciones } = await supabase.from('suscripciones_push').select('id, endpoint, p256dh, auth')
  const resultado = await enviarAvisos(servicio, (suscripciones ?? []) as Suscripcion[], {
    titulo: 'Aviso de prueba',
    cuerpo: 'Así te llegará cada pedido nuevo de la página web.',
    url: '/dashboard/pedidos-web',
    etiqueta: 'aviso-prueba',
  }, new URL(req.url).origin)
  return NextResponse.json({ estado: 'ok', ...resultado })
}
