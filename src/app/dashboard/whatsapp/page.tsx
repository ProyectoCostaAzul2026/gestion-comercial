import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Settings } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { buttonVariants } from '@/components/ui/button'
import { BandejaWhatsApp } from '@/components/modulos/bandeja-whatsapp'
import { BotonVozPagos } from '@/components/ui/boton-voz-pagos'
import { configWhatsApp } from '@/lib/asistente/whatsapp-api'
import type { ConversacionBandeja } from '@/lib/asistente/bandeja'

export default async function BandejaWhatsAppPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  const esAdmin = perfil?.rol === 'administrador'

  const { data, error } = await supabase.from('asistente_conversaciones')
    .select('telefono, nombre, consentimiento, baja, humano_hasta, atendida_por, pide_asesor_en, ultimo_mensaje_en, ultimo_entrante_en, atendida:profiles!asistente_conversaciones_atendida_por_fkey(nombre_completo)')
    .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false })
    .limit(100)
  // Solo los nombres de lo que falta; nunca los valores
  const { config, falta } = configWhatsApp(process.env)

  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="WhatsApp"
        subtitulo="Conversaciones del número del negocio: toma las que piden un asesor y respóndelas desde aquí."
        acciones={esAdmin ? (
          <Link href="/dashboard/whatsapp/asistente" className={buttonVariants({ variant: 'outline', size: 'sm' })}><Settings className="size-4" aria-hidden />Asistente</Link>
        ) : undefined}
      />
      <BotonVozPagos />
      {error ? (
        <p className="rounded-2xl bg-superficie p-4 text-sm text-suave">
          Falta activar la bandeja en la base de datos (migración bandeja_whatsapp).
        </p>
      ) : (
        <BandejaWhatsApp yo={user.id} esAdmin={esAdmin} conectado={!!config} falta={falta}
          inicial={(data ?? []) as unknown as ConversacionBandeja[]} />
      )}
    </div>
  )
}
