import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { AsistenteSimulador, type ConversacionReal } from '@/components/modulos/asistente-simulador'
import { configWhatsApp } from '@/lib/asistente/whatsapp-api'

export default async function AsistenteWhatsAppPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [{ data: conf }, conversaciones] = await Promise.all([
    supabase.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    supabase.from('asistente_conversaciones')
      .select('telefono, nombre, consentimiento, baja, humano_hasta, ultimo_mensaje_en, mensajes_dia')
      .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
      .limit(40),
  ])
  // Solo los nombres de lo que falta; nunca los valores
  const { falta } = configWhatsApp(process.env)

  return (
    <div className="max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Asistente de WhatsApp" subtitulo="Simulador y conversaciones del número del negocio" />
      <AsistenteSimulador
        web={(conf as { web_url?: string | null } | null)?.web_url ?? null}
        falta={falta}
        conversaciones={conversaciones.error ? null : ((conversaciones.data ?? []) as ConversacionReal[])}
      />
    </div>
  )
}
