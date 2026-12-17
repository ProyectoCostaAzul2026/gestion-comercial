'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Boxes, EyeOff, Globe, Pause, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Aviso } from '@/components/ui/aviso'
import { Tarjetas, Vista } from './vista-tienda'
import { Campana } from '@/campanas/Campana'
import { CabeceraOfertas } from './cabecera-ofertas'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { cantidadKit, descuentoKit, kitBajoCosto, maximoDescuentoKit, pisoProducto, erroresKit, precioKit, textoDescuento, totalKit } from '@/lib/kits'

export interface ProductoKit {
  id: string
  nombre: string
  codigo: string | null
  imagen_url: string | null
  precio_venta: number
  activo: boolean
  /** Costo con IVA: el precio de kit nunca baja de aquí */
  piso: number
  cantidad: number
}

export interface KitAdmin {
  id: string
  nombre: string
  slug: string
  descripcion: string | null
  imagen_url: string | null
  activo: boolean
  publicado_web: boolean
  orden: number
  /** Descuento de 0 a 10 % si se lleva el kit completo (0: sin descuento) */
  descuento_pct: number
  /** Sale como banner en la portada de la tienda */
  banner: boolean
  productos: ProductoKit[]
}

interface Borrador {
  id: string | null
  nombre: string
  descripcion: string
  imagen: string
  activo: boolean
  publicado_web: boolean
  orden: string
  descuento: string
  banner: boolean
  productos: (Omit<ProductoKit, 'cantidad'> & { cantidad: string })[]
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

function borradorNuevo(): Borrador {
  return { id: null, nombre: '', descripcion: '', imagen: '', activo: true, publicado_web: false, orden: '0', descuento: '0', banner: false, productos: [] }
}

function borradorDe(k: KitAdmin): Borrador {
  return {
    id: k.id, nombre: k.nombre, descripcion: k.descripcion ?? '', imagen: k.imagen_url ?? '', activo: k.activo,
    publicado_web: k.publicado_web, orden: String(k.orden), descuento: textoDescuento(k.descuento_pct), banner: k.banner, productos: k.productos.map(p => ({ ...p, cantidad: String(p.cantidad) })),
  }
}

// Sin la migración del descuento (sql/kits_descuento.sql) guardar_kit tiene 8 argumentos: no se le mandan los nuevos
const argumentos = (b: { id: string | null; nombre: string; descripcion: string; imagen: string; activo: boolean; publicado_web: boolean; orden: number; descuento: number; banner: boolean; productos: { id: string; cantidad: number }[] }, conDescuento: boolean) => ({
  p_id: b.id,
  p_nombre: b.nombre.trim(),
  p_descripcion: b.descripcion.trim() || null,
  p_imagen_url: b.imagen.trim() || null,
  p_activo: b.activo,
  p_publicado_web: b.publicado_web,
  p_orden: b.orden,
  p_productos: b.productos.map(p => ({ producto_id: p.id, cantidad: p.cantidad })),
  ...(conDescuento ? { p_descuento_pct: b.descuento, p_banner: b.banner } : {}),
})

export function KitsPanel({ kits, errorCarga, descuentoDisponible = true }: { kits: KitAdmin[]; errorCarga: string | null; descuentoDisponible?: boolean }) {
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
    setBusqueda(''); setResultados([])
    if (!borrador || borrador.productos.some(p => p.id === id)) return
    const { data, error } = await supabase.from('productos')
      .select('id, nombre, codigo, imagen_url, precio_venta, activo, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva').eq('id', id).single()
    if (error || !data) { toast.error('No se pudo leer el producto'); return }
    setBorrador(b => b && ({
      ...b,
      productos: [...b.productos, {
        id: data.id, nombre: data.nombre, codigo: data.codigo, imagen_url: data.imagen_url,
        precio_venta: Number(data.precio_venta), activo: data.activo, cantidad: '1',
        piso: pisoProducto({
          precio_costo_base: data.precio_costo_base == null ? null : Number(data.precio_costo_base),
          tiene_iva: data.tiene_iva, iva_incluido: data.iva_incluido,
          porcentaje_iva: data.porcentaje_iva == null ? null : Number(data.porcentaje_iva),
        }),
      }],
    }))
  }

