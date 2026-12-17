'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BadgePercent, Pause, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Aviso } from '@/components/ui/aviso'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import {
  aHoraLocal, deHoraLocal, errorPrecioPromocion, estadoPromocion, precioConPorcentaje, textoHasta,
} from '@/lib/promociones-precio'

export interface ProductoPromocion {
  id: string
  nombre: string
  codigo: string | null
  imagen_url: string | null
  precio_venta: number
  costo: number | null
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  /** Precio fijo en la promoción; null: usa el porcentaje */
  precio: number | null
}

export interface PromocionAdmin {
  id: string
  nombre: string
  descuento_pct: number | null
  desde: string
  hasta: string
  activa: boolean
  productos: ProductoPromocion[]
}

interface Borrador {
  id: string | null
  nombre: string
  pct: string
  desde: string
  hasta: string
  activa: boolean
  productos: (Omit<ProductoPromocion, 'precio'> & { precio: string })[]
}

const ETIQUETA_ESTADO = {
  activa: { texto: 'Vigente', clase: 'bg-[color-mix(in_oklab,var(--entra)_14%,transparent)] text-entra' },
  programada: { texto: 'Programada', clase: 'bg-accion/15 text-tinta' },
  terminada: { texto: 'Terminada', clase: 'bg-realce text-suave' },
  pausada: { texto: 'Pausada', clase: 'bg-realce text-suave' },
} as const

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

function borradorNuevo(): Borrador {
  const ahora = new Date()
  const fin = new Date(ahora.getTime() + 7 * 86400_000)
  return {
    id: null, nombre: '', pct: '', activa: true, productos: [],
    desde: aHoraLocal(ahora.toISOString()),
    hasta: aHoraLocal(fin.toISOString()).slice(0, 10) + 'T23:59',
  }
}

function borradorDe(p: PromocionAdmin): Borrador {
  return {
    id: p.id, nombre: p.nombre, pct: p.descuento_pct == null ? '' : String(p.descuento_pct), activa: p.activa,
    desde: aHoraLocal(p.desde), hasta: aHoraLocal(p.hasta),
    productos: p.productos.map(pr => ({ ...pr, precio: pr.precio == null ? '' : String(pr.precio) })),
  }
}

