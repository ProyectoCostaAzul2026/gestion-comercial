import { createClient } from '@/lib/supabase/server'
import { ordenarTramos, type TramoPrecio } from '@/lib/precios-cantidad'
import { redirect } from 'next/navigation'
import { VentasParalelas } from '@/components/modulos/ventas-paralelas'
import { COLUMNAS_VENTA_EN_CURSO, type VentaEnCurso } from '@/lib/ventas-en-curso'
import { CAMPOS_PAGO_PEDIDO_WEB, CAMPOS_PEDIDO_WEB, ESTADOS_PARA_VENDER, type PedidoWeb } from '@/lib/pedidos-web'
import type { PedidoParaVender } from '@/components/modulos/ventas-paralelas'
import { CAMPOS_PRODUCTO_VENTA } from '@/lib/campos-venta'

export default async function NuevaVentaPage({ searchParams }: { searchParams: Promise<{ venta?: string; pedido?: string }> }) {
  const { venta, pedido } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [
    { data: clienteGeneral },
    { data: catalogo },
    { data: config },
    { data: guardadas },
    { data: vendedores },
  ] = await Promise.all([
    supabase
      .from('clientes')
      .select('id, nombre, telefono, nit_cc, email, es_cliente_generico')
      .eq('es_cliente_generico', true)
      .single(),
    supabase
      .from('servicios')
      .select('id, nombre, descripcion, precio')
      .eq('activo', true)
      .order('nombre'),
    supabase
      .from('configuracion_negocio')
      .select('max_descuento_porcentaje, whatsapp_negocio')
      .single(),
    // Ventas paralelas abiertas o en borrador de quien vende (si la tabla aún no existe, se vende como siempre)
    supabase
      .from('ventas_en_curso')
      .select(COLUMNAS_VENTA_EN_CURSO)
      .eq('vendedor_id', user.id)
      .in('estado', ['abierta', 'borrador'])
      .order('creado_en'),
    supabase
      .from('profiles')
      .select('id, nombre_completo')
      .eq('activo', true)
      .order('nombre_completo'),
  ])

  if (!clienteGeneral) redirect('/dashboard/ventas')

  // Venta desde un pedido de la página web (?pedido=): sus productos con los datos que la venta necesita hoy
  // undefined: no viene de un pedido; null: el pedido no existe o ya no se puede vender
  const pedidoWeb = !pedido ? undefined : /^[0-9a-f-]{36}$/i.test(pedido) ? await cargarPedido(supabase, pedido) : null

  return (
    <VentasParalelas
      usuarioId={user.id}
      guardadas={(guardadas as unknown as VentaEnCurso[]) ?? []}
      abrir={venta}
      pedidoWeb={pedidoWeb}
      vendedores={vendedores ?? []}
      clienteGeneral={clienteGeneral}
      catalogo={catalogo ?? []}
      maxDescuentoPct={(config as any)?.max_descuento_porcentaje ?? 0.10}
      whatsappNegocio={(config as any)?.whatsapp_negocio ?? null}
    />
  )
}

async function cargarPedido(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<PedidoParaVender | null> {
  const [{ data }, pago] = await Promise.all([
    supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB).eq('id', id).maybeSingle(),
    // Pago en línea (migración pagos_en_linea); sin ella, el pedido sale sin pago
    supabase.from('pedidos_web').select(CAMPOS_PAGO_PEDIDO_WEB).eq('id', id).maybeSingle(),
  ])
  const p = data ? ({ ...(data as unknown as PedidoWeb), ...(pago.error ? {} : (pago.data as Partial<PedidoWeb> | null) ?? {}) }) : null
  if (!p || p.tipo !== 'pedido' || p.venta_id || !ESTADOS_PARA_VENDER.includes(p.estado)) return null
  const ids = [...new Set(p.items.map(i => i.producto_id))]
  const [{ data: productos }, { data: promociones }] = await Promise.all([
    supabase.from('productos').select(CAMPOS_PRODUCTO_VENTA).in('id', ids),
    // Promoción vigente de cada producto: la venta la cobra igual que el pedido web
    supabase.rpc('promociones_vigentes', { p_productos: ids }),
  ])
  const promocionDe = new Map((promociones ?? []).map(f => [f.producto_id, f.promocion]))
  return {
    pedido: p,
    productos: (productos ?? []).map(pr => {
      const { precios_cantidad, precios_fraccion, ...resto } = pr as typeof pr & Record<'precios_cantidad' | 'precios_fraccion', TramoPrecio[] | null>
      return {
        ...resto,
        precios_cantidad: ordenarTramos(precios_cantidad ?? []),
        precios_fraccion: ordenarTramos(precios_fraccion ?? []),
        promocion: promocionDe.get(resto.id) ?? null,
      }
    }) as unknown as PedidoParaVender['productos'],
  }
}
