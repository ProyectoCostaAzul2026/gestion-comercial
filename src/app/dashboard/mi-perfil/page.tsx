import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { COOKIE_TEMA, leerTema } from '@/lib/tema'
import { MiPerfilForm } from '@/components/modulos/mi-perfil-form'
import { VerificacionDosPasos } from '@/components/modulos/verificacion-dos-pasos'
import { BotonVozPagos } from '@/components/ui/boton-voz-pagos'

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
      <section className="grid items-center gap-4 rounded-2xl border border-linea bg-superficie p-4 sm:grid-cols-[1fr_auto] sm:p-5">
        <div>
          <h2 className="mb-1 text-lg font-bold text-tinta">Avisos por voz</h2>
          <p className="text-sm text-suave">
            Escucha los pagos confirmados y las solicitudes de asesor por WhatsApp. La preferencia se guarda en este equipo y la voz se inicia con el primer toque al abrir la app.
          </p>
        </div>
        <BotonVozPagos compacto className="justify-center rounded-xl border border-linea bg-superficie-2 px-4 aria-pressed:border-entra/40 aria-pressed:text-entra" />
      </section>
    </div>
  )
}
