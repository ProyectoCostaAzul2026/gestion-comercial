'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { leerInicio } from '@/lib/inicio'
import { Vista, VistaOfertas } from './vista-tienda'
import { SelectorPromocion } from './selector-promocion'
import { BadgePercent, Pause, Pencil, Play, Plus, Package, Ticket, ArrowUpRight, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Aviso } from '@/components/ui/aviso'
import { CabeceraOfertas } from './cabecera-ofertas'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { aHoraLocal, deHoraLocal, errorPrecioPromocion, estadoPromocion, precioOferta, textoHasta } from '@/lib/promociones-precio'

export interface ProductoPromocion {
  id: string
  nombre: string
  unidad_medida: string | null
  codigo: string | null
  imagen_url: string | null
  precio_venta: number
  costo: number | null
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  /** Precio fijo en la promoción; null: usa el porcentaje */
  precio: number | null
  porcentaje: number | null
  centenar: boolean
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
  productos: (Omit<ProductoPromocion, 'precio' | 'porcentaje'> & { precio: string; porcentaje: string })[]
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
  const fin = new Date(ahora.getTime() + 5 * 86400_000)
  return {
    id: null,
    nombre: '',
    pct: '',
    activa: true,
    productos: [],
    desde: aHoraLocal(ahora.toISOString()),
    hasta: aHoraLocal(fin.toISOString()),
  }
}

function borradorDe(p: PromocionAdmin): Borrador {
  return {
    id: p.id,
    nombre: p.nombre,
    pct: p.descuento_pct == null ? '' : String(p.descuento_pct),
    activa: p.activa,
    desde: aHoraLocal(p.desde),
    hasta: aHoraLocal(p.hasta),
    productos: p.productos.map((pr) => ({
      ...pr,
      porcentaje: pr.porcentaje == null ? '' : String(pr.porcentaje),
      precio: pr.precio == null ? '' : String(pr.precio),
    })),
  }
}

const porcentaje = (s: string) => (!s.trim() ? null : /^\d{1,2}([.,]\d{1,2})?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN)

