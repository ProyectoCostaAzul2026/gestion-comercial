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
    <div>
      <div className="mb-6 relative py-1">
        <h1 className="text-2xl font-bold text-tinta md:text-3xl">Mi perfil</h1>
        <p className="mt-0.5 text-xs text-steel-300">Tu información de cuenta</p>
      </div>
      <MiPerfilForm perfil={perfil as any} temaInicial={leerTema((await cookies()).get(COOKIE_TEMA)?.value)} />
      <div className="mt-6 max-w-md"><VerificacionDosPasos /></div>
      <section className="mt-6 max-w-md space-y-1 rounded-2xl border border-linea bg-superficie p-4">
        <h2 className="text-base font-bold text-tinta">Avisos por voz</h2>
        <p className="text-sm text-suave">
          El equipo dice en voz alta los pagos confirmados y cuando un cliente pide un asesor por WhatsApp. Queda activado
          en este equipo: al abrir la app, arranca con el primer toque en la pantalla.
        </p>
        <BotonVozPagos />
      </section>
    </div>
  )
}