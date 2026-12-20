// API oficial de WhatsApp (Cloud API de Meta), sin intermediarios: verificar la firma del webhook, leer los mensajes
// que llegan y armar las respuestas (texto, botones y listas) dentro de los límites de WhatsApp.
//
// DETENIDO hasta que Luis cree la app en Meta for Developers y conecte el número nuevo del negocio (o el número de
// prueba gratis, que escribe hasta a 5 celulares): sin WHATSAPP_ASISTENTE_ACTIVO=si, el token, el identificador del
// número, la clave secreta de la app y el token de verificación, el webhook no procesa nada.

import type { Entrada, Salida } from './motor.ts'

export const VERSION_GRAPH = 'v21.0'

export interface ConfigWhatsApp {
  token: string
  telefonoId: string
  secretoApp: string
  tokenVerificacion: string
}

export function configWhatsApp(env: Record<string, string | undefined>): { config: ConfigWhatsApp | null; falta: string[] } {
  const falta: string[] = []
  if (!env.WHATSAPP_TOKEN) falta.push('WHATSAPP_TOKEN (token de acceso de la app de Meta)')
  if (!env.WHATSAPP_TELEFONO_ID) falta.push('WHATSAPP_TELEFONO_ID (identificador del número)')
  if (!env.WHATSAPP_SECRETO_APP) falta.push('WHATSAPP_SECRETO_APP (clave secreta de la app, para verificar la firma)')
  if (!env.WHATSAPP_TOKEN_VERIFICACION) falta.push('WHATSAPP_TOKEN_VERIFICACION (el que se escribe al conectar el webhook)')
  if (env.WHATSAPP_ASISTENTE_ACTIVO !== 'si') falta.push('WHATSAPP_ASISTENTE_ACTIVO=si')
  if (falta.length) return { config: null, falta }
  return {
    config: { token: env.WHATSAPP_TOKEN!, telefonoId: env.WHATSAPP_TELEFONO_ID!, secretoApp: env.WHATSAPP_SECRETO_APP!, tokenVerificacion: env.WHATSAPP_TOKEN_VERIFICACION! },
    falta,
  }
}

function aHex(b: ArrayBuffer): string {
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
}

/** Compara la firma X-Hub-Signature-256 (sha256=HMAC del cuerpo con la clave secreta de la app) sin filtrar tiempos */
export async function firmaValida(cuerpo: string, firma: string | null, secreto: string): Promise<boolean> {
  if (!firma?.startsWith('sha256=') || !secreto) return false
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const esperada = aHex(await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(cuerpo)))
  const recibida = firma.slice(7).toLowerCase()
  if (recibida.length !== esperada.length) return false
  let dif = 0
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i)
  return dif === 0
}

export interface MensajeEntrante {
  id: string
  /** Número con indicativo, solo dígitos (573001234567) */
  telefono: string
  nombre: string | null
  entrada: Entrada | null
  /** Hora de WhatsApp, en segundos */
  hora: number
}

type Valor = {
  contacts?: { wa_id?: string; profile?: { name?: string } }[]
  messages?: {
    id: string; from: string; timestamp?: string; type: string
    text?: { body?: string }
    interactive?: { type: string; button_reply?: { id: string }; list_reply?: { id: string } }
    button?: { payload?: string; text?: string }
    location?: { latitude: number; longitude: number }
  }[]
}

/** Mensajes del cuerpo del webhook (los avisos de entrega y lectura no traen `messages` y se ignoran) */
export function leerMensajes(cuerpo: unknown): MensajeEntrante[] {
  const r: MensajeEntrante[] = []
  const entradas = (cuerpo as { entry?: { changes?: { value?: Valor }[] }[] })?.entry ?? []
  for (const e of entradas) {
    for (const c of e.changes ?? []) {
      const v = c.value ?? {}
      for (const m of v.messages ?? []) {
        const contacto = v.contacts?.find((x) => x.wa_id === m.from) ?? v.contacts?.[0]
        let entrada: Entrada | null = null
        if (m.type === 'text' && m.text?.body) entrada = { tipo: 'texto', texto: m.text.body.slice(0, 500) }
        else if (m.type === 'interactive') {
          const id = m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id
          if (id) entrada = { tipo: 'boton', id: id.slice(0, 60) }
        } else if (m.type === 'button' && (m.button?.payload || m.button?.text)) {
          entrada = { tipo: 'texto', texto: (m.button.payload || m.button.text || '').slice(0, 200) }
        } else if (m.type === 'location' && m.location) {
          entrada = { tipo: 'ubicacion', lat: Number(m.location.latitude), lng: Number(m.location.longitude) }
        }
        r.push({ id: m.id, telefono: m.from.replace(/\D/g, ''), nombre: contacto?.profile?.name ?? null, entrada, hora: Number(m.timestamp ?? 0) })
      }
    }
  }
  return r
}

