'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pause, Pencil, Play, Plus, Search, Tags, Trash2, UserPlus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Aviso } from '@/components/ui/aviso'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { avisoPorcentajeLista, errorPrecioLista, precioListaConPorcentaje } from '@/lib/listas-precios'

export interface ProductoLista {
  id: string
  nombre: string
  codigo: string | null
  imagen_url: string | null
  precio_venta: number
  costo: number | null
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  /** Precio fijo del producto en la lista */
  precio: number
}

export interface ClienteLista {
  id: string
  nombre: string
  telefono: string | null
}

export interface ListaAdmin {
  id: string
  nombre: string
  descuento_pct: number | null
  activa: boolean
  notas: string | null
  productos: ProductoLista[]
  clientes: ClienteLista[]
}

interface Borrador {
  id: string | null
  nombre: string
  pct: string
  activa: boolean
  notas: string
  productos: (Omit<ProductoLista, 'precio'> & { precio: string })[]
  clientes: ClienteLista[]
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

const numeroONull = (s: string): number | null => {
  const t = s.trim().replace(/\./g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

function borradorNuevo(): Borrador {
  return { id: null, nombre: '', pct: '', activa: true, notas: '', productos: [], clientes: [] }
}

function borradorDe(l: ListaAdmin): Borrador {
  return {
    id: l.id, nombre: l.nombre, pct: l.descuento_pct == null ? '' : String(l.descuento_pct), activa: l.activa,
    notas: l.notas ?? '', productos: l.productos.map(p => ({ ...p, precio: String(p.precio) })), clientes: l.clientes,
  }
}

export function ListasPreciosPanel({ listas, errorCarga }: { listas: ListaAdmin[]; errorCarga: string | null }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [resultados, setResultados] = useState<{ id: string; nombre: string; precio_venta: number; imagen_url: string | null }[]>([])
  const [busquedaCliente, setBusquedaCliente] = useState('')
  const [clientesEncontrados, setClientesEncontrados] = useState<ClienteLista[]>([])

  // En qué lista está hoy cada cliente, para avisar que se cambia de lista
  const listaDeCliente = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string }>()
    for (const l of listas) for (const c of l.clientes) m.set(c.id, { id: l.id, nombre: l.nombre })
    return m
  }, [listas])

  const buscar = useCallback(async (q: string) => {
    setBusqueda(q)
    if (q.trim().length < 2) { setResultados([]); return }
    const { data } = await supabase.rpc('buscar_productos', { p_query: q.trim() })
    setResultados((data ?? []).slice(0, 12).map(p => ({ id: p.id, nombre: p.nombre, precio_venta: Number(p.precio_venta), imagen_url: p.imagen_url })))
  }, [supabase])

  const buscarCliente = useCallback(async (q: string) => {
    setBusquedaCliente(q)
    if (q.trim().length < 2) { setClientesEncontrados([]); return }
    const { data } = await supabase.rpc('buscar_clientes', { p_query: q.trim() })
    setClientesEncontrados((data ?? []).filter(c => !c.es_cliente_generico).slice(0, 10)
      .map(c => ({ id: c.id, nombre: c.nombre, telefono: c.telefono ?? null })))
  }, [supabase])

  const agregar = async (id: string) => {
    if (!borrador || borrador.productos.some(p => p.id === id)) { setBusqueda(''); setResultados([]); return }
    const { data, error } = await supabase.from('productos')
      .select('id, nombre, codigo, imagen_url, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva')
      .eq('id', id).single()
    if (error || !data) { toast.error('No se pudo leer el producto'); return }
    setBorrador(b => b && ({
      ...b,
      productos: [...b.productos, {
        id: data.id, nombre: data.nombre, codigo: data.codigo, imagen_url: data.imagen_url,
        precio_venta: Number(data.precio_venta), costo: data.precio_costo_base == null ? null : Number(data.precio_costo_base),
        tiene_iva: !!data.tiene_iva, iva_incluido: !!data.iva_incluido, porcentaje_iva: Number(data.porcentaje_iva ?? 0),
        precio: '',
      }],
    }))
    setBusqueda(''); setResultados([])
  }

