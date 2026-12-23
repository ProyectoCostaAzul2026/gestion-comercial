// Datos de una recepción de mercancía que la página del servidor les pasa a sus componentes
import type { EstadoRecepcion } from '@/lib/recepcion'
import type { AdjuntoRecepcion } from '@/lib/adjuntos-factura'

export interface ProductoDelRenglon {
  id: string
  nombre: string
  imagen_url?: string | null
  codigo: string | null
  marca: string | null
  unidad_medida: string | null
  activo: boolean
  precio_venta: number
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  vender_por_fraccion: boolean
  medida_venta?: string | null
  stock_bodega: number
  stock_almacen: number
  /** Dónde se guarda, para saber a dónde llevar lo que se cuenta */
  ubicacion?: string | null
}

export interface RenglonVista {
  id: string
  producto_id: string | null
  descripcion: string
  referencia: string | null
  cantidad_facturada: number
  costo_unitario: number
  cantidad_contada: number | null
  cantidad_averiada: number
  /** De las unidades buenas, cuántas van al almacén (el resto, a la bodega) */
  cantidad_almacen: number
  /** Lo que ya entró al inventario en cada lugar */
  ingresado_bodega: number
  ingresado_almacen: number
  stock_ingresado: number
  contado_por_nombre: string | null
  contado_at: string | null
  precio_aprobado: number | null
  /** null si el renglón está pendiente, o si quien mira no puede ver el producto (un empleado y un producto inactivo) */
  producto: ProductoDelRenglon | null
  /** Costo actual del producto con el proveedor de la recepción (null si no lo tiene) */
  costo_anterior: number | null
  /** El producto tiene precios por cantidad */
  tiene_tramos: boolean
}

export interface RecepcionVista {
  id: string
  factura_id: string
  proveedor_id: string
  proveedor_nombre: string
  numero_factura: string | null
  fecha_factura: string
  costos_con_iva: boolean
  estado: EstadoRecepcion
  precios_aprobados_at: string | null
  nota_cierre: string | null
  nota_resolucion: string | null
  cerrada_at: string | null
  resuelta_at: string | null
  /** Fotos o PDF de la factura del proveedor (recepciones.adjuntos) */
  adjuntos: AdjuntoRecepcion[]
}

/** Producto del catálogo del proveedor, para buscarlo por nombre, código o referencia */
export interface ProductoDelProveedor {
  id: string
  nombre: string
  imagen_url?: string | null
  codigo: string | null
  marca: string | null
  unidad_medida: string | null
  referencia: string | null
  costo: number
  /** Solo el administrador ve productos inactivos */
  activo: boolean
}

/** Lo que solo ve el administrador */
export interface DatosAdminRecepcion {
  totalFactura: number
  estadoPago: string
  margenDefault: number
  unidades: string[]
}

/** Colores de la etiqueta de cada estado */
export const CLASE_ESTADO_RECEPCION: Record<EstadoRecepcion, string> = {
  abierta: 'border-transparent bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] text-aviso',
  reclamacion: 'border-transparent bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] text-sale',
  cerrada: 'border-transparent bg-[color-mix(in_oklab,var(--entra)_13%,transparent)] text-entra',
}

/** Nombre de un producto con su medida, como aparece en el renglón */
export function nombreConMedida(p: { nombre: string; unidad_medida: string | null }): string {
  return `${p.nombre} ${p.unidad_medida ?? ''}`.trim()
}

/** Pesos colombianos, con centavos solo si los hay */
export function pesos(valor: number): string {
  return `$${valor.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`
}