const numeroONull = (s: string): number | null => {
  const t = s.trim()
  if (t && !/^\d+$/.test(t)) return NaN
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

export function PromocionesPanel({
  promociones,
  errorCarga,
  web,
  inicio,
}: {
  inicio?: unknown
  web?: boolean
  promociones: PromocionAdmin[]
  errorCarga: string | null
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)
  const pct = borrador ? porcentaje(borrador.pct) : null
  const errores = useMemo(() => {
    if (!borrador) return { general: [] as string[], porProducto: new Map<string, string>() }
    const general: string[] = []
    if (!borrador.nombre.trim()) general.push('Escribe el nombre de la promoción')
    const desde = deHoraLocal(borrador.desde),
      hasta = deHoraLocal(borrador.hasta)
    if (!desde || !hasta) general.push('Revisa las fechas')
    else if (new Date(hasta) <= new Date(desde)) general.push('La promoción debe terminar después de empezar')
    if (pct != null && (Number.isNaN(pct) || pct <= 0 || pct > 90)) general.push('El porcentaje va de 1 a 90')
    if (borrador.productos.length === 0) general.push('Agrega al menos un producto')
    const porProducto = new Map<string, string>()
    for (const p of borrador.productos) {
      const propio = porcentaje(p.porcentaje)
      const fijo = precioOferta(p.precio_venta, numeroONull(p.precio), propio ?? pct, p.centenar)
      const e =
        propio != null && (!(propio > 0) || propio > 90)
          ? 'Revisa el porcentaje individual'
          : Number.isNaN(fijo as number)
            ? 'El precio no es válido'
            : errorPrecioPromocion(
                {
                  precioVenta: p.precio_venta,
                  costo: p.costo,
                  tieneIva: p.tiene_iva,
                  ivaIncluido: p.iva_incluido,
                  porcentajeIva: p.porcentaje_iva,
                },
                fijo,
                pct != null && !Number.isNaN(pct) ? pct : null,
              )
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
      p_productos: borrador.productos.map((p) => ({
        producto_id: p.id,
        precio: numeroONull(p.precio),
        porcentaje: porcentaje(p.porcentaje),
        centenar: p.centenar,
      })),
    })
    setGuardando(false)
    if (error) {
      toast.error('No se guardó la promoción', { description: error.message })
      return
    }
    toast.success(borrador.id ? 'Promoción actualizada' : 'Promoción creada', {
      description: 'Ya cobra igual en caja y en la tienda web.',
    })
    setBorrador(null)
    router.refresh()
  }

  const cambiarActiva = async (p: PromocionAdmin) => {
    const { error } = await supabase.rpc('guardar_promocion', {
      p_id: p.id,
      p_nombre: p.nombre,
      p_descuento_pct: p.descuento_pct,
      p_desde: p.desde,
      p_hasta: p.hasta,
      p_activa: !p.activa,
      p_productos: p.productos.map((pr) => ({
        producto_id: pr.id,
        precio: pr.precio,
        porcentaje: pr.porcentaje,
        centenar: pr.centenar,
      })),
    })
    if (error) {
      toast.error('No se pudo cambiar', { description: error.message })
      return
    }
    toast.success(p.activa ? 'Promoción pausada' : 'Promoción activada')
    router.refresh()
  }

  const eliminar = async (p: PromocionAdmin) => {
    const ok = await confirmar({
      titulo: `¿Eliminar "${p.nombre}"?`,
      mensaje: 'Si ya se vendió algo con esta promoción, queda pausada para no perder el registro de esas ventas.',
      tono: 'peligro',
      textoConfirmar: 'Eliminar',
    })
    if (!ok) return
    const { data, error } = await supabase.rpc('eliminar_promocion', { p_id: p.id })
    if (error) {
      toast.error('No se pudo eliminar', { description: error.message })
      return
    }
    toast.success(data === 'desactivada' ? 'Tenía ventas: quedó pausada' : 'Promoción eliminada')
    router.refresh()
  }

  if (borrador) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina
          titulo={borrador.id ? 'Editar promoción' : 'Nueva promoción'}
          subtitulo="El precio se cobra igual en caja, en cotizaciones y en la tienda web, solo entre las fechas."
        />
        <div className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="promo-nombre">Nombre (lo ve el cliente)</Label>
            <Input
              id="promo-nombre"
              maxLength={80}
              value={borrador.nombre}
              placeholder="Ejemplo: Semana del plomero"
              onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })}
            />
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="promo-desde">Desde</Label>
              <Input
                id="promo-desde"
                className="max-w-full px-2"
                type="datetime-local"
                value={borrador.desde}
                onChange={(e) => setBorrador({ ...borrador, desde: e.target.value })}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="promo-hasta">Hasta</Label>
              <Input
                id="promo-hasta"
                className="max-w-full px-2"
                type="datetime-local"
                value={borrador.hasta}
                onChange={(e) => setBorrador({ ...borrador, hasta: e.target.value })}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="promo-pct">Descuento general (%)</Label>
              <Input
                id="promo-pct"
                inputMode="decimal"
                value={borrador.pct}
                placeholder="Opcional"
                onChange={(e) => setBorrador({ ...borrador, pct: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={borrador.activa} onCheckedChange={(v) => setBorrador({ ...borrador, activa: v })} />
            Activar durante estas fechas · hora de Bogotá
          </label>
          <p className="text-xs text-suave">
            Los porcentajes se redondean al centenar más cercano. El precio manual se respeta tal cual. Si hay un precio por cantidad
            más bajo, se aplica ese. Sin descuentos acumulados.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
          <h2 className="flex justify-between text-lg font-bold text-tinta">
            Elegir productos <span className="text-sm text-suave">{borrador.productos.length} / 500</span>
          </h2>
          <SelectorPromocion
            ids={borrador.productos.map((p) => p.id)}
            quitar={(id) => setBorrador({ ...borrador, productos: borrador.productos.filter((x) => x.id !== id) })}
            agregar={(lista) =>
              setBorrador({
                ...borrador,
                productos: [...borrador.productos, ...lista.map((p) => ({ ...p, precio: '', porcentaje: '', centenar: true }))],
              })
            }
          />
        </div>
        <Vista>
          <VistaOfertas
            inicio={leerInicio(inicio)}
            titulo={borrador.nombre}
            items={borrador.productos.slice(0, 12).map((p) => ({
              nombre: [p.nombre, p.unidad_medida].filter(Boolean).join(' '),
              imagen: p.imagen_url,
              normal: p.precio_venta,
              precio: errores.porProducto.has(p.id)
                ? null
                : precioOferta(p.precio_venta, numeroONull(p.precio), porcentaje(p.porcentaje) ?? pct, p.centenar),
            }))}
          />
        </Vista>
        <p className="text-xs text-suave">Solo se anuncian medidas publicadas y con existencias durante la vigencia de la promoción.</p>
        {borrador.productos.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-tinta">Precios de la selección</h2>
            <p className="text-sm text-suave">
              Personaliza el porcentaje o el precio final. Deja ambos vacíos para usar el descuento general.
            </p>
            {borrador.productos.map((p, idx) => {
              const resultante = precioOferta(p.precio_venta, numeroONull(p.precio), porcentaje(p.porcentaje) ?? pct, p.centenar)
              const error = errores.porProducto.get(p.id)
              const editar = (cambios: Partial<typeof p>) =>
                setBorrador({ ...borrador, productos: borrador.productos.map((x, i) => (i === idx ? { ...x, ...cambios } : x)) })
              return (
                <div key={p.id} className="space-y-3 rounded-2xl border border-linea bg-superficie p-3">
                  <div className="flex items-center gap-3">
                    <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
                    <div className="min-w-0 flex-1 text-sm font-semibold text-tinta">
                      {p.nombre} · {p.unidad_medida}
                      <span className="block text-xs text-suave">{p.codigo}</span>
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={`Quitar ${p.nombre}`}
                      className="size-11 text-suave hover:text-sale"
                      onClick={() => setBorrador({ ...borrador, productos: borrador.productos.filter((_, i) => i !== idx) })}
                    >
                      <X />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-suave">
                      Descuento (%)
                      <Input
                        inputMode="decimal"
                        value={p.porcentaje}
                        placeholder={p.precio ? 'Manual' : borrador.pct || 'General'}
                        onChange={(e) => editar({ porcentaje: e.target.value, precio: '', centenar: true })}
                      />
                    </label>
                    <label className="text-xs font-semibold text-suave">
                      Precio manual
                      <Input
                        inputMode="numeric"
                        value={p.precio}
                        placeholder="Automático"
                        onChange={(e) => editar({ precio: e.target.value, porcentaje: '' })}
                      />
                    </label>
                    <div className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-realce p-2 text-tinta sm:col-span-1">
                      {resultante != null && !error ? (
                        <>
                          <s className="text-sm text-suave">{pesos(p.precio_venta)}</s>
                          <strong className="cifra text-lg text-entra">{pesos(resultante)}</strong>
                        </>
                      ) : (
                        <>Normal {pesos(p.precio_venta)}</>
                      )}
                    </div>
                  </div>
                  {!p.centenar && !p.precio && (
                    <Button variant="outline" onClick={() => editar({ centenar: true })}>
                      Cambiar redondeo de $50 a $100
                    </Button>
                  )}
                  {error && <p className="text-xs font-semibold text-sale">{error}</p>}
                </div>
              )
            })}
          </div>
        )}

        {errores.general.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-suave">
            {errores.general.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setBorrador(null)} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando || errores.general.length > 0 || errores.porProducto.size > 0}>
            {guardando ? 'Guardando…' : 'Guardar promoción'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <CabeceraOfertas
        secundaria={web}
        titulo="Promociones"
        detalle="El banner muestra las medidas disponibles con descuento. El mismo precio aplica en cotizaciones."
      >
        <Button disabled={!!errorCarga} onClick={() => setBorrador(borradorNuevo())}>
          <Plus /> Nueva promoción
        </Button>
      </CabeceraOfertas>
      {web && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { href: 'kits', icono: Package, titulo: 'Kits', info: 'Combos y banners' },
            { href: 'cupones', icono: Ticket, titulo: 'Cupones', info: 'Códigos y vigencia' },
          ].map((x) => (
            <Link
              key={x.href}
              href={`/dashboard/${x.href}`}
              className="rounded-2xl border border-linea bg-superficie p-4 text-tinta hover:bg-realce"
            >
              <x.icono className="mb-2 size-5 text-entra" />
              <strong>
                {x.titulo} <ArrowUpRight className="inline size-4" />
              </strong>
              <span className="block text-xs text-suave">{x.info}</span>
            </Link>
          ))}
        </div>
      )}
      {errorCarga && <Aviso tono="aviso" icono={BadgePercent} titulo={errorCarga} />}
      {!errorCarga && promociones.length === 0 && (
        <div className="rounded-2xl border border-dashed border-linea p-8 text-center text-suave">
          <BadgePercent className="mx-auto mb-2 h-8 w-8" aria-hidden />
          Todavía no hay promociones.
        </div>
      )}
      {promociones.map((p) => {
        const estado = estadoPromocion(p)
        const etiqueta = ETIQUETA_ESTADO[estado]
        return (
          <div key={p.id} className="space-y-2 rounded-2xl border border-linea bg-superficie p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-tinta">{p.nombre}</h2>
                <p className="text-sm text-suave">
                  Desde{' '}
                  {new Date(p.desde).toLocaleString('es-CO', {
                    timeZone: 'America/Bogota',
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  , {textoHasta(p.hasta)}
                  {p.descuento_pct != null && <> · {p.descuento_pct}% general</>}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${etiqueta.clase}`}>{etiqueta.texto}</span>
            </div>
            <ul className="divide-y divide-linea rounded-xl bg-superficie-2 px-3">
              {p.productos.slice(0, 4).map((pr) => {
                const precio = precioOferta(pr.precio_venta, pr.precio, pr.porcentaje ?? p.descuento_pct, pr.centenar)
                return (
                  <li className="flex flex-wrap items-center justify-between gap-1 py-3 text-sm text-tinta" key={pr.id}>
                    <span>
                      {pr.nombre} · {pr.unidad_medida}
                    </span>
                    <span className="flex items-center gap-2">
                      <s className="text-suave">{pesos(pr.precio_venta)}</s>
                      <strong className="cifra text-entra">{precio != null && pesos(precio)}</strong>
                    </span>
                  </li>
                )
              })}
              {p.productos.length > 4 && <li className="py-2 text-sm text-suave">Y {p.productos.length - 4} más</li>}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" size="sm" variant="outline" onClick={() => setBorrador(borradorDe(p))}>
                <Pencil /> Editar
              </Button>
              {estado !== 'terminada' && (
                <Button className="min-h-11" size="sm" variant="outline" onClick={() => cambiarActiva(p)}>
                  {p.activa ? (
                    <>
                      <Pause /> Pausar
                    </>
                  ) : (
                    <>
                      <Play /> Activar
                    </>
                  )}
                </Button>
              )}
              <Button className="min-h-11" size="sm" variant="destructive" onClick={() => eliminar(p)}>
                <Trash2 /> Eliminar
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