  const agregarCliente = (c: ClienteLista) => {
    setBorrador(b => b && (b.clientes.some(x => x.id === c.id) ? b : { ...b, clientes: [...b.clientes, c] }))
    setBusquedaCliente(''); setClientesEncontrados([])
  }

  const pct = borrador ? numeroONull(borrador.pct) : null
  const errores = useMemo(() => {
    if (!borrador) return { general: [] as string[], porProducto: new Map<string, string>() }
    const general: string[] = []
    if (!borrador.nombre.trim()) general.push('Escribe el nombre de la lista')
    if (pct != null && (Number.isNaN(pct) || pct <= 0 || pct > 50)) general.push('El porcentaje va de 1 a 50')
    if (pct == null && borrador.productos.length === 0) general.push('Pon un porcentaje para toda la lista o agrega productos con su precio')
    if (borrador.notas.length > 500) general.push('Las notas pueden tener máximo 500 letras')
    const porProducto = new Map<string, string>()
    for (const p of borrador.productos) {
      const fijo = numeroONull(p.precio)
      const e = Number.isNaN(fijo as number) ? 'El precio no es válido'
        : errorPrecioLista({ precioVenta: p.precio_venta, costo: p.costo, tieneIva: p.tiene_iva, ivaIncluido: p.iva_incluido, porcentajeIva: p.porcentaje_iva }, fijo)
      if (e) porProducto.set(p.id, e)
    }
    return { general, porProducto }
  }, [borrador, pct])

  const guardar = async () => {
    if (!borrador || errores.general.length > 0 || errores.porProducto.size > 0) return
    setGuardando(true)
    const { data: id, error } = await supabase.rpc('guardar_lista_precios', {
      p_id: borrador.id,
      p_nombre: borrador.nombre.trim(),
      p_descuento_pct: pct,
      p_activa: borrador.activa,
      p_notas: borrador.notas.trim() || null,
      p_productos: borrador.productos.map(p => ({ producto_id: p.id, precio: numeroONull(p.precio) })),
    })
    if (error || !id) {
      setGuardando(false)
      toast.error('No se guardó la lista', { description: error?.message })
      return
    }
    // Clientes: se asignan los nuevos y se les quita la lista a los que salieron (una lista pausada no se puede asignar)
    const antes = new Set(borrador.id ? (listas.find(l => l.id === borrador.id)?.clientes ?? []).map(c => c.id) : [])
    const ahora = new Set(borrador.clientes.map(c => c.id))
    const fallos: string[] = []
    if (borrador.activa) {
      for (const c of borrador.clientes) {
        if (antes.has(c.id)) continue
        const { error: e } = await supabase.rpc('asignar_lista_cliente', { p_cliente_id: c.id, p_lista_id: id })
        if (e) fallos.push(`${c.nombre}: ${e.message}`)
      }
    } else if (borrador.clientes.some(c => !antes.has(c.id))) {
      fallos.push('Una lista pausada no se le puede poner a clientes nuevos. Actívala y vuelve a agregarlos.')
    }
    for (const cid of antes) {
      if (ahora.has(cid)) continue
      const { error: e } = await supabase.rpc('asignar_lista_cliente', { p_cliente_id: cid, p_lista_id: null })
      if (e) fallos.push(e.message)
    }
    setGuardando(false)
    if (fallos.length > 0) toast.error('La lista se guardó, pero no todos los clientes quedaron', { description: fallos.join(' · ') })
    else toast.success(borrador.id ? 'Lista actualizada' : 'Lista creada', { description: 'En caja, sus clientes ya pagan estos precios.' })
    setBorrador(null)
    router.refresh()
  }

  const cambiarActiva = async (l: ListaAdmin) => {
    const { error } = await supabase.rpc('guardar_lista_precios', {
      p_id: l.id, p_nombre: l.nombre, p_descuento_pct: l.descuento_pct, p_activa: !l.activa, p_notas: l.notas,
      p_productos: l.productos.map(p => ({ producto_id: p.id, precio: p.precio })),
    })
    if (error) { toast.error('No se pudo cambiar', { description: error.message }); return }
    toast.success(l.activa ? 'Lista pausada: sus clientes pagan el precio normal' : 'Lista activada')
    router.refresh()
  }