const numeroONull = (s: string): number | null => {
  const t = s.trim().replace(/\./g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

export function PromocionesPanel({ promociones, errorCarga }: { promociones: PromocionAdmin[]; errorCarga: string | null }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [resultados, setResultados] = useState<{ id: string; nombre: string; precio_venta: number; imagen_url: string | null }[]>([])

  const buscar = useCallback(async (q: string) => {
    setBusqueda(q)
    if (q.trim().length < 2) { setResultados([]); return }
    const { data } = await supabase.rpc('buscar_productos', { p_query: q.trim() })
    setResultados((data ?? []).slice(0, 12).map(p => ({ id: p.id, nombre: p.nombre, precio_venta: Number(p.precio_venta), imagen_url: p.imagen_url })))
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

  const pct = borrador ? numeroONull(borrador.pct) : null
  const errores = useMemo(() => {
    if (!borrador) return { general: [] as string[], porProducto: new Map<string, string>() }
    const general: string[] = []
    if (!borrador.nombre.trim()) general.push('Escribe el nombre de la promoción')
    const desde = deHoraLocal(borrador.desde), hasta = deHoraLocal(borrador.hasta)
    if (!desde || !hasta) general.push('Revisa las fechas')
    else if (new Date(hasta) <= new Date(desde)) general.push('La promoción debe terminar después de empezar')
    if (pct != null && (Number.isNaN(pct) || pct <= 0 || pct > 90)) general.push('El porcentaje va de 1 a 90')
    if (borrador.productos.length === 0) general.push('Agrega al menos un producto')
    const porProducto = new Map<string, string>()
    for (const p of borrador.productos) {
      const fijo = numeroONull(p.precio)
      const e = Number.isNaN(fijo as number) ? 'El precio no es válido'
        : errorPrecioPromocion({ precioVenta: p.precio_venta, costo: p.costo, tieneIva: p.tiene_iva, ivaIncluido: p.iva_incluido, porcentajeIva: p.porcentaje_iva },
          fijo, pct != null && !Number.isNaN(pct) ? pct : null)
      if (e) porProducto.set(p.id, e)
    }
    return { general, porProducto }
  }, [borrador, pct])

  const guardar = async () => {
    if (!borrador || errores.general.length > 0 || errores.porProducto.size > 0) return
    setGuardando(true)
    const { error } = await supabase.rpc('guardar_promocion', {
      p_id: borrador.id,
      p_nombre: borrador.nombre.trim(),
      p_descuento_pct: pct,
      p_desde: deHoraLocal(borrador.desde)!,
      p_hasta: deHoraLocal(borrador.hasta)!,
      p_activa: borrador.activa,
      p_productos: borrador.productos.map(p => ({ producto_id: p.id, precio: numeroONull(p.precio) })),
    })
    setGuardando(false)
    if (error) { toast.error('No se guardó la promoción', { description: error.message }); return }
    toast.success(borrador.id ? 'Promoción actualizada' : 'Promoción creada', { description: 'Ya cobra igual en caja y en la tienda web.' })
    setBorrador(null)
    router.refresh()
  }

  const cambiarActiva = async (p: PromocionAdmin) => {
    const { error } = await supabase.rpc('guardar_promocion', {
      p_id: p.id, p_nombre: p.nombre, p_descuento_pct: p.descuento_pct, p_desde: p.desde, p_hasta: p.hasta,
      p_activa: !p.activa, p_productos: p.productos.map(pr => ({ producto_id: pr.id, precio: pr.precio })),
    })
    if (error) { toast.error('No se pudo cambiar', { description: error.message }); return }
    toast.success(p.activa ? 'Promoción pausada' : 'Promoción activada')
    router.refresh()
  }

  const eliminar = async (p: PromocionAdmin) => {
    const ok = await confirmar({
      titulo: `¿Eliminar "${p.nombre}"?`,
      mensaje: 'Si ya se vendió algo con esta promoción, queda pausada para no perder el registro de esas ventas.',
      tono: 'peligro', textoConfirmar: 'Eliminar',
    })
    if (!ok) return
    const { data, error } = await supabase.rpc('eliminar_promocion', { p_id: p.id })
    if (error) { toast.error('No se pudo eliminar', { description: error.message }); return }
    toast.success(data === 'desactivada' ? 'Tenía ventas: quedó pausada' : 'Promoción eliminada')
    router.refresh()
  }

  if (borrador) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina titulo={borrador.id ? 'Editar promoción' : 'Nueva promoción'}
          subtitulo="El precio se cobra igual en caja, en cotizaciones y en la tienda web, solo entre las fechas." />
        <div className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
          <div className="space-y-1.5">
            <Label htmlFor="promo-nombre">Nombre (lo ve el cliente)</Label>
            <Input id="promo-nombre" maxLength={80} value={borrador.nombre} placeholder="Ejemplo: Semana del plomero"
              onChange={e => setBorrador({ ...borrador, nombre: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="promo-desde">Desde</Label>
              <Input id="promo-desde" type="datetime-local" value={borrador.desde} onChange={e => setBorrador({ ...borrador, desde: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="promo-hasta">Hasta</Label>
              <Input id="promo-hasta" type="datetime-local" value={borrador.hasta} onChange={e => setBorrador({ ...borrador, hasta: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="promo-pct">Descuento para todos (%)</Label>
              <Input id="promo-pct" inputMode="decimal" value={borrador.pct} placeholder="Opcional"
                onChange={e => setBorrador({ ...borrador, pct: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={borrador.activa} onCheckedChange={v => setBorrador({ ...borrador, activa: v })} />
            Activa (si la pausas, no se cobra aunque esté entre las fechas)
          </label>
          <p className="text-xs text-suave">
            Cada producto usa su precio fijo si lo escribes; si no, el porcentaje, redondeado hacia abajo a $50. Una línea en
            promoción no admite descuento adicional, y si en caja o en la web llevan suficientes unidades para un precio por
            cantidad más barato, se cobra ese.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
          <h2 className="text-lg font-bold text-tinta">Productos ({borrador.productos.length})</h2>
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
            const fijo = numeroONull(p.precio)
            const resultante = fijo != null && !Number.isNaN(fijo) ? fijo
              : pct != null && !Number.isNaN(pct) ? precioConPorcentaje(p.precio_venta, pct) : null
            const error = errores.porProducto.get(p.id)
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-linea bg-superficie-2 p-2">
                <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] text-tinta">{p.nombre}</p>
                  <p className="text-xs text-suave">
                    Normal {pesos(p.precio_venta)}
                    {resultante != null && !error && <> · En promoción <strong className="text-entra">{pesos(resultante)}</strong></>}
                  </p>
                  {error && <p className="text-xs font-semibold text-sale">{error}</p>}
                </div>
                <Input aria-label={`Precio fijo de ${p.nombre}`} inputMode="numeric" value={p.precio}
                  placeholder={pct != null && !Number.isNaN(pct) ? 'Con el %' : 'Precio'} className="h-9 w-28"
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
            {guardando ? 'Guardando…' : 'Guardar promoción'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Promociones"
        subtitulo="Precios especiales con fecha. Se cobran igual en caja, en cotizaciones y en la tienda web."
        acciones={<Button onClick={() => setBorrador(borradorNuevo())}><Plus /> Nueva promoción</Button>} />
      {errorCarga && <Aviso tono="aviso" icono={BadgePercent} titulo={errorCarga} />}
      {!errorCarga && promociones.length === 0 && (
        <div className="rounded-2xl border border-dashed border-linea p-8 text-center text-suave">
          <BadgePercent className="mx-auto mb-2 h-8 w-8" aria-hidden />
          Todavía no hay promociones.
        </div>
      )}
      {promociones.map(p => {
        const estado = estadoPromocion(p)
        const etiqueta = ETIQUETA_ESTADO[estado]
        return (
          <div key={p.id} className="space-y-2 rounded-2xl border border-linea bg-superficie p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-tinta">{p.nombre}</h2>
                <p className="text-sm text-suave">
                  Desde {new Date(p.desde).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}, {textoHasta(p.hasta)}
                  {p.descuento_pct != null && <> · {p.descuento_pct}% a los que no tienen precio fijo</>}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${etiqueta.clase}`}>{etiqueta.texto}</span>
            </div>
            <p className="text-sm text-tinta">
              {p.productos.slice(0, 4).map(pr => pr.nombre).join(', ')}
              {p.productos.length > 4 && ` y ${p.productos.length - 4} más`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setBorrador(borradorDe(p))}><Pencil /> Editar</Button>
              {estado !== 'terminada' && (
                <Button size="sm" variant="outline" onClick={() => cambiarActiva(p)}>
                  {p.activa ? <><Pause /> Pausar</> : <><Play /> Activar</>}
                </Button>
              )}
              <Button size="sm" variant="destructive" onClick={() => eliminar(p)}><Trash2 /> Eliminar</Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
