// Actualizar la app: saber si hay una versión nueva publicada y traerla.
//
// La versión de la app abierta viene en el código (next.config.ts, env VERSION_APP); la publicada la dice /api/version.
// Actualizar pide al navegador el service worker nuevo (el de los avisos al celular) y recarga. No borra nada guardado
// en el celular: los borradores de conteo y las ventas abiertas siguen ahí.

/** Hay versión nueva si el servidor respondió una marca válida y distinta de la de esta app. */
export function hayVersionNueva(local: string, servidor: unknown): boolean {
  return typeof servidor === 'string' && /^[\w.-]{4,100}$/.test(servidor) && !!local && servidor !== local
}

/** La marca publicada, o null si no se pudo saber (sin señal, sesión vencida, respuesta rara). */
export async function consultarVersion(pedir: typeof fetch = fetch): Promise<string | null> {
  try {
    const r = await pedir('/api/version', { cache: 'no-store', headers: { Accept: 'application/json' } })
    if (!r.ok) return null
    const c = (await r.json().catch(() => null)) as { version?: unknown } | null
    return typeof c?.version === 'string' && c.version ? c.version : null
  } catch {
    return null
  }
}

export async function actualizarApp(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const registros = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registros.map((r) => r.update().catch(() => undefined)))
    }
  } catch {
    // Aunque falle, recargar trae la versión nueva
  }
  window.location.reload()
}