  const eliminar = async (l: ListaAdmin) => {
    const ok = await confirmar({
      titulo: `¿Eliminar "${l.nombre}"?`,
      mensaje: 'Sus clientes quedan sin lista y pagan el precio normal. Si ya se vendió algo con esta lista, queda pausada para no perder el registro de esas ventas.',
      tono: 'peligro', textoConfirmar: 'Eliminar',
    })
    if (!ok) return
    const { data, error } = await supabase.rpc('eliminar_lista_precios', { p_id: l.id })
    if (error) { toast.error('No se pudo eliminar', { description: error.message }); return }
    toast.success(data === 'desactivada' ? 'Tenía ventas: quedó pausada y sin clientes' : 'Lista eliminada')
    router.refresh()
  }

  if (borrador) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina titulo={borrador.id ? 'Editar lista de precios' : 'Nueva lista de precios'}
          subtitulo="Precios menores que el normal para los clientes que la tengan. Se cobran en caja al elegir el cliente." />
        <div className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="lista-nombre">Nombre</Label>
              <Input id="lista-nombre" maxLength={80} value={borrador.nombre} placeholder="Ejemplo: Plomeros frecuentes"
                onChange={e => setBorrador({ ...borrador, nombre: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lista-pct">Descuento para todo (%)</Label>
              <Input id="lista-pct" inputMode="decimal" value={borrador.pct} placeholder="Opcional"
                onChange={e => setBorrador({ ...borrador, pct: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lista-notas">Notas internas</Label>
            <Textarea id="lista-notas" rows={2} maxLength={500} value={borrador.notas}
              onChange={e => setBorrador({ ...borrador, notas: e.target.value })} />
          </div>
          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={borrador.activa} onCheckedChange={v => setBorrador({ ...borrador, activa: v })} />
            Activa (si la pausas, sus clientes pagan el precio normal)
          </label>
          <p className="text-xs text-suave">
            Cada producto usa su precio fijo si lo escribes; si no, el porcentaje, redondeado hacia abajo a $50. Nunca se suma a
            una promoción: se cobra la más barata. Nunca queda bajo el costo: si el costo sube, ese producto vuelve al precio
            normal. Una línea con precio de lista no admite descuento adicional.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
          <h2 className="text-lg font-bold text-tinta">Clientes ({borrador.clientes.length})</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" />
            <Input value={busquedaCliente} onChange={e => buscarCliente(e.target.value)} placeholder="Buscar cliente para agregar…" className="pl-9" />
            {clientesEncontrados.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-linea bg-superficie shadow-xl">
                {clientesEncontrados.map(c => {
                  const otra = listaDeCliente.get(c.id)
                  return (
                    <button key={c.id} type="button" onClick={() => agregarCliente(c)}
                      className="flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-velo/5">
                      <UserPlus className="h-4 w-4 text-suave" aria-hidden />
                      <span className="flex-1 text-tinta">{c.nombre}</span>
                      {otra && otra.id !== borrador.id && <span className="text-xs text-suave">Tiene {otra.nombre}, pasa a esta</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          {borrador.clientes.length === 0 && <p className="text-sm text-suave">Todavía sin clientes: la lista no le cambia el precio a nadie.</p>}
          <div className="flex flex-wrap gap-2">
            {borrador.clientes.map(c => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-full border border-linea bg-superficie-2 py-1 pl-3 pr-1 text-sm text-tinta">
                {c.nombre}
                <button type="button" aria-label={`Quitar a ${c.nombre} de la lista`} className="p-1 text-suave hover:text-sale"
                  onClick={() => setBorrador({ ...borrador, clientes: borrador.clientes.filter(x => x.id !== c.id) })}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
          <h2 className="text-lg font-bold text-tinta">Productos con precio propio ({borrador.productos.length})</h2>
          {pct != null && !Number.isNaN(pct) && (
            <p className="text-sm text-suave">Los demás productos llevan el {pct}% de descuento.</p>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" />
            <Input value={busqueda} onChange={e => buscar(e.target.value)} placeholder="Buscar producto para agregar…" className="pl-9" />
            {resultados.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-linea bg-superficie shadow-xl">
                {resultados.map(r => (
                  <button key={r.id} type="button" onClick={() => agregar(r.id)}
                    className="flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-velo/5">
                    <MiniaturaProducto url={r.imagen_url} nombre={r.nombre} tam="xs" />
                    <span className="flex-1 text-tinta">{r.nombre}</span>
                    <span className="cifra text-xs text-suave">{pesos(r.precio_venta)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {borrador.productos.map((p, idx) => {
            const error = errores.porProducto.get(p.id)
            const fijo = numeroONull(p.precio)
            const conPct = pct != null && !Number.isNaN(pct) ? precioListaConPorcentaje(p.precio_venta, pct) : null
            const datos = { precioVenta: p.precio_venta, costo: p.costo, tieneIva: p.tiene_iva, ivaIncluido: p.iva_incluido, porcentajeIva: p.porcentaje_iva }
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-linea bg-superficie-2 p-2">
                <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] text-tinta">{p.nombre}</p>
                  <p className="text-xs text-suave">
                    Normal {pesos(p.precio_venta)}
                    {fijo != null && !Number.isNaN(fijo) && !error && <> · En la lista <strong className="text-entra">{pesos(fijo)}</strong></>}
                    {conPct != null && fijo == null && !avisoPorcentajeLista(datos, pct!) && <> · Con el % quedaría en {pesos(conPct)}</>}
                  </p>
                  {error && <p className="text-xs font-semibold text-sale">{error}</p>}
                </div>
                <Input aria-label={`Precio de lista de ${p.nombre}`} inputMode="numeric" value={p.precio} placeholder="Precio" className="h-9 w-28"
                  onChange={e => setBorrador({ ...borrador, productos: borrador.productos.map((x, i) => i === idx ? { ...x, precio: e.target.value } : x) })} />
                <button type="button" aria-label={`Quitar ${p.nombre}`} className="p-2 text-suave hover:text-sale"
                  onClick={() => setBorrador({ ...borrador, productos: borrador.productos.filter((_, i) => i !== idx) })}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>

        {errores.general.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-suave">{errores.general.map(e => <li key={e}>{e}</li>)}</ul>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setBorrador(null)} disabled={guardando}>Cancelar</Button>
          <Button onClick={guardar} disabled={guardando || errores.general.length > 0 || errores.porProducto.size > 0}>
            {guardando ? 'Guardando…' : 'Guardar lista'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Listas de precios"
        subtitulo="Precios para clientes frecuentes. Se cobran en caja cuando eliges al cliente; la tienda web no los usa."
        acciones={<Button onClick={() => setBorrador(borradorNuevo())}><Plus /> Nueva lista</Button>} />
      {errorCarga && <Aviso tono="aviso" icono={Tags} titulo={errorCarga} />}
      {!errorCarga && listas.length === 0 && (
        <div className="rounded-2xl border border-dashed border-linea p-8 text-center text-suave">
          <Tags className="mx-auto mb-2 h-8 w-8" aria-hidden />
          Todavía no hay listas de precios.
        </div>
      )}
      {listas.map(l => (
        <div key={l.id} className="space-y-2 rounded-2xl border border-linea bg-superficie p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-tinta">{l.nombre}</h2>
              <p className="text-sm text-suave">
                {l.descuento_pct != null ? `${l.descuento_pct}% en todo` : 'Solo productos con precio propio'}
                {l.productos.length > 0 && <> · {l.productos.length} con precio propio</>}
              </p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${l.activa ? 'bg-[color-mix(in_oklab,var(--entra)_14%,transparent)] text-entra' : 'bg-realce text-suave'}`}>
              {l.activa ? 'Activa' : 'Pausada'}
            </span>
          </div>
          <p className="text-sm text-tinta">
            {l.clientes.length === 0 ? 'Sin clientes'
              : <>{l.clientes.slice(0, 4).map(c => c.nombre).join(', ')}{l.clientes.length > 4 && ` y ${l.clientes.length - 4} más`}</>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setBorrador(borradorDe(l))}><Pencil /> Editar</Button>
            <Button size="sm" variant="outline" onClick={() => cambiarActiva(l)}>
              {l.activa ? <><Pause /> Pausar</> : <><Play /> Activar</>}
            </Button>
            <Button size="sm" variant="destructive" onClick={() => eliminar(l)}><Trash2 /> Eliminar</Button>
          </div>
        </div>
      ))}
    </div>
  )
}
