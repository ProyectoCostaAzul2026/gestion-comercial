// Suscripción a los avisos en el navegador (Web Push). Sin clave pública VAPID, los avisos quedan "no disponibles".

/** Clave pública de Web Push que entrega el servidor (la guarda la base); null si los avisos no están listos */
export async function pedirClavePublica(): Promise<string | null> {
  try {
    const r = await fetch('/api/avisos/clave-publica', { cache: 'no-store' })
    if (!r.ok) return null
    const { clave } = (await r.json()) as { clave?: unknown }
    return typeof clave === 'string' && /^[A-Za-z0-9_-]{80,100}$/.test(clave) ? clave : null
  } catch {
    return null
  }
}
export const RUTA_SW_AVISOS = '/sw-avisos.js'

export type EstadoAvisos = 'cargando' | 'sin_soporte' | 'no_disponible' | 'bloqueado' | 'activo' | 'inactivo'

export function navegadorSoportaAvisos(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** La clave pública VAPID viene en base64 de URL; el navegador la pide como bytes */
export function claveABytes(base64: string): Uint8Array<ArrayBuffer> {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4)
  const texto = atob((base64 + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(texto.length))
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i)
  return bytes
}

/** Nombre corto del aparato, para reconocer cada suscripción en la lista */
export function nombreDispositivo(agente: string): string {
  const sistema = /iPhone|iPad/.test(agente) ? 'iPhone' : /Android/.test(agente) ? 'Android'
    : /Windows/.test(agente) ? 'Windows' : /Mac OS X/.test(agente) ? 'Mac' : /Linux/.test(agente) ? 'Linux' : 'Otro'
  const navegador = /Edg\//.test(agente) ? 'Edge' : /SamsungBrowser/.test(agente) ? 'Samsung Internet'
    : /CriOS|Chrome\//.test(agente) ? 'Chrome' : /FxiOS|Firefox\//.test(agente) ? 'Firefox' : /Safari\//.test(agente) ? 'Safari' : 'navegador'
  return `${sistema}, ${navegador}`
}
