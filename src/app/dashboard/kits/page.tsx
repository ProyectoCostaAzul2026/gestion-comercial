import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { KitsPanel, type KitAdmin } from '@/components/modulos/kits-panel'

export default async function KitsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const { data, error } = await supabase
    .from('kits')
    .select(`
      id, nombre, slug, descripcion, imagen_url, activo, publicado_web, orden,
      kit_productos(cantidad, orden, productos(id, nombre, codigo, imagen_url, precio_venta, activo))
    `)
    .order('orden')
    .order('nombre')

  const kits: KitAdmin[] = (data ?? []).map(k => ({
    id: k.id,
    nombre: k.nombre,
    slug: k.slug,
    descripcion: k.descripcion,
    imagen_url: k.imagen_url,
    activo: k.activo,
    publicado_web: k.publicado_web,
    orden: k.orden,
    productos: [...(k.kit_productos ?? [])]
      .sort((a, b) => a.orden - b.orden)
      .flatMap(kp => (kp.productos ? [{
        id: kp.productos.id,
        nombre: kp.productos.nombre,
        codigo: kp.productos.codigo,
        imagen_url: kp.productos.imagen_url,
        precio_venta: Number(kp.productos.precio_venta),
        activo: kp.productos.activo,
        cantidad: kp.cantidad,
      }] : [])),
  }))

  return <KitsPanel kits={kits} errorCarga={error ? 'No se pudieron cargar los kits. Si la base todavía no tiene la tabla, hay que aplicar sql/kits.sql.' : null} />
}
