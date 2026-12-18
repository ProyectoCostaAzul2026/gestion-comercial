// Avisos por voz de pagos confirmados, con la voz del navegador (gratis, nada sale del equipo). Los navegadores solo
// dejan hablar después de que la persona toca algo en la página: por eso hay que activarla con un botón, y queda
// activa mientras la pestaña siga abierta.

const UNIDADES = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce',
  'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós',
  'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve']
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos',
  'ochocientos', 'novecientos']

function hasta999(n: number): string {
  if (n === 100) return 'cien'
  const c = Math.floor(n / 100)
  const r = n % 100
  let resto = ''
  if (r < 30) resto = UNIDADES[r]
  else resto = DECENAS[Math.floor(r / 10)] + (r % 10 ? ` y ${UNIDADES[r % 10]}` : '')
  return [CENTENAS[c], resto].filter(Boolean).join(' ')
}

/** Número entero en letras, en español de Colombia ("cuarenta y nueve mil quinientos") */
export function numeroEnLetras(valor: number): string {
  const n = Math.round(Math.abs(valor))
  if (n === 0) return 'cero'
  const millones = Math.floor(n / 1_000_000)
  const miles = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes: string[] = []
  if (millones) partes.push(millones === 1 ? 'un millón' : `${hasta999(millones)} millones`)
  if (miles) partes.push(miles === 1 ? 'mil' : `${hasta999(miles)} mil`)
  if (resto) partes.push(hasta999(resto))
  return partes.join(' ')
}

const NOMBRE_MEDIO: Record<string, string> = {
  NEQUI: 'Nequi', CARD: 'tarjeta', PSE: 'PSE', BANCOLOMBIA_TRANSFER: 'Bancolombia', BANCOLOMBIA_QR: 'QR de Bancolombia',
  DAVIPLATA: 'Daviplata', nequi: 'Nequi', daviplata: 'Daviplata',
}

/** "Pago recibido por Nequi: cuarenta y nueve mil quinientos pesos" */
export function textoPagoRecibido(monto: number, medio?: string | null, origen?: 'web' | 'mostrador'): string {
  const por = medio ? ` por ${NOMBRE_MEDIO[medio] ?? medio.toLowerCase()}` : ''
  const de = origen === 'web' ? ' de la tienda web' : ''
  const millones = Math.round(monto) % 1_000_000 === 0 && Math.round(monto) >= 1_000_000
  return `Pago${de} recibido${por}: ${numeroEnLetras(monto)}${millones ? ' de' : ''} pesos`
}

const CLAVE = 'voz-pagos'

const EVENTO = 'voz-pagos-cambio'

export function vozActivada(): boolean {
  return typeof window !== 'undefined' && window.sessionStorage.getItem(CLAVE) === 'si' && 'speechSynthesis' in window
}

/** Para useSyncExternalStore: avisa cuando se activa o se apaga la voz en esta pestaña */
export function alCambiarVoz(cb: () => void): () => void {
  window.addEventListener(EVENTO, cb)
  return () => window.removeEventListener(EVENTO, cb)
}

/** Llamarla desde un toque de la persona: deja la voz lista para esta pestaña */
export function activarVoz(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  window.sessionStorage.setItem(CLAVE, 'si')
  window.dispatchEvent(new Event(EVENTO))
  anunciar('Avisos por voz activados')
  return true
}

export function desactivarVoz() {
  if (typeof window === 'undefined') return
  window.sessionStorage.removeItem(CLAVE)
  window.dispatchEvent(new Event(EVENTO))
}

export function anunciar(texto: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const dicho = new SpeechSynthesisUtterance(texto)
  dicho.lang = 'es-CO'
  const voz = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('es-CO')) ?? window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('es'))
  if (voz) dicho.voice = voz
  dicho.rate = 1
  window.speechSynthesis.speak(dicho)
}
