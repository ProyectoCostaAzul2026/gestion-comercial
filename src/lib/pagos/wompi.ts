// Pago en línea con Wompi (Bancolombia), Web Checkout: el cliente paga en la página de Wompi y vuelve a la tienda.
// Lo que importa del dinero pasa en el servidor del sistema: el monto sale de la base (nunca del navegador), la firma de
// integridad se calcula con el secreto guardado en Vault y el pago se da por hecho solo con el evento firmado de Wompi
// (o consultando la transacción en la API de Wompi).
//
// DETENIDO para cobrar: con las llaves de pruebas (pub_test_, test_integrity_, test_events_) Wompi no mueve dinero real.
// Las de producción solo las pone Luis cuando decida cobrar (comisión 2,65 % + $700 + IVA por pago aprobado).

export type AmbientePago = 'pruebas' | 'produccion'
export type EstadoPago = 'sin_pago' | 'pendiente' | 'aprobado' | 'rechazado' | 'anulado' | 'error'

export const CHECKOUT_WOMPI = 'https://checkout.wompi.co/p/'
export const API_WOMPI: Record<AmbientePago, string> = {
  pruebas: 'https://sandbox.wompi.co/v1',
  produccion: 'https://production.wompi.co/v1',
}

async function sha256Hex(texto: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Firma de integridad del Web Checkout: SHA-256 de referencia + monto en centavos + moneda (+ vencimiento) + secreto */
export function firmaIntegridad(referencia: string, montoCentavos: number, secreto: string, moneda = 'COP', vencimiento?: string): Promise<string> {
  return sha256Hex(`${referencia}${montoCentavos}${moneda}${vencimiento ?? ''}${secreto}`)
}

/** Ambiente según la llave pública: pub_test_ es el sandbox */
export function ambienteDeLlave(llavePublica: string): AmbientePago | null {
  if (/^pub_test_\w+$/.test(llavePublica)) return 'pruebas'
  if (/^pub_prod_\w+$/.test(llavePublica)) return 'produccion'
  return null
}

export interface DatosCheckout {
  llavePublica: string
  referencia: string
  montoCentavos: number
  firma: string
  urlRegreso: string
  cliente?: { correo?: string | null; nombre?: string | null; telefono?: string | null }
}

export function urlCheckout(d: DatosCheckout): string {
  const p = new URLSearchParams({
    'public-key': d.llavePublica,
    currency: 'COP',
    'amount-in-cents': String(d.montoCentavos),
    reference: d.referencia,
    'signature:integrity': d.firma,
  })
  // En el mostrador no hay página de regreso: Wompi muestra su propio resultado en el celular del cliente
  if (d.urlRegreso) p.set('redirect-url', d.urlRegreso)
  if (d.cliente?.correo) p.set('customer-data:email', d.cliente.correo)
  if (d.cliente?.nombre) p.set('customer-data:full-name', d.cliente.nombre)
  if (d.cliente?.telefono) {
    p.set('customer-data:phone-number', d.cliente.telefono.replace(/\D/g, '').slice(-10))
    p.set('customer-data:phone-number-prefix', '+57')
  }
  return `${CHECKOUT_WOMPI}?${p.toString()}`
}

export interface EventoWompi {
  event: string
  data: { transaction?: { id: string; amount_in_cents: number; reference: string; status: string; payment_method_type?: string; currency?: string } }
  environment?: string
  signature?: { properties?: string[]; checksum?: string }
  timestamp?: number
}

function valorEn(obj: unknown, ruta: string): unknown {
  return ruta.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj)
}

/**
 * Checksum del evento: los valores de `signature.properties` (en el orden que trae el evento, dentro de `data`) +
 * `timestamp` + secreto de eventos, en SHA-256. Wompi lo manda en mayúsculas o minúsculas: se compara sin distinguir.
 */
export async function checksumEvento(e: EventoWompi, secreto: string): Promise<string> {
  const valores = (e.signature?.properties ?? []).map((p) => String(valorEn(e.data, p) ?? '')).join('')
  return sha256Hex(`${valores}${e.timestamp ?? ''}${secreto}`)
}

export async function eventoValido(e: EventoWompi, secreto: string): Promise<boolean> {
  if (!secreto || !e.signature?.checksum || !e.signature.properties?.length || e.timestamp == null) return false
  return (await checksumEvento(e, secreto)) === e.signature.checksum.toLowerCase()
}

export function estadoDesdeWompi(status: string): EstadoPago {
  switch (status) {
    case 'APPROVED': return 'aprobado'
    case 'DECLINED': return 'rechazado'
    case 'VOIDED': return 'anulado'
    case 'PENDING': return 'pendiente'
    default: return 'error'
  }
}

export const ETIQUETA_PAGO: Record<EstadoPago, string> = {
  sin_pago: 'Sin pago en línea',
  pendiente: 'Pago en proceso',
  aprobado: 'Pagado en línea',
  rechazado: 'Pago rechazado',
  anulado: 'Pago anulado',
  error: 'Pago con error',
}

/** Firma del enlace de pago que se manda al cliente: HMAC del código del pedido, para que nadie adivine enlaces */
export async function tokenEnlace(secreto: string, codigo: string): Promise<string> {
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const firma = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`pago:${codigo}`))
  return Array.from(new Uint8Array(firma).subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function tokenValido(secreto: string, codigo: string, token: string | null | undefined): Promise<boolean> {
  if (!secreto || !token || !/^[0-9a-f]{24}$/.test(token)) return false
  const esperado = await tokenEnlace(secreto, codigo)
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ token.charCodeAt(i)
  return dif === 0
}

export function urlEnlacePago(tienda: string, codigo: string, token: string): string {
  return `${tienda.replace(/\/$/, '')}/pagar/${encodeURIComponent(codigo)}?t=${token}`
}

export interface ConfigPagos {
  activo: boolean
  llave_publica: string | null
}

export function pagosDisponibles(c: ConfigPagos | null, secretos: { wompi_integridad?: string; wompi_eventos?: string; pagos_enlaces?: string }): { disponible: boolean; falta: string[]; ambiente: AmbientePago | null } {
  const falta: string[] = []
  const ambiente = c?.llave_publica ? ambienteDeLlave(c.llave_publica) : null
  if (!ambiente) falta.push('la llave pública de Wompi (pub_test_ para pruebas)')
  if (!secretos.wompi_integridad) falta.push('el secreto de integridad de Wompi')
  if (!secretos.wompi_eventos) falta.push('el secreto de eventos de Wompi')
  if (!secretos.pagos_enlaces) falta.push('la firma de los enlaces (se crea con la migración)')
  if (!c?.activo) falta.push('activar el pago en línea en Configuración')
  return { disponible: falta.length === 0, falta, ambiente }
}

/** Consulta pública de una transacción en Wompi (sirve si el evento no llega) */
export async function consultarTransaccion(ambiente: AmbientePago, id: string, enviar: typeof fetch = fetch) {
  const r = await enviar(`${API_WOMPI[ambiente]}/transactions/${encodeURIComponent(id)}`)
  if (!r.ok) return null
  const c = (await r.json().catch(() => null)) as { data?: { id: string; reference: string; status: string; amount_in_cents: number; payment_method_type?: string } } | null
  return c?.data ?? null
}