const corto = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n - 1)}…`)

/** Cuerpo de POST /{telefonoId}/messages para una salida del asistente, recortado a los límites de WhatsApp */
export function cuerpoEnvio(telefono: string, s: Salida) {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to: telefono }
  // Con vistaPrevia, WhatsApp muestra la tarjeta del primer enlace (foto, nombre y precio de la página del producto)
  if (s.tipo === 'texto') return { ...base, type: 'text', text: { body: corto(s.texto, 4096), preview_url: s.vistaPrevia === true } }
  if (s.tipo === 'botones') {
    return {
      ...base, type: 'interactive',
      interactive: {
        type: 'button', body: { text: corto(s.texto, 1024) },
        action: { buttons: s.botones.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id.slice(0, 256), title: corto(b.titulo, 20) } })) },
      },
    }
  }
  return {
    ...base, type: 'interactive',
    interactive: {
      type: 'list', body: { text: corto(s.texto, 1024) },
      action: {
        button: corto(s.boton, 20),
        sections: [{ title: 'Opciones', rows: s.filas.slice(0, 10).map((f) => ({ id: f.id.slice(0, 200), title: corto(f.titulo, 24), description: f.descripcion ? corto(f.descripcion, 72) : undefined })) }],
      },
    },
  }
}

export async function enviarWhatsApp(config: ConfigWhatsApp, telefono: string, s: Salida, enviar: typeof fetch = fetch): Promise<boolean> {
  return (await enviarWhatsAppConId(config, telefono, s, enviar)).ok
}

/** Igual que enviarWhatsApp, pero devuelve el id del mensaje que da Meta (wamid) para anotarlo */
export async function enviarWhatsAppConId(config: ConfigWhatsApp, telefono: string, s: Salida, enviar: typeof fetch = fetch): Promise<{ ok: boolean; id: string | null }> {
  const r = await enviar(`https://graph.facebook.com/${VERSION_GRAPH}/${config.telefonoId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpoEnvio(telefono, s)),
  })
  if (!r.ok) return { ok: false, id: null }
  const cuerpo = (await r.json().catch(() => null)) as { messages?: { id?: unknown }[] } | null
  const id = cuerpo?.messages?.[0]?.id
  return { ok: true, id: typeof id === 'string' ? id.slice(0, 200) : null }
}

/** Número colombiano de 10 dígitos (como lo guarda la tienda) desde el de WhatsApp con indicativo */
export function telefonoLocal(telefono: string): string {
  const d = telefono.replace(/\D/g, '')
  return d.length === 12 && d.startsWith('57') ? d.slice(2) : d.slice(-10)
}

/** Lo que guarda el sistema (tabla whatsapp_conexion y secretos de Vault). Las variables de Vercel quedan de respaldo. */
export interface ConexionGuardada {
  conectado?: boolean | null
  avisos_activo?: boolean | null
  telefono_id?: string | null
}

/**
 * Une lo guardado en el sistema con las variables de Vercel (respaldo). Lo del sistema manda: así el token de prueba de
 * Meta, que vence cada 24 horas, se cambia en Configuración sin volver a desplegar. Lo que falta se dice en palabras,
 * nunca con valores.
 */
export function combinarConexion(
  guardada: ConexionGuardada | null,
  secretos: Record<string, string | undefined>,
  env: Record<string, string | undefined>,
): { config: ConfigWhatsApp | null; falta: string[]; avisos: boolean } {
  const token = secretos.whatsapp_token || env.WHATSAPP_TOKEN
  const telefonoId = guardada?.telefono_id || env.WHATSAPP_TELEFONO_ID
  const secretoApp = secretos.whatsapp_secreto_app || env.WHATSAPP_SECRETO_APP
  const tokenVerificacion = secretos.whatsapp_token_verificacion || env.WHATSAPP_TOKEN_VERIFICACION
  const conectado = !!guardada?.conectado || env.WHATSAPP_ASISTENTE_ACTIVO === 'si'
  const falta: string[] = []
  if (!token) falta.push('el token de acceso de Meta')
  if (!telefonoId) falta.push('el identificador del número')
  if (!secretoApp) falta.push('la clave secreta de la app de Meta')
  if (!tokenVerificacion) falta.push('el token de verificación del webhook')
  if (!conectado) falta.push('encender la conexión')
  const avisos = (!!guardada?.avisos_activo || env.WHATSAPP_AVISOS_ACTIVO === 'si') && !!token && !!telefonoId
  if (falta.length) return { config: null, falta, avisos }
  return { config: { token: token!, telefonoId: telefonoId!, secretoApp: secretoApp!, tokenVerificacion: tokenVerificacion! }, falta, avisos }
}
