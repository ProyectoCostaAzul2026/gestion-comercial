import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { ProductoForm } from '@/components/modulos/producto-form'
import { BotonAtras } from '@/components/ui/boton-atras'
import { traerTodo } from '@/lib/supabase/traer-todo'
import type { Ubicacion } from '@/lib/mapa'

export default async function EditarProductoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ volver?: string; origen?: string; activar?: string; revisar?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const rutaVolver = sp.volver === 'familia' && sp.origen
    ? `/dashboard/inventario/${sp.origen}/familia`
    : sp.volver === 'por-completar'
      ? '/dashboard/inventario/por-completar'
      : sp.volver === 'revision'
        ? '/dashboard/inventario/revision'
        : `/dashboard/inventario/${id}`
  const forzarActivacion = sp.activar === '1'
  // Revisión del catálogo: el mismo formulario, con el botón «Revisado» al final
  const revision = sp.revisar === '1'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('rol').eq('id', user.id).single()

  const { data: producto, error } = await supabase
    .from('productos')
    .select(`
      id, nombre, descripcion, codigo, categoria_id, marca, ubicacion, precio_venta,
      precio_costo_base, activo, familia_id,
      tiene_iva, iva_incluido, porcentaje_iva, stock_bodega, stock_almacen, stock_minimo,
      prioridad, unidad_medida, imagen_url, imagen_subida, imagen_enlace,
      vender_por_fraccion, medida_venta, cantidad_total_unidad,
      cantidad_minima_venta, precio_por_unidad_medida, peso_unitario_g,
producto_proveedores ( id, proveedor_id, precio_costo, referencia_proveedor, notas, es_costo_base_manual )    `)
    .eq('id', id)
    .single()

  if (error || !producto) notFound()

  // Mapa del local (aparte: sin la migración mapa_local la ubicación se sigue escribiendo a mano)
  const [{ data: categorias }, { data: proveedores }, { data: unidades }, { data: tramos }, mapaUbicaciones, mapaPlantas, asignadas] = await Promise.all([
    supabase.from('categorias_producto').select('id, nombre').order('nombre'),
    supabase.from('proveedores').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('unidades_medida').select('nombre').eq('activo', true).order('orden'),
    supabase.from('precios_cantidad').select('cantidad_minima, precio_unitario').eq('producto_id', id).order('cantidad_minima'),
    traerTodo((desde, hasta) => supabase.from('ubicaciones').select('*').eq('activo', true).order('id').range(desde, hasta)),
    supabase.from('mapa_plantas').select('id, nombre').order('nivel'),
    supabase.from('producto_ubicaciones').select('ubicacion_id, estado').eq('producto_id', id),
  ])
  const mapa = !mapaUbicaciones.error && !mapaPlantas.error && !asignadas.error && (mapaPlantas.data ?? []).length > 0
    ? {
        ubicaciones: (mapaUbicaciones.data ?? []).map(u => ({
          ...u, tipo: u.tipo as Ubicacion['tipo'], area: u.area as Ubicacion['area'], x: u.x == null ? null : Number(u.x), y: u.y == null ? null : Number(u.y),
          z: Number(u.z), ancho: u.ancho == null ? null : Number(u.ancho), fondo: u.fondo == null ? null : Number(u.fondo),
          alto: u.alto == null ? null : Number(u.alto), rotacion: Number(u.rotacion),
        })),
        plantas: mapaPlantas.data ?? [],
        asignadas: asignadas.data ?? [],
      }
    : null

  return (
    <div className="-m-4 md:-m-6">
      <div className="sticky top-[calc(var(--alto-barra,3.5rem)+env(safe-area-inset-top))] z-20 bg-fondo/95 px-2 py-2 backdrop-blur lg:top-0 md:px-4">
        <div className="flex items-center gap-3">
          <BotonAtras href={rutaVolver} />
          <div>
            <h1 className="text-xl font-bold text-tinta">{revision ? 'Revisar producto' : 'Editar producto'}</h1>
            <p className="text-xs text-steel-300">{producto.nombre}</p>
          </div>
        </div>
      </div>
      <div className="max-w-3xl p-4">
        <ProductoForm
          categorias={categorias ?? []}
          proveedores={proveedores ?? []}
          unidades={(unidades ?? []).map(u => u.nombre)}
          empleadoId={user.id}
          producto={{
            ...producto,
            precio_costo_base: producto.precio_costo_base ?? 0,
            proveedores: producto.producto_proveedores ?? [],
          }}
          isSheet={false}
          rol={(profile?.rol as 'empleado' | 'administrador') ?? 'empleado'}
          rutaVolver={rutaVolver}
          forzarActivacion={forzarActivacion}
          revision={revision}
          mapa={mapa}
          preciosCantidad={(tramos ?? []).map(t => ({ cantidad_minima: t.cantidad_minima, precio_unitario: Number(t.precio_unitario) }))}
        />
      </div>
    </div>
  )
}