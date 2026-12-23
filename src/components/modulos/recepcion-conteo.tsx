'use client'

import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from '@/lib/avisos'
import { CheckCircle2, AlertTriangle, Clock, Store, Warehouse, Tag, ClipboardList, Pencil } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { FotoInventario } from '@/components/ui/foto-inventario'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { diferenciaRenglon, motivoNoContable, textoReparto, unidadesBuenas, validarConteo } from '@/lib/recepcion'
import { INPUT_CLS, LABEL_CLS } from './producto-form'
import { nombreConMedida, pesos, type RecepcionVista, type RenglonVista } from './recepcion-tipos'

const entero = (texto: string) => (texto.trim() === '' ? 0 : Number(texto))

/**
 * Conteo de un renglón: contadas, averiadas (de esas) y cuántas de las buenas van al almacén; el resto entra a la bodega.
 * Nunca muestra lo facturado (conteo ciego).
 */
function FilaConteo({ renglon, onListo }: { renglon: RenglonVista; onListo: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [contadas, setContadas] = useState(renglon.cantidad_contada != null ? String(renglon.cantidad_contada) : '')
  const [averiadas, setAveriadas] = useState(renglon.cantidad_averiada > 0 ? String(renglon.cantidad_averiada) : '')
  const [almacen, setAlmacen] = useState(renglon.cantidad_almacen > 0 ? String(renglon.cantidad_almacen) : '')
  const [guardando, setGuardando] = useState(false)

  const nContadas = entero(contadas)
  const nAveriadas = entero(averiadas)
  const buenas = Number.isInteger(nContadas) && Number.isInteger(nAveriadas) ? Math.max(nContadas - nAveriadas, 0) : 0
  const validacion = contadas.trim() === '' ? null : validarConteo(nContadas, nAveriadas, entero(almacen))

  const marcar = async () => {
    if (!validacion) { toast.error('Escribe cuántas unidades contaste'); return }
    if (!validacion.ok) { toast.error(validacion.error); return }
    setGuardando(true)
    const { data, error } = await supabase.rpc('contar_renglon_recepcion', {
      p_renglon_id: renglon.id,
      p_cantidad_contada: nContadas,
      p_cantidad_averiada: nAveriadas,
      p_cantidad_almacen: validacion.reparto.almacen,
    })
    setGuardando(false)
    if (error) { toast.error(error.message); return }
    const movidas = Number(data ?? 0)
    if (renglon.cantidad_contada == null) toast.success(buenas ? `Contado: entran ${textoReparto(validacion.reparto)}` : 'Contado sin ingreso al inventario')
    else if (movidas !== 0 || renglon.cantidad_almacen !== validacion.reparto.almacen) toast.success(`Conteo corregido: ${textoReparto(validacion.reparto)}`)
    else toast.success('Conteo guardado')
    onListo()
    router.refresh()
  }

  const id = `conteo-${renglon.id}`
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-contadas`} className={LABEL_CLS}>Contadas</Label>
          <Input id={`${id}-contadas`} type="number" inputMode="numeric" min={0} step={1} value={contadas} onChange={e => setContadas(e.target.value)} className={`${INPUT_CLS} h-12 px-2 text-center font-bold tabular-nums`} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-averiadas`} className={LABEL_CLS}>Averiadas</Label>
          <Input id={`${id}-averiadas`} type="number" inputMode="numeric" min={0} step={1} value={averiadas} onChange={e => setAveriadas(e.target.value)}
            placeholder="0" className={`${INPUT_CLS} h-12 px-2 text-center font-bold tabular-nums`} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-almacen`} className={LABEL_CLS}>Al almacén</Label>
          <Input id={`${id}-almacen`} type="number" inputMode="numeric" min={0} max={buenas} step={1} value={almacen} onChange={e => setAlmacen(e.target.value)}
            placeholder="0" className={`${INPUT_CLS} h-12 px-2 text-center font-bold tabular-nums`} />
        </div>
      </div>
      <div className="space-y-2">
        {buenas > 0 && (
          <div role="group" aria-label="Repartir todas las unidades buenas" className="grid grid-cols-2 gap-2">
            {[
              { destino: 'Todo al almacén', valor: String(buenas), Icono: Store },
              { destino: 'Todo a bodega', valor: '', Icono: Warehouse },
            ].map(({ destino, valor, Icono }) => (
              <button key={destino} type="button" onClick={() => setAlmacen(valor)}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-enlace/30 bg-enlace/8 px-1 py-1 text-[13px] leading-tight font-semibold text-enlace transition-colors hover:bg-enlace/15 active:bg-enlace/20 min-[360px]:text-sm">
                <Icono className="size-4 shrink-0" aria-hidden />{destino}
              </button>
            ))}
          </div>
        )}
        <p aria-live="polite" className={`text-center text-sm ${validacion && !validacion.ok ? 'font-semibold text-sale' : 'text-suave'}`}>
          {validacion == null ? 'El resto entra a bodega.'
            : !validacion.ok ? validacion.error
            : buenas ? `Entran ${textoReparto(validacion.reparto)}.` : 'No entran unidades al inventario.'}
        </p>
      </div>
      <Button type="button" onClick={marcar} disabled={guardando}
        className="h-12 w-full rounded-xl bg-[#0368b6] text-[15px] font-bold text-white hover:bg-[#045899]">
        <CheckCircle2 className="size-5" aria-hidden />
        {guardando ? 'Guardando…' : renglon.cantidad_contada != null ? 'Guardar corrección' : 'Marcar contado'}
      </Button>
    </div>
  )
}

function Encabezado({ renglon }: { renglon: RenglonVista }) {
  const producto = renglon.producto
  const datos = [producto?.marca, renglon.referencia ? `Ref. ${renglon.referencia}` : producto?.codigo].filter(Boolean)
  return (
    <div className="flex min-w-0 items-center gap-3">
      {(!producto?.imagen_url || renglon.precio_aprobado == null) && (
        <MiniaturaProducto url={producto?.imagen_url} nombre={renglon.descripcion} tam={producto?.imagen_url ? 'lg' : 'sm'} />
      )}
      <div className="min-w-0 wrap-anywhere">
        <p className="text-base leading-snug font-bold text-tinta">{producto ? nombreConMedida(producto) : renglon.descripcion}</p>
        {datos.length > 0 && <p className="mt-0.5 text-sm text-suave">{datos.join(' · ')}</p>}
        {!renglon.producto_id && <span className="text-sm font-semibold text-aviso">Pendiente de asociar</span>}
      </div>
    </div>
  )
}

// Solo el valor aprobado sirve para marcar. Se ajusta al ancho de la etiqueta, incluidos separadores y centavos.
function PrecioParaMarcar({ renglon }: { renglon: RenglonVista }) {
  if (renglon.precio_aprobado == null) return null
  const precio = pesos(renglon.precio_aprobado)
  const foto = renglon.producto?.imagen_url
  return (
    <div className="flex overflow-hidden rounded-xl bg-letrero text-tinta-fija">
      {foto && (
        <div className="relative aspect-square w-[36%] max-w-40 shrink-0 bg-white after:absolute after:inset-0 after:rounded-l-xl after:ring-1 after:ring-inset after:ring-[#12263a]/10">
          <FotoInventario src={foto} alt={renglon.descripcion} className="absolute inset-0 size-full p-1" icono="size-10" />
        </div>
      )}
      <div className="relative flex min-h-24 flex-1 flex-col items-center justify-center gap-1 px-2 pt-2 pb-3 [container-type:inline-size]">
        <p className="flex items-center gap-1 text-[clamp(0.625rem,6.4cqi,0.8125rem)] font-bold tracking-wider uppercase">
          <Tag className="size-3.5" strokeWidth={2.5} aria-hidden />Precio para marcar
        </p>
        <p className="cifra leading-none font-bold whitespace-nowrap"
          style={{ fontSize: `min(3.75rem, ${Math.min(24, 174 / precio.length)}cqi)` }}>
          {precio}
        </p>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-[repeating-linear-gradient(90deg,#12263a_0_1px,transparent_1px_10px)] opacity-40" />
      </div>
    </div>
  )
}

/**
 * Pestaña "Conteo": lo que espera el precio del administrador, lo que falta contar, lo que no cuadra con la factura
 * (para volver a contarlo) y lo ya contado. Quien cuenta ve el precio aprobado pero no lo facturado; el administrador ve
 * las diferencias con sus números.
 */
export function RecepcionConteo({ recepcion, renglones, esAdmin }: {
  recepcion: RecepcionVista
  renglones: RenglonVista[]
  esAdmin: boolean
}) {
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null)
  const editable = recepcion.estado !== 'cerrada'
  // Se cuenta sabiendo el precio: primero el administrador aprueba los precios (pestaña Precios)
  const esperandoPrecio = renglones.filter(r => r.cantidad_contada == null && motivoNoContable(r) !== null)
  const porContar = renglones.filter(r => r.cantidad_contada == null && motivoNoContable(r) === null)
  const conDiferencia = renglones.filter(r => diferenciaRenglon(r)?.cuadra === false)
  const contados = renglones.filter(r => diferenciaRenglon(r)?.cuadra === true)

  const resumenContado = (r: RenglonVista) => {
    const buenas = unidadesBuenas(r)
    const partes = [`${r.cantidad_contada} contadas`]
    if (r.cantidad_averiada > 0) partes.push(`${r.cantidad_averiada} averiadas`)
    if (buenas > 0) partes.push(`${r.ingresado_almacen} en almacén y ${r.ingresado_bodega} en bodega`)
    return partes.join(' · ')
  }

  // Corregir un conteo también exige el precio aprobado (si cambió el costo del renglón, se vuelve a aprobar)
  const botonCorregir = (r: RenglonVista) => editable && corrigiendo !== r.id && motivoNoContable(r) === null && (
    <button type="button" onClick={() => setCorrigiendo(r.id)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-linea px-2 text-sm font-semibold text-enlace hover:bg-enlace/10"><Pencil className="size-3.5" aria-hidden />Corregir</button>
  )

  return (
    <div className="space-y-5">
      {recepcion.estado === 'reclamacion' && (
        <p className="rounded-xl border border-brand-blue/30 bg-brand-blue/10 p-3 text-sm text-enlace">
          La recepción tiene una reclamación pendiente. Si llega mercancía que faltaba, corrige aquí su conteo y entra al inventario.
        </p>
      )}

      {conDiferencia.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-lg font-bold text-sale">
            <AlertTriangle className="h-4 w-4" />Diferencias ({conDiferencia.length})
          </h3>
          <ul className="space-y-2">
            {conDiferencia.map(r => {
              const d = diferenciaRenglon(r)!
              return (
                <li key={r.id} className="space-y-3 rounded-2xl border border-sale/40 bg-superficie p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Encabezado renglon={r} />
                    {botonCorregir(r)}
                  </div>
                  <PrecioParaMarcar renglon={r} />
                  {esAdmin ? (
                    <p className="text-sm text-tinta">
                      Facturadas {r.cantidad_facturada} · Contadas {r.cantidad_contada}
                      {d.faltan > 0 && <span className="text-sale"> · Faltan {d.faltan}</span>}
                      {d.sobran > 0 && <span className="text-aviso"> · Sobran {d.sobran}</span>}
                      {d.averiadas > 0 && <span className="text-sale"> · Averiadas {d.averiadas}</span>}
                    </p>
                  ) : (
                    <p className="text-sm text-tinta">
                      {d.faltan > 0 || d.sobran > 0 ? 'No cuadra con la factura: vuelve a contarlo y corrige si hace falta.' : 'Tiene unidades averiadas.'}
                      {' '}{resumenContado(r)}
                    </p>
                  )}
                  {corrigiendo === r.id && <FilaConteo renglon={r} onListo={() => setCorrigiendo(null)} />}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-lg font-bold text-tinta"><ClipboardList aria-hidden className="size-5 text-enlace" />Por contar ({porContar.length})</h3>
        {porContar.length === 0 ? (
          <p className="text-sm text-steel-500">
            {renglones.length === 0 ? 'Primero agrega los renglones de la factura.'
              : esperandoPrecio.length > 0 ? 'Los renglones que faltan esperan el precio del administrador.' : 'Todo está contado.'}
          </p>
        ) : (
          <ul className="space-y-4">
            {porContar.map(r => (
              <li key={r.id} className="grid gap-3 rounded-2xl border border-linea bg-superficie p-3 sm:grid-cols-[minmax(0,1fr)_minmax(18rem,1fr)] sm:items-center sm:gap-5 sm:p-4">
                <div className="min-w-0 space-y-3">
                  <Encabezado renglon={r} />
                  <PrecioParaMarcar renglon={r} />
                </div>
                {editable ? <FilaConteo renglon={r} onListo={() => {}} /> : <p className="text-sm text-suave">Sin contar</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {esperandoPrecio.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-lg font-bold text-steel-300">
            <Clock className="h-4 w-4" />Esperando precio ({esperandoPrecio.length})
          </h3>
          <p className="text-sm text-suave">
            {esAdmin ? 'Aprueba los precios en la pestaña Precios para que se puedan contar.' : 'Se cuentan cuando el administrador apruebe su precio.'}
          </p>
          <ul className="space-y-2">
            {esperandoPrecio.map(r => (
              <li key={r.id} className="space-y-1 rounded-2xl bg-superficie p-3 opacity-80">
                <Encabezado renglon={r} />
                <p className="text-sm text-suave">{motivoNoContable(r)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {contados.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-lg font-bold text-entra">Contados ({contados.length})</h3>
          <ul className="space-y-2">
            {contados.map(r => (
              <li key={r.id} className="space-y-3 rounded-2xl border border-entra/30 bg-superficie p-3">
                <div className="flex items-start justify-between gap-2">
                  <Encabezado renglon={r} />
                  {botonCorregir(r)}
                </div>
                <PrecioParaMarcar renglon={r} />
                <p className="flex items-center gap-1.5 text-sm text-suave">
                  <CheckCircle2 className="h-3.5 w-3.5 text-entra" />
                  {resumenContado(r)}{r.contado_por_nombre ? ` · ${r.contado_por_nombre}` : ''}
                </p>
                {corrigiendo === r.id && <FilaConteo renglon={r} onListo={() => setCorrigiendo(null)} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
