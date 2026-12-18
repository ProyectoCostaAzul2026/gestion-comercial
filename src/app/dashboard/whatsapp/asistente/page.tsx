import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { AsistenteSimulador } from '@/components/modulos/asistente-simulador'
import { AsistenteConfigForm } from '@/components/modulos/asistente-config'
import { configWhatsApp } from '@/lib/asistente/whatsapp-api'
import { leerConfigAsistente } from '@/lib/asistente/motor'

export default async function AsistenteWhatsAppPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard/whatsapp')

  const [{ data: conf }, filaConfig] = await Promise.all([
    supabase.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    supabase.from('asistente_config').select('*').maybeSingle(),
  ])
  // Solo los nombres de lo que falta; nunca los valores
  const { falta } = configWhatsApp(process.env)
  const config = leerConfigAsistente(filaConfig.data)

  return (
    <div className="max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Asistente de WhatsApp" subtitulo="Cómo responde el asistente y simulador para probarlo" atras="/dashboard/whatsapp" />
      {filaConfig.error
        ? <p className="rounded-2xl bg-superficie p-4 text-sm text-suave">Falta activar la configuración en la base de datos (migración bandeja_whatsapp). El simulador usa los valores por defecto.</p>
        : <AsistenteConfigForm inicial={config} limiteDia={Number((filaConfig.data as { limite_dia?: number } | null)?.limite_dia ?? 150)} />}
      <AsistenteSimulador web={(conf as { web_url?: string | null } | null)?.web_url ?? null} falta={falta} config={config} />
    </div>
  )
}
