// Mensajes para el vendedor de un proveedor: lo que no cuadró en una recepción y lo que se le devuelve por garantía.
// Solo arma el texto (sirve igual para WhatsApp y para correo); se envía desde enviar-proveedor.tsx.

import { diferenciaRenglon, type ConteoRenglon } from './recepcion'

/** Lo más largo que se deja mandar: el enlace de WhatsApp deja de abrir con textos enormes */
export const MAX_MENSAJE = 4000

export interface RenglonMensaje extends ConteoRenglon {
  /** Nombre con su medida */
  nombre: string
  referencia: string | null
}

const saludo = (contacto: string | null) => (contacto?.trim() ? `Buen día, ${contacto.trim()}.` : 'Buen día.')
const unidades = (n: number) => `${n.toLocaleString('es-CO')} ${n === 1 ? 'unidad' : 'unidades'}`
const conReferencia = (nombre: string, referencia: string | null) => `${nombre}${referencia?.trim() ? ` (Ref. ${referencia.trim()})` : ''}`

/** «facturaron 10 y llegaron 8: faltan 2; 1 llegó averiada», o null si el renglón cuadra o no se ha contado */
export function detalleDiferencia(r: ConteoRenglon): string | null {
  const d = diferenciaRenglon(r)
  if (!d || d.cuadra) return null
  const partes: string[] = []
  if (d.faltan > 0) partes.push(`facturaron ${r.cantidad_facturada} y llegaron ${r.cantidad_contada}: ${d.faltan === 1 ? 'falta' : 'faltan'} ${d.faltan}`)
  if (d.sobran > 0) partes.push(`facturaron ${r.cantidad_facturada} y llegaron ${r.cantidad_contada}: ${d.sobran === 1 ? 'sobra' : 'sobran'} ${d.sobran}`)
  if (d.averiadas > 0) partes.push(d.averiadas === 1 ? '1 llegó averiada' : `${d.averiadas} llegaron averiadas`)
  return partes.join('; ')
}

/** Reclamación de una recepción: los renglones con diferencia y las observaciones */
export function mensajeRecepcion(d: {
  negocio: string; contacto: string | null; numeroFactura: string | null; fecha: string
  renglones: RenglonMensaje[]; observaciones: string | null
}): string {
  const lineas = d.renglones.flatMap(r => {
    const detalle = detalleDiferencia(r)
    return detalle ? [`• ${conReferencia(r.nombre, r.referencia)}: ${detalle}`] : []
  })
  return [
    `${saludo(d.contacto)} Les escribe ${d.negocio}.`,
    `Recibimos la mercancía de la factura${d.numeroFactura ? ` ${d.numeroFactura}` : ''} del ${d.fecha} y encontramos esto:`,
    ...lineas,
    d.observaciones?.trim() ? `Observaciones: ${d.observaciones.trim()}` : '',
    'Quedamos atentos a la solución (reposición, cambio o nota crédito). Gracias.',
  ].filter(Boolean).join('\n')
}

export interface GarantiaMensaje { nombre: string; cantidad: number; observaciones: string | null }

/** Productos que se le devuelven al proveedor por garantía, con sus observaciones */
export function mensajeGarantia(d: { negocio: string; contacto: string | null; garantias: GarantiaMensaje[] }): string {
  return [
    `${saludo(d.contacto)} Les escribe ${d.negocio}.`,
    d.garantias.length === 1 ? 'Tenemos este producto para devolución por garantía:' : 'Tenemos estos productos para devolución por garantía:',
    ...d.garantias.map(g => `• ${g.nombre}, ${unidades(g.cantidad)}${g.observaciones?.trim() ? `. ${g.observaciones.trim()}` : ''}`),
    'Quedamos atentos a cómo hacemos el cambio. Gracias.',
  ].join('\n')
}

/** Enlace para abrir el mensaje en el correo del celular o del computador, cuando el correo del sistema no está listo */
export function enlaceCorreo(correo: string, asunto: string, texto: string): string {
  return `mailto:${encodeURIComponent(correo.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`
}
