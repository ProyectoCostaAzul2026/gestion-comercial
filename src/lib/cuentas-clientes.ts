// Datos públicos de las cuentas de clientes de la tienda (proyecto de Supabase aparte). La base revisa lo mismo
// (cuentas_clientes_validas en sql/integraciones_configurables.sql): si cambias una regla, cambia la otra.

export interface CuentasClientes {
  url?: string
  clave_publicable?: string
  google?: boolean
  turnstile_sitio?: string
}

export function leerCuentasClientes(v: unknown): CuentasClientes {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    url: typeof o.url === 'string' ? o.url : undefined,
    clave_publicable: typeof o.clave_publicable === 'string' ? o.clave_publicable : undefined,
    google: o.google === true,
    turnstile_sitio: typeof o.turnstile_sitio === 'string' ? o.turnstile_sitio : undefined,
  }
}

/** Revisa y limpia antes de guardar. `urlSistema` es la del proyecto del sistema: las cuentas van en otro proyecto. */
export function revisarCuentasClientes(c: CuentasClientes, urlSistema: string): { ok: true; valor: CuentasClientes } | { ok: false; mensaje: string } {
  const url = (c.url ?? '').trim().replace(/\/$/, '')
  const clave = (c.clave_publicable ?? '').trim()
  const turnstile = (c.turnstile_sitio ?? '').trim()
  if (!url && !clave && !turnstile && !c.google) return { ok: true, valor: {} }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return { ok: false, mensaje: 'La dirección es la del proyecto de cuentas: https://xxxxxxxx.supabase.co' }
  if (url === urlSistema.replace(/\/$/, '')) return { ok: false, mensaje: 'Esa es la dirección del sistema. Las cuentas de clientes van en un proyecto aparte.' }
  if (clave.startsWith('sb_secret_')) return { ok: false, mensaje: 'Esa es una clave secreta. Aquí va la publicable (sb_publishable_).' }
  if (!/^sb_publishable_[A-Za-z0-9_-]{10,200}$/.test(clave)) return { ok: false, mensaje: 'La clave publicable empieza por sb_publishable_.' }
  if (turnstile && !/^[A-Za-z0-9_-]{10,100}$/.test(turnstile)) return { ok: false, mensaje: 'La clave de sitio de Turnstile no parece válida.' }
  return { ok: true, valor: { url, clave_publicable: clave, google: !!c.google, ...(turnstile ? { turnstile_sitio: turnstile } : {}) } }
}
