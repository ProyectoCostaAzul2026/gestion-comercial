// Enlace para que un empleado cree su contraseña y entre de una vez. Lo genera un administrador y lo manda por WhatsApp.
//
// No se usan los enlaces de Supabase porque se gastan con solo abrirse, y WhatsApp los abre para armar la vista previa: al
// empleado le llegaban ya usados. Aquí abrir el enlace no cambia nada: solo se gasta al guardar la contraseña.
// El enlace lleva el id del usuario y un secreto al azar; en el usuario (app_metadata, que solo escribe el servidor) queda la
// huella del secreto y hasta cuándo sirve. Un enlace nuevo reemplaza al anterior.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export interface AccesoPendiente { huella: string; vence: string }

/** Días que sirve el enlace de un empleado nuevo, y el de quien ya tenía contraseña */
export const DIAS_NUEVO = 7
export const DIAS_CAMBIO = 1

const huellaDe = (secreto: string) => createHash('sha256').update(secreto).digest('hex')

export function crearAcceso(usuarioId: string, dias: number, ahora = Date.now()): { codigo: string; acceso: AccesoPendiente } {
  const secreto = randomBytes(24).toString('base64url')
  return { codigo: `${usuarioId}.${secreto}`, acceso: { huella: huellaDe(secreto), vence: new Date(ahora + dias * 86_400_000).toISOString() } }
}

/** El código del enlace en sus partes; null si no tiene la forma esperada */
export function leerCodigo(codigo: string): { usuarioId: string; secreto: string } | null {
  const m = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{32})$/.exec(codigo)
  return m ? { usuarioId: m[1], secreto: m[2] } : null
}

export function accesoVigente(acceso: unknown, secreto: string, ahora = Date.now()): boolean {
  const a = acceso as Partial<AccesoPendiente> | null | undefined
  if (typeof a?.huella !== 'string' || typeof a.vence !== 'string') return false
  const esperada = Buffer.from(a.huella), recibida = Buffer.from(huellaDe(secreto))
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida) && Date.parse(a.vence) > ahora
}

/** Lo que falta para aceptar la contraseña, o null */
export function problemaClave(clave: string, repetida: string): string | null {
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres'
  // bcrypt solo toma los primeros 72 bytes
  if (Buffer.byteLength(clave) > 72) return 'La contraseña es muy larga: usa máximo 72 caracteres'
  if (clave !== repetida) return 'Las contraseñas no coinciden'
  return null
}
