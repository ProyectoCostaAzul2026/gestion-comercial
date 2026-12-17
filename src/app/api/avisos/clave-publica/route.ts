import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio, obtenerClavesVapid } from '@/lib/avisos/enviar'

export const dynamic = 'force-dynamic'

/**
 * Clave pública de Web Push para que el navegador se suscriba. No es secreta, pero solo se entrega con sesión de un
 * usuario activo. La primera vez genera y guarda las claves en la base (ver obtenerClavesVapid).
 */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ estado: 'no_autorizado' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo) return NextResponse.json({ estado: 'no_autorizado' }, { status: 403 })

  const servicio = clienteServicio()
  const claves = servicio ? await obtenerClavesVapid(servicio) : null
  if (!claves) return NextResponse.json({ estado: 'no_configurado' }, { status: 503 })
  return NextResponse.json({ estado: 'ok', clave: claves.publica }, { headers: { 'Cache-Control': 'no-store' } })
}