  const mover = (idx: number, paso: -1 | 1) => setBorrador(b => {
    if (!b) return b
    const destino = idx + paso
    if (destino < 0 || destino >= b.productos.length) return b
    const productos = [...b.productos]
    ;[productos[idx], productos[destino]] = [productos[destino], productos[idx]]
    return { ...b, productos }
  })

  const errores = useMemo(() => {
    if (!borrador) return []
    const e = erroresKit(descuentoDisponible ? borrador : { ...borrador, descuento: '0' })
    const pct = descuentoKit(borrador.descuento) ?? 0
    if (descuentoDisponible && pct > 0) {
      for (const p of borrador.productos) {
        const maximo = maximoDescuentoKit(p.precio_venta, p.piso)
        if (kitBajoCosto(p.precio_venta, pct, p.piso)) e.push(`Con ${textoDescuento(pct)} % "${p.nombre}" queda por debajo de su costo. Para ese producto el máximo es ${textoDescuento(maximo)} %`)
      }
    }
    if (borrador.activo) for (const p of borrador.productos) if (!p.activo) e.push(`"${p.nombre}" está desactivado: quítalo del kit o pausa el kit`)
    if (!/^-?[0-9]{1,4}$/.test(borrador.orden.trim())) e.push('El orden es un número entero')
    return e
  }, [borrador, descuentoDisponible])

  const total = borrador ? totalKit(borrador.productos.map(p => ({ cantidad: cantidadKit(p.cantidad) ?? 0, precio: p.precio_venta }))) : 0
  const pctBorrador = borrador && descuentoDisponible ? descuentoKit(borrador.descuento) ?? 0 : 0
  const totalConKit = borrador ? totalKit(borrador.productos.map(p => ({ cantidad: cantidadKit(p.cantidad) ?? 0, precio: precioKit(p.precio_venta, pctBorrador, p.piso) }))) : 0

  const confirmarRetiro = (nombre: string, editando = false) => confirmar({
    titulo: '¿Retirar el banner del kit?',
    mensaje: editando
      ? 'Se guardarán tus cambios y el kit dejará de aparecer en el carrusel de la portada.'
      : 'Solo se retirará del carrusel de la portada. El kit y su descuento se conservarán.',
    detalle: [{ etiqueta: 'Kit', valor: nombre }],
    textoConfirmar: editando ? 'Guardar y retirar' : 'Retirar banner',
  })

  const guardar = async () => {
    if (!borrador || errores.length > 0) return
    if (!borrador.banner && kits.some(k => k.id === borrador.id && k.banner)
      && !await confirmarRetiro(borrador.nombre, true)) return
    setGuardando(true)
    const { error } = await supabase.rpc('guardar_kit', argumentos({
      ...borrador,
      orden: Number(borrador.orden.trim()),
      descuento: descuentoKit(borrador.descuento) ?? 0,
      productos: borrador.productos.map(p => ({ id: p.id, cantidad: cantidadKit(p.cantidad)! })),
    }, descuentoDisponible))
    setGuardando(false)
    if (error) { toast.error('No se guardó el kit', { description: error.message }); return }
    toast.success(borrador.id ? 'Kit actualizado' : 'Kit creado', {
      description: borrador.publicado_web && borrador.activo ? 'En caja ya se puede agregar, y la tienda lo muestra en unos minutos.' : 'En caja ya se puede agregar.',
    })
    setBorrador(null)
    router.refresh()
  }

