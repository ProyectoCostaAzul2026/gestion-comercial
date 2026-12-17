import { BotonAtras } from '@/components/ui/boton-atras'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { esAdmin } from '@/lib/permissions'
import { costoParaProducto } from '@/lib/recepcion'
import { datoDeRenglon } from '@/lib/factura-recepcion'
import { RecepcionProductoNuevo } from '@/components/modulos/recepcion-producto-nuevo'

// Crear el producto de un renglón pendiente de la recepción (solo administrador)
export default async function NuevoProductoRecepcionPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [clave: string]: string | string[] | undefined }>
}) {
  const { id } = await params
  const renglonId = (await searchParams).renglon
  const volver = `/dashboard/recepcion/${id}`
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (!esAdmin(perfil?.rol) || typeof renglonId !== 'string') redirect(volver)

  const { data: rec } = await supabase.from('recepciones').select('id, proveedor_id, costos_con_iva, estado, factura_electronica').eq('id', id).maybeSingle()
  if (!rec) notFound()
  const { data: renglon } = await supabase
    .from('recepcion_items')
    .select('id, producto_id, descripcion, referencia, cantidad_facturada, costo_unitario')
    .eq('id', renglonId)
    .eq('recepcion_id', id)
    .maybeSingle()
  if (!renglon || renglon.producto_id || rec.estado !== 'abierta') redirect(volver)

  const [{ data: config }, { data: categorias }, { data: proveedores }, { data: unidades }] = await Promise.all([
    supabase.from('configuracion_negocio').select('margen_default').maybeSingle(),
    supabase.from('categorias_producto').select('id, nombre').order('nombre'),
    supabase.from('proveedores').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('unidades_medida').select('nombre').eq('activo', true).order('orden'),
  ])

  // Si la recepción vino de la factura electrónica, el renglón trae el IVA y a veces la marca: se usan para empezar
  const deFactura = datoDeRenglon(rec.factura_electronica, { referencia: renglon.referencia, descripcion: renglon.descripcion })
  const ivaFactura = deFactura?.iva
  const iva = ivaFactura == null
    ? { tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }
    : { tieneIva: ivaFactura > 0, ivaIncluido: false, porcentajeIva: ivaFactura > 0 ? ivaFactura : 19 }

  // El formulario empieza con el costo sin IVA: el costo del renglón se pasa a esa forma
  const costo = costoParaProducto(Number(renglon.costo_unitario), rec.costos_con_iva, iva)

  return (
    <div className="-m-4 md:-m-6">
      <div className="sticky top-[calc(var(--alto-barra,3.5rem)+env(safe-area-inset-top))] z-20 bg-fondo/95 px-2 py-2 backdrop-blur lg:top-0 md:px-4">
        <div className="flex items-center gap-3">
          <BotonAtras href={volver} />
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-tinta">Nuevo producto de la recepción</h1>
            <p className="truncate text-xs text-steel-300">En la factura: {renglon.descripcion}</p>
          </div>
        </div>
      </div>
      <div className="p-4">
        <RecepcionProductoNuevo
          recepcionId={id}
          renglon={{ id: renglon.id, referencia: renglon.referencia, cantidad_facturada: renglon.cantidad_facturada, costo_unitario: Number(renglon.costo_unitario) }}
          categorias={categorias ?? []}
          proveedores={proveedores ?? []}
          unidades={(unidades ?? []).map(u => u.nombre)}
          empleadoId={user.id}
          margenDefault={config?.margen_default != null ? Number(config.margen_default) * 100 : 40}
          nuevoInicial={{
            nombre: renglon.descripcion,
            proveedorId: rec.proveedor_id,
            precioCosto: costo,
            referencia: renglon.referencia ?? undefined,
            stockDesdeRecepcion: true,
            ...iva,
            ...(deFactura?.marca ? { marca: deFactura.marca } : {}),
          }}
        />
      </div>
    </div>
  )
}
