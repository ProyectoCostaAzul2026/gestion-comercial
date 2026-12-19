import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { FacturaElectronicaConfig } from '@/components/modulos/factura-electronica-config'
import { EnvioRealFactura } from '@/components/modulos/envio-real-factura'
import { disponibilidad, type Secretos } from '@/lib/facturacion/servidor'
import type { ConfigFacturacion, Conector, ResolucionFila } from '@/lib/facturacion/motor'

export default async function FacturaElectronicaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [{ data: config, error }, { data: resoluciones }, { data: guardados }, { data: negocio }, { count: simuladas }, { data: nivel }] = await Promise.all([
    supabase.from('facturacion_config').select('*').maybeSingle(),
    supabase.from('facturacion_resoluciones').select('*').order('creada_en', { ascending: false }),
    supabase.rpc('secretos_facturacion_guardados'),
    supabase.from('configuracion_negocio').select('nombre, nit, direccion, telefono, email').limit(1).maybeSingle(),
    supabase.from('facturas_electronicas').select('id', { count: 'exact', head: true }).eq('conector', 'simulado'),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ])

  if (error || !config) {
    return (
      <div className="max-w-2xl space-y-4">
        <EncabezadoPagina titulo="Factura electrónica" atras="/dashboard/configuracion" />
        <p className="text-sm text-suave">Falta activar la factura electrónica en la base de datos (migración factura_electronica_emision).</p>
      </div>
    )
  }

  // Qué falta en cada conector, sin leer los secretos: solo si están guardados
  const presentes: Secretos = Object.fromEntries((guardados ?? []).map((g) => [g.nombre, 'guardado']))
  const conf = config as unknown as ConfigFacturacion
  const estado = Object.fromEntries((['simulado', 'dian', 'siigo'] as Conector[]).map((c) => [c, disponibilidad({ ...conf, conector: c }, presentes)]))

  return (
    <div className="max-w-2xl space-y-6">
      <EncabezadoPagina titulo="Factura electrónica" subtitulo="Solo visible para administradores" atras="/dashboard/configuracion" />
      {'dian_activa' in (config as object) && (
        <EnvioRealFactura dian={!!(config as { dian_activa?: boolean }).dian_activa} siigo={!!(config as { siigo_activa?: boolean }).siigo_activa} dosPasos={nivel?.currentLevel === 'aal2'} />
      )}
      <FacturaElectronicaConfig
        config={conf}
        resoluciones={(resoluciones ?? []) as unknown as ResolucionFila[]}
        guardados={(guardados ?? []).map((g) => ({ nombre: g.nombre, actualizado: g.actualizado }))}
        negocio={negocio ?? null}
        estado={estado as Record<Conector, { disponible: boolean; falta: string[] }>}
        simuladas={simuladas ?? 0}
      />
    </div>
  )
}
