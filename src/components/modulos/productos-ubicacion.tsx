'use client'

// Lo que hay en una ubicación (y en sus niveles y casillas): confirmar lo que se asignó desde el video o por inferencia,
// mover, quitar y agregar productos sin salir del mapa. Todo pasa por la RPC gestionar_productos_ubicacion.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ListChecks, MoveRight, Plus, Search, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { traerTodo } from '@/lib/supabase/traer-todo'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Dialogo } from '@/components/ui/dialogo'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { ElegirUbicacion } from './elegir-ubicacion'
import { filtrosPorPalabra, lugarCorto, type Ubicacion } from '@/lib/mapa'

export interface ProductoFila { id: string; nombre: string; codigo: string | null; unidad_medida: string | null; marca: string | null; imagen_url: string | null }
export interface FilaUbicacion { ubicacion_id: string; estado: string; codigo: string; producto: ProductoFila }

const cuelgaDe = (codigo: string, ubicacion: Pick<Ubicacion, 'codigo'>) => codigo === ubicacion.codigo || codigo.startsWith(`${ubicacion.codigo}-`)

/** Los productos de una ubicación y de todo lo que cuelga de ella: el código de lo que cuelga empieza por el suyo (ALM-A-E03) */
export async function leerProductosDe(ubicacion: Pick<Ubicacion, 'codigo'>): Promise<FilaUbicacion[]> {
  const { data, error } = await traerTodo((desde, hasta) => createClient()
    .from('producto_ubicaciones')
    .select('ubicacion_id, estado, ubicaciones!inner(codigo), producto:productos(id, nombre, codigo, unidad_medida, marca, imagen_url)')
    .like('ubicaciones.codigo', `${ubicacion.codigo}%`)
    .order('producto_id').order('ubicacion_id').range(desde, hasta))
  if (error) toast.error('No se pudieron cargar los productos', { description: error.message })
  return ((data ?? []) as unknown as (Omit<FilaUbicacion, 'codigo'> & { ubicaciones: { codigo: string } })[])
    .filter(x => x.producto && cuelgaDe(x.ubicaciones.codigo, ubicacion))
    .map(({ ubicaciones, ...x }) => ({ ...x, codigo: ubicaciones.codigo }))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }) || a.producto.nombre.localeCompare(b.producto.nombre))
}

const detalleDe = (p: ProductoFila) => [p.unidad_medida, p.marca].filter(Boolean).join(', ')
const MAXIMO = 500 // productos por llamada de la RPC

