import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

/**
 * Deja la fecha de revisión (productos.revisado_en) a nombre de quien guardó. Se llama después de guardar con éxito:
 * si esto falla, lo guardado sigue guardado, así que solo devuelve el error (no lanza). De 500 en 500, el máximo de la RPC.
 */
export async function marcarRevisados(supabase: SupabaseClient<Database>, ids: (string | null | undefined)[]): Promise<string | null> {
  const unicos = [...new Set(ids.filter((id): id is string => !!id))]
  for (let i = 0; i < unicos.length; i += 500) {
    const { error } = await supabase.rpc('marcar_productos_revisados', { p_ids: unicos.slice(i, i + 500) })
    // PGRST202: la función aún no está en la base (falta la migración revision_productos); no estorba el guardado
    if (error) return error.code === 'PGRST202' ? null : error.message
  }
  return null
}
