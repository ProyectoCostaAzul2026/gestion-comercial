import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MapaLocal, type ProductoMapa } from '@/components/modulos/mapa-local'
import { PrecargarVisor } from '@/components/modulos/mapa-visor'
import { pedirMapa } from '@/lib/mapa-servidor'
import { esAdmin } from '@/lib/permissions'

/**
 * Mapa del local: el modelo 3D de la ferretería por plantas, con las ubicaciones (zona › mueble › nivel › casilla) y los
 * productos de cada una. Con ?producto=<id> responde «¿Dónde está?» y marca el camino; con &desde=<código>, sale de esa ubicación.
 * El encabezado sale de una vez y, mientras llegan los datos, el navegador ya va bajando el visor 3D.
 */
export default function MapaPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  return (
    <div className="space-y-4">
      <EncabezadoPagina titulo="Mapa del local" subtitulo="Dónde está cada cosa, en 3D y por plantas" />
      <PrecargarVisor />
      <Suspense fallback={<div className="grid h-[56vh] min-h-[320px] place-items-center rounded-2xl bg-superficie text-sm text-suave lg:h-[70vh]">Cargando el mapa…</div>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Contenido({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  const { producto: productoId } = await searchParams
  const supabase = await createClient()
  const [mapa, perfil, productoRes] = await Promise.all([
    pedirMapa(supabase),
    supabase.auth.getUser().then(async ({ data: { user } }) => user && (await supabase.from('profiles').select('rol').eq('id', user.id).single()).data),
    productoId && /^[0-9A-Za-z-]{1,40}$/.test(productoId)
      ? supabase.from('productos').select('id, nombre, unidad_medida, marca, imagen_url, producto_ubicaciones(ubicacion_id, estado)').eq('id', productoId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  if (!perfil) redirect('/login')
  const p = productoRes.data
  const producto: ProductoMapa | null = p ? { ...p, ubicaciones: p.producto_ubicaciones ?? [] } : null
  return <MapaLocal mapa={mapa} esAdmin={esAdmin(perfil.rol)} productoInicial={producto} />
}
