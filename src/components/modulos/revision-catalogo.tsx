'use client'

import { useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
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

const POR_PAGINA = 60
const SELECT = 'h-11 w-full rounded-lg border border-linea bg-superficie-2 px-3 text-[16px] text-tinta'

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

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-2xl bg-superficie p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold text-tinta">Avance del catálogo</h2>
          <p className="cifra text-[28px] font-bold leading-none text-tinta">{avance}%</p>
        </div>
        {/* Cada producto en su tiempo desde la última revisión, de lo más reciente a lo nunca revisado */}
        <div className="flex h-3 overflow-hidden rounded-full bg-realce" role="img"
          aria-label={TRAMOS_REVISION.map(t => `${t.texto}: ${total[t.id]}`).join(', ')}>
          {TRAMOS_REVISION.map(t => total[t.id] > 0 && (
            <div key={t.id} className={COLOR_TRAMO[t.id]} style={{ width: `${(total[t.id] / Math.max(total.todos, 1)) * 100}%` }} />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-suave">
          {TRAMOS_REVISION.map(t => (
            <li key={t.id} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2.5 rounded-full ${COLOR_TRAMO[t.id]} ${t.id === 'sin_revisar' ? 'ring-1 ring-inset ring-linea' : ''}`} />
              {t.texto} <span className="cifra text-base text-tinta">{total[t.id]}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-suave">
          {alDia} de {productos.length} productos revisados en los últimos {DIAS_REVISION_AL_DIA} días. Toca un producto para
          revisarlo: se abren todos sus datos y al final está el botón «Revisado».
        </p>
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Última revisión">
        {FILTROS_REVISION.map(({ id, texto: etiqueta }) => (
          <button key={id} type="button" aria-pressed={filtro === id} onClick={() => cambiar('filtro', id === 'todos' ? '' : id)}
            className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors ${filtro === id ? 'bg-tinta text-fondo' : 'bg-superficie text-suave hover:text-tinta'}`}>
            {etiqueta} <span className="cifra">({cuentas[id]})</span>
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
          <Input value={texto} onChange={e => { setTexto(e.target.value); setMostrar(POR_PAGINA) }} placeholder="Buscar por nombre, código, marca o medida"
            aria-label="Buscar" className="h-11 border-linea bg-superficie-2 pl-9 text-[16px] text-tinta placeholder:text-tenue" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <select aria-label="Orden" className={`${SELECT} col-span-2 sm:col-span-1`} value={orden} onChange={e => cambiar('orden', e.target.value === 'antiguos' ? '' : e.target.value)}>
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
      </div>

      <p className="text-sm text-suave">{lista.length} producto{lista.length === 1 ? '' : 's'}</p>

      {lista.length === 0 ? (
        <p className="rounded-2xl bg-superficie p-8 text-center text-[15px] text-suave">No hay productos con estos filtros.</p>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-superficie">
          {lista.slice(0, mostrar).map(p => (
            <li key={p.id}>
              <Link href={rutaRevisar(p.id, 'revision')} className="flex items-center gap-3 px-3 py-3 hover:bg-superficie-2">
                <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-tinta">{p.nombre}</span>
                  <span className="block truncate text-sm text-suave">{[p.unidad_medida, p.marca, p.codigo].filter(Boolean).join(', ')}</span>
                  {p.revisado_en && (
                    <span className="block truncate text-sm text-suave">
                      {textoRevision(p.revisado_en, p.revisado_por ? nombrePersona.get(p.revisado_por) : null, ahora)}
                    </span>
                  )}
                </span>
                <EtiquetaRevision revisadoEn={p.revisado_en} />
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
