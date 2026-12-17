import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PromocionesPanel, type PromocionAdmin } from '@/components/modulos/promociones-panel'

export default async function PromocionesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const { data, error } = await supabase
    .from('promociones')
    .select(`
      id, nombre, descuento_pct, desde, hasta, activa, created_at,
      promocion_productos(precio, productos(id, nombre, codigo, imagen_url, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva))
    `)
    .order('hasta', { ascending: false })

  const promociones: PromocionAdmin[] = (data ?? []).map(p => ({
    id: p.id,
    nombre: p.nombre,
    descuento_pct: p.descuento_pct == null ? null : Number(p.descuento_pct),
    desde: p.desde,
    hasta: p.hasta,
    activa: p.activa,
    productos: (p.promocion_productos ?? [])
      .flatMap(pp => (pp.productos ? [{ ...pp, productos: pp.productos }] : []))
      .map(pp => ({
        id: pp.productos.id,
        nombre: pp.productos.nombre,
        codigo: pp.productos.codigo,
        imagen_url: pp.productos.imagen_url,
        precio_venta: Number(pp.productos.precio_venta),
        costo: pp.productos.precio_costo_base == null ? null : Number(pp.productos.precio_costo_base),
        tiene_iva: !!pp.productos.tiene_iva,
        iva_incluido: !!pp.productos.iva_incluido,
        porcentaje_iva: Number(pp.productos.porcentaje_iva ?? 0),
        precio: pp.precio == null ? null : Number(pp.precio),
      })),
  }))

  return <PromocionesPanel promociones={promociones} errorCarga={error ? 'No se pudieron cargar las promociones. Si la base todavía no tiene la tabla, hay que aplicar sql/promociones.sql.' : null} />
}
