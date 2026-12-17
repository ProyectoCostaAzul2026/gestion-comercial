// Textos y reglas de los avisos de pedidos de la página web. Sin importaciones del proyecto: lo prueban las pruebas de Node.

export interface PedidoParaAviso {
  codigo: string
  tipo: 'pedido' | 'cotizacion'
  nombre: string
  total: number
  entrega: 'recoger' | 'domicilio'
  barrio: string | null
}

export interface MensajeAviso {
  titulo: string
  cuerpo: string
  /** Página que abre al tocar el aviso */
  url: string
  /** Avisos con la misma etiqueta se reemplazan en vez de amontonarse */
  etiqueta: string
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

export function mensajePedidoNuevo(p: PedidoParaAviso): MensajeAviso {
  const nombre = p.nombre.trim().split(/\s+/)[0] || 'Un cliente'
  if (p.tipo === 'cotizacion') {
    return {
      titulo: `Cotización nueva ${p.codigo}`,
      cuerpo: `${nombre} pide una cotización desde la página web.`,
      url: '/dashboard/pedidos-web',
      etiqueta: `pedido-web-${p.codigo}`,
    }
  }
  const entrega = p.entrega === 'domicilio' ? `domicilio${p.barrio ? ` a ${p.barrio}` : ''}` : 'recoge en la tienda'
  return {
    titulo: `Pedido nuevo ${p.codigo}`,
    cuerpo: `${nombre}, ${pesos(p.total)}, ${entrega}.`,
    url: '/dashboard/pedidos-web',
    etiqueta: `pedido-web-${p.codigo}`,
  }
}

/** Compara dos claves sin cortar en el primer carácter distinto (evita adivinarlas midiendo tiempos) */
export function clavesIguales(a: string, b: string): boolean {
  if (!a || !b) return false
  let diferencia = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diferencia |= (a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length))
  }
  return diferencia === 0
}

/** El servicio de avisos dice que el celular ya no existe o quitó el permiso: hay que borrar la suscripción */
export const suscripcionVencida = (estado: number | undefined) => estado === 404 || estado === 410

/**
 * Canal de WhatsApp: armado y detenido. Enviar por WhatsApp a los trabajadores necesita la API de WhatsApp Business
 * (de pago por conversación). Aunque se configuren las claves, no envía mientras WHATSAPP_AVISOS_ACTIVO no sea "si".
 */
export function estadoWhatsApp(env: { WHATSAPP_TOKEN?: string; WHATSAPP_TELEFONO_ID?: string; WHATSAPP_AVISOS_ACTIVO?: string }):
  'no_disponible' | 'sin_configurar' | 'listo' {
  if (env.WHATSAPP_AVISOS_ACTIVO !== 'si') return 'no_disponible'
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_TELEFONO_ID) return 'sin_configurar'
  return 'listo'
}

/** Quién manda los avisos, como lo piden los servicios de Web Push: mailto: o una dirección https */
export function remitenteVapid(valor: string | undefined, origen: string): string {
  const v = (valor ?? '').trim()
  if (v.startsWith('mailto:') || v.startsWith('https://')) return v
  if (v.includes('@')) return `mailto:${v}`
  return origen.startsWith('https://') ? origen : 'https://gestion-comercial-alpha.vercel.app'
}
