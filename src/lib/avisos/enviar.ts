import { createClient as crearClienteSupabase } from '@supabase/supabase-js'
import { sendNotification, setVapidDetails, WebPushError } from 'web-push'
import { SUPABASE_URL } from '@/lib/supabase/claves'
import { estadoWhatsApp, suscripcionVencida, type MensajeAviso } from './textos'

/**
 * Envío de avisos al celular (Web Push, gratis). Las claves VAPID van en las variables del servidor:
 * VAPID_PUBLIC_KEY (o NEXT_PUBLIC_VAPID_PUBLIC_KEY), VAPID_PRIVATE_KEY y VAPID_CORREO. Sin ellas no se envía nada.
 */

export function clavesVapid(): { publica: string; privada: string; correo: string } | null {
  const publica = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privada = process.env.VAPID_PRIVATE_KEY
  const correo = process.env.VAPID_CORREO
  if (!publica || !privada || !correo) return null
  return { publica, privada, correo: correo.startsWith('mailto:') ? correo : `mailto:${correo}` }
}

/** Cliente con la clave de servicio (solo servidor): lee las suscripciones de otras personas para avisarles */
export function clienteServicio() {
  const clave = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!clave) return null
  return crearClienteSupabase(SUPABASE_URL, clave, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface Suscripcion { id: string; endpoint: string; p256dh: string; auth: string }

export interface ResultadoEnvio { enviados: number; vencidos: number; fallidos: number; whatsapp: ReturnType<typeof estadoWhatsApp> }

type ClienteServicio = NonNullable<ReturnType<typeof clienteServicio>>

/** Manda el aviso a cada suscripción; borra las que el servicio da por vencidas */
export async function enviarAvisos(supabase: ClienteServicio, suscripciones: Suscripcion[], mensaje: MensajeAviso): Promise<ResultadoEnvio> {
  const vapid = clavesVapid()
  const resultado: ResultadoEnvio = { enviados: 0, vencidos: 0, fallidos: 0, whatsapp: estadoWhatsApp({
    WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN,
    WHATSAPP_TELEFONO_ID: process.env.WHATSAPP_TELEFONO_ID,
    WHATSAPP_AVISOS_ACTIVO: process.env.WHATSAPP_AVISOS_ACTIVO,
  }) }
  if (!vapid) return resultado
  setVapidDetails(vapid.correo, vapid.publica, vapid.privada)
  const cuerpo = JSON.stringify(mensaje)
  const vencidas: string[] = []
  const usadas: string[] = []
  await Promise.all(suscripciones.map(async s => {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, cuerpo, { TTL: 60 * 60 * 12, urgency: 'high' })
      resultado.enviados++
      usadas.push(s.id)
    } catch (e) {
      if (e instanceof WebPushError && suscripcionVencida(e.statusCode)) { resultado.vencidos++; vencidas.push(s.id) }
      else resultado.fallidos++
    }
  }))
  if (vencidas.length > 0) await supabase.from('suscripciones_push').delete().in('id', vencidas)
  if (usadas.length > 0) await supabase.from('suscripciones_push').update({ ultimo_aviso: new Date().toISOString() }).in('id', usadas)
  // WhatsApp queda armado y detenido: estadoWhatsApp no deja pasar de aquí sin la API de pago (ver textos.ts)
  return resultado
}