  const cambiar = async (k: KitAdmin, cambio: Partial<Pick<KitAdmin, 'activo' | 'publicado_web' | 'banner'>>, aviso: string) => {
    if (cambio.banner === false && !await confirmarRetiro(k.nombre)) return
    const { error } = await supabase.rpc('guardar_kit', argumentos({
      id: k.id, nombre: k.nombre, descripcion: k.descripcion ?? '', imagen: k.imagen_url ?? '', orden: k.orden,
      activo: cambio.activo ?? k.activo, publicado_web: cambio.publicado_web ?? k.publicado_web, productos: k.productos,
      descuento: k.descuento_pct, banner: cambio.banner ?? k.banner,
    }, descuentoDisponible))
    if (error) { toast.error('No se pudo cambiar', { description: error.message }); return }
    toast.success(aviso)
    router.refresh()
  }

  const eliminar = async (k: KitAdmin) => {
    const ok = await confirmar({
      titulo: `¿Eliminar "${k.nombre}"?`,
      mensaje: 'Sale de la caja y de la tienda. Las ventas que ya se hicieron con él no cambian: cada producto quedó en su propia línea con el precio que se cobró.',
      tono: 'peligro', textoConfirmar: 'Eliminar',
    })
    if (!ok) return
    const { error } = await supabase.rpc('eliminar_kit', { p_id: k.id })
    if (error) { toast.error('No se pudo eliminar', { description: error.message }); return }
    toast.success('Kit eliminado')
    router.refresh()
  }

