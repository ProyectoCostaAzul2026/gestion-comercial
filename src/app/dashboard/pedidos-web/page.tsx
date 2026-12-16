import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { PedidosWebPanel } from '@/components/modulos/pedidos-web-panel'
import { bogotaEnDias } from '@/lib/fechas'
import { CAMPOS_PEDIDO_WEB, type PedidoWeb } from '@/lib/pedidos-web'

export default async function PedidosWebPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  const esAdmin = perfil?.rol === 'administrador'

  // La tabla nace con la migración web_etapa5_pedidos, posterior a los tipos generados en algunas ramas.
  // Lo que cada rol ve lo decide la base (RLS): el empleado solo ve pedidos ya aceptados.
  const desde = `${bogotaEnDias(-30)}T00:00:00-05:00`
  const [abiertos, cerrados, { data: config }] = await Promise.all([
    supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB)
      .in('estado', ['recibido', 'cotizada', 'aceptado', 'alistamiento', 'listo'])
      .order('creado_en').limit(300),
    supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB)
      .in('estado', ['entregado', 'cancelado']).gte('actualizado_en', desde)
      .order('actualizado_en', { ascending: false }).limit(200),
    supabase.from('configuracion_negocio').select('nombre').single(),
  ])

  const error = abiertos.error ?? cerrados.error
  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Pedidos web"
        subtitulo={esAdmin
          ? 'Lo que los clientes envían desde la página: acéptalo, alístalo y conviértelo en venta.'
          : 'Pedidos aceptados para alistar y entregar.'}
      />
      {error ? (
        <p className="rounded-2xl border border-brand-yellow/30 bg-brand-yellow/10 p-4 text-sm text-tinta">
          Los pedidos de la página todavía no están activados en la base de datos.
          <span className="mt-1 block text-xs text-steel-300">Detalle: {error.message}</span>
        </p>
      ) : (
        <PedidosWebPanel
          pedidos={[...(abiertos.data ?? []), ...(cerrados.data ?? [])] as unknown as PedidoWeb[]}
          esAdmin={esAdmin}
          negocio={(config as { nombre?: string } | null)?.nombre ?? 'la ferretería'}
        />
      )}
    </div>
  )
}
