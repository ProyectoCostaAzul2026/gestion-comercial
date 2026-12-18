// Forma de la clave del cliente de un pedido web (32 bytes al azar en base64url, 43 caracteres) y del código W-XXXXX.
// La tienda la crea; aquí solo se revisa la forma antes de mandarla a la base, que compara su huella SHA-256.

export function claveValida(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
}

export function codigoValido(v: unknown): v is string {
  return typeof v === 'string' && /^W-[2-9A-HJ-NP-Z]{5}$/.test(v)
}
