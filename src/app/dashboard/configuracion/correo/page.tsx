import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { CorreoConfig, type CorreoInicial } from '@/components/modulos/correo-config'
import { faltaCorreo } from '@/lib/correo/servidor'

export default async function CorreoPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  // Tabla de la migración correo_y_asistente_ia: sin ella se avisa en vez de romper la página
  const [{ data, error }, guardados, { data: nivel }] = await Promise.all([
    supabase.from('correo_config' as never).select('activo, servidor, puerto, usuario, remitente_nombre, responder_a, enviar_facturas').maybeSingle(),
    supabase.rpc('secretos_correo_guardados' as never),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ])
  const inicial = data as CorreoInicial | null
  const clave = ((guardados.data ?? []) as { nombre: string; actualizado: string }[]).find((g) => g.nombre === 'correo_clave')?.actualizado ?? null
  return (
    <div className="max-w-2xl space-y-4">
      <EncabezadoPagina titulo="Correo del sistema" subtitulo="Cuenta con la que salen las facturas electrónicas por correo" atras="/dashboard/configuracion" />
      {error || !inicial
        ? <p className="rounded-2xl bg-superficie p-4 text-sm text-suave">El correo se configura aquí cuando se aplique la migración correo_y_asistente_ia.</p>
        : <CorreoConfig inicial={inicial} claveGuardada={clave} falta={faltaCorreo(inicial, !!clave)} dosPasos={nivel?.currentLevel === 'aal2'} correoPropio={user.email ?? null} />}
    </div>
  )
}
