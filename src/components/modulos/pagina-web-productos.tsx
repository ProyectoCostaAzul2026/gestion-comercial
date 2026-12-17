'use client'

import { Vista, Tarjetas } from './vista-tienda'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckSquare, Pencil, Search, Square, Star, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Dialogo, PieDialogo } from '@/components/ui/dialogo'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { ORIGEN_FOTO, sinTildes, type GrupoWeb, type OrigenFoto } from '@/lib/pagina-web'

export type FiltroProductos = 'todos' | 'en_web' | 'fuera' | 'no_aparece' | 'destacados' | 'terceros' | 'sin_foto'

const FILTROS: { id: FiltroProductos; etiqueta: string }[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'en_web', etiqueta: 'En la web' },
  { id: 'fuera', etiqueta: 'Fuera de la web' },
  { id: 'no_aparece', etiqueta: 'No aparecen' },
  { id: 'destacados', etiqueta: 'Destacados' },
  { id: 'terceros', etiqueta: 'Fotos de terceros' },
  { id: 'sin_foto', etiqueta: 'Sin foto' },
]

/** Fotos que no son nuestras: sirven para las pruebas, pero antes del lanzamiento hay que cambiarlas por propias. */
export const DE_TERCEROS: OrigenFoto[] = ['tienda', 'proveedor', 'libre', 'otra']

const POR_PAGINA = 60
/** Cuántos productos se cambian por llamada en los cambios de varios a la vez */
const POR_LOTE = 200

/** Marcado para publicar pero sin ninguna medida en la página: le falta precio o está por completar */
export const noAparece = (g: GrupoWeb) => g.publicadas > 0 && g.enWeb === 0

const cumple = (g: GrupoWeb, filtro: FiltroProductos) => {
  switch (filtro) {
    case 'en_web': return g.publicadas > 0
    case 'fuera': return g.publicadas === 0
    case 'no_aparece': return noAparece(g)
    case 'destacados': return g.destacado
    case 'terceros': return DE_TERCEROS.includes(g.origen)
    case 'sin_foto': return g.origen === 'sin_foto'
    default: return true
  }
}

const cifra = (n: number) => n.toLocaleString('es-CO')

type Cambios = { web_publicar?: boolean; web_destacado?: boolean; web_nombre?: string | null }
type Accion = 'publicar' | 'ocultar' | 'destacar' | 'quitar_destacado'

