import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { PagosEnLineaConfig, type QrFijoConfig } from '@/components/modulos/pagos-en-linea-config'
import { pagosDisponibles, type ConfigPagos } from '@/lib/pagos/wompi'

export default async function PagosEnLineaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [{ data: config, error }, { data: guardados }, { data: negocio }, { data: qrs }, { data: nivel }] = await Promise.all([
    supabase.from('pagos_config').select('activo, llave_publica').maybeSingle(),
    supabase.rpc('secretos_pagos_guardados'),
    supabase.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    // Columna de la migración cobros_mostrador: se lee aparte para no romper la página sin ella
    supabase.from('pagos_config').select('qr_fijos').maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ])
  if (error || !config) {
    return (
      <div className="max-w-2xl space-y-4">
        <EncabezadoPagina titulo="Pago en línea" atras="/dashboard/configuracion" />
        <p className="text-sm text-suave">Falta activar el pago en línea en la base de datos (migración pagos_en_linea).</p>
      </div>
    )
  }
  const presentes = Object.fromEntries((guardados ?? []).map((g) => [g.nombre, 'guardado']))
  const h = await headers()
  const origen = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? 'gestion-comercial-alpha.vercel.app'}`
  return (
    <div className="max-w-2xl space-y-6">
      <EncabezadoPagina titulo="Pago en línea" subtitulo="Wompi para los pedidos de la tienda y cobro con QR en el mostrador" atras="/dashboard/configuracion" />
      <PagosEnLineaConfig
        config={config as ConfigPagos}
        guardados={(guardados ?? []).map((g) => ({ nombre: g.nombre, actualizado: g.actualizado }))}
        estado={pagosDisponibles({ ...(config as ConfigPagos), activo: true }, presentes)}
        urlEventos={`${origen}/api/pagos/wompi/eventos`}
        tienda={(negocio as { web_url?: string | null } | null)?.web_url ?? null}
        qrFijos={Array.isArray((qrs as { qr_fijos?: unknown } | null)?.qr_fijos) ? (qrs as unknown as { qr_fijos: QrFijoConfig[] }).qr_fijos : []}
        dosPasos={nivel?.currentLevel === 'aal2'}
      />
    </div>
  )
}
