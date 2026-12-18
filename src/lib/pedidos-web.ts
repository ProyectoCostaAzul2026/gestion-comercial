// Pedidos y cotizaciones que llegan de la página web (tabla pedidos_web).
// Tipos, estados, pasos permitidos y textos compartidos por la bandeja, el Inicio y la venta.
// Las reglas de verdad están en la base: cambiar_estado_pedido_web y registrar_venta_pedido_web.

export type TipoPedidoWeb = 'pedido' | 'cotizacion'
export type EstadoPedidoWeb =
  | 'recibido' | 'aceptado' | 'alistamiento' | 'listo' | 'entregado' | 'cancelado' | 'cotizada'
  /** Su venta se anuló (lo pone la base al anular la venta): el administrador lo cancela o lo vuelve a aceptar */
  | 'venta_anulada'
export type EntregaPedidoWeb = 'recoger' | 'domicilio'

export interface ItemPedidoWeb {
  producto_id: string
  codigo: string | null
  nombre: string
  medida: string | null
  modo: 'unidad' | 'fraccion'
  unidad: string | null
  cantidad: number
  precio: number
  total: number
  /** Kit completo con descuento del que hace parte la línea (sql/kits_descuento.sql), con su nombre */
  kit_id?: string | null
  kit?: string | null
  /** La línea lleva el descuento del cupón del pedido (sql/cupones.sql): precio es el precio con cupón */
  cupon?: boolean
  precio_sin_cupon?: number
}

/** Lo que descontó el cupón del pedido, sumando sus líneas */
export function descuentoCuponPedido(items: ItemPedidoWeb[]): number {
  return items.reduce((s, i) => s + (i.cupon && i.precio_sin_cupon != null ? (Number(i.precio_sin_cupon) - Number(i.precio)) * Number(i.cantidad) : 0), 0)
}

export interface HistorialPedidoWeb {
  estado: EstadoPedidoWeb
  por: string | null
  en: string
  motivo?: string | null
}

export interface PedidoWeb {
  id: string
  codigo: string
  tipo: TipoPedidoWeb
  estado: EstadoPedidoWeb
  entrega: EntregaPedidoWeb
  nombre: string
  telefono: string
  empresa: string | null
  correo: string | null
  direccion: string | null
  barrio: string | null
  notas: string | null
  zona_hasta_km: number | null
  costo_domicilio: number
  subtotal: number
  total: number
  total_cliente: number | null
  items: ItemPedidoWeb[]
  motivo: string | null
  venta_id: string | null
  historial: HistorialPedidoWeb[]
  creado_en: string
  actualizado_en: string
  /** Ubicación que compartió el cliente (solo domicilios). Llega aparte: ver CAMPOS_UBICACION_PEDIDO_WEB. */
  cliente_lat?: number | null
  cliente_lng?: number | null
  distancia_km?: number | null
  zona_por?: 'ubicacion' | 'manual' | null
  /** Pago en línea (migración pagos_en_linea). Llega aparte: ver CAMPOS_PAGO_PEDIDO_WEB. */
  pago_estado?: 'sin_pago' | 'pendiente' | 'aprobado' | 'rechazado' | 'anulado' | 'error' | null
  pago_monto?: number | null
  pago_referencia?: string | null
  pago_metodo?: string | null
}

/** Columnas de la migración pagos_en_linea, en otra consulta para que la bandeja siga sin ella */
export const CAMPOS_PAGO_PEDIDO_WEB = 'id, pago_estado, pago_monto, pago_referencia, pago_metodo'

/**
 * Columnas de la migración web_etapa5_ubicacion. Se leen en otra consulta para que la bandeja siga funcionando
 * mientras esa migración no esté aplicada (la consulta falla y los pedidos salen sin ubicación).
 */
export const CAMPOS_UBICACION_PEDIDO_WEB = 'id, cliente_lat, cliente_lng, distancia_km, zona_por'

export const CAMPOS_PEDIDO_WEB =
  'id, codigo, tipo, estado, entrega, nombre, telefono, empresa, correo, direccion, barrio, notas, zona_hasta_km, costo_domicilio, subtotal, total, total_cliente, items, motivo, venta_id, historial, creado_en, actualizado_en'

export const ETIQUETA_ESTADO: Record<EstadoPedidoWeb, string> = {
  recibido: 'Por revisar',
  aceptado: 'Aceptado',
  alistamiento: 'Alistando',
  listo: 'Listo',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  cotizada: 'Cotización enviada',
  venta_anulada: 'Venta anulada',
}

/** Estados en que el pedido todavía se puede convertir en venta */
export const ESTADOS_PARA_VENDER: EstadoPedidoWeb[] = ['aceptado', 'alistamiento', 'listo']