export function PaginaWebProductos({ grupos, filtroInicial = 'todos' }: { grupos: GrupoWeb[]; filtroInicial?: FiltroProductos }) {
  const router = useRouter()
  const [actualizando, iniciar] = useTransition()
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState<FiltroProductos>(filtroInicial)
  const [categoria, setCategoria] = useState('')
  const [limite, setLimite] = useState(POR_PAGINA)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [editando, setEditando] = useState<GrupoWeb | null>(null)
  const [nombre, setNombre] = useState('')
  const [eligiendo, setEligiendo] = useState(false)
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [enLote, setEnLote] = useState(false)

  const categorias = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string; cuantos: number }>()
    for (const g of grupos) {
      const id = g.categoriaId ?? 'sin'
      const c = m.get(id)
      if (c) c.cuantos++
      else m.set(id, { id, nombre: g.categoria, cuantos: 1 })
    }
    return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [grupos])

  const lista = useMemo(() => {
    const q = sinTildes(buscar.trim())
    const palabras = q ? q.split(/\s+/) : []
    return grupos.filter(g =>
      cumple(g, filtro)
      && (!categoria || (g.categoriaId ?? 'sin') === categoria)
      && palabras.every(p => g.busqueda.includes(p)))
  }, [grupos, buscar, filtro, categoria])

  const reiniciar = () => setLimite(POR_PAGINA)

  async function cambiarIds(ids: string[], cambios: Cambios) {
    const supabase = createClient()
    for (let i = 0; i < ids.length; i += POR_LOTE) {
      const { error } = await supabase.from('productos').update(cambios).in('id', ids.slice(i, i + POR_LOTE))
      if (error) return error
    }
    return null
  }

  async function guardar(g: GrupoWeb, cambios: Cambios, aviso: string) {
    setOcupado(g.clave)
    const error = await cambiarIds(g.ids, cambios)
    setOcupado(null)
    if (error) {
      toast.error('No se guardó el cambio', { description: error.message })
      return false
    }
    toast.success(aviso)
    iniciar(() => router.refresh())
    return true
  }

  function abrirNombre(g: GrupoWeb) {
    setEditando(g)
    setNombre(g.nombrePropio ?? g.nombreWeb ?? g.nombreSistema)
  }

  async function guardarNombre(volverAlSugerido: boolean) {
    if (!editando) return
    const limpio = nombre.trim().replace(/\s+/g, ' ')
    if (!volverAlSugerido && !limpio) {
      toast.error('Escribe un nombre o vuelve al sugerido')
      return
    }
    const ok = await guardar(
      editando,
      { web_nombre: volverAlSugerido ? null : limpio },
      volverAlSugerido ? 'Vuelve a usar el nombre sugerido' : 'Nombre para la web guardado',
    )
    if (ok) setEditando(null)
  }

  function alternar(clave: string) {
    setElegidos(prev => {
      const s = new Set(prev)
      if (s.has(clave)) s.delete(clave)
      else s.add(clave)
      return s
    })
  }

  function terminarEleccion() {
    setEligiendo(false)
    setElegidos(new Set())
  }

  const seleccion = useMemo(() => grupos.filter(g => elegidos.has(g.clave)), [grupos, elegidos])
  const visiblesElegidos = useMemo(() => lista.filter(g => elegidos.has(g.clave)).length, [lista, elegidos])
  const todosVisiblesElegidos = lista.length > 0 && visiblesElegidos === lista.length
  const ocultos = seleccion.length - visiblesElegidos
  const guardando = enLote || ocupado !== null || actualizando

  function limpiarFiltros() {
    setBuscar('')
    setFiltro('todos')
    setCategoria('')
    reiniciar()
  }

  async function aplicar(accion: Accion) {
    // Solo los que cambian: destacar exige estar publicado; quitar destacado, estar destacado
    const objetivo = seleccion.filter(g => {
      if (accion === 'publicar') return g.publicadas < g.medidas
      if (accion === 'ocultar') return g.publicadas > 0
      if (accion === 'destacar') return g.publicadas > 0 && !g.destacado
      return g.destacado
    })
    if (objetivo.length === 0) {
      toast.info(accion === 'destacar'
        ? 'Ninguno de los elegidos se puede destacar: primero tienen que estar en la web.'
        : 'Los productos elegidos ya están así.')
      return
    }
    const textos: Record<Accion, { titulo: string; boton: string; aviso: string; cambios: Cambios }> = {
      publicar: { titulo: 'Publicar en la web', boton: 'Publicar', aviso: 'publicados', cambios: { web_publicar: true } },
      ocultar: { titulo: 'Quitar de la web', boton: 'Quitar', aviso: 'quitados de la web', cambios: { web_publicar: false, web_destacado: false } },
      destacar: { titulo: 'Marcar como destacados', boton: 'Destacar', aviso: 'destacados', cambios: { web_destacado: true } },
      quitar_destacado: { titulo: 'Quitar de destacados', boton: 'Quitar', aviso: 'sin destacar', cambios: { web_destacado: false } },
    }
    const t = textos[accion]
    if (objetivo.length > 1 || ocultos > 0) {
      const ok = await confirmar({
        titulo: `${t.titulo}: ${cifra(objetivo.length)} ${objetivo.length === 1 ? 'producto' : 'productos'}`,
        mensaje: ocultos > 0 ? 'La selección incluye productos fuera del filtro actual. El cambio también se aplicará a los que correspondan.' : accion === 'ocultar'
          ? 'Dejan de salir en la página. Se pueden volver a publicar cuando quieras.'
          : 'Se puede deshacer cuando quieras.',
        textoConfirmar: t.boton,
        tono: accion === 'ocultar' ? 'aviso' : 'normal',
      })
      if (!ok) return
    }
    setEnLote(true)
    const error = await cambiarIds(objetivo.flatMap(g => g.ids), t.cambios)
    setEnLote(false)
    if (error) {
      toast.error('No se terminó el cambio', { description: `Puede que una parte sí se guardara. ${error.message}` })
      iniciar(() => router.refresh())
      return
    }
    toast.success(objetivo.length === 1 ? 'Producto actualizado' : `${cifra(objetivo.length)} productos ${t.aviso}`)
    terminarEleccion()
    iniciar(() => router.refresh())
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="grid gap-2 md:grid-cols-[3fr_2fr]">
          <label className="relative block min-w-0">
            <span className="sr-only">Buscar producto</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
            <Input type="search" value={buscar} onChange={e => { setBuscar(e.target.value); reiniciar() }}
              placeholder="Nombre, marca o código" className="h-12 pl-9" />
          </label>
          <label className="block min-w-0">
            <span className="sr-only">Categoría</span>
            <select value={categoria} onChange={e => { setCategoria(e.target.value); reiniciar() }}
              className="h-11 w-full truncate rounded-xl border border-linea bg-superficie-2 px-3 text-base text-tinta">
              <option value="">Todas las categorías</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre} ({cifra(c.cuantos)})</option>)}
            </select>
          </label>
          <label className="md:hidden">
            <span className="sr-only">Estado de publicación o foto</span>
            <select value={filtro} onChange={e => { setFiltro(e.target.value as FiltroProductos); reiniciar() }}
              className="h-11 w-full rounded-xl border border-linea bg-superficie-2 px-3 text-base text-tinta">
              {FILTROS.map(f => <option key={f.id} value={f.id}>{f.id === 'todos' ? 'Todos los estados' : f.etiqueta}</option>)}
            </select>
          </label>
        </div>
        <div className="hidden flex-wrap gap-2 md:flex" role="group" aria-label="Filtrar">
          {FILTROS.map(f => {
            const activo = filtro === f.id
            return (
              <button key={f.id} type="button" aria-pressed={activo} onClick={() => { setFiltro(f.id); reiniciar() }}
                className={`h-9 rounded-full px-3.5 text-sm font-semibold ${activo ? 'bg-tinta text-fondo' : 'bg-superficie text-suave hover:text-tinta'}`}>
                {f.etiqueta}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm font-semibold text-tinta">
            {cifra(lista.length)} {lista.length === 1 ? 'producto' : 'productos'}
          </p>
          {(buscar || categoria || filtro !== 'todos') && (
            <button type="button" className="min-h-11 text-sm font-semibold text-tinta underline underline-offset-4" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          )}
          {eligiendo ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={lista.length === 0}
                onClick={() => setElegidos(prev => {
                  const s = new Set(prev)
                  if (todosVisiblesElegidos) lista.forEach(g => s.delete(g.clave))
                  else lista.forEach(g => s.add(g.clave))
                  return s
                })}>
                {lista.length === 0 ? 'Elegir todos' : todosVisiblesElegidos ? 'Soltar los de la lista' : `Elegir los ${cifra(lista.length)} de la lista`}
              </Button>
              <Button variant="ghost" size="sm" onClick={terminarEleccion}>Cancelar</Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEligiendo(true)}>
              <CheckSquare className="h-4 w-4" aria-hidden /> Editar varios
            </Button>
          )}
        </div>
      </div>

      <ul className="grid gap-2 xl:grid-cols-2">
        {lista.slice(0, limite).map(g => (
          <Fila key={g.clave} g={g} ocupado={guardando}
            eligiendo={eligiendo} elegido={elegidos.has(g.clave)} alElegir={() => alternar(g.clave)}
            alPublicar={v => guardar(g, v ? { web_publicar: true } : { web_publicar: false, web_destacado: false }, v ? 'Ahora sale en la página' : 'Ya no sale en la página')}
            alDestacar={v => guardar(g, { web_destacado: v }, v ? 'Marcado como destacado' : 'Ya no es destacado')}
            alEditar={() => abrirNombre(g)} />
        ))}
      </ul>
      {lista.length > limite && (
        <Button variant="outline" className="w-full" onClick={() => setLimite(l => l + POR_PAGINA)}>
          Ver más ({cifra(lista.length - limite)} restantes)
        </Button>
      )}
      {lista.length === 0 && <p className="py-8 text-center text-sm text-suave">No hay productos con ese filtro.</p>}

      {eligiendo && (
        <div className="sticky bottom-[calc(var(--abajo-nav,0px)+0.75rem)] z-20 rounded-2xl border border-linea-fuerte bg-superficie-2 p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-tinta">
              {seleccion.length === 0 ? 'Toca los productos que quieres cambiar' : `${cifra(seleccion.length)} ${seleccion.length === 1 ? 'elegido' : 'elegidos'}${ocultos ? ` · ${cifra(ocultos)} fuera del filtro` : ''}`}
            </p>
            <button type="button" onClick={terminarEleccion} className="rounded-lg p-1 text-suave hover:text-tinta" aria-label="Terminar">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button size="sm" className="min-h-11 whitespace-normal px-1" disabled={guardando || seleccion.length === 0} onClick={() => aplicar('publicar')}>Publicar</Button>
            <Button size="sm" variant="outline" className="min-h-11 whitespace-normal px-1" disabled={guardando || seleccion.length === 0} onClick={() => aplicar('ocultar')}>Quitar de la web</Button>
            <Button size="sm" variant="outline" className="min-h-11 whitespace-normal px-1" disabled={guardando || seleccion.length === 0} onClick={() => aplicar('destacar')}>Destacar</Button>
            <Button size="sm" variant="outline" className="min-h-11 whitespace-normal px-1" disabled={guardando || seleccion.length === 0} onClick={() => aplicar('quitar_destacado')}>Quitar destacado</Button>
          </div>
        </div>
      )}

      <Dialogo abierto={!!editando} alCambiar={v => { if (!v) setEditando(null) }}
        titulo="Nombre en la página"
        descripcion="Solo cambia lo que ve el público. El nombre del sistema sigue igual.">
        {editando && (
          <div className="space-y-3">
            <p className="text-xs text-suave">En el sistema: <span className="text-tinta">{editando.nombreSistema}</span></p>
            <Input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={120} autoFocus aria-label="Nombre para la página" />
            <Vista><Tarjetas items={[{nombre: nombre.trim() || editando.nombreSistema, imagen:editando.imagenUrl}]} /></Vista>
            <PieDialogo>
              {editando.nombrePropio && (
                <Button variant="ghost" disabled={ocupado === editando.clave} onClick={() => guardarNombre(true)}>
                  Volver al nombre sugerido
                </Button>
              )}
              <Button disabled={ocupado === editando.clave} onClick={() => guardarNombre(false)}>Guardar</Button>
            </PieDialogo>
          </div>
        )}
      </Dialogo>
    </div>
  )
}

