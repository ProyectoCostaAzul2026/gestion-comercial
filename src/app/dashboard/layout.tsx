import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import NavigationShell from '@/components/layout/NavigationShell'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('rol, nombre_completo, foto_url')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) redirect('/acceso?motivo=consulta')
  if (!profile) redirect('/acceso?motivo=perfil')

  return (
    <NavigationShell rol={profile.rol} nombre={profile?.nombre_completo ?? user.email ?? ''} usuarioId={user.id} fotoUrl={profile?.foto_url ?? null}>
      {children}
    </NavigationShell>
  )
}