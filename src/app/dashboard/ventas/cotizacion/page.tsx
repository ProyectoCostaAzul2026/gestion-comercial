import { createClient } from '@/lib/supabase/server'
import { ordenarTramos, type TramoPrecio } from '@/lib/precios-cantidad'
import { redirect } from 'next/navigation'
import { BotonAtras } from '@/components/ui/boton-atras'
import { CotizacionForm, type CotizacionDesdeWeb } from '@/components/modulos/cotizacion-form'
import { CAMPOS_PEDIDO_WEB, type PedidoWeb } from '@/lib/pedidos-web'

export default async function CotizacionPage({ searchParams }: { searchParams: Promise<{ pedido?: string }> }) {
  const { pedido } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: catalogo }, { data: config }] = await Promise.all([
    supabase.from('servicios').select('id, nombre, descripcion, precio').eq('activo', true).order('nombre'),
    supabase.from('configuracion_negocio').select('nombre, nit, direccion, telefono, ciudad, regimen, mensaje_pie, logo_url, whatsapp_negocio, max_descuento_porcentaje').single(),
  ])

  // Cotización pedida desde la página web (?pedido=)
  const desdeWeb = pedido && /^[0-9a-f-]{36}$/i.test(pedido) ? await cargarCotizacionWeb(supabase, pedido) : null

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <BotonAtras href="/dashboard/ventas" />
        <h1 className="text-2xl font-bold text-tinta">Nueva <span className="text-brand-yellow">Cotización</span></h1>
      </div>
      <CotizacionForm
        catalogo={catalogo ?? []}
        config={config as any}
        maxDescuentoPct={(config as any)?.max_descuento_porcentaje ?? 0.10}
        desdeWeb={desdeWeb}
      />
    </div>
  )
}
async function cargarCotizacionWeb(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<CotizacionDesdeWeb | null> {
  const { data } = await supabase.from('pedidos_web').select(CAMPOS_PEDIDO_WEB).eq('id', id).maybeSingle()
  const p = data as unknown as PedidoWeb | null
  if (!p || p.tipo !== 'cotizacion' || !['recibido', 'cotizada'].includes(p.estado)) return null
  const ids = [...new Set(p.items.map(i => i.producto_id))]
  const [{ data: productos }, { data: promociones }] = await Promise.all([
    supabase.from('productos')
      .select('id, nombre, codigo, precio_venta, stock_almacen, tiene_iva, iva_incluido, porcentaje_iva, imagen_url, vender_por_fraccion, medida_venta, cantidad_minima_venta, precio_por_unidad_medida, precios_cantidad(cantidad_minima, precio_unitario), precios_fraccion(cantidad_minima, precio_unitario)')
      .in('id', ids),
    supabase.rpc('promociones_vigentes', { p_productos: ids }),
  ])
  const promocionDe = new Map((promociones ?? []).map(f => [f.producto_id, f.promocion]))
  return {
    pedido: p,
    productos: (productos ?? []).map(pr => ({
      ...pr,
      promocion: promocionDe.get(pr.id) ?? null,
      precios_cantidad: ordenarTramos((pr.precios_cantidad ?? []) as TramoPrecio[]),
      precios_fraccion: ordenarTramos((pr.precios_fraccion ?? []) as TramoPrecio[]),
    })) as unknown as CotizacionDesdeWeb['productos'],
  }
}
