import { createBrowserClient } from '@supabase/ssr'
import { Database } from './database.types'
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from './claves'

export function createClient() {
  return createBrowserClient<Database>(
    SUPABASE_URL,
    SUPABASE_CLAVE_PUBLICA
  )
}