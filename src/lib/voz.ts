// Avisos por voz de pagos confirmados, con la voz del navegador (gratis, nada sale del equipo). La elección queda
// guardada en este celular o computador (localStorage): no hay que activarla cada vez que se abre la app. Los
// navegadores solo dejan hablar después de que la persona toca algo en la página, así que al abrir la app la voz queda
// lista con el primer toque en cualquier parte, y los avisos que lleguen antes se dicen en ese momento.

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

/** Avisos que llegan antes del primer toque: se dicen apenas la persona toque la pantalla (máximo 3) */
const MAX_PENDIENTES = 3
let pendientes: string[] = []
let lista = false
let esperando = false

function guardada(): boolean {
  try {
    if (window.localStorage.getItem(CLAVE) === 'si') return true
    // Elección guardada por la versión anterior, que duraba solo mientras la pestaña seguía abierta
    if (window.sessionStorage.getItem(CLAVE) === 'si') {
      window.localStorage.setItem(CLAVE, 'si')
      return true
    }
  } catch {
    // Navegación privada sin almacenamiento: la voz no queda guardada
  }
  return false
}

export function vozActivada(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && guardada()
}

/** Para useSyncExternalStore: avisa cuando se activa o se apaga la voz en este equipo */
export function alCambiarVoz(cb: () => void): () => void {
  window.addEventListener(EVENTO, cb)
  return () => window.removeEventListener(EVENTO, cb)
}

/** El navegador ya dejó hablar: hubo un toque en esta página */
function yaTocaron(): boolean {
  const activacion = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  return lista || !!activacion?.hasBeenActive
}

function hablar(texto: string) {
  const dicho = new SpeechSynthesisUtterance(texto)
  dicho.lang = 'es-CO'
  const voces = window.speechSynthesis.getVoices()
  const voz = voces.find((v) => v.lang.startsWith('es-CO')) ?? voces.find((v) => v.lang.startsWith('es'))
  if (voz) dicho.voice = voz
  dicho.rate = 1
  window.speechSynthesis.speak(dicho)
}

/** Se llama dentro de un toque: deja la voz lista (en iPhone hace falta decir algo, aunque sea en silencio) */
function dejarLista() {
  if (lista) return
  lista = true
  const silencio = new SpeechSynthesisUtterance(' ')
  silencio.volume = 0
  window.speechSynthesis.speak(silencio)
  const porDecir = pendientes
  pendientes = []
  for (const texto of porDecir) hablar(texto)
}

/**
 * Al abrir la app: si la voz está activada en este equipo, la deja lista con el primer toque en cualquier parte de la
 * página. La llama NavigationShell una vez.
 */
export function prepararVoz() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || esperando || lista) return
  esperando = true
  const alTocar = () => {
    if (vozActivada()) dejarLista()
    else lista = true
    for (const tipo of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(tipo, alTocar, true)
  }
  for (const tipo of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(tipo, alTocar, { capture: true, passive: true })
  }
}

/** Llamarla desde un toque de la persona: deja la voz activada en este equipo */
export function activarVoz(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  try {
    window.localStorage.setItem(CLAVE, 'si')
  } catch {
    window.sessionStorage.setItem(CLAVE, 'si')
  }
  window.dispatchEvent(new Event(EVENTO))
  dejarLista()
  hablar('Avisos por voz activados')
  return true
}

export function desactivarVoz() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(CLAVE)
    window.sessionStorage.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento: no había nada guardado
  }
  pendientes = []
  window.dispatchEvent(new Event(EVENTO))
}

/** Dice el texto; si todavía nadie ha tocado la página, lo guarda para decirlo con el primer toque */
export function anunciar(texto: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  if (!yaTocaron()) {
    pendientes = [...pendientes, texto].slice(-MAX_PENDIENTES)
    prepararVoz()
    return
  }
  hablar(texto)
}
