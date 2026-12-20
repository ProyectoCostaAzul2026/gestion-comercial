import { Bot, MessagesSquare, Plug, Sparkles } from 'lucide-react'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { AsistenteSimulador } from '@/components/modulos/asistente-simulador'
import { AsistenteConfigForm } from '@/components/modulos/asistente-config'
import { WhatsAppConexionConfig } from '@/components/modulos/whatsapp-conexion-config'
import { AsistenteIAConfig } from '@/components/modulos/asistente-ia-config'
import { leerConexionWhatsApp } from '@/lib/asistente/conexion-servidor'
import { leerConfigAsistente } from '@/lib/asistente/motor'

export default async function AsistenteWhatsAppPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard/whatsapp')

  const [{ data: conf }, filaConfig, conexion, guardados, { data: nivel }, estado] = await Promise.all([
    supabase.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    supabase.from('asistente_config').select('*').maybeSingle(),
    // Tabla de la migración integraciones_configurables: se lee aparte para no romper la página sin ella
    supabase.from('whatsapp_conexion').select('conectado, avisos_activo, telefono_id').maybeSingle(),
    supabase.rpc('secretos_whatsapp_guardados'),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    // Solo los nombres de lo que falta; nunca los valores
    leerConexionWhatsApp(),
  ])
  const config = leerConfigAsistente(filaConfig.data)
  // Gasto de la IA en el mes (función de la migración correo_y_asistente_ia; sin ella, no se muestra)
  const gasto = await supabase.rpc('gasto_asistente_ia_mes' as never)
  const llaveIA = ((guardados.data ?? []) as { nombre: string; actualizado: string }[]).find((g) => g.nombre === 'anthropic_api_key')?.actualizado ?? null
  const iaMigrada = !filaConfig.error && filaConfig.data !== null && 'ia_activa' in (filaConfig.data as object)
  const h = await headers()
  const origen = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? 'gestion-comercial-alpha.vercel.app'}`

  return (
    <div className="max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Asistente de WhatsApp" atras="/dashboard/whatsapp" />
      <nav aria-label="Secciones del asistente" className={`grid gap-2 ${iaMigrada ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {[
          { destino: 'conexion', icono: Plug, titulo: 'Conexión' },
          { destino: 'respuestas', icono: Bot, titulo: 'Respuestas' },
          ...(iaMigrada ? [{ destino: 'inteligencia', icono: Sparkles, titulo: 'Asistente IA' }] : []),
          { destino: 'simulador', icono: MessagesSquare, titulo: 'Simulador' },
        ].map(({ destino, icono: Icono, titulo }) => (
          <a key={destino} href={`#${destino}`} className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-linea bg-superficie py-2 text-sm font-semibold text-tinta hover:border-enlace ${iaMigrada ? '' : 'flex-col sm:flex-row'}`}>
            <Icono className="size-5 text-enlace" aria-hidden />{titulo}
          </a>
        ))}
      </nav>
      {conexion.error
        ? <p id="conexion" className="rounded-2xl bg-superficie p-4 text-sm text-suave">La conexión con WhatsApp se configura aquí cuando se aplique la migración integraciones_configurables. Mientras tanto usa las variables de Vercel.</p>
        : <WhatsAppConexionConfig
            inicial={{ conectado: !!conexion.data?.conectado, avisos_activo: !!conexion.data?.avisos_activo, telefono_id: conexion.data?.telefono_id ?? null }}
            guardados={(guardados.data ?? []).map((g) => ({ nombre: g.nombre, actualizado: g.actualizado }))}
            falta={estado.falta}
            dosPasos={nivel?.currentLevel === 'aal2'}
            urlWebhook={`${origen}/api/whatsapp/webhook`} />}
      {filaConfig.error
        ? <p id="respuestas" className="rounded-2xl bg-superficie p-4 text-sm text-suave">Falta activar la configuración en la base de datos (migración bandeja_whatsapp). El simulador usa los valores por defecto.</p>
        : <AsistenteConfigForm inicial={config} limiteDia={Number((filaConfig.data as { limite_dia?: number } | null)?.limite_dia ?? 150)} />}
      {iaMigrada && (
        <AsistenteIAConfig activa={config.iaActiva} presupuesto={config.iaPresupuestoUsd} gastoMes={gasto.error ? null : Number(gasto.data ?? 0)}
          llaveGuardada={llaveIA} dosPasos={nivel?.currentLevel === 'aal2'} />
      )}
      <AsistenteSimulador web={(conf as { web_url?: string | null } | null)?.web_url ?? null} falta={estado.falta} config={config} iaDisponible={iaMigrada && !!llaveIA} />
    </div>
  )
}
