import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { traerTodo } from '@/lib/supabase/traer-todo'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { RevisionCatalogo } from '@/components/modulos/revision-catalogo'

/**
 * Revisión del catálogo: cada producto activo con la fecha de su última revisión (productos.revisado_en) y quién la
 * hizo. Sirve para repartir y seguir el trabajo de dejar el catálogo completo: primero lo nunca revisado.
 */
export default async function RevisionCatalogoPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: productos, error }, { data: categorias }, { data: personas }] = await Promise.all([
    traerTodo((desde, hasta) =>
      supabase
        .from('productos')
        .select('id, codigo, nombre, marca, unidad_medida, imagen_url, categoria_id, revisado_en, revisado_por')
        .eq('activo', true)
        .order('id')
        .range(desde, hasta)
    ),
    supabase.from('categorias_producto').select('id, nombre').order('nombre'),
    supabase.from('profiles').select('id, nombre_completo').order('nombre_completo'),
  ])

  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Revisión del catálogo"
        subtitulo="Cuándo se revisó cada producto por última vez"
        atras="/dashboard/inventario"
      />
      {error ? (
        <p className="rounded-2xl bg-[color-mix(in_oklab,var(--sale)_10%,transparent)] p-4 text-[15px] text-sale">
          No se pudo cargar la revisión: {error.message}. Si dice que la columna revisado_en no existe, falta aplicar la
          migración revision_productos.
        </p>
      ) : (
        <Suspense fallback={<p className="p-8 text-center text-sm text-suave">Cargando…</p>}>
          <RevisionCatalogo
            productos={productos ?? []}
            categorias={categorias ?? []}
            // Solo quienes han revisado algo, para que la lista de personas sea corta
            personas={(personas ?? []).filter(p => (productos ?? []).some(x => x.revisado_por === p.id))}
          />
        </Suspense>
      )}
    </div>
  )
}
