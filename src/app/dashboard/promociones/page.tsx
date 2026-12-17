import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PromocionesDatos } from '@/components/modulos/promociones-datos'

export default async function PromocionesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  return <PromocionesDatos />
}
