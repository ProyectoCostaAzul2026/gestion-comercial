// De la factura leída (XML de la DIAN o, a futuro, IA) a los renglones de una recepción: aplica lo que encontró
// emparejar_productos_factura, deja las sugerencias por nombre para que el administrador las confirme y revisa lo que
// importar_factura_recepcion rechazaría (cantidades con decimales, el mismo producto dos veces).

import type { FacturaLeida, RenglonFactura } from './factura-electronica.ts'

export type ComoEncontrado = 'referencia' | 'codigo' | 'nombre'

export interface Emparejamiento {
  linea: number
  producto_id: string
  nombre: string
  como: ComoEncontrado
  parecido: number
}

export interface RenglonImportar {
  linea: number
  descripcion: string
  referencia: string | null
  cantidad: number
  costo: number
  /** Producto elegido; null = queda pendiente (precreado con los datos de la factura) */
  productoId: string | null
  productoNombre: string | null
  como: ComoEncontrado | null
  /** Sugerencia por nombre que falta confirmar */
  sugerencia: Emparejamiento | null
}

export const ETIQUETA_COMO: Record<ComoEncontrado, string> = {
  referencia: 'Por la referencia del proveedor',
  codigo: 'Por el código del producto',
  nombre: 'Por el nombre, confírmalo',
}

/**
 * Arma los renglones: los encontrados por referencia o código quedan con su producto; los parecidos por nombre quedan
 * pendientes con la sugerencia a la vista, y el resto, pendientes para crear el producto.
 */
export function armarRenglones(renglones: RenglonFactura[], emparejados: Emparejamiento[]): RenglonImportar[] {
  const porLinea = new Map(emparejados.map(e => [e.linea, e]))
  return renglones.map(r => {
    const e = porLinea.get(r.linea) ?? null
    const seguro = e && e.como !== 'nombre'
    return {
      linea: r.linea,
      descripcion: r.descripcion,
      referencia: r.referencia,
      cantidad: r.cantidad,
      costo: r.costoUnitario,
      productoId: seguro ? e.producto_id : null,
      productoNombre: seguro ? e.nombre : null,
      como: seguro ? e.como : null,
      sugerencia: e && e.como === 'nombre' ? e : null,
    }
  })
}

/** Lo que impide importar, para mostrarlo antes de enviar. Lista vacía = se puede importar. */
export function problemasRenglones(renglones: RenglonImportar[]): string[] {
  const problemas: string[] = []
  const vistos = new Map<string, number>()
  for (const r of renglones) {
    if (!Number.isInteger(r.cantidad) || r.cantidad <= 0) {
      problemas.push(`Renglón ${r.linea}: la cantidad debe ser un número entero mayor que cero`)
    }
    if (!(r.costo >= 0)) problemas.push(`Renglón ${r.linea}: el costo no es válido`)
    if (!r.productoId && !r.descripcion.trim()) problemas.push(`Renglón ${r.linea}: falta la descripción`)
    if (r.productoId) {
      const otra = vistos.get(r.productoId)
      if (otra != null) {
        problemas.push(`Los renglones ${otra} y ${r.linea} son el mismo producto: únelos o deja uno sin producto`)
      } else vistos.set(r.productoId, r.linea)
    }
  }
  return problemas
}

/**
 * Une los renglones del mismo producto con el mismo costo (pasa cuando el proveedor parte la cantidad en dos líneas).
 * Si el costo es distinto, los deja separados para que el administrador decida.
 */
export function unirRepetidos(renglones: RenglonImportar[]): RenglonImportar[] {
  const salida: RenglonImportar[] = []
  for (const r of renglones) {
    const igual = r.productoId ? salida.find(s => s.productoId === r.productoId && s.costo === r.costo) : undefined
    if (igual) igual.cantidad += r.cantidad
    else salida.push({ ...r })
  }
  return salida
}

/** Renglones como los recibe importar_factura_recepcion (y guardar_renglon_recepcion) */
export function renglonesParaImportar(renglones: RenglonImportar[]) {
  return renglones.map(r => ({
    producto_id: r.productoId,
    descripcion: r.descripcion.trim().slice(0, 300),
    referencia: r.referencia?.trim().slice(0, 100) || null,
    cantidad_facturada: r.cantidad,
    costo_unitario: Math.round(r.costo * 100) / 100,
  }))
}

/** Lo que se guarda en recepciones.factura_electronica */
export function datosParaGuardar(f: FacturaLeida) {
  return {
    origen: f.origen,
    cufe: f.cufe,
    numero: f.numero,
    nit: f.proveedor.nit,
    subtotal: f.totales.subtotal,
    iva: f.totales.iva,
    cargos: f.totales.cargos,
    descuentos: f.totales.descuentos,
    total: f.totales.total,
    renglones: f.renglones.map(r => ({
      linea: r.linea,
      descripcion: r.descripcion,
      referencia: r.referencia,
      codigo_estandar: r.codigoEstandar,
      marca: r.marca,
      cantidad: r.cantidad,
      unidad: r.unidad,
      costo: r.costoUnitario,
      iva: r.iva,
    })),
  }
}

export interface DatoRenglonGuardado {
  descripcion: string
  referencia: string | null
  marca: string | null
  iva: number | null
}

/**
 * Busca, en lo guardado de la factura, el renglón que corresponde a un renglón pendiente de la recepción (por la
 * referencia y, si no hay, por la descripción). Sirve para llenar el formulario del producto nuevo.
 */
export function datoDeRenglon(guardado: unknown, renglon: { referencia: string | null; descripcion: string }): DatoRenglonGuardado | null {
  if (!guardado || typeof guardado !== 'object') return null
  const lista = (guardado as { renglones?: unknown }).renglones
  if (!Array.isArray(lista)) return null
  const datos = lista.filter((x): x is DatoRenglonGuardado =>
    !!x && typeof x === 'object' && typeof (x as DatoRenglonGuardado).descripcion === 'string')
  const ref = renglon.referencia?.trim()
  return (ref && datos.find(d => d.referencia?.trim() === ref)) ||
    datos.find(d => d.descripcion.trim() === renglon.descripcion.trim()) || null
}