  if (borrador) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina titulo={borrador.id ? 'Editar kit' : 'Nuevo kit'}
          subtitulo="Productos que se venden juntos. En caja se agregan de una vez, cada uno en su línea." />
        <Vista>
          {borrador.banner && <div className="mb-2 overflow-hidden rounded-xl">
            <Campana datos={{ titulo:borrador.nombre || 'Tu kit', estilo:'azul', boton:'Ver el kit', enlace:'/kits',
              imagen:borrador.productos[0]?.imagen_url || null, texto:[borrador.productos.slice(0,2).map(p => p.nombre).join(' y '),pctBorrador ? pctBorrador + ' % menos' : ''].filter(Boolean).join(' · ') }} />
          </div>}
          <Tarjetas items={[{ nombre:borrador.nombre || 'Tu kit', imagen:/^https:\/\//.test(borrador.imagen) ? borrador.imagen : borrador.productos[0]?.imagen_url || null, normal:total, precio:totalConKit }]} />
          <p className="p-2 text-xs wrap-anywhere">{borrador.descripcion}</p>
        </Vista>
        <div className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="kit-nombre">Nombre</Label>
              <Input id="kit-nombre" maxLength={80} value={borrador.nombre} placeholder="Ejemplo: Instalación de lámpara"
                onChange={e => setBorrador({ ...borrador, nombre: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kit-orden">Orden</Label>
              <Input id="kit-orden" inputMode="numeric" value={borrador.orden}
                onChange={e => setBorrador({ ...borrador, orden: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="kit-descripcion">Descripción (se ve en la tienda)</Label>
            <Textarea id="kit-descripcion" rows={3} maxLength={1000} value={borrador.descripcion}
              placeholder="Para qué sirve y qué trae"
              onChange={e => setBorrador({ ...borrador, descripcion: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="kit-foto">Foto (enlace https, opcional)</Label>
            <Input id="kit-foto" maxLength={500} value={borrador.imagen} placeholder="https://…"
              onChange={e => setBorrador({ ...borrador, imagen: e.target.value })} />
          </div>
          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={borrador.activo} onCheckedChange={v => setBorrador({ ...borrador, activo: v })} />
            Activo (si lo pausas, no aparece en caja ni en la tienda)
          </label>
          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={borrador.publicado_web} onCheckedChange={v => setBorrador({ ...borrador, publicado_web: v })} />
            Mostrar en la tienda web
          </label>
          {descuentoDisponible ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="kit-descuento">Descuento del kit (%)</Label>
                  <Input id="kit-descuento" inputMode="decimal" maxLength={4} value={borrador.descuento} placeholder="0"
                    onChange={e => setBorrador({ ...borrador, descuento: e.target.value })} />
                </div>
                <p className="self-end text-xs text-suave sm:col-span-3">
                  De 0 a 10 %. Solo se aplica si el cliente lleva el kit completo, en caja y en la tienda. No se suma a
                  promociones, listas, precios por cantidad ni otros descuentos: cada producto se cobra al menor de esos
                  precios, y ninguno queda por debajo de su costo con IVA.
                </p>
              </div>
              <label className="flex items-center gap-3 text-sm text-tinta">
                <Switch checked={borrador.banner} onCheckedChange={v => setBorrador({ ...borrador, banner: v })} />
                Mostrar como banner en la portada de la tienda (con sus productos y el ahorro)
              </label>
            </>
          ) : (
            <p className="text-xs text-suave">
              El descuento del kit y el banner de la portada estarán disponibles cuando se aplique su cambio en la base de
              datos. Mientras tanto cada producto se cobra a su precio de siempre.
            </p>
          )}
          <p className="text-xs text-suave">La tienda oculta el kit si alguno de sus productos deja de estar a la venta.</p>
        </div>

        <div className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-tinta">Productos ({borrador.productos.length})</h2>
            {borrador.productos.length > 0 && (
              <p className="text-sm text-suave">
                {totalConKit < total
                  ? <>Completo: <s className="cifra">{pesos(total)}</s> <strong className="cifra text-tinta">{pesos(totalConKit)}</strong> (ahorra {pesos(total - totalConKit)})</>
                  : <>Hoy suma <strong className="cifra text-tinta">{pesos(total)}</strong></>}
              </p>
            )}
          </div>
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
          {borrador.productos.map((p, idx) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-linea bg-superficie-2 p-2">
              <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-tinta">{p.nombre}</p>
                <p className="text-xs text-suave">
                  {pesos(p.precio_venta)} c/u
                  {precioKit(p.precio_venta, pctBorrador, p.piso) < p.precio_venta && <> · en kit {pesos(precioKit(p.precio_venta, pctBorrador, p.piso))}</>}
                  {!p.activo && <strong className="text-sale"> · Desactivado</strong>}
                </p>
              </div>
              <Input aria-label={`Cantidad de ${p.nombre}`} inputMode="numeric" value={p.cantidad} className="h-9 w-20"
                onChange={e => setBorrador({ ...borrador, productos: borrador.productos.map((x, i) => i === idx ? { ...x, cantidad: e.target.value } : x) })} />
              <button type="button" aria-label={`Subir ${p.nombre}`} className="p-2 text-suave hover:text-tinta disabled:opacity-30"
                disabled={idx === 0} onClick={() => mover(idx, -1)}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" aria-label={`Bajar ${p.nombre}`} className="p-2 text-suave hover:text-tinta disabled:opacity-30"
                disabled={idx === borrador.productos.length - 1} onClick={() => mover(idx, 1)}><ArrowDown className="h-4 w-4" /></button>
              <button type="button" aria-label={`Quitar ${p.nombre}`} className="p-2 text-suave hover:text-sale"
                onClick={() => setBorrador({ ...borrador, productos: borrador.productos.filter((_, i) => i !== idx) })}>
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {errores.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-suave">{errores.map(e => <li key={e}>{e}</li>)}</ul>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setBorrador(null)} disabled={guardando}>Cancelar</Button>
          <Button onClick={guardar} disabled={guardando || errores.length > 0}>{guardando ? 'Guardando…' : 'Guardar kit'}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <CabeceraOfertas titulo="Kits" detalle="Combina productos, define el ahorro por llevarlos juntos y elige cuáles destacar en la portada.">
        <Button onClick={() => setBorrador(borradorNuevo())}><Plus /> Nuevo kit</Button>
      </CabeceraOfertas>
      {errorCarga && <Aviso tono="aviso" icono={Boxes} titulo={errorCarga} />}
      {!errorCarga && kits.length === 0 && (
        <div className="rounded-2xl border border-dashed border-linea p-8 text-center text-suave">
          <Boxes className="mx-auto mb-2 h-8 w-8" aria-hidden />
          Todavía no hay kits.
        </div>
      )}
      {kits.map(k => {
        const normal = totalKit(k.productos.map(p => ({ cantidad: p.cantidad, precio: p.precio_venta })))
        const completo = totalKit(k.productos.map(p => ({ cantidad: p.cantidad, precio: precioKit(p.precio_venta, k.descuento_pct, p.piso) })))
        const desactivados = k.productos.filter(p => !p.activo)
        return (
          <div key={k.id} className="space-y-2 rounded-2xl border border-linea bg-superficie p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-tinta">{k.nombre}</h2>
                <p className="text-sm text-suave">{k.productos.length} productos</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${k.activo ? 'bg-[color-mix(in_oklab,var(--entra)_14%,transparent)] text-entra' : 'bg-realce text-suave'}`}>
                  {k.activo ? 'Activo' : 'Pausado'}
                </span>
                {k.descuento_pct > 0 && <span className="rounded-full bg-realce px-2.5 py-1 text-xs font-semibold text-tinta">{textoDescuento(k.descuento_pct)} % completo</span>}
                {k.publicado_web && <span className="rounded-full bg-realce px-2.5 py-1 text-xs font-semibold text-tinta">En la tienda</span>}
                {k.publicado_web && k.banner && <span className="rounded-full bg-realce px-2.5 py-1 text-xs font-semibold text-tinta">Banner</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-superficie-2 p-3 text-sm text-suave">
              {completo < normal && <s>{pesos(normal)}</s>}
              <strong className="cifra text-xl text-tinta">{pesos(completo)}</strong>
              {completo < normal && <span className="font-bold text-entra">Ahorro {pesos(normal - completo)}</span>}
            </div>
            <p className="text-sm text-tinta">
              {k.productos.slice(0, 5).map(p => `${p.cantidad} × ${p.nombre}`).join(', ')}
              {k.productos.length > 5 && ` y ${k.productos.length - 5} más`}
            </p>
            {desactivados.length > 0 && (
              <p className="text-sm font-semibold text-sale">
                {desactivados.map(p => p.nombre).join(', ')} {desactivados.length === 1 ? 'está desactivado' : 'están desactivados'}: el kit no se puede vender así ni se ve en la tienda. Quítalo del kit o pausa el kit.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" size="sm" variant="outline" onClick={() => setBorrador(borradorDe(k))}><Pencil /> Editar</Button>
              <Button className="min-h-11" size="sm" variant="outline" disabled={!k.activo && desactivados.length > 0}
                onClick={() => cambiar(k, { activo: !k.activo }, k.activo ? 'Kit pausado' : 'Kit activado')}>
                {k.activo ? <><Pause /> Pausar</> : <><Play /> Activar</>}
              </Button>
              <Button className="min-h-11" size="sm" variant="outline" disabled={k.activo && desactivados.length > 0}
                onClick={() => cambiar(k, { publicado_web: !k.publicado_web }, k.publicado_web ? 'Ya no se muestra en la tienda' : 'Se mostrará en la tienda en unos minutos')}>
                <Globe /> {k.publicado_web ? 'Quitar de la tienda' : 'Mostrar en la tienda'}
              </Button>
              {descuentoDisponible && k.banner && (
                <Button className="min-h-11" size="sm" variant="outline"
                  onClick={() => cambiar(k, { banner: false }, 'Banner del kit retirado')}>
                  <EyeOff /> Retirar banner
                </Button>
              )}
              <Button className="min-h-11" size="sm" variant="destructive" onClick={() => eliminar(k)}><Trash2 /> Eliminar kit</Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