/** Pasos que la base permite desde cada estado (sin contar la venta, que entrega el pedido) */
const PASOS: Record<EstadoPedidoWeb, EstadoPedidoWeb[]> = {
  recibido: ['aceptado', 'cotizada', 'cancelado'],
  cotizada: ['aceptado', 'cancelado'],
  aceptado: ['alistamiento', 'listo', 'cancelado'],
  alistamiento: ['listo', 'cancelado'],
  listo: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
  // Volver a aceptarlo suelta la venta anulada para registrar otra (cambiar_estado_pedido_web)
  venta_anulada: ['aceptado', 'cancelado'],
}

/** Lo que una persona puede hacer con el pedido ahora, según su rol */
export function pasosPosibles(p: Pick<PedidoWeb, 'estado' | 'tipo'>, esAdmin: boolean): EstadoPedidoWeb[] {
  return PASOS[p.estado].filter(e => {
    if (e === 'cotizada' && p.tipo !== 'cotizacion') return false
    if (!esAdmin && (e === 'aceptado' || e === 'cancelado' || e === 'cotizada')) return false
    if (!esAdmin && p.tipo !== 'pedido') return false
    return true
  })
}

export const TEXTO_PASO: Record<EstadoPedidoWeb, string> = {
  recibido: 'Volver a revisar',
  aceptado: 'Aceptar',
  alistamiento: 'Empezar a alistar',
  listo: 'Marcar listo',
  entregado: 'Entregado sin venta',
  cancelado: 'Cancelar',
  cotizada: 'Marcar cotización enviada',
  venta_anulada: 'Venta anulada',
}

/** Texto del botón para pasar el pedido a `destino`, según dónde está */
export function textoPaso(p: Pick<PedidoWeb, 'estado'>, destino: EstadoPedidoWeb): string {
  if (p.estado === 'venta_anulada' && destino === 'aceptado') return 'Volver a aceptar para vender de nuevo'
  return TEXTO_PASO[destino]
}

export type GrupoBandeja = 'revisar' | 'alistar' | 'listos' | 'cerrados'

export function grupoDe(estado: EstadoPedidoWeb): GrupoBandeja {
  if (estado === 'recibido' || estado === 'cotizada' || estado === 'venta_anulada') return 'revisar'
  if (estado === 'aceptado' || estado === 'alistamiento') return 'alistar'
  if (estado === 'listo') return 'listos'
  return 'cerrados'
}

export const pesosWeb = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

/** "3 metros", "1,5 kilos", "2 unidades" */
export function cantidadTexto(i: ItemPedidoWeb): string {
  const n = Number(i.cantidad).toLocaleString('es-CO', { maximumFractionDigits: 2 })
  if (i.modo === 'fraccion') return `${n} ${i.unidad ?? ''}`.trim()
  return Number(i.cantidad) === 1 ? '1 unidad' : `${n} unidades`
}

/** Mensaje de WhatsApp al cliente según el estado del pedido */
export function textoClientePedidoWeb(negocio: string, p: PedidoWeb): string {
  const saludo = `Hola ${p.nombre.split(' ')[0]}, te escribimos de ${negocio} por tu ${p.tipo === 'cotizacion' ? 'cotización' : 'pedido'} ${p.codigo}.`
  switch (p.estado) {
    case 'recibido':
      return p.tipo === 'cotizacion'
        ? `${saludo} Ya la estamos preparando y te la enviamos por aquí.`
        : `${saludo} Lo recibimos y lo estamos revisando. El total es ${pesosWeb(p.total)}.`
    case 'aceptado':
    case 'alistamiento':
      return p.entrega === 'domicilio'
        ? `${saludo} Ya lo estamos alistando para enviarlo a ${p.direccion ?? 'tu dirección'}. Total con domicilio: ${pesosWeb(p.total)}.`
        : `${saludo} Ya lo estamos alistando. Te avisamos cuando esté listo para recoger. Total: ${pesosWeb(p.total)}.`
    case 'listo':
      return p.entrega === 'domicilio'
        ? `${saludo} Tu pedido ya va en camino. Total a pagar: ${pesosWeb(p.total)}.`
        : `${saludo} Tu pedido está listo para recoger. Total a pagar: ${pesosWeb(p.total)}.`
    case 'venta_anulada':
      return `${saludo} Tuvimos que anular la venta registrada. Te escribimos para revisar contigo cómo seguimos.`
    case 'cancelado':
      return `${saludo} No pudimos atenderlo${p.motivo ? `: ${p.motivo}` : ''}. Si quieres, te ayudamos por aquí.`
    default:
      return `${saludo} ¡Gracias por tu compra!`
  }
}

/** Diferencia entre lo que vio el cliente y lo que calculó el sistema (precios del día) */
export function diferenciaConCliente(p: Pick<PedidoWeb, 'total' | 'total_cliente'>): number {
  return p.total_cliente === null ? 0 : p.total - p.total_cliente
}
