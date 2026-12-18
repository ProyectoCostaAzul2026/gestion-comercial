// Barrera contra peticiones hechas desde otra página (CSRF) para las rutas que usan la sesión del personal: solo se
// aceptan si el navegador dice que vienen de esta misma app y traen JSON. Un formulario de otro sitio no puede mandar
// JSON sin que el navegador pida permiso antes, y ese permiso no se da.

export interface CabecerasPeticion { get(nombre: string): string | null }

export function esMismoOrigen(h: CabecerasPeticion, urlPeticion: string): boolean {
  const tipo = (h.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (tipo !== 'application/json') return false
  const sitio = h.get('sec-fetch-site')
  if (sitio && sitio !== 'same-origin') return false
  const origen = h.get('origin')
  // Los navegadores actuales siempre mandan Origin en un POST; sin él no se acepta
  if (!origen) return false
  try {
    return new URL(origen).origin === new URL(urlPeticion).origin
  } catch {
    return false
  }
}
