import { clienteServicio } from '@/lib/avisos/enviar'
import { combinarConexion } from './whatsapp-api'

/**
 * Conexión con WhatsApp desde el servidor: lo que guardó el administrador en Configuración (tabla whatsapp_conexion y
 * secretos de Vault, leídos con la clave de servicio) y, de respaldo, las variables de Vercel. Sin la migración
 * integraciones_configurables o sin la clave de servicio, quedan solo las variables.
 */
export async function leerConexionWhatsApp() {
  const servicio = clienteServicio()
  let guardada = null
  let secretos: Record<string, string> = {}
  if (servicio) {
    const [fila, sec] = await Promise.all([
      servicio.from('whatsapp_conexion').select('conectado, avisos_activo, telefono_id').maybeSingle(),
      servicio.rpc('secretos_whatsapp'),
    ])
    if (!fila.error) guardada = fila.data
    if (!sec.error && sec.data && typeof sec.data === 'object') secretos = sec.data as Record<string, string>
  }
  return combinarConexion(guardada, secretos, process.env)
}

/** Llave de la API de Anthropic para el asistente con IA (Vault, solo con la clave de servicio); null si no está */
export async function leerLlaveIA(): Promise<string | null> {
  const servicio = clienteServicio()
  if (!servicio) return null
  const { data, error } = await servicio.rpc('secretos_whatsapp')
  if (error || !data || typeof data !== 'object') return null
  const llave = (data as Record<string, string>).anthropic_api_key
  return typeof llave === 'string' && llave.startsWith('sk-ant-') ? llave : null
}
