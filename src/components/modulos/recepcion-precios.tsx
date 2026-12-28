'use client'

import Link from 'next/link'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from '@/lib/avisos'
import { confirmar, elegir } from '@/components/ui/confirmar'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { coincideRenglon, margenEscrito, precioPropuesto, preciosDelRenglon } from '@/lib/recepcion'
import {
  borradorVacio, claveBorradorPrecios, guardarPorTandas, leerBorradorPrecios, motivoGuardado, type PrecioPorGuardar,
} from '@/lib/precios-recepcion'
import { BuscadorRenglones } from './buscador-renglones'
import { INPUT_CLS, LABEL_CLS } from './producto-form'
import { nombreConMedida, pesos, type RecepcionVista, type RenglonVista } from './recepcion-tipos'

const ivaDe = (r: RenglonVista) => ({
  tieneIva: r.producto!.tiene_iva,
  ivaIncluido: r.producto!.iva_incluido,
  porcentajeIva: r.producto!.porcentaje_iva,
})
// Un solo aviso del guardado de todos: el siguiente reemplaza al anterior
const AVISO = 'precios-recepcion'
const productos = (n: number) => `${n} producto${n === 1 ? '' : 's'}`

/**
 * Pestaña "Precios" (solo administrador): con un margen, sugiere el precio de cada producto con el costo nuevo y
 * propone el mayor entre el actual y el sugerido (en un producto nuevo, el sugerido). Al guardar quedan el costo y la
 * referencia del proveedor y el precio de venta (aprobar_precios_recepcion): cada producto con su botón, o todos los que se
 * escribieron, por tandas. Un precio sugerido que nadie tocó solo se guarda con el botón de su producto. Lo escrito y no guardado queda como borrador en este equipo (localStorage, por recepción y persona):
 * cambiar de pestaña, recargar o actualizar la app no lo pierde.
 */
