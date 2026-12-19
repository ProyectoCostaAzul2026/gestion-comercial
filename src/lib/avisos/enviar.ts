import { createClient as crearClienteSupabase } from '@supabase/supabase-js'
import { combinarConexion } from '@/lib/asistente/whatsapp-api'
import { generateVAPIDKeys, sendNotification, setVapidDetails, WebPushError } from 'web-push'
import { SUPABASE_URL } from '@/lib/supabase/claves'
import { estadoWhatsApp, remitenteVapid, suscripcionVencida, type MensajeAviso } from './textos'

/**
 * Envío de avisos al celular (Web Push, gratis). Las claves VAPID viven en Supabase Vault: la primera vez que hacen
 * falta el sistema las genera y las guarda (guardar_claves_vapid); después las lee con claves_vapid. Nadie las copia a
 * mano. Si se ponen VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en el servidor, esas mandan (sirve para pruebas locales).
 */

export interface ClavesVapid { publica: string; privada: string }

export async function obtenerClavesVapid(servicio: ClienteServicio): Promise<ClavesVapid | null> {
  const publicaEnv = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privadaEnv = process.env.VAPID_PRIVATE_KEY
  if (publicaEnv && privadaEnv) return { publica: publicaEnv, privada: privadaEnv }

  const leer = async () => {
    const { data, error } = await servicio.rpc('claves_vapid')
    if (error) return null
    const fila = (Array.isArray(data) ? data[0] : data) as { publica: string | null; privada: string | null } | null
    return fila?.publica && fila.privada ? { publica: fila.publica, privada: fila.privada } : null
  }
  const guardadas = await leer()
  if (guardadas) return guardadas
  // Primera vez: se generan aquí y se guardan en la base. Si dos pedidos llegan a la vez, la base se queda con las primeras.
  const nuevas = generateVAPIDKeys()
  const { error } = await servicio.rpc('guardar_claves_vapid', { p_publica: nuevas.publicKey, p_privada: nuevas.privateKey })
  if (error) return null
  return leer()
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
export async function enviarAvisos(
  supabase: ClienteServicio, suscripciones: Suscripcion[], mensaje: MensajeAviso, origen: string,
): Promise<ResultadoEnvio> {
  const vapid = await obtenerClavesVapid(supabase)
  // Avisos por WhatsApp: el interruptor y las credenciales salen de Configuración del asistente (Vercel de respaldo)
  const [fila, sec] = await Promise.all([
    supabase.from('whatsapp_conexion').select('conectado, avisos_activo, telefono_id').maybeSingle(),
    supabase.rpc('secretos_whatsapp'),
  ])
  const conexion = combinarConexion(fila.error ? null : fila.data, (!sec.error && sec.data && typeof sec.data === 'object' ? sec.data : {}) as Record<string, string>, process.env)
  const resultado: ResultadoEnvio = { enviados: 0, vencidos: 0, fallidos: 0, whatsapp: estadoWhatsApp({
    WHATSAPP_TOKEN: conexion.avisos ? 'guardado' : undefined,
    WHATSAPP_TELEFONO_ID: conexion.avisos ? 'guardado' : undefined,
    WHATSAPP_AVISOS_ACTIVO: conexion.avisos ? 'si' : undefined,
  }) }
  if (!vapid) return resultado
  setVapidDetails(remitenteVapid(process.env.VAPID_CORREO, origen), vapid.publica, vapid.privada)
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
