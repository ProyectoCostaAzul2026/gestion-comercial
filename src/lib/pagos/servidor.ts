// Pago en línea en el servidor del sistema: configuración, secretos (solo con la clave de servicio) y disponibilidad.

import type { SupabaseClient } from '@supabase/supabase-js'
import { pagosDisponibles, type ConfigPagos } from './wompi.ts'

export type SecretosPagos = { wompi_integridad?: string; wompi_eventos?: string; pagos_enlaces?: string }

export async function leerPagos(servicio: SupabaseClient) {
  const [{ data: config, error }, { data: secretos }, { data: negocio }] = await Promise.all([
    servicio.from('pagos_config').select('activo, llave_publica').maybeSingle(),
    servicio.rpc('secretos_pagos'),
    servicio.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
  ])
  const s = (secretos ?? {}) as SecretosPagos
  const c = error ? null : (config as ConfigPagos | null)
  return { config: c, secretos: s, tienda: (negocio as { web_url?: string | null } | null)?.web_url ?? null, ...pagosDisponibles(c, s) }
}