export function ProductosUbicacion({ ubicacion, porId, ubicaciones, plantas, filas, onCambio }: {
  ubicacion: Ubicacion
  porId: Map<string, Ubicacion>
  ubicaciones: Ubicacion[]
  plantas: { id: string; nombre: string }[]
  /** Los productos del mueble, si quien lo muestra ya los tiene (null: están llegando). Sin esto, los pide aquí. */
  filas?: FilaUbicacion[] | null
  /** Algo cambió: hay que volver a contar los productos del mapa */
  onCambio: () => void
}) {
  const [cargados, setCargados] = useState<{ id: string; lista: FilaUbicacion[] } | null>(null)
  const [vez, setVez] = useState(0)
  const [organizando, setOrganizando] = useState(false)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [moviendo, setMoviendo] = useState(false)
  const [agregando, setAgregando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [tope, setTope] = useState({ id: ubicacion.id, n: 100 })
  const visibles = tope.id === ubicacion.id ? tope.n : 100
  const propias = filas === undefined
  const lista = useMemo(
    () => (propias ? (cargados?.id === ubicacion.id ? cargados.lista : null) : filas?.filter(x => cuelgaDe(x.codigo, ubicacion)) ?? null),
    [propias, filas, cargados, ubicacion],
  )

  useEffect(() => {
    if (!propias) return
    let vigente = true
    leerProductosDe({ codigo: ubicacion.codigo }).then(lista => { if (vigente) setCargados({ id: ubicacion.id, lista }) })
    return () => { vigente = false }
  }, [propias, ubicacion.id, ubicacion.codigo, vez])

  const gestionar = useCallback(async (accion: 'confirmar' | 'agregar' | 'mover' | 'quitar', productos: string[] | null, destino?: Ubicacion) => {
    setOcupado(true)
    const supabase = createClient()
    let n = 0
    for (let i = 0; i < Math.max(1, productos?.length ?? 1); i += MAXIMO) {
      const { data, error } = await supabase.rpc('gestionar_productos_ubicacion', {
        p_ubicacion_id: ubicacion.id, p_accion: accion, p_productos: productos?.slice(i, i + MAXIMO), p_destino: destino?.id,
      })
      if (error) {
        toast.error('No se pudo guardar', { description: error.message })
        setOcupado(false)
        return false
      }
      n += data ?? 0
    }
    const cuantos = `${n} producto${n === 1 ? '' : 's'}`
    toast.success({ confirmar: 'Ubicación confirmada', agregar: 'Producto agregado', mover: 'Productos movidos', quitar: 'Quitado de aquí' }[accion],
      { description: accion === 'mover' && destino ? `${cuantos} en ${lugarCorto(destino, porId)}.` : `${cuantos}.` })
    setOcupado(false)
    setMarcados(new Set())
    setVez(v => v + 1)
    onCambio()
    return true
  }, [ubicacion.id, porId, onCambio])

  const porConfirmar = lista?.filter(x => x.estado === 'por_confirmar').length ?? 0
  const ids = [...marcados]
  const alternar = (id: string) => setMarcados(m => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n })

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold text-tinta">Productos aquí{lista ? ` (${lista.length})` : ''}</h3>
        {!!lista?.length && (
          <button type="button" onClick={() => { setOrganizando(o => !o); setMarcados(new Set()) }} aria-pressed={organizando}
            className="flex min-h-9 items-center gap-1.5 text-sm font-semibold text-enlace">
            <ListChecks className="size-4" aria-hidden />{organizando ? 'Listo' : 'Organizar'}
          </button>
        )}
      </div>

      {porConfirmar > 0 && !organizando && ubicacion.tipo !== 'zona' && (
        <button type="button" disabled={ocupado}
          onClick={async () => {
            if (await confirmar({ titulo: '¿Confirmar todo lo de aquí?', mensaje: `Confirma solo si ya miraste que estos ${porConfirmar} productos sí están en ${lugarCorto(ubicacion, porId)}.`, textoConfirmar: 'Confirmar todo' })) gestionar('confirmar', null)
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-3 text-[15px] font-semibold text-aviso disabled:opacity-60">
          <Check className="size-4" aria-hidden />Confirmar los {porConfirmar} por confirmar
        </button>
      )}

      {lista === null ? <p className="py-2 text-sm text-suave">Cargando…</p>
        : lista.length === 0 ? <p className="py-2 text-sm text-suave">Todavía no hay productos asignados aquí.</p> : (
          <ul className="max-h-[45vh] divide-y divide-linea overflow-y-auto">
            {lista.slice(0, visibles).map(x => {
              const u = porId.get(x.ubicacion_id)
              const contenido = (
                <>
                  <MiniaturaProducto url={x.producto.imagen_url} nombre={x.producto.nombre} tam="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-tinta">{x.producto.nombre}</span>
                    <span className="block truncate text-sm text-suave">
                      {detalleDe(x.producto)}{u && u.id !== ubicacion.id ? ` · ${u.codigo.slice(ubicacion.codigo.length + 1)}` : ''}
                    </span>
                  </span>
                  {x.estado === 'por_confirmar' && <span className="shrink-0 rounded-full bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-2 py-0.5 text-xs font-semibold text-aviso">Por confirmar</span>}
                </>
              )
              return (
                <li key={`${x.producto.id}-${x.ubicacion_id}`}>
                  {organizando ? (
                    <label className="flex cursor-pointer items-center gap-3 py-2">
                      <input type="checkbox" checked={marcados.has(x.producto.id)} onChange={() => alternar(x.producto.id)} className="size-5 shrink-0 accent-[var(--accion)]" />
                      {contenido}
                    </label>
                  ) : (
                    <Link href={`/dashboard/inventario/${x.producto.id}`} className="flex items-center gap-3 py-2">{contenido}</Link>
                  )}
                </li>
              )
            })}
            {lista.length > visibles && (
              <li><button type="button" onClick={() => setTope({ id: ubicacion.id, n: visibles + 200 })} className="min-h-11 w-full text-sm font-semibold text-enlace">Ver más ({lista.length - visibles})</button></li>
            )}
          </ul>
        )}

      {organizando && lista && (
        <div className="space-y-2 rounded-xl bg-superficie-2 p-2">
          <div className="flex items-center justify-between px-1 text-sm text-suave">
            <span>{ids.length} elegido{ids.length === 1 ? '' : 's'}</span>
            <button type="button" className="min-h-9 font-semibold text-enlace"
              onClick={() => setMarcados(ids.length ? new Set() : new Set(lista.map(x => x.producto.id)))}>
              {ids.length ? 'Ninguno' : 'Todos'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 text-sm font-semibold min-[380px]:gap-2">
            <button type="button" disabled={!ids.length || ocupado} onClick={() => gestionar('confirmar', ids)}
              className="flex min-h-11 flex-wrap items-center justify-center gap-1 rounded-lg bg-accion px-1 text-sobre-accion disabled:opacity-50"><Check className="size-4" aria-hidden />Confirmar</button>
            <button type="button" disabled={!ids.length || ocupado} onClick={() => setMoviendo(true)}
              className="flex min-h-11 flex-wrap items-center justify-center gap-1 rounded-lg bg-superficie px-1 text-tinta disabled:opacity-50"><MoveRight className="size-4" aria-hidden />Mover</button>
            <button type="button" disabled={!ids.length || ocupado}
              onClick={async () => {
                if (await confirmar({ titulo: `¿Quitar ${ids.length === 1 ? 'este producto' : `estos ${ids.length} productos`} de aquí?`, mensaje: 'Solo se borra dónde está; el producto, su precio y su stock no cambian.', tono: 'peligro', textoConfirmar: 'Quitar' })) gestionar('quitar', ids)
              }}
              className="flex min-h-11 flex-wrap items-center justify-center gap-1 rounded-lg bg-superficie px-1 text-sale disabled:opacity-50"><Trash2 className="size-4" aria-hidden />Quitar</button>
          </div>
        </div>
      )}

      <button type="button" onClick={() => setAgregando(true)}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-linea text-[15px] font-semibold text-enlace">
        <Plus className="size-4" aria-hidden />{ubicacion.tipo === 'casilla' && lista?.length ? 'Agregar otro producto' : 'Agregar un producto aquí'}
      </button>

      <ElegirUbicacion abierto={moviendo} alCambiar={setMoviendo} titulo="¿A dónde se mueven?" descripcion={`${ids.length} producto${ids.length === 1 ? '' : 's'} de ${lugarCorto(ubicacion, porId)}`}
        ubicaciones={ubicaciones} plantas={plantas} onElegir={u => gestionar('mover', ids, u)} />
      <AgregarProducto abierto={agregando} alCambiar={setAgregando} lugar={lugarCorto(ubicacion, porId)} ya={new Set(lista?.filter(x => x.ubicacion_id === ubicacion.id).map(x => x.producto.id))}
        onElegir={p => gestionar('agregar', [p.id])} />
    </div>
  )
}

/** Buscar productos y dejarlos en la ubicación; la ventana sigue abierta para agregar varios seguidos */
function AgregarProducto({ abierto, alCambiar, lugar, ya, onElegir }: {
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  lugar: string
  ya: Set<string>
  onElegir: (p: ProductoFila) => void
}) {
  const [texto, setTexto] = useState('')
  const [buscados, setBuscados] = useState<{ texto: string; lista: ProductoFila[] }>({ texto: '', lista: [] })
  const t = texto.trim().replace(/[,()%*]/g, ' ')
  useEffect(() => {
    if (t.length < 2) return
    let vigente = true
    const espera = setTimeout(async () => {
      let consulta = createClient().from('productos').select('id, nombre, codigo, unidad_medida, marca, imagen_url').eq('activo', true)
      for (const f of filtrosPorPalabra(t)) consulta = consulta.or(f)
      const { data } = await consulta.order('nombre').order('unidad_medida').limit(30)
      if (vigente) setBuscados({ texto: t, lista: data ?? [] })
    }, 300)
    return () => { vigente = false; clearTimeout(espera) }
  }, [t])
  const lista = t.length >= 2 && buscados.texto === t ? buscados.lista : null

  return (
    <Dialogo abierto={abierto} alCambiar={alCambiar} titulo="Agregar productos" descripcion={lugar} contenidoDesplazable>
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nombre o código del producto" aria-label="Buscar un producto"
            className="h-11 w-full rounded-xl border border-linea bg-superficie-2 pl-9 pr-3 text-[16px] text-tinta placeholder:text-tenue" />
        </div>
        {lista && (
          <ul className="max-h-[46vh] divide-y divide-linea overflow-y-auto rounded-xl border border-linea">
            {lista.map(p => (
              <li key={p.id}>
                <button type="button" disabled={ya.has(p.id)} onClick={() => onElegir(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-superficie-2 disabled:opacity-60">
                  <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-tinta">{p.nombre}</span>
                    <span className="block truncate text-sm text-suave">{[detalleDe(p), p.codigo].filter(Boolean).join(' · ')}</span>
                  </span>
                  {ya.has(p.id) ? <Check className="size-5 shrink-0 text-entra" aria-label="Ya está aquí" /> : <Plus className="size-5 shrink-0 text-enlace" aria-hidden />}
                </button>
              </li>
            ))}
            {lista.length === 0 && <li className="p-4 text-center text-sm text-suave">Sin resultados.</li>}
          </ul>
        )}
      </div>
    </Dialogo>
  )
}
