import { createClient } from '@/lib/supabase/server'
import { traerTodo } from '@/lib/supabase/traer-todo'
import { redirect } from 'next/navigation'
import { PaginaWebPanel } from '@/components/modulos/pagina-web-panel'
import { TiendaWebConfig, type ConfigTiendaWeb } from '@/components/modulos/tienda-web-config'
import { agruparParaWeb, type FilaCatalogoWeb, type ProductoWeb } from '@/lib/pagina-web'
import { SUPABASE_URL } from '@/lib/supabase/claves'

export default async function PaginaWebPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [productos, familias, categorias, catalogo, config, ubicacion] = await Promise.all([
    traerTodo<ProductoWeb>((desde, hasta) =>
      supabase
        .from('productos')
        .select('id, nombre, codigo, unidad_medida, familia_id, categoria_id, caracteristica, marca, imagen_url, imagen_subida, web_publicar, web_nombre, web_destacado')
        .eq('activo', true)
        .order('id')
        .range(desde, hasta)
    ),
    traerTodo<{ id: string; nombre_base: string }>((desde, hasta) =>
      supabase.from('producto_familias').select('id, nombre_base').order('id').range(desde, hasta)
    ),
    supabase.from('categorias_producto').select('id, nombre'),
    // Lo que de verdad sale en la web: el catálogo que arma la base (nombre para el público ya calculado).
    traerTodo<FilaCatalogoWeb>((desde, hasta) =>
      supabase.schema('web').from('catalogo').select('producto_id, nombre, grupo_slug').order('producto_id').range(desde, hasta)
    ),
    // Configuración de la tienda (horario, domicilios y dirección). Si las columnas aún no existen, la sección no sale.
    supabase.from('configuracion_negocio').select('id, web_url, web_horario, web_domicilios').limit(1).maybeSingle(),
    // Ubicación del local para calcular el domicilio: aparte, para que la sección salga aunque la columna aún no exista.
    supabase.from('configuracion_negocio').select('web_ubicacion').limit(1).maybeSingle(),
  ])

  const error = productos.error ?? familias.error ?? categorias.error
  let hostPropio: string | null = null
  try {
    hostPropio = new URL(SUPABASE_URL).hostname
  } catch {
    hostPropio = null
  }

  const grupos = agruparParaWeb(
    productos.data,
    new Map(familias.data.map(f => [f.id, f.nombre_base])),
    new Map((categorias.data ?? []).map(c => [c.id, c.nombre])),
    catalogo.data,
    hostPropio,
  )

  return (
    <PaginaWebPanel
      grupos={grupos}
      error={error?.message ?? null}
      errorCatalogo={catalogo.error ? catalogo.error.message : null}
      tienda={config.error ? null : <TiendaWebConfig
        config={(config.data as ConfigTiendaWeb | null) ?? null}
        ubicacion={ubicacion.error ? undefined : (ubicacion.data?.web_ubicacion ?? null)}
      />}
    />
  )
}
