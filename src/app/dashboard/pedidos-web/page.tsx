import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { BotonVozPagos } from '@/components/ui/boton-voz-pagos'
import { PedidosWebPanel } from '@/components/modulos/pedidos-web-panel'
import { AvisosCelular } from '@/components/modulos/avisos-celular'
import { bogotaEnDias } from '@/lib/fechas'
import { CAMPOS_PAGO_PEDIDO_WEB, CAMPOS_PEDIDO_WEB, CAMPOS_UBICACION_PEDIDO_WEB, type PedidoWeb } from '@/lib/pedidos-web'

export default async function PedidosWebPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  const esAdmin = perfil?.rol === 'administrador'

  // La tabla nace con la migración web_etapa5_pedidos, posterior a los tipos generados en algunas ramas.
  // Lo que cada rol ve lo decide la base (RLS): el empleado solo ve pedidos ya aceptados.
  const desde = `${bogotaEnDias(-30)}T00:00:00-05:00`
  const [abiertos, cerrados, { data: config }, ubicaciones, pagos, pagosConfig] = await Promise.all([
    supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB)
      .in('estado', ['recibido', 'cotizada', 'aceptado', 'alistamiento', 'listo', 'venta_anulada'])
      .order('creado_en').limit(300),
    supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB)
      .in('estado', ['entregado', 'cancelado']).gte('actualizado_en', desde)
      .order('actualizado_en', { ascending: false }).limit(200),
    supabase.from('configuracion_negocio').select('nombre').single(),
    // Solo los domicilios guardan ubicación. Si la columna aún no existe, la consulta falla y se sigue sin ella.
    supabase.from('pedidos_web').select(CAMPOS_UBICACION_PEDIDO_WEB)
      .eq('entrega', 'domicilio').not('cliente_lat', 'is', null)
      .gte('creado_en', `${bogotaEnDias(-60)}T00:00:00-05:00`).limit(500),
    // Pago en línea (migración pagos_en_linea): si aún no existe, los pedidos salen sin pago
    supabase.from('pedidos_web').select(CAMPOS_PAGO_PEDIDO_WEB).neq('pago_estado', 'sin_pago')
      .gte('creado_en', `${bogotaEnDias(-60)}T00:00:00-05:00`).limit(500),
    supabase.from('pagos_config').select('activo, llave_publica').maybeSingle(),
  ])
  const pagoDe = new Map(
    pagos.error ? [] : ((pagos.data ?? []) as unknown as Pick<PedidoWeb, 'id' | 'pago_estado' | 'pago_monto' | 'pago_referencia' | 'pago_metodo'>[])
      .map(u => [u.id, u] as const),
  )
  const cfgPago = pagosConfig.error ? null : (pagosConfig.data as { activo?: boolean; llave_publica?: string | null } | null)
  const pagoEnLinea = !!(cfgPago?.activo && cfgPago.llave_publica)

  const ubicacionDe = new Map(
    ubicaciones.error ? [] : ((ubicaciones.data ?? []) as unknown as Pick<PedidoWeb, 'id' | 'cliente_lat' | 'cliente_lng' | 'distancia_km' | 'zona_por'>[])
      .map(u => [u.id, u] as const),
  )
  const pedidos = ([...(abiertos.data ?? []), ...(cerrados.data ?? [])] as unknown as PedidoWeb[])
    .map(p => ({ ...p, ...ubicacionDe.get(p.id), ...pagoDe.get(p.id) }))

  const error = abiertos.error ?? cerrados.error
  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Pedidos web"
        subtitulo={esAdmin
          ? 'Lo que los clientes envían desde la página: acéptalo, alístalo y conviértelo en venta.'
          : 'Pedidos aceptados para alistar y entregar.'}
      />
      {esAdmin && <AvisosCelular />}
      <BotonVozPagos />
      {error ? (
        <p className="rounded-2xl border border-brand-yellow/30 bg-brand-yellow/10 p-4 text-sm text-tinta">
          No se pudieron cargar los pedidos. Vuelve a intentarlo en unos minutos.
        </p>
      ) : (
        <PedidosWebPanel
          pedidos={pedidos}
          esAdmin={esAdmin}
          negocio={(config as { nombre?: string } | null)?.nombre ?? 'la ferretería'}
          pagoEnLinea={pagoEnLinea}
        />
      )}
    </div>
  )
}
