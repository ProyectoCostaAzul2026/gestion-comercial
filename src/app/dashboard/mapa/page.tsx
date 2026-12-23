import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MapaLocal, type ProductoMapa } from '@/components/modulos/mapa-local'
import { cargarMapa } from '@/lib/mapa-servidor'
import { esAdmin } from '@/lib/permissions'

/**
 * Mapa del local: el modelo 3D de la ferretería por plantas, con las ubicaciones (zona › mueble › nivel › casilla) y los
 * productos de cada una. Con ?producto=<id> responde «¿Dónde está?» y marca el camino; con &desde=<código>, sale de esa ubicación.
 */
export default async function MapaPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  const { producto: productoId } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [datos, { data: perfil }, productoRes] = await Promise.all([
    cargarMapa(supabase),
    supabase.from('profiles').select('rol').eq('id', user.id).single(),
    productoId && /^[0-9A-Za-z-]{1,40}$/.test(productoId)
      ? supabase.from('productos').select('id, nombre, unidad_medida, marca, imagen_url, producto_ubicaciones(ubicacion_id, estado)').eq('id', productoId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const p = productoRes.data
  const producto: ProductoMapa | null = p ? { ...p, ubicaciones: p.producto_ubicaciones ?? [] } : null

  return (
    <div className="space-y-4">
      <EncabezadoPagina titulo="Mapa del local" subtitulo="Dónde está cada cosa, en 3D y por plantas" />
      <Suspense fallback={<p className="p-8 text-center text-sm text-suave">Cargando el mapa…</p>}>
        <MapaLocal datos={datos} esAdmin={esAdmin(perfil?.rol)} productoInicial={producto} />
      </Suspense>
    </div>
  )
}
