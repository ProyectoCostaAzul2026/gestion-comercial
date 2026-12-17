import { leerCategoriasWeb, ordenarCategorias } from '@/lib/portada-web'
import type { TarjetaWeb } from '@/components/modulos/vista-tienda'
import { createClient } from '@/lib/supabase/server'
import { traerTodo } from '@/lib/supabase/traer-todo'
import { redirect } from 'next/navigation'
import { PromocionesDatos } from '@/components/modulos/promociones-datos'
import { PaginaWebPanel } from '@/components/modulos/pagina-web-panel'
import type { ConfigTiendaWeb } from '@/components/modulos/tienda-web-config'
import type { ConfigPortada } from '@/components/modulos/pagina-web-portada'
import {
  PESTANAS,
  type PestanaWeb,
  agruparParaWeb,
  medidasPorCategoria,
  type FilaCatalogoWeb,
  type ProductoWeb,
} from '@/lib/pagina-web'
import { SUPABASE_URL } from '@/lib/supabase/claves'
import type { AgotadoPedido, BusquedaSinResultado } from '@/lib/demanda-web'

export default async function PaginaWebPage({ searchParams }: { searchParams: Promise<{ pestana?: string }> }) {
  const { pestana } = await searchParams
  const pestanaInicial: PestanaWeb = PESTANAS.some((p) => p.id === pestana) ? (pestana as PestanaWeb) : 'resumen'
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [productos, familias, categorias, catalogo, config, ubicacion, portada, pedidos, busquedas, agotados, kits] = await Promise.all(
    [
      traerTodo<ProductoWeb>((desde, hasta) =>
        supabase
          .from('productos')
          .select(
            'id, nombre, codigo, unidad_medida, familia_id, categoria_id, caracteristica, marca, imagen_url, imagen_subida, web_publicar, web_nombre, web_destacado',
          )
          .eq('activo', true)
          .order('id')
          .range(desde, hasta),
      ),
      traerTodo<{ id: string; nombre_base: string }>((desde, hasta) =>
        supabase.from('producto_familias').select('id, nombre_base').order('id').range(desde, hasta),
      ),
      supabase.from('categorias_producto').select('id, nombre'),
      // Lo que de verdad sale en la web: el catálogo que arma la base (nombre para el público ya calculado).
      traerTodo<
        FilaCatalogoWeb & {
          precio: number
          categoria_id: string
          categoria_slug: string
          medida: string | null
          promociones: unknown
          disponibilidad: string
        }
      >((desde, hasta) =>
        supabase
          .schema('web')
          .from('catalogo')
          .select('producto_id, nombre, precio, categoria_id, categoria_slug, medida, promociones, disponibilidad')
          .order('producto_id')
          .range(desde, hasta),
      ),
      // Configuración de la tienda (horario, domicilios y dirección). Si las columnas aún no existen, la sección no sale.
      supabase.from('configuracion_negocio').select('id, web_url, web_horario, web_domicilios').limit(1).maybeSingle(),
      // Ubicación del local para calcular el domicilio: aparte, para que la sección salga aunque la columna aún no exista.
      supabase.from('configuracion_negocio').select('web_ubicacion').limit(1).maybeSingle(),
      // Portada (franja, banners, categorías y días especiales): aparte por la misma razón.
      supabase
        .from('configuracion_negocio')
        .select('direccion, horario_atencion, web_inicio, web_aviso, web_banners, web_categorias, web_dias_especiales')
        .limit(1)
        .maybeSingle(),
      // Pedidos y cotizaciones de la página que nadie ha revisado
      supabase.from('pedidos_web').select('id', { count: 'exact', head: true }).eq('estado', 'recibido'),
      // Lo que buscan en la tienda sin encontrarlo, y lo agotado que más piden. Si la migración no está, la pestaña lo dice.
      supabase
        .from('busquedas_sin_resultado')
        .select('id, texto, ejemplo, veces, primera, ultima, estado, nota, revisada_en')
        .order('veces', { ascending: false })
        .order('ultima', { ascending: false })
        .limit(300),
      supabase.rpc('agotados_mas_pedidos', { p_dias: 90 }),
      supabase
        .from('kits')
        .select('nombre,imagen_url,banner,kit_productos(productos(imagen_url))')
        .eq('activo', true)
        .eq('publicado_web', true)
        .order('orden')
        .limit(12),
    ],
  )

  const error = productos.error ?? familias.error ?? categorias.error
  let hostPropio: string | null = null
  try {
    hostPropio = new URL(SUPABASE_URL).hostname
  } catch {
    hostPropio = null
  }

  const grupos = agruparParaWeb(
    productos.data,
    new Map(familias.data.map((f) => [f.id, f.nombre_base])),
    new Map((categorias.data ?? []).map((c) => [c.id, c.nombre])),
    catalogo.data,
    hostPropio,
  )

  // Categorías con productos en la web, con la misma cuenta que usa la tienda para ordenarlas
  const enWebPorCategoria = medidasPorCategoria(grupos)
  const categoriasWeb = (categorias.data ?? [])
    .filter((c) => enWebPorCategoria.has(c.id))
    .map((c) => ({ id: c.id, nombre: c.nombre, productos: enWebPorCategoria.get(c.id)! }))

  const categoriasSlug = new Map(catalogo.data.map((x) => [x.categoria_id, x.categoria_slug]))
  const enWeb = new Map(catalogo.data.map((x) => [x.producto_id, x]))
  const ofertas: TarjetaWeb[] = []
  const destacados: TarjetaWeb[] = []
  const ahora = new Date().getTime()
  for (const g of grupos) {
    const filas = g.ids.flatMap((id) => enWeb.get(id) ?? []).filter((f) => f.disponibilidad !== 'agotado')
    if (!filas.length) continue
    const nombre = g.nombreWeb || g.nombreSistema
    const tarjeta = { nombre, imagen: g.imagenUrl, precio: Math.min(...filas.map((f) => f.precio)) }
    if (g.destacado) destacados.unshift(tarjeta)
    else if (destacados.length < 12) destacados.push(tarjeta)
    for (const f of filas) {
      if (!Array.isArray(f.promociones)) continue
      const promo = f.promociones
        .filter((t) => t?.precio > 0 && t.precio < f.precio && Date.parse(t.desde) <= ahora && ahora < Date.parse(t.hasta))
        .sort((a, b) => a.precio - b.precio)[0]
      if (promo)
        ofertas.push({
          nombre: [nombre, f.medida].filter(Boolean).join(' '),
          imagen: g.imagenUrl,
          normal: f.precio,
          precio: promo.precio,
          campana: promo.nombre,
        })
    }
  }
  const datosVista = {
    categorias: ordenarCategorias(categoriasWeb, leerCategoriasWeb(portada.data?.web_categorias))
      .filter((t) => t.portada)
      .map((t) => ({
        nombre: t.nombre,
        imagen: categoriasSlug.get(t.id) ? '/categorias/' + categoriasSlug.get(t.id) + '.webp' : null,
      })),
    ofertas: ofertas.slice(0, 12),
    destacados: destacados.slice(0, 12),
    kits: (kits.data ?? []).map((k) => ({
      nombre: k.nombre,
      imagen: k.imagen_url || k.kit_productos?.[0]?.productos?.imagen_url,
      banner: k.banner,
    })),
    direccion: portada.data?.direccion || 'Calle 139, Suba',
    horario: portada.data?.horario_atencion || '',
    anuncios: portada.data?.web_banners,
    aviso: portada.data?.web_aviso,
  }

  return (
    <PaginaWebPanel
      ofertas={<PromocionesDatos web inicio={portada.data?.web_inicio} />}
      grupos={grupos}
      error={error?.message ?? null}
      errorCatalogo={catalogo.error ? catalogo.error.message : null}
      pestanaInicial={pestanaInicial}
      configId={config.data?.id ?? null}
      tienda={
        config.error
          ? null
          : ((config.data as ConfigTiendaWeb | null) ?? { id: null, web_url: null, web_horario: null, web_domicilios: [] })
      }
      ubicacion={ubicacion.error ? undefined : (ubicacion.data?.web_ubicacion ?? null)}
      portada={portada.error ? null : ({ ...portada.data, datosVista } as ConfigPortada)}
      diasEspeciales={portada.error ? undefined : (portada.data?.web_dias_especiales ?? [])}
      categorias={categoriasWeb}
      pedidosPorAtender={pedidos.error ? null : (pedidos.count ?? 0)}
      busquedas={busquedas.error ? null : ((busquedas.data ?? []) as BusquedaSinResultado[])}
      agotados={agotados.error ? null : ((agotados.data ?? []) as AgotadoPedido[])}
    />
  )
}