function Fila({ g, ocupado, eligiendo, elegido, alElegir, alPublicar, alDestacar, alEditar }: {
  g: GrupoWeb
  ocupado: boolean
  eligiendo: boolean
  elegido: boolean
  alElegir: () => void
  alPublicar: (v: boolean) => void
  alDestacar: (v: boolean) => void
  alEditar: () => void
}) {
  const origen = ORIGEN_FOTO[g.origen]
  const publicado = g.publicadas > 0
  const titulo = g.nombrePropio ?? g.nombreWeb ?? g.nombreSistema
  return (
    <li className={`flex flex-wrap items-start gap-x-2 gap-y-3 rounded-2xl border bg-superficie p-3 sm:gap-x-3 ${elegido ? 'border-accion' : 'border-linea'}`}>
      {eligiendo && (
        <button type="button" onClick={alElegir} aria-pressed={elegido} aria-label={`Elegir ${titulo}`}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-suave hover:text-tinta">
          {elegido ? <CheckSquare className="h-5 w-5 text-accion" aria-hidden /> : <Square className="h-5 w-5" aria-hidden />}
        </button>
      )}
      <MiniaturaProducto url={g.imagenUrl} nombre={titulo} tam="md" className="rounded-xl" />
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="flex items-start gap-1.5">
          <p className="min-w-0 flex-1 text-sm font-semibold text-tinta">{titulo}</p>
          {!eligiendo && (
            <button type="button" onClick={alEditar} className="-mt-1 grid size-10 shrink-0 place-items-center rounded-lg text-suave hover:text-tinta" aria-label={`Cambiar el nombre de ${titulo} en la página`}>
              <Pencil className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>
        {titulo !== g.nombreSistema && <p className="text-xs text-suave">En el sistema: {g.nombreSistema}</p>}
        <p className="text-xs text-suave">
          {[g.categoria, g.marca, `${g.medidas} ${g.medidas === 1 ? 'medida' : 'medidas'}`].filter(Boolean).join(' · ')}
          {publicado && g.publicadas < g.medidas && ` · ${g.publicadas} publicadas`}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span title={origen.detalle} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${origen.tono}`}>{origen.etiqueta}</span>
          {g.nombrePropio && <span className="rounded-full bg-velo px-2 py-0.5 text-xs font-semibold text-tinta">Nombre escrito a mano</span>}
          {noAparece(g) && <span className="rounded-full bg-aviso/15 px-2 py-0.5 text-xs font-semibold text-tinta">No aparece: le falta precio o está por completar</span>}
        </div>
      </div>
      {!eligiendo && (
        <div className="flex w-full shrink-0 items-center justify-between gap-2 max-sm:border-t max-sm:border-linea max-sm:pt-1 sm:w-auto sm:flex-col sm:items-end">
          <label className="flex min-h-11 items-center gap-2 text-sm text-suave">
            En la web
            <Switch checked={publicado} disabled={ocupado} onCheckedChange={v => alPublicar(v)} aria-label={`Publicar ${titulo}`} />
          </label>
          <button type="button" disabled={ocupado || !publicado} aria-pressed={g.destacado} onClick={() => alDestacar(!g.destacado)}
            className={`flex min-h-10 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold disabled:opacity-40 ${g.destacado ? 'bg-brand-yellow/20 text-tinta' : 'bg-fondo text-suave hover:text-tinta'}`}>
            <Star className={`h-3.5 w-3.5 ${g.destacado ? 'fill-brand-yellow text-brand-yellow' : ''}`} aria-hidden />
            {g.destacado ? 'Destacado' : 'Destacar'}
          </button>
        </div>
      )}
    </li>
  )
}
