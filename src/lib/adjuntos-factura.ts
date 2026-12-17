// Sin importaciones de otros archivos del proyecto: así lo pueden probar las pruebas de Node (tests/).

/**
 * Fotos o PDF de la factura del proveedor, adjuntos a una recepción de mercancía. Van al bucket privado `facturas`
 * (no se ven sin sesión), en recepciones/<id de la recepción>/. Las fotos se reducen en el navegador a un tamaño que
 * deja leer la factura; los PDF se suben tal cual. La lista queda en recepciones.adjuntos (adjuntar_archivo_recepcion).
 */

export const BUCKET_FACTURAS = 'facturas'
/** Lo más que acepta el bucket por archivo */
export const MAX_ADJUNTO_BYTES = 5 * 1024 * 1024
/** Lo más que se acepta de una foto original (las de celular rondan 3 a 12 MB) */
export const MAX_FOTO_ORIGINAL_BYTES = 25 * 1024 * 1024
export const MAX_ADJUNTOS = 10

/** 2000 px de lado mayor: se leen las letras pequeñas de una factura y pesa entre 300 y 900 KB */
export const PERFIL_FOTO_FACTURA = { lado: 2000, calidad: 0.82, transparencia: false }

/** "120 KB", "1,2 MB" (igual que formatoPeso de imagenes.ts) */
export function pesoTexto(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export interface AdjuntoRecepcion {
  ruta: string
  nombre: string
  tipo: string
  peso: number
  por: string | null
  en: string
}

/** Lee recepciones.adjuntos sin confiar en su forma (antes de la migración no existe) */
export function leerAdjuntos(valor: unknown): AdjuntoRecepcion[] {
  if (!Array.isArray(valor)) return []
  return valor
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && typeof (a as { ruta?: unknown }).ruta === 'string')
    .map(a => ({
      ruta: String(a.ruta),
      nombre: typeof a.nombre === 'string' && a.nombre ? a.nombre : 'Factura',
      tipo: typeof a.tipo === 'string' ? a.tipo : '',
      peso: Number(a.peso) || 0,
      por: typeof a.por === 'string' ? a.por : null,
      en: typeof a.en === 'string' ? a.en : '',
    }))
}

export const esPdf = (tipo: string) => tipo === 'application/pdf'

/** Revisa el archivo antes de procesarlo; devuelve el error para mostrar o null */
export function validarAdjunto(archivo: { type: string; size: number }): string | null {
  if (esPdf(archivo.type)) {
    return archivo.size > MAX_ADJUNTO_BYTES
      ? `El PDF pesa ${pesoTexto(archivo.size)}; el máximo es ${pesoTexto(MAX_ADJUNTO_BYTES)}`
      : null
  }
  if (!archivo.type.startsWith('image/')) return 'Solo se aceptan fotos o PDF'
  if (archivo.size > MAX_FOTO_ORIGINAL_BYTES) return `La foto pesa ${pesoTexto(archivo.size)}; el máximo es ${pesoTexto(MAX_FOTO_ORIGINAL_BYTES)}`
  return null
}

/** Ruta del archivo en el bucket: recepciones/<recepción>/<id único>.<ext> */
export function rutaAdjunto(recepcionId: string, tipo: string, id: string): string {
  const ext = esPdf(tipo) ? 'pdf' : tipo === 'image/webp' ? 'webp' : tipo === 'image/png' ? 'png' : 'jpg'
  return `recepciones/${recepcionId}/${id}.${ext}`
}

/** Nombre que se muestra: el del archivo sin la extensión, o "Página N" para fotos de cámara sin nombre útil */
export function nombreAdjunto(nombreArchivo: string, numero: number): string {
  const base = nombreArchivo.replace(/\.[a-z0-9]{2,5}$/i, '').trim()
  if (!base || /^(image|img|photo|foto|pxl|dsc|camera)[\s_-]?\d/i.test(base) || /^\d+$/.test(base)) return `Página ${numero}`
  return base.slice(0, 120)
}
