'use client'

import Link from 'next/link'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { margenEscrito, precioPropuesto, preciosDelRenglon } from '@/lib/recepcion'
import { INPUT_CLS, LABEL_CLS } from './producto-form'
import { nombreConMedida, pesos, type RecepcionVista, type RenglonVista } from './recepcion-tipos'

const ivaDe = (r: RenglonVista) => ({
  tieneIva: r.producto!.tiene_iva,
  ivaIncluido: r.producto!.iva_incluido,
  porcentajeIva: r.producto!.porcentaje_iva,
})

/**
 * Pestaña "Precios" (solo administrador): con un margen, sugiere el precio de cada producto con el costo nuevo y
 * propone el mayor entre el actual y el sugerido (en un producto nuevo, el sugerido). Al aprobar se guardan el costo y
 * la referencia del proveedor y el precio de venta (aprobar_precios_recepcion).
 */
export function RecepcionPrecios({ recepcion, renglones, margenDefault }: {
  recepcion: RecepcionVista
  renglones: RenglonVista[]
  margenDefault: number
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const editable = recepcion.estado === 'abierta'
  const conProducto = renglones.filter(r => r.producto)
  const pendientes = renglones.length - conProducto.length
  const [margen, setMargen] = useState(String(margenDefault))
  const margenNum = Number(margen)
  const margenValido = margenNum >= 0 && margenNum < 100

  const sugeridoDe = (r: RenglonVista, m: number) =>
    preciosDelRenglon(r.costo_unitario, recepcion.costos_con_iva, ivaDe(r), m, r.producto!.precio_venta).sugerido

  // Precio de cada renglón: el que escribió el administrador o, si no, el propuesto (lo ya aprobado, mientras no pida
  // proponer de nuevo con otro margen)
  const [margenAplicado, setMargenAplicado] = useState(margenDefault)
  const [reproponer, setReproponer] = useState(false)
  const [editados, setEditados] = useState<Record<string, string>>({})
  // Margen propio de un renglón, mientras se escribe: manda sobre el general y calcula su precio
  const [margenes, setMargenes] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState(false)
  const propuesta = (r: RenglonVista) => (!reproponer && r.precio_aprobado != null
    ? String(r.precio_aprobado)
    : String(precioPropuesto(r.producto!.precio_venta, sugeridoDe(r, margenAplicado), r.producto!.activo)))
  const precios: Record<string, string> = Object.fromEntries(conProducto.map(r => [r.id, editados[r.id] ?? propuesta(r)]))
  // Al cambiar el precio, el margen vuelve a mostrar el que deja ese precio
  const ponerPrecio = (id: string, valor: string) => {
    setEditados(prev => ({ ...prev, [id]: valor }))
    setMargenes(prev => { const { [id]: _quitado, ...resto } = prev; void _quitado; return resto })
  }
  const ponerMargen = (r: RenglonVista, valor: string) => {
    setMargenes(prev => ({ ...prev, [r.id]: valor }))
    const m = margenEscrito(valor)
    const precio = m == null ? 0 : sugeridoDe(r, m)
    if (precio > 0) setEditados(prev => ({ ...prev, [r.id]: String(precio) }))
  }

  const proponerConMargen = () => {
    if (!margenValido) { toast.error('El margen debe estar entre 0 y 99'); return }
    setMargenAplicado(margenNum)
    setReproponer(true)
    setEditados({})
    setMargenes({})
  }

  const aprobar = async () => {
    const lista = conProducto.map(r => ({ renglon_id: r.id, precio_venta: Number(precios[r.id] ?? '') }))
    const malo = lista.find(p => !(p.precio_venta > 0))
    if (malo) {
      const r = conProducto.find(x => x.id === malo.renglon_id)!
      toast.error(`Escribe el precio de "${nombreConMedida(r.producto!)}"`)
      return
    }
    const ok = await confirmar({
      titulo: `¿Aprobar los precios de ${lista.length} producto${lista.length === 1 ? '' : 's'}?`,
      mensaje: 'El precio de venta de cada producto cambia ya mismo en Ventas y en el inventario.',
      textoConfirmar: 'Aprobar precios',
    })
    if (!ok) return
    setGuardando(true)
    const { data, error } = await supabase.rpc('aprobar_precios_recepcion', { p_recepcion_id: recepcion.id, p_precios: lista })
    setGuardando(false)
    if (error) { toast.error('No se pudieron aprobar los precios', { description: error.message }); return }
    toast.success(`Precios aprobados: ${data} producto${data === 1 ? '' : 's'}`, { description: 'Ya se puede contar la mercancía.' })
    setReproponer(false)
    setEditados({})
    setMargenes({})
    router.refresh()
  }

  if (conProducto.length === 0) {
    return <p className="text-sm text-steel-500">Todavía no hay renglones con producto para aprobar.</p>
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-superficie p-4">
        <div className="flex items-end gap-2">
          <div className="w-24 space-y-1">
            <Label htmlFor="recepcion-margen" className={LABEL_CLS}>Margen %</Label>
            <Input id="recepcion-margen" type="number" inputMode="decimal" min={0} max={99} step="0.5" value={margen} onChange={e => setMargen(e.target.value)} className={`h-11 ${INPUT_CLS}`} />
          </div>
          <Button type="button" variant="outline" onClick={proponerConMargen} disabled={!editable}
            className="h-auto min-h-11 flex-1 border-enlace/40 bg-enlace/10 px-2 font-semibold whitespace-normal text-enlace hover:bg-enlace/15">
            Proponer precios
          </Button>
        </div>
        <details className="border-t border-linea text-sm text-suave">
          <summary className="min-h-11 cursor-pointer pt-3 font-semibold text-enlace">Cómo se proponen y aprueban los precios</summary>
          <p>Se propone el mayor entre el precio actual y el sugerido. Para productos nuevos se usa el sugerido. Puedes ajustar cada margen o precio.</p>
          <p className="mt-2">Al aprobar se guardan el costo, la referencia de {recepcion.proveedor_nombre} y el precio de venta. Los productos nuevos quedan activos.</p>
          <p className="mt-2">Para contar un renglón hace falta aprobar su precio. Repite la aprobación si cambia el costo o si agregas renglones.</p>
        </details>
      </div>

      {pendientes > 0 && (
        <p className="rounded-xl border border-brand-yellow/30 bg-brand-yellow/10 p-3 text-sm text-brand-yellow">
          {pendientes === 1 ? '1 renglón no tiene producto' : `${pendientes} renglones no tienen producto`}: entran en la aprobación cuando los crees o asocies (pestaña Factura).
        </p>
      )}

      <ul className="space-y-2">
        {conProducto.map(r => {
          const p = r.producto!
          const precioNum = Number(precios[r.id] ?? '')
          const propio = margenEscrito(margenes[r.id])
          const calc = preciosDelRenglon(r.costo_unitario, recepcion.costos_con_iva, ivaDe(r), propio ?? (margenValido ? margenNum : margenDefault), precioNum)
          const margenMostrado = margenes[r.id] ?? (calc.margen != null ? String(calc.margen) : '')
          const cambioCosto = r.costo_anterior && r.costo_anterior > 0 && r.costo_unitario > 0
            ? Math.round(((calc.costoNuevo - r.costo_anterior) / r.costo_anterior) * 1000) / 10 : null
          const aprobado = r.precio_aprobado != null && Number(r.precio_aprobado) === precioNum
          return (
            <li key={r.id} className="space-y-3 rounded-2xl border border-linea bg-superficie p-3 sm:p-4">
              <div className="flex flex-wrap items-center gap-2">
                <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                <Link href={`/dashboard/inventario/${p.id}`} className="min-w-32 flex-1 text-base leading-tight font-bold wrap-anywhere text-tinta hover:underline">{nombreConMedida(p)}</Link>
                {!p.activo && <span className="rounded-full border border-brand-blue/40 px-2 py-0.5 text-xs font-semibold text-enlace">Nuevo: se activa al aprobar</span>}
                {aprobado && <span className="inline-flex items-center gap-1 text-xs text-entra"><CheckCircle2 className="h-3.5 w-3.5" />Aprobado</span>}
              </div>
              <p className="flex flex-wrap items-center gap-1 text-sm text-suave">
                Costo {r.costo_anterior ? pesos(r.costo_anterior) : 'nuevo'}
                <ArrowRight className="h-3 w-3" />
                <span className="text-tinta">{r.costo_unitario > 0 ? pesos(calc.costoNuevo) : 'sin costo (no cambia)'}</span>
                {cambioCosto != null && cambioCosto !== 0 && (
                  <span className={cambioCosto > 0 ? 'text-sale' : 'text-entra'}>({cambioCosto > 0 ? '+' : ''}{cambioCosto} %)</span>
                )}
                {p.tiene_iva && <span>· {p.iva_incluido ? 'con IVA' : 'sin IVA'}</span>}
              </p>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-end gap-2 border-t border-linea pt-2 sm:grid-cols-[1fr_1fr_1fr_1.5fr]">
                <div>
                  <p className={LABEL_CLS}>Actual</p>
                  <p className="cifra flex min-h-11 items-center text-xl font-bold wrap-anywhere text-tinta">{pesos(p.precio_venta)}</p>
                </div>
                <div>
                  <p className={LABEL_CLS}>Sugerido</p>
                  {calc.sugerido > 0 && editable ? (
                    <button type="button" onClick={() => ponerPrecio(r.id, String(calc.sugerido))}
                      className="cifra min-h-11 rounded-xl bg-enlace/10 px-2 text-xl font-bold text-enlace hover:underline" title="Usar este precio">{pesos(calc.sugerido)}</button>
                  ) : <p className="text-sm text-steel-500">{calc.sugerido > 0 ? pesos(calc.sugerido) : '—'}</p>}
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`margen-${r.id}`} className={LABEL_CLS}>Margen %</Label>
                  <Input id={`margen-${r.id}`} type="number" inputMode="decimal" min={0} max={99} step="0.5" value={margenMostrado} disabled={!editable || !(r.costo_unitario > 0)}
                    onChange={e => ponerMargen(r, e.target.value)} className={`h-11 ${INPUT_CLS} ${calc.margen != null && calc.margen < 0 ? 'text-sale' : ''}`} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`precio-${r.id}`} className={LABEL_CLS}>Precio nuevo</Label>
                  <Input id={`precio-${r.id}`} type="number" inputMode="decimal" min={0} step={50} value={precios[r.id] ?? ''} disabled={!editable}
                    onChange={e => ponerPrecio(r.id, e.target.value)} className={`${INPUT_CLS} cifra h-12 border-enlace/50 bg-enlace/10 px-3 text-2xl font-bold`} />
                </div>
              </div>
              <p className="text-sm text-suave">
                {calc.margen != null && calc.margen < 0 && <span className="font-semibold text-sale">Queda bajo el costo. </span>}
                {margenes[r.id] != null && propio == null && <span className="font-semibold text-sale">El margen va de 0 a 99. </span>}
                {margenes[r.id] != null && propio != null && calc.margen != null && Math.abs(calc.margen - propio) >= 0.1 && (
                  <span>Con el precio redondeado, el margen queda en {calc.margen.toLocaleString('es-CO')} %. </span>
                )}
                {p.vender_por_fraccion && <span>Se vende por fracción: revisa su precio por {p.medida_venta || 'unidad de medida'} en Editar producto. </span>}
                {r.tiene_tramos && <span>Tiene precios por cantidad: revísalos en Editar producto.</span>}
              </p>
            </li>
          )
        })}
      </ul>

      {editable && (
        <Button type="button" onClick={aprobar} disabled={guardando}
          className="h-12 w-full bg-brand-yellow text-base font-bold text-steel-900 hover:bg-brand-yellow hover:brightness-105">
          {guardando ? 'Aprobando…' : 'Aprobar costos y precios'}
        </Button>
      )}
    </div>
  )
}
