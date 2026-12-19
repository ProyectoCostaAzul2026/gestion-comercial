import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { COOKIE_TEMA, leerTema } from '@/lib/tema'
import { MiPerfilForm } from '@/components/modulos/mi-perfil-form'
import { VerificacionDosPasos } from '@/components/modulos/verificacion-dos-pasos'

export default async function MiPerfilPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfil } = await supabase
    .from('profiles')
    .select('id, nombre_completo, email, telefono, rol, foto_url')
    .eq('id', user.id)
    .single()

  if (!perfil) redirect('/dashboard')

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-2xl font-bold text-tinta md:text-3xl">Mi perfil</h1>
      <MiPerfilForm perfil={perfil as any} temaInicial={leerTema((await cookies()).get(COOKIE_TEMA)?.value)}>
        <VerificacionDosPasos />
      </MiPerfilForm>
    </div>
  )
}
