// Dirección y clave pública de Supabase, para el navegador y el servidor.
//
// Supabase reemplaza la clave "anon" (JWT) por la clave publicable (sb_publishable_...). La app usa la nueva si está
// configurada y, si no, la anterior, para poder cambiar de clave en Vercel sin tocar el código ni dejar la app caída.
// Las variables NEXT_PUBLIC_ se escriben completas para que Next.js las incluya en el paquete del navegador.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!

export const SUPABASE_CLAVE_PUBLICA = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!
