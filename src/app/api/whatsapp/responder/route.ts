import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { enviarWhatsAppConId } from '@/lib/asistente/whatsapp-api'
import { leerConexionWhatsApp } from '@/lib/asistente/conexion-servidor'

export const dynamic = 'force-dynamic'

/**
 * Respuesta de una persona del equipo a un cliente de WhatsApp. La base decide si se puede (la tomó esa persona, el
 * cliente autorizó sus datos, no pidió la baja y no pasaron 24 horas desde su último mensaje) y deja el mensaje
 * pendiente; aquí solo se envía y se anota si salió. Sin las credenciales de Meta no hace nada.
 */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ mensaje: 'Inicia sesión' }, { status: 401 })

  const { telefono, texto } = (await req.json().catch(() => ({}))) as { telefono?: unknown; texto?: unknown }
  if (typeof telefono !== 'string' || !/^[0-9]{8,15}$/.test(telefono)) return NextResponse.json({ mensaje: 'Número no válido' }, { status: 400 })
  if (typeof texto !== 'string' || !texto.trim() || texto.length > 2000) return NextResponse.json({ mensaje: 'Escribe un mensaje de hasta 2000 letras' }, { status: 400 })

  const { config, falta } = await leerConexionWhatsApp()
  // Solo los nombres de lo que falta; nunca los valores
  if (!config) return NextResponse.json({ mensaje: `WhatsApp no está conectado todavía. Falta: ${falta.join('; ')} (Configuración del asistente).` }, { status: 503 })

  const { data: id, error } = await supabase.rpc('preparar_respuesta_asesor', { p_telefono: telefono, p_texto: texto })
  if (error || typeof id !== 'number') return NextResponse.json({ mensaje: error?.message ?? 'No se pudo preparar el mensaje' }, { status: 400 })

  const envio = await enviarWhatsAppConId(config, telefono, { tipo: 'texto', texto: texto.trim() }).catch(() => ({ ok: false, id: null }))
  await supabase.rpc('marcar_envio_asesor', { p_id: id, p_ok: envio.ok, p_whatsapp_id: envio.id ?? undefined })
  if (!envio.ok) return NextResponse.json({ mensaje: 'WhatsApp no recibió el mensaje. Intenta otra vez en un momento.' }, { status: 502 })
  return NextResponse.json({ ok: true, id })
}
