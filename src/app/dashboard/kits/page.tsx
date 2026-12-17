import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { KitsPanel, type KitAdmin } from '@/components/modulos/kits-panel'
import { pisoProducto } from '@/lib/kits'

export default async function KitsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  // El descuento y el banner llegan con sql/kits_descuento.sql: mientras no esté aplicada, se leen los kits sin ellos
  const conDescuento = await supabase
    .from('kits')
    .select(`
      id, nombre, slug, descripcion, imagen_url, activo, publicado_web, orden, descuento_pct, banner,
      kit_productos(cantidad, orden, productos(id, nombre, codigo, imagen_url, precio_venta, activo, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva))
    `)
    .order('orden')
    .order('nombre')
  const sinDescuento = conDescuento.error
    ? await supabase
      .from('kits')
      .select(`
        id, nombre, slug, descripcion, imagen_url, activo, publicado_web, orden,
        kit_productos(cantidad, orden, productos(id, nombre, codigo, imagen_url, precio_venta, activo, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva))
      `)
      .order('orden')
      .order('nombre')
    : null
  const descuentoDisponible = !conDescuento.error
  const data = descuentoDisponible
    ? conDescuento.data
    : (sinDescuento?.data ?? []).map(k => ({ ...k, descuento_pct: 0, banner: false }))
  const error = descuentoDisponible ? null : sinDescuento?.error

  const kits: KitAdmin[] = (data ?? []).map(k => ({
    id: k.id,
    nombre: k.nombre,
    slug: k.slug,
    descripcion: k.descripcion,
    imagen_url: k.imagen_url,
    activo: k.activo,
    publicado_web: k.publicado_web,
    orden: k.orden,
    descuento_pct: Number(k.descuento_pct),
    banner: k.banner,
    productos: [...(k.kit_productos ?? [])]
      .sort((a, b) => a.orden - b.orden)
      .flatMap(kp => (kp.productos ? [{
        id: kp.productos.id,
        nombre: kp.productos.nombre,
        codigo: kp.productos.codigo,
        imagen_url: kp.productos.imagen_url,
        precio_venta: Number(kp.productos.precio_venta),
        activo: kp.productos.activo,
        piso: pisoProducto({
          precio_costo_base: kp.productos.precio_costo_base == null ? null : Number(kp.productos.precio_costo_base),
          tiene_iva: kp.productos.tiene_iva, iva_incluido: kp.productos.iva_incluido,
          porcentaje_iva: kp.productos.porcentaje_iva == null ? null : Number(kp.productos.porcentaje_iva),
        }),
        cantidad: kp.cantidad,
      }] : [])),
  }))

  return <KitsPanel kits={kits} descuentoDisponible={descuentoDisponible} errorCarga={error ? 'No se pudieron cargar los kits. Si la base todavía no tiene la tabla, hay que aplicar sql/kits.sql.' : null} />
}
