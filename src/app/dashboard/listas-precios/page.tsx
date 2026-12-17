import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ListasPreciosPanel, type ListaAdmin } from '@/components/modulos/listas-precios-panel'

export default async function ListasPreciosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const { data, error } = await supabase
    .from('listas_precios')
    .select(`
      id, nombre, descuento_pct, activa, notas,
      lista_precio_productos(precio, productos(id, nombre, codigo, imagen_url, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva)),
      cliente_listas(clientes(id, nombre, telefono))
    `)
    .order('nombre')

  const listas: ListaAdmin[] = (data ?? []).map(l => ({
    id: l.id,
    nombre: l.nombre,
    descuento_pct: l.descuento_pct == null ? null : Number(l.descuento_pct),
    activa: l.activa,
    notas: l.notas,
    productos: (l.lista_precio_productos ?? [])
      .flatMap(lp => (lp.productos ? [{ ...lp, productos: lp.productos }] : []))
      .map(lp => ({
        id: lp.productos.id,
        nombre: lp.productos.nombre,
        codigo: lp.productos.codigo,
        imagen_url: lp.productos.imagen_url,
        precio_venta: Number(lp.productos.precio_venta),
        costo: lp.productos.precio_costo_base == null ? null : Number(lp.productos.precio_costo_base),
        tiene_iva: !!lp.productos.tiene_iva,
        iva_incluido: !!lp.productos.iva_incluido,
        porcentaje_iva: Number(lp.productos.porcentaje_iva ?? 0),
        precio: Number(lp.precio),
      })),
    clientes: (l.cliente_listas ?? []).flatMap(cl => (cl.clientes ? [{ id: cl.clientes.id, nombre: cl.clientes.nombre, telefono: cl.clientes.telefono }] : [])),
  }))

  return <ListasPreciosPanel listas={listas} errorCarga={error ? 'No se pudieron cargar las listas de precios. Si la base todavía no tiene la tabla, hay que aplicar sql/listas_precios.sql.' : null} />
}
