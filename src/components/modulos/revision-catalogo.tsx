'use client'

import { useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Search, ChevronRight, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import Link from 'next/link'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { EtiquetaRevision, rutaRevisar } from '@/components/modulos/revision-producto'
import {
  avanceRevision, contarPorFiltro, cumpleFiltroRevision, ordenarPorRevision, textoRevision, FILTROS_REVISION, DIAS_REVISION_AL_DIA,
  TRAMOS_REVISION, type FiltroRevision, type OrdenRevision, type TramoRevision,
} from '@/lib/revision'

// Color de cada tiempo en la barra del catálogo: verdes hasta 30 días, ámbar hasta 3 meses, rojo después
const COLOR_TRAMO: Record<TramoRevision, string> = {
  hoy: 'bg-entra',
  semana: 'bg-[color-mix(in_oklab,var(--entra)_70%,transparent)]',
  mes: 'bg-[color-mix(in_oklab,var(--entra)_42%,transparent)]',
  trimestre: 'bg-aviso',
  antiguo: 'bg-sale',
  sin_revisar: 'bg-realce',
}

export type ProductoRevision = {
  id: string
  codigo: string | null
  nombre: string
  marca: string | null
  unidad_medida: string | null
  imagen_url: string | null
  categoria_id: string | null
  revisado_en: string | null
  revisado_por: string | null
}

// Los tramos no se acumulan. Mostrar límites explícitos en la leyenda y el selector.
const RANGO: Record<FiltroRevision, string> = {
  todos: 'Todas las fechas', hoy: 'Hoy', semana: 'De 1 a 7 días', mes: 'De 8 a 30 días',
  trimestre: 'De 31 a 90 días', antiguo: 'Más de 90 días', sin_revisar: 'Sin revisar',
}

const POR_PAGINA = 60
const SELECT = 'h-11 w-full min-w-0 rounded-xl border border-linea bg-superficie-2 px-3 text-[16px] text-tinta'

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const esFiltro = (v: string | null): v is FiltroRevision => FILTROS_REVISION.some(f => f.id === v)

/**
 * Inventario › Revisión: los productos activos clasificados por su última revisión. El filtro, el orden, la categoría y
 * quién revisó van en la dirección (?filtro=&orden=&cat=&por=) para poder volver a la misma vista.
 */
export function RevisionCatalogo({ productos, categorias, personas }: {
  productos: ProductoRevision[]
  categorias: { id: string; nombre: string }[]
  personas: { id: string; nombre_completo: string }[]
}) {
  const router = useRouter()
  const ruta = usePathname()
  const params = useSearchParams()
  const filtro: FiltroRevision = esFiltro(params.get('filtro')) ? params.get('filtro') as FiltroRevision : 'todos'
  const orden: OrdenRevision = params.get('orden') === 'recientes' ? 'recientes' : 'antiguos'
  const categoria = params.get('cat') ?? ''
  const revisor = params.get('por') ?? ''
  const [texto, setTexto] = useState('')
  const [mostrar, setMostrar] = useState(POR_PAGINA)

  const cambiar = (clave: string, valor: string) => {
    const nuevos = new URLSearchParams(params.toString())
    if (valor) nuevos.set(clave, valor)
    else nuevos.delete(clave)
    setMostrar(POR_PAGINA)
    router.replace(`${ruta}${nuevos.size ? `?${nuevos}` : ''}`, { scroll: false })
  }

  const nombrePersona = useMemo(() => new Map(personas.map(p => [p.id, p.nombre_completo])), [personas])
  const ahora = useMemo(() => new Date(), [])

  // Lo que filtran categoría, persona y texto; sobre eso se cuentan los filtros de fecha
  const base = useMemo(() => {
    const tokens = normalizar(texto).split(/\s+/).filter(Boolean)
    return productos.filter(p =>
      (!categoria || (categoria === 'sin' ? !p.categoria_id : p.categoria_id === categoria)) &&
      (!revisor || p.revisado_por === revisor) &&
      tokens.every(t => normalizar(`${p.nombre} ${p.codigo ?? ''} ${p.marca ?? ''} ${p.unidad_medida ?? ''}`).includes(t)))
  }, [productos, categoria, revisor, texto])
  const cuentas = useMemo(() => contarPorFiltro(base.map(p => p.revisado_en), ahora), [base, ahora])
  const lista = useMemo(
    () => ordenarPorRevision(base.filter(p => cumpleFiltroRevision(p.revisado_en, filtro, ahora)), orden),
    [base, filtro, orden, ahora])
  const { avance, alDia, total } = useMemo(() => {
    const fechas = productos.map(p => p.revisado_en)
    const c = contarPorFiltro(fechas, ahora)
    return { avance: avanceRevision(fechas, ahora), alDia: c.hoy + c.semana + c.mes, total: c }
  }, [productos, ahora])

  const extras = Number(!!categoria) + Number(!!revisor) + Number(orden !== 'antiguos')
  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-2xl bg-superficie">
        <div className="flex items-center gap-4 bg-linear-to-br from-[#115d96] to-[#092740] p-4 text-white sm:px-6">
          <div className="relative grid size-20 shrink-0 place-items-center">
            <svg viewBox="0 0 80 80" aria-hidden className="absolute inset-0 -rotate-90 fill-none" strokeWidth="7">
              <circle cx="40" cy="40" r="35" stroke="#ffffff30" />
              {avance > 0 && <circle cx="40" cy="40" r="35" pathLength="100" stroke="#ffdf16" strokeLinecap="round" strokeDasharray={`${avance} 100`} />}
            </svg>
            <strong className="text-xl tabular-nums">{avance}%</strong>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Avance del catálogo</h2>
            <p className="text-[15px] leading-snug text-blue-50"><strong className="text-[#ffdf16]">{alDia} de {total.todos}</strong> productos revisados en los últimos {DIAS_REVISION_AL_DIA} días</p>
          </div>
          <dl className="ml-auto hidden shrink-0 gap-6 border-l border-white/25 pl-6 md:flex">
            <div>
              <dt className="text-sm text-blue-100">Revisados hoy</dt>
              <dd className="text-2xl font-bold tabular-nums">{total.hoy}</dd>
            </div>
            <div>
              <dt className="text-sm text-blue-100">Sin revisar</dt>
              <dd className="text-2xl font-bold tabular-nums">{total.sin_revisar}</dd>
            </div>
          </dl>
        </div>
        <details className="group px-4">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-tinta">
            Por antigüedad
            <span className="ml-auto text-suave md:hidden">{total.sin_revisar} sin revisar</span>
            <ChevronDown aria-hidden className="size-4 group-open:rotate-180 md:ml-auto" />
          </summary>
          <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-realce" aria-hidden>
            {TRAMOS_REVISION.map(t => total[t.id] > 0 && (
              <div key={t.id} className={COLOR_TRAMO[t.id]} style={{ width: `${(total[t.id] / total.todos) * 100}%` }} />
            ))}
          </div>
          <ul className="grid gap-x-6 gap-y-2 pb-4 text-sm text-suave sm:grid-cols-2">
            {TRAMOS_REVISION.map(t => (
              <li key={t.id} className="flex items-center gap-2">
                <span aria-hidden className={`size-2.5 rounded-full ${COLOR_TRAMO[t.id]}`} />
                {RANGO[t.id]} <strong className="ml-auto tabular-nums text-tinta">{total[t.id]}</strong>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <div className="grid gap-2 sm:grid-cols-[1fr_15rem]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
          <Input value={texto} onChange={e => { setTexto(e.target.value); setMostrar(POR_PAGINA) }} placeholder="Nombre, código o medida"
            aria-label="Buscar por nombre, código, marca o medida" className="h-11 border-linea bg-superficie-2 pr-10 pl-9 text-[16px] text-tinta placeholder:text-tenue" />
          {texto && <button type="button" onClick={() => { setTexto(''); setMostrar(POR_PAGINA) }} aria-label="Limpiar búsqueda"
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-suave"><X className="size-4" /></button>}
        </div>
        <select aria-label="Última revisión" className={SELECT} value={filtro} onChange={e => cambiar('filtro', e.target.value === 'todos' ? '' : e.target.value)}>
          {FILTROS_REVISION.map(({ id }) => <option key={id} value={id}>{RANGO[id]} ({cuentas[id]})</option>)}
        </select>
      </div>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 text-sm">
          <strong className="text-tinta">{lista.length} producto{lista.length === 1 ? '' : 's'}</strong>
          <span className="flex items-center gap-1.5 font-semibold text-enlace">
            <SlidersHorizontal aria-hidden className="size-4" />Filtros y orden{extras > 0 && ` (${extras})`}
            <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
          </span>
        </summary>
        <div className="grid gap-2 pt-1 sm:grid-cols-3">
          <select aria-label="Orden" className={SELECT} value={orden} onChange={e => cambiar('orden', e.target.value === 'antiguos' ? '' : e.target.value)}>
            <option value="antiguos">Más antiguos primero</option>
            <option value="recientes">Más recientes primero</option>
          </select>
          <select aria-label="Categoría" className={SELECT} value={categoria} onChange={e => cambiar('cat', e.target.value)}>
            <option value="">Todas las categorías</option>
            <option value="sin">Sin categoría</option>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select aria-label="Revisado por" className={SELECT} value={revisor} onChange={e => cambiar('por', e.target.value)}>
            <option value="">Cualquier persona</option>
            {personas.map(p => <option key={p.id} value={p.id}>{p.nombre_completo}</option>)}
          </select>
        </div>
      </details>

      {lista.length === 0 ? (
        <p className="rounded-2xl bg-superficie p-8 text-center text-[15px] text-suave">No hay productos con estos filtros.</p>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-superficie">
          {lista.slice(0, mostrar).map(p => (
            <li key={p.id}>
              <Link href={rutaRevisar(p.id, 'revision')} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 p-3 hover:bg-superficie-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
                <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere text-[15px] font-semibold text-tinta">{p.nombre}</span>
                  <span className="block wrap-anywhere text-sm text-suave">{[p.unidad_medida, p.marca, p.codigo].filter(Boolean).join(' · ')}</span>
                  {p.revisado_en && (
                    <span className="block wrap-anywhere text-sm text-suave">
                      {textoRevision(p.revisado_en, p.revisado_por ? nombrePersona.get(p.revisado_por) : null, ahora)}
                    </span>
                  )}
                </span>
                <span className="col-start-2 sm:col-start-3"><EtiquetaRevision revisadoEn={p.revisado_en} /></span>
                <ChevronRight aria-hidden className="col-start-3 row-start-1 size-4 text-tenue sm:col-start-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {lista.length > mostrar && (
        <button type="button" onClick={() => setMostrar(m => m + POR_PAGINA)}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-superficie text-[15px] font-semibold text-tinta hover:bg-superficie-2">
          Ver {Math.min(POR_PAGINA, lista.length - mostrar)} más (quedan {lista.length - mostrar})
        </button>
      )}
    </div>
  )
}