export function RecepcionPrecios({ recepcion, renglones, margenDefault, usuarioId }: {
  recepcion: RecepcionVista
  renglones: RenglonVista[]
  margenDefault: number
  usuarioId: string
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const editable = recepcion.estado === 'abierta'
  const conProducto = renglones.filter(r => r.producto)
  const pendientes = renglones.length - conProducto.length
  const [margen, setMargen] = useState(String(margenDefault))
  const margenNum = Number(margen)
  const margenValido = margen.trim() !== '' && margenNum >= 0 && margenNum < 100

  const costosConIva = recepcion.costos_con_iva
  const sugeridoDe = useCallback((r: RenglonVista, m: number) =>
    preciosDelRenglon(r.costo_unitario, costosConIva, ivaDe(r), m, r.producto!.precio_venta).sugerido, [costosConIva])

  // Precio de cada renglón: el que escribió el administrador o, si no, el propuesto (lo ya aprobado, mientras no pida
  // proponer de nuevo con otro margen)
  const [margenAplicado, setMargenAplicado] = useState(margenDefault)
  const [reproponer, setReproponer] = useState(false)
  const [editados, setEditados] = useState<Record<string, string>>({})
  // Margen propio de un renglón, mientras se escribe: manda sobre el general y calcula su precio
  const [margenes, setMargenes] = useState<Record<string, string>>({})
  // Lo guardado en esta visita, sin esperar a que la página pida los datos otra vez
  const [guardados, setGuardados] = useState<Record<string, number>>({})
  // De lo guardado, lo posterior a la última propuesta: conserva su precio
  const [guardadosDespues, setGuardadosDespues] = useState<string[]>([])
  const [ocupados, setOcupados] = useState<ReadonlySet<string>>(new Set())
  const [progreso, setProgreso] = useState<{ van: number; total: number } | null>(null)

  // Borrador en el navegador
  const clave = claveBorradorPrecios(recepcion.id, usuarioId)
  const [cargado, setCargado] = useState(false)
  const [sinBorrador, setSinBorrador] = useState(false)
  useEffect(() => {
    try {
      const b = editable ? leerBorradorPrecios(window.localStorage.getItem(clave), renglones.map(r => r.id)) : null
      if (b) {
        setEditados(b.editados)
        setMargenes(b.margenes)
        setMargen(b.margen)
        setMargenAplicado(b.margenAplicado)
        setReproponer(b.reproponer)
        setGuardadosDespues(b.guardadosDespues)
      }
      if (!editable) window.localStorage.removeItem(clave)
    } catch { /* sin almacenamiento: sigue sin borrador */ }
    setCargado(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pestaña
  }, [])
  useEffect(() => {
    if (!cargado || !editable) return
    const b = { editados, margenes, margen, margenAplicado, reproponer, guardadosDespues }
    try {
      if (borradorVacio(b, margenDefault)) window.localStorage.removeItem(clave)
      else window.localStorage.setItem(clave, JSON.stringify(b))
    } catch {
      setSinBorrador(true)
    }
  }, [cargado, editable, clave, margenDefault, editados, margenes, margen, margenAplicado, reproponer, guardadosDespues])

  const aprobadoDe = (r: RenglonVista) => guardados[r.id] ?? r.precio_aprobado
  const despues = useMemo(() => new Set(guardadosDespues), [guardadosDespues])
  const propuesta = (r: RenglonVista) => {
    const aprobado = aprobadoDe(r)
    return aprobado != null && (!reproponer || despues.has(r.id))
      ? String(aprobado)
      : String(precioPropuesto(r.producto!.precio_venta, sugeridoDe(r, margenAplicado), r.producto!.activo))
  }
  const precios: Record<string, string> = Object.fromEntries(conProducto.map(r => [r.id, editados[r.id] ?? propuesta(r)]))
  const porGuardar = conProducto.filter(r => aprobadoDe(r) == null || Number(aprobadoDe(r)) !== Number(precios[r.id]))
  // El botón del final guarda solo lo que se escribió: los sugeridos sin revisar se quedan pendientes
  const escritos = porGuardar.filter(r => editados[r.id] != null)
  const guardando = progreso !== null

  // Buscador y «Solo los que faltan»: esconden sin desmontar, así que no se pierde lo escrito
  const [busqueda, setBusqueda] = useState('')
  const [soloFaltan, setSoloFaltan] = useState(false)
  const campoBusqueda = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const alturaPrevia = useRef<number | null>(null)
  const buscando = busqueda.trim() !== ''
  const coinciden = useMemo(() => new Set(renglones.filter(r => coincideRenglon(r, busqueda)).map(r => r.id)), [renglones, busqueda])
  const faltan = new Set(porGuardar.map(r => r.id))
  const visible = (r: RenglonVista) => coinciden.has(r.id) && (!soloFaltan || faltan.has(r.id))
  const cuantosVisibles = conProducto.filter(visible).length
  /** Los resultados se ven desde el primero; al borrar la búsqueda se vuelve a donde iba en la lista */
  const buscar = (texto: string) => {
    const empieza = !buscando && texto.trim() !== ''
    if (empieza) alturaPrevia.current = window.scrollY
    setBusqueda(texto)
    requestAnimationFrame(() => {
      if (texto.trim() === '') {
        if (alturaPrevia.current != null) window.scrollTo({ top: alturaPrevia.current })
        alturaPrevia.current = null
      } else mostrarPrimero()
    })
  }
  const mostrarPrimero = () => {
    const ul = lista.current
    if (ul && ul.getBoundingClientRect().top < 0) ul.scrollIntoView({ block: 'start' })
  }

  // Al cambiar el precio, el margen vuelve a mostrar el que deja ese precio
  const ponerPrecio = useCallback((id: string, valor: string) => {
    setEditados(prev => ({ ...prev, [id]: valor }))
    setMargenes(prev => { const { [id]: _quitado, ...resto } = prev; void _quitado; return resto })
  }, [])
  const ponerMargen = useCallback((r: RenglonVista, valor: string) => {
    setMargenes(prev => ({ ...prev, [r.id]: valor }))
    const m = margenEscrito(valor)
    const precio = m == null ? 0 : sugeridoDe(r, m)
    if (precio > 0) setEditados(prev => ({ ...prev, [r.id]: String(precio) }))
  }, [sugeridoDe])

  const proponerConMargen = async () => {
    if (!margenValido) { toast.error('El margen debe estar entre 0 y 99'); return }
    const escritos = Object.keys(editados).length
    if (escritos > 0) {
      const que = await elegir({
        titulo: `Tienes ${escritos} precio${escritos === 1 ? '' : 's'} escrito${escritos === 1 ? '' : 's'} sin guardar`,
        mensaje: `Al proponer con el ${margen} % puedes conservar lo que escribiste, y cambian solo los demás, o reemplazarlo todo.`,
        tono: 'aviso',
        enColumna: true,
        opciones: [
          { valor: 'conservar', texto: 'Conservar los que escribí', estilo: 'principal' },
          { valor: 'reemplazar', texto: 'Reemplazar todos', estilo: 'peligro' },
        ],
      })
      if (!que) return
      if (que === 'reemplazar') { setEditados({}); setMargenes({}) }
    }
    setMargenAplicado(margenNum)
    setReproponer(true)
    setGuardadosDespues([])
  }

  // Los datos de las demás pestañas se piden cuando se deja de guardar un momento, no con cada producto
  const refresco = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refrescarLuego = useCallback(() => {
    if (refresco.current) clearTimeout(refresco.current)
    refresco.current = setTimeout(() => { refresco.current = null; router.refresh() }, 1500)
  }, [router])
  useEffect(() => () => {
    if (refresco.current) { clearTimeout(refresco.current); router.refresh() }
  }, [router])

  const enviar = useCallback(async (tanda: PrecioPorGuardar[]) => {
    const { error } = await supabase.rpc('aprobar_precios_recepcion', { p_recepcion_id: recepcion.id, p_precios: tanda.map(p => ({ ...p })) })
    return error
  }, [supabase, recepcion.id])

  // Quita del borrador lo que ya quedó en la base, salvo que se haya cambiado mientras se guardaba
  const marcarGuardados = useCallback((tanda: PrecioPorGuardar[]) => {
    const van = new Map(tanda.map(p => [p.renglon_id, p.precio_venta]))
    setGuardados(prev => ({ ...prev, ...Object.fromEntries(van) }))
    setGuardadosDespues(prev => [...new Set([...prev, ...van.keys()])])
    setEditados(prev => Object.fromEntries(Object.entries(prev).filter(([id, v]) => van.get(id) !== Number(v))))
    setMargenes(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => !van.has(id))))
  }, [])

  const guardarUno = useCallback(async (r: RenglonVista, texto: string) => {
    const precio = Number(texto)
    if (!(precio > 0)) { toast.error(`Escribe el precio de "${nombreConMedida(r.producto!)}"`); return }
    setOcupados(prev => new Set(prev).add(r.id))
    const res = await guardarPorTandas([{ renglon_id: r.id, precio_venta: precio }], enviar, marcarGuardados)
    setOcupados(prev => { const s = new Set(prev); s.delete(r.id); return s })
    const motivo = res.corte ?? res.rechazados[0]?.mensaje
    if (motivo) {
      toast.error('No se guardó el precio', { description: `${nombreConMedida(r.producto!)}: ${motivoGuardado(motivo)}. Lo que escribiste sigue aquí.` })
      return
    }
    toast.success(`Precio guardado: ${pesos(precio)}`, { description: nombreConMedida(r.producto!) })
    refrescarLuego()
  }, [enviar, marcarGuardados, refrescarLuego])

  const guardarEscritos = async () => {
    const lista = escritos.map(r => ({ renglon_id: r.id, precio_venta: Number(precios[r.id] ?? '') })).filter(p => p.precio_venta > 0)
    const sinPrecio = escritos.length - lista.length
    if (lista.length === 0) {
      const r = escritos[0]
      if (r) toast.error(`Escribe el precio de "${nombreConMedida(r.producto!)}"`)
      return
    }
    const ok = await confirmar({
      titulo: `¿Guardar los precios que escribiste en ${productos(lista.length)}?`,
      mensaje: 'El precio de venta de esos productos cambia ya mismo en Ventas y en el inventario. Los sugeridos que no has tocado no se guardan.'
        + (sinPrecio > 0 ? ` ${sinPrecio === 1 ? 'Un producto no tiene precio y queda' : `${sinPrecio} productos no tienen precio y quedan`} por fuera.` : ''),
      textoConfirmar: 'Guardar precios',
    })
    if (!ok) return
    setProgreso({ van: 0, total: lista.length })
    const res = await guardarPorTandas(lista, enviar, (tanda, van) => {
      marcarGuardados(tanda)
      setProgreso({ van, total: lista.length })
    })
    setProgreso(null)
    if (res.guardados.length > 0) refrescarLuego()
    if (res.corte) {
      toast.error(res.guardados.length > 0 ? `Se guardaron ${res.guardados.length} de ${lista.length} precios` : 'No se pudieron guardar los precios', {
        description: `${motivoGuardado(res.corte)}. Los que faltan siguen escritos aquí: vuelve a tocar el botón para continuar.`,
        id: AVISO,
        duration: Infinity,
      })
    } else if (res.rechazados.length > 0) {
      const primero = conProducto.find(r => r.id === res.rechazados[0].renglon_id)
      toast.error(`Se guardaron ${res.guardados.length} de ${lista.length} precios`, {
        description: `Falta ${primero ? nombreConMedida(primero.producto!) : 'un producto'}: ${res.rechazados[0].mensaje}${res.rechazados.length > 1 ? ` (y ${res.rechazados.length - 1} más)` : ''}`,
        id: AVISO,
        duration: Infinity,
      })
    } else {
      toast.success(`Precios guardados: ${productos(res.guardados.length)}`, { id: AVISO, description: 'Esa mercancía ya se puede contar.' })
    }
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
          <Button type="button" variant="outline" onClick={proponerConMargen} disabled={!editable || guardando}
            className="h-auto min-h-11 flex-1 border-enlace/40 bg-enlace/10 px-2 font-semibold whitespace-normal text-enlace hover:bg-enlace/15">
            Proponer precios
          </Button>
        </div>
        <details className="border-t border-linea text-sm text-suave">
          <summary className="min-h-11 cursor-pointer pt-3 font-semibold text-enlace">Cómo se proponen y aprueban los precios</summary>
          <p>Se propone el mayor entre el precio actual y el sugerido. Para productos nuevos se usa el sugerido. Puedes ajustar cada margen o precio.</p>
          <p className="mt-2">Toca «Guardar» en cada producto que revises. El botón del final guarda juntos solo los precios que escribiste; los sugeridos que no has tocado quedan pendientes. Quedan el costo, la referencia de {recepcion.proveedor_nombre} y el precio de venta. Los productos nuevos quedan activos.</p>
          <p className="mt-2">Lo que escribes y no has guardado queda como borrador en este equipo, aunque cambies de pestaña o cierres la app.</p>
          <p className="mt-2">Para contar un renglón hace falta guardar su precio. Vuelve a guardarlo si cambia el costo.</p>
        </details>
      </div>

      {pendientes > 0 && (
        <p className="rounded-xl border border-brand-yellow/30 bg-brand-yellow/10 p-3 text-sm text-brand-yellow">
          {pendientes === 1 ? '1 renglón no tiene producto' : `${pendientes} renglones no tienen producto`}: entran en la aprobación cuando los crees o asocies (pestaña Factura).
        </p>
      )}

      <div className="sticky top-[calc(var(--alto-barra,3.5rem)+env(safe-area-inset-top))] z-20 -mx-1 space-y-1.5 bg-fondo px-1 py-2 lg:top-0">
        <BuscadorRenglones ref={campoBusqueda} valor={busqueda} onCambio={buscar} etiqueta="Buscar producto para ponerle precio" />
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p role="status" className="px-1 text-sm text-suave">
            {!buscando && !soloFaltan ? productos(conProducto.length)
              : cuantosVisibles > 0 ? `${productos(cuantosVisibles)}${soloFaltan ? ' sin guardar' : ''}`
              : !buscando ? 'Todos los precios están guardados.'
              : soloFaltan && conProducto.some(r => coinciden.has(r.id)) ? 'Los que coinciden ya están guardados.'
              : 'Ningún producto de esta factura coincide. Prueba con otra palabra o con la referencia.'}
          </p>
          {editable && (
            <button type="button" aria-pressed={soloFaltan} onClick={() => { setSoloFaltan(v => !v); requestAnimationFrame(mostrarPrimero) }}
              className={`min-h-11 shrink-0 rounded-xl border px-3 text-sm font-semibold ${soloFaltan ? 'border-tinta bg-tinta text-fondo' : 'border-linea text-suave hover:bg-velo/5 hover:text-tinta'}`}>
              Solo los que faltan
            </button>
          )}
        </div>
      </div>

      <ul ref={lista} className="scroll-mt-44 space-y-2 lg:scroll-mt-32">
        {conProducto.map(r => (
          <FilaPrecio key={r.id} r={r} oculto={!visible(r)} costosConIva={costosConIva} precio={precios[r.id] ?? ''} margenPropio={margenes[r.id]}
            margenGeneral={margenValido ? margenNum : margenDefault} aprobado={aprobadoDe(r)} editable={editable}
            ocupado={ocupados.has(r.id)} bloqueado={guardando} onPrecio={ponerPrecio} onMargen={ponerMargen} onGuardar={guardarUno} />
        ))}
      </ul>

      {editable && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 space-y-2 border-t border-linea bg-superficie/95 px-4 py-2 backdrop-blur lg:bottom-4 lg:mx-0 lg:rounded-2xl lg:border">
          <p className="text-sm text-suave" aria-live="polite">
            {progreso ? `Guardando: ${progreso.van} de ${progreso.total}. No cierres la app.`
              : porGuardar.length === 0 ? 'Todos los precios están guardados.'
              : `${conProducto.length - porGuardar.length} de ${conProducto.length} guardados. ${escritos.length === 0
                ? 'Toca «Guardar» en cada producto que revises.'
                : sinBorrador ? 'Este navegador no deja guardar el borrador: guarda antes de salir.'
                : 'Lo que escribiste queda como borrador en este equipo.'}`}
          </p>
          <Button type="button" onClick={guardarEscritos} disabled={guardando || ocupados.size > 0 || escritos.length === 0}
            className="h-12 w-full bg-brand-yellow text-base font-bold text-steel-900 hover:bg-brand-yellow hover:brightness-105">
            {progreso ? `Guardando ${progreso.van} de ${progreso.total}…`
              : porGuardar.length === 0 ? 'Precios guardados'
              : escritos.length === 0 ? 'Nada escrito por guardar'
              : `Guardar ${escritos.length === 1 ? 'el que escribí' : `los ${escritos.length} que escribí`}`}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Un producto de la lista. Con `memo`: al escribir en uno no se dibujan otra vez los cientos restantes. */
const FilaPrecio = memo(function FilaPrecio({ r, oculto, costosConIva, precio, margenPropio, margenGeneral, aprobado, editable, ocupado, bloqueado, onPrecio, onMargen, onGuardar }: {
  r: RenglonVista
  /** No coincide con lo que se busca */
  oculto: boolean
  costosConIva: boolean
  precio: string
  /** Margen escrito en este renglón, si lo hay */
  margenPropio: string | undefined
  margenGeneral: number
  aprobado: number | null
  editable: boolean
  ocupado: boolean
  /** Se están guardando todos */
  bloqueado: boolean
  onPrecio: (id: string, valor: string) => void
  onMargen: (r: RenglonVista, valor: string) => void
  onGuardar: (r: RenglonVista, precio: string) => void
}) {
  const p = r.producto!
  const precioNum = Number(precio)
  const propio = margenEscrito(margenPropio)
  const calc = preciosDelRenglon(r.costo_unitario, costosConIva, ivaDe(r), propio ?? margenGeneral, precioNum)
  const margenMostrado = margenPropio ?? (calc.margen != null ? String(calc.margen) : '')
  const cambioCosto = r.costo_anterior && r.costo_anterior > 0 && r.costo_unitario > 0
    ? Math.round(((calc.costoNuevo - r.costo_anterior) / r.costo_anterior) * 1000) / 10 : null
  const guardado = aprobado != null && Number(aprobado) === precioNum
  return (
    <li className={`space-y-3 rounded-2xl border border-linea bg-superficie p-3 sm:p-4${oculto ? ' hidden!' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
        <Link href={`/dashboard/inventario/${p.id}`} className="min-w-32 flex-1 text-base leading-tight font-bold wrap-anywhere text-tinta hover:underline">{nombreConMedida(p)}</Link>
        {!p.activo && aprobado == null && <span className="rounded-full border border-brand-blue/40 px-2 py-0.5 text-xs font-semibold text-enlace">Nuevo: se activa al guardar</span>}
        {guardado && <span className="inline-flex items-center gap-1 text-sm font-semibold text-entra"><CheckCircle2 className="size-4" aria-hidden />Guardado</span>}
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
            <button type="button" disabled={bloqueado} onClick={() => onPrecio(r.id, String(calc.sugerido))}
              className="cifra min-h-11 rounded-xl bg-enlace/10 px-2 text-xl font-bold text-enlace hover:underline" title="Usar este precio">{pesos(calc.sugerido)}</button>
          ) : <p className="text-sm text-steel-500">{calc.sugerido > 0 ? pesos(calc.sugerido) : '—'}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor={`margen-${r.id}`} className={LABEL_CLS}>Margen %</Label>
          <Input id={`margen-${r.id}`} type="number" inputMode="decimal" min={0} max={99} step="0.5" value={margenMostrado} disabled={!editable || bloqueado || !(r.costo_unitario > 0)}
            onChange={e => onMargen(r, e.target.value)} className={`h-11 ${INPUT_CLS} ${calc.margen != null && calc.margen < 0 ? 'text-sale' : ''}`} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`precio-${r.id}`} className={LABEL_CLS}>Precio nuevo</Label>
          <Input id={`precio-${r.id}`} type="number" inputMode="decimal" min={0} step={50} value={precio} disabled={!editable || bloqueado}
            onChange={e => onPrecio(r.id, e.target.value)} className={`${INPUT_CLS} cifra h-12 border-enlace/50 bg-enlace/10 px-3 text-2xl font-bold`} />
        </div>
      </div>
      <p className="text-sm text-suave">
        {calc.margen != null && calc.margen < 0 && <span className="font-semibold text-sale">Queda bajo el costo. </span>}
        {margenPropio != null && propio == null && <span className="font-semibold text-sale">El margen va de 0 a 99. </span>}
        {margenPropio != null && propio != null && calc.margen != null && Math.abs(calc.margen - propio) >= 0.1 && (
          <span>Con el precio redondeado, el margen queda en {calc.margen.toLocaleString('es-CO')} %. </span>
        )}
        {p.vender_por_fraccion && <span>Se vende por fracción: revisa su precio por {p.medida_venta || 'unidad de medida'} en Editar producto. </span>}
        {r.tiene_tramos && <span>Tiene precios por cantidad: revísalos en Editar producto.</span>}
      </p>
      {editable && (
        <Button type="button" variant="outline" onClick={() => onGuardar(r, precio)} disabled={bloqueado || ocupado}
          aria-label={`Guardar el precio de ${nombreConMedida(p)}`}
          className={`h-11 w-full rounded-xl font-bold ${guardado ? 'border-linea bg-transparent text-suave hover:bg-velo/5 hover:text-tinta' : 'border-enlace/40 bg-enlace/10 text-enlace hover:bg-enlace/15 hover:text-enlace'}`}>
          {ocupado ? 'Guardando…' : guardado ? 'Volver a guardar' : 'Guardar'}
        </Button>
      )}
    </li>
  )
})
