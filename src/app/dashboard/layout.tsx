import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import NavigationShell from '@/components/layout/NavigationShell'
import { AceptarPoliticas } from '@/components/modulos/aceptar-politicas'
import { VERSION_POLITICAS_SISTEMA } from '@/lib/legal'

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

  // Políticas aceptadas (migración legal_tienda_y_sistema); si la columna aún no existe, no se pide nada
  const politicas = await supabase.from('profiles').select('politicas_version').eq('id', user.id).maybeSingle()
  const debeAceptar = !politicas.error && (politicas.data as { politicas_version?: string | null } | null)?.politicas_version !== VERSION_POLITICAS_SISTEMA

  return (
    <NavigationShell rol={profile.rol} nombre={profile?.nombre_completo ?? user.email ?? ''} usuarioId={user.id} fotoUrl={profile?.foto_url ?? null}>
      {children}
      {debeAceptar && <AceptarPoliticas />}
    </NavigationShell>
  )
}