import type { SupabaseClient } from '@supabase/supabase-js'
import { formatoPeso, reducirImagen } from './imagenes'
import {
  BUCKET_FACTURAS, MAX_ADJUNTO_BYTES, PERFIL_FOTO_FACTURA, esPdf, leerAdjuntos, nombreAdjunto, rutaAdjunto, validarAdjunto,
  type AdjuntoRecepcion,
} from './adjuntos-factura'

/** Sube el archivo (la foto reducida) y lo agrega a la recepción. Si no se puede agregar, borra lo subido. */
export async function subirAdjuntoRecepcion(
  supabase: SupabaseClient, recepcionId: string, archivo: File, numero: number,
): Promise<AdjuntoRecepcion[]> {
  const error = validarAdjunto(archivo)
  if (error) throw new Error(error)
  let cuerpo: Blob = archivo
  let tipo = archivo.type
  if (!esPdf(tipo)) {
    const r = await reducirImagen(archivo, PERFIL_FOTO_FACTURA)
    cuerpo = r.blob
    tipo = r.tipo
  }
  if (cuerpo.size > MAX_ADJUNTO_BYTES) throw new Error(`El archivo todavía pesa ${formatoPeso(cuerpo.size)}; prueba con otra foto`)
  const ruta = rutaAdjunto(recepcionId, tipo, crypto.randomUUID())
  const { error: errSubida } = await supabase.storage.from(BUCKET_FACTURAS).upload(ruta, cuerpo, { contentType: tipo, upsert: false })
  if (errSubida) throw new Error(errSubida.message)
  const { data, error: errLista } = await supabase.rpc('adjuntar_archivo_recepcion', {
    p_recepcion_id: recepcionId, p_ruta: ruta, p_nombre: nombreAdjunto(archivo.name, numero), p_tipo: tipo, p_peso: cuerpo.size,
  })
  if (errLista) {
    await supabase.storage.from(BUCKET_FACTURAS).remove([ruta])
    throw new Error(errLista.code === 'PGRST202' ? 'Falta activar los adjuntos en la base de datos (migración recepcion_adjuntos_factura)' : errLista.message)
  }
  return leerAdjuntos(data)
}

/** Quita el archivo de la recepción y lo borra del bucket */
export async function quitarAdjuntoRecepcion(supabase: SupabaseClient, recepcionId: string, ruta: string): Promise<AdjuntoRecepcion[]> {
  const { data, error } = await supabase.rpc('quitar_archivo_recepcion', { p_recepcion_id: recepcionId, p_ruta: ruta })
  if (error) throw new Error(error.message)
  // Si el borrado del archivo falla, ya no aparece en la recepción; queda en el bucket hasta una limpieza
  await supabase.storage.from(BUCKET_FACTURAS).remove([ruta])
  return leerAdjuntos(data)
}
