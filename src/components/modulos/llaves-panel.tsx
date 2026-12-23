'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Banknote, KeyRound, Phone, Plus, RefreshCcw, Search, Wrench } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { createClient } from '@/lib/supabase/client'
import { AvatarPersona } from '@/components/ui/avatar-persona'
import { Button } from '@/components/ui/button'
import { Dialogo, PieDialogo } from '@/components/ui/dialogo'
import { Input } from '@/components/ui/input'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { Textarea } from '@/components/ui/textarea'
import {
  ACCION_PASO, ETIQUETA_ESTADO_LLAVE, HECHO_PASO, PASOS_LLAVE, coincideLlave, enGarantia, pideMotivo, resumirLlaves, siguientePaso,
  type DuplicadoLlave, type EstadoLlave, type PasoLlave, type VentaPorRegistrar,
} from '@/lib/llaves'

export interface ModeloLlave { id: string; nombre: string; imagen_url: string | null; stock: number; precio: number }
export interface PersonaLlave { id: string; nombre: string; foto: string | null; activo: boolean }

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`
const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const ICONO_PASO: Record<PasoLlave, React.ElementType> = { repaso: Wrench, rehecha: RefreshCcw, devolucion: Banknote }
const CLASE_ESTADO: Record<EstadoLlave, string> = {
  entregada: 'bg-[color-mix(in_oklab,var(--entra)_13%,transparent)] text-entra',
  repasada: 'bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] text-aviso',
  rehecha: 'bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] text-aviso',
  devuelta: 'bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] text-sale',
}
const MEDIOS = [['efectivo', 'Efectivo'], ['nequi', 'Nequi'], ['daviplata', 'Daviplata'], ['tarjeta', 'Tarjeta']] as const
const CAMPO = 'h-12 w-full rounded-lg border border-linea bg-superficie-2 px-3 text-base text-tinta placeholder:text-tenue'
const ETIQUETA = 'text-sm font-semibold text-suave'

type Filtro = 'todas' | 'garantia' | 'devueltas'
type Registro = { venta?: VentaPorRegistrar }

/** Duplicados de llaves y su garantía: buscar al cliente, repasar, hacer otra o devolver el dinero */
export function LlavesPanel({ duplicados, pendientes, modelos, personas, esAdmin, usuarioId, desde30, buscar = '' }: {
  duplicados: DuplicadoLlave[]
  /** Búsqueda con la que abre (desde el detalle de una venta) */
  buscar?: string
  /** Llaves vendidas hace poco sin su duplicado registrado */
  pendientes: VentaPorRegistrar[]
  modelos: ModeloLlave[]
  personas: PersonaLlave[]
  esAdmin: boolean
  usuarioId: string
  /** Hace 30 días, en ISO: desde ahí se cuentan los totales */
  desde30: string
}) {
  const [busqueda, setBusqueda] = useState(buscar)
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [registro, setRegistro] = useState<Registro | null>(null)
  const [paso, setPaso] = useState<{ duplicado: DuplicadoLlave; tipo: PasoLlave } | null>(null)

  const persona = (id: string | null) => personas.find(p => p.id === id) ?? null
  const visibles = duplicados.filter(d => coincideLlave(d, busqueda)
    && (filtro === 'todas' || (filtro === 'devueltas' ? d.cantidad_devuelta > 0 : d.pasos.length > 0)))
  const resumen = useMemo(() => resumirLlaves(duplicados.filter(d => d.created_at >= desde30)), [duplicados, desde30])

  return (
    <div className="space-y-4">
      <Button type="button" onClick={() => setRegistro({})} className="h-12 w-full bg-accion text-base font-bold text-sobre-accion hover:brightness-105 sm:w-auto sm:px-6">
        <Plus className="size-5" aria-hidden />Registrar duplicado
      </Button>

      {pendientes.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-tinta">Vendidas sin registrar ({pendientes.length})</h2>
          <ul className="overflow-hidden rounded-2xl bg-superficie">
            {pendientes.map(v => (
              <li key={`${v.venta_id}-${v.producto_id}`} className="border-b border-linea last:border-0">
                <button type="button" onClick={() => setRegistro({ venta: v })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-velo/5">
                  <MiniaturaProducto url={v.imagen_url} nombre={v.nombre} tam="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-tinta">{v.nombre}{v.faltan > 1 ? `, ${v.faltan} llaves` : ''}</span>
                    <span className="block text-sm text-suave">Ticket #{v.ticket ?? '?'}, {v.fecha}{v.cliente ? `, ${v.cliente}` : ''}</span>
                  </span>
                  <span className="text-[15px] font-semibold text-enlace">Registrar</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-tenue" aria-hidden />
          <Input type="search" aria-label="Buscar duplicados" placeholder="Cliente, celular, modelo o ticket" value={busqueda} onChange={e => setBusqueda(e.target.value)}
            className="h-12 border-linea bg-superficie pl-11 text-tinta placeholder:text-tenue" />
        </div>
        <div className="flex gap-1 rounded-xl border border-linea bg-superficie p-1" role="group" aria-label="Filtrar">
          {([['todas', 'Todas'], ['garantia', 'Con garantía'], ['devueltas', 'Devueltas']] as const).map(([id, texto]) => (
            <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}
              className={`min-h-11 grow rounded-lg px-1 text-sm font-semibold ${filtro === id ? 'bg-tinta text-fondo' : 'text-suave hover:bg-velo/5'}`}>{texto}</button>
          ))}
        </div>

        {visibles.length === 0 ? (
          <p className="rounded-2xl bg-superficie p-4 text-[15px] text-suave">
            {duplicados.length === 0 ? 'Todavía no hay duplicados. Al vender una llave se anotan solos, o regístralos aquí.' : 'Ningún duplicado de los últimos seis meses coincide.'}
          </p>
        ) : (
          <ul className="space-y-3">
            {visibles.map(d => <Tarjeta key={d.id} d={d} persona={persona} esAdmin={esAdmin} onPaso={tipo => setPaso({ duplicado: d, tipo })} modelos={modelos} />)}
          </ul>
        )}
      </section>

      {resumen.hechas > 0 && (
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="text-lg font-bold text-tinta">Últimos 30 días</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Llaves hechas', String(resumen.hechas)], ['Repasos', String(resumen.repasos)],
              ['Modelos gastados', `${resumen.gastadas}${esAdmin && resumen.costoGastado > 0 ? ` (${pesos(resumen.costoGastado)})` : ''}`],
              ['Dinero devuelto', pesos(resumen.devuelto)],
            ].map(([titulo, valor]) => (
              <div key={titulo}><dt className="text-sm text-suave">{titulo}</dt><dd className="cifra text-xl font-bold text-tinta">{valor}</dd></div>
            ))}
          </dl>
          <ul className="divide-y divide-linea border-t border-linea">
            {resumen.personas.map(r => {
              const p = persona(r.id)
              return (
                <li key={r.id ?? 'nadie'} className="flex items-center gap-3 py-2.5">
                  <AvatarPersona nombre={p?.nombre ?? '?'} foto={p?.foto} tam="sm" />
                  <span className="min-w-0 flex-1 text-[15px] font-semibold text-tinta">{p?.nombre ?? 'Sin nombre'}</span>
                  <span className="text-right text-sm text-suave">{r.hechas} hechas{r.rehechas > 0 ? `, ${r.rehechas} de nuevo` : ''}{r.devueltas > 0 ? `, ${r.devueltas} devueltas` : ''}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {registro && <RegistrarDialogo registro={registro} modelos={modelos} personas={personas} usuarioId={usuarioId} cerrar={() => setRegistro(null)} />}
      {paso && <PasoDialogo {...paso} modelos={modelos} personas={personas} usuarioId={usuarioId} cerrar={() => setPaso(null)} />}
    </div>
  )
}

function Tarjeta({ d, persona, modelos, esAdmin, onPaso }: {
  d: DuplicadoLlave
  persona: (id: string | null) => PersonaLlave | null
  modelos: ModeloLlave[]
  esAdmin: boolean
  onPaso: (tipo: PasoLlave) => void
}) {
  const sigue = siguientePaso(d)
  const otros = PASOS_LLAVE.filter(t => t !== sigue && (t !== 'devolucion' || esAdmin))
  const puedeSeguir = sigue && (sigue !== 'devolucion' || esAdmin)
  const Icono = sigue ? ICONO_PASO[sigue] : KeyRound
  return (
    <li className="space-y-3 rounded-2xl border border-linea bg-superficie p-3 wrap-anywhere sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-suave">
          {d.venta_id ? <Link href={`/dashboard/ventas/${d.venta_id}`} className="text-enlace hover:underline">Ticket #{d.ticket ?? '?'}</Link> : `Duplicado #${d.numero}`}
        </p>
        <span className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${CLASE_ESTADO[d.estado]}`}>{ETIQUETA_ESTADO_LLAVE[d.estado]}</span>
      </div>
      <div className="flex items-center gap-3">
        {d.imagen_url ? <MiniaturaProducto url={d.imagen_url} nombre={d.nombre_modelo} tam="sm" /> : (
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-enlace/10 text-enlace"><KeyRound className="size-5" aria-hidden /></span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-bold text-tinta">{d.cliente_nombre ?? 'Cliente sin nombre'}</p>
          <p className="text-sm text-suave">
            <Link href={`/dashboard/inventario/${d.producto_id}`} className="underline-offset-2 hover:text-enlace hover:underline">{d.nombre_modelo}</Link>
            {d.cantidad > 1 ? ` × ${d.cantidad}` : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-fondo px-3 py-2 text-sm text-suave">
        <p>{fechaHora(d.created_at)} · {persona(d.hecha_por)?.nombre ?? 'alguien que ya no está'}</p>
        {d.cliente_telefono && <a href={`tel:${d.cliente_telefono.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-10 items-center gap-2 font-semibold text-enlace hover:underline">
          <Phone aria-hidden className="size-4" />{d.cliente_telefono}
        </a>}
      </div>
      {d.notas && <p className="text-sm text-suave">{d.notas}</p>}

      {d.pasos.length > 0 && (
        <ol className="space-y-1.5 border-l-2 border-linea pl-3.5">
          {d.pasos.map(p => {
            const otroModelo = p.producto_id && p.producto_id !== d.producto_id ? modelos.find(m => m.id === p.producto_id)?.nombre : null
            return (
              <li key={p.id} className="text-sm text-suave">
                <span className="font-semibold text-tinta">{HECHO_PASO[p.tipo]}{p.cantidad > 1 ? ` (${p.cantidad})` : ''}{p.tipo === 'devolucion' ? `: ${pesos(p.monto)}` : ''}</span>
                {' '}{fechaHora(p.created_at)}{p.hecho_por ? `, ${persona(p.hecho_por)?.nombre ?? ''}` : ''}{otroModelo ? `, con ${otroModelo}` : ''}{p.nota ? `. ${p.nota}` : ''}
              </li>
            )
          })}
        </ol>
      )}

      {sigue && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {puedeSeguir ? (
            <Button type="button" onClick={() => onPaso(sigue)} className="col-span-2 min-h-11 flex-1 bg-accion px-3 text-[15px] font-bold text-sobre-accion hover:brightness-105">
              <Icono className="size-4.5" aria-hidden />{ACCION_PASO[sigue]}
            </Button>
          ) : <p className="col-span-2 text-sm text-suave">Ya se repasó y se hizo otra: un administrador puede devolver el dinero.</p>}
          {otros.map(t => (
            <button key={t} type="button" onClick={() => onPaso(t)} className={`min-h-11 rounded-xl border border-linea px-2 text-sm leading-tight font-semibold hover:bg-superficie-2 sm:px-4 ${t === 'devolucion' ? 'text-sale' : 'text-enlace'}`}>{ACCION_PASO[t]}</button>
          ))}
        </div>
      )}
    </li>
  )
}

function SelectorPersona({ id, valor, onCambio, personas }: { id: string; valor: string; onCambio: (id: string) => void; personas: PersonaLlave[] }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={ETIQUETA}>Quién la hizo</label>
      <select id={id} value={valor} onChange={e => onCambio(e.target.value)} className={CAMPO}>
        {personas.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      </select>
    </div>
  )
}

function SelectorModelo({ id, valor, onCambio, modelos, conStock }: { id: string; valor: string; onCambio: (id: string) => void; modelos: ModeloLlave[]; conStock?: boolean }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={ETIQUETA}>Modelo</label>
      <select id={id} value={valor} onChange={e => onCambio(e.target.value)} className={CAMPO}>
        <option value="" disabled>Elige el modelo</option>
        {modelos.map(m => <option key={m.id} value={m.id}>{m.nombre}{conStock ? ` (quedan ${m.stock})` : ''}</option>)}
      </select>
    </div>
  )
}

function RegistrarDialogo({ registro, modelos, personas, usuarioId, cerrar }: {
  registro: Registro; modelos: ModeloLlave[]; personas: PersonaLlave[]; usuarioId: string; cerrar: () => void
}) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const { venta } = registro
  const [modelo, setModelo] = useState(venta?.producto_id ?? '')
  const [cantidad, setCantidad] = useState(String(venta?.faltan ?? 1))
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [hechaPor, setHechaPor] = useState(usuarioId)
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    if (!modelo) { toast.error('Elige el modelo de la llave'); return }
    setGuardando(true)
    const { error } = await supabase.rpc('registrar_duplicados_llave', {
      p_llaves: [{ producto_id: modelo, cantidad: Number(cantidad) || 1, venta_id: venta?.venta_id ?? null, cliente_nombre: nombre, cliente_telefono: telefono, hecha_por: hechaPor, notas }],
    })
    setGuardando(false)
    if (error) { toast.error('No se registró el duplicado', { description: error.message }); return }
    toast.success('Duplicado registrado')
    cerrar()
    router.refresh()
  }

  return (
    <Dialogo abierto alCambiar={a => { if (!a) cerrar() }} titulo={venta ? `Llave del ticket #${venta.ticket ?? '?'}` : 'Registrar duplicado'}
      descripcion={venta ? venta.nombre : 'Solo anota la garantía: no cobra ni descuenta el modelo. Si la llave se vende ahora, regístrala desde la venta.'}>
      <div className="space-y-3">
        {!venta && <SelectorModelo id="reg-modelo" valor={modelo} onCambio={setModelo} modelos={modelos} />}
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <SelectorPersona id="reg-persona" valor={hechaPor} onCambio={setHechaPor} personas={personas} />
          <div className="space-y-1">
            <label htmlFor="reg-cantidad" className={ETIQUETA}>Llaves</label>
            <Input id="reg-cantidad" type="number" inputMode="numeric" min={1} max={venta?.faltan ?? 100} value={cantidad} onChange={e => setCantidad(e.target.value)} className={CAMPO} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="reg-nombre" className={ETIQUETA}>Cliente</label>
            <Input id="reg-nombre" autoComplete="off" maxLength={120} value={nombre} onChange={e => setNombre(e.target.value)} placeholder={venta?.cliente ?? 'Nombre'} className={CAMPO} />
          </div>
          <div className="space-y-1">
            <label htmlFor="reg-telefono" className={ETIQUETA}>Celular</label>
            <Input id="reg-telefono" type="tel" inputMode="tel" autoComplete="off" maxLength={30} value={telefono} onChange={e => setTelefono(e.target.value)} placeholder="Opcional" className={CAMPO} />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="reg-notas" className={ETIQUETA}>Nota</label>
          <Input id="reg-notas" maxLength={500} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Opcional" className={CAMPO} />
        </div>
        <PieDialogo>
          <Button type="button" variant="outline" onClick={cerrar} className="border-linea bg-superficie-2 text-tinta hover:bg-velo/5 hover:text-tinta">Cancelar</Button>
          <Button type="button" onClick={guardar} disabled={guardando} className="bg-accion font-bold text-sobre-accion hover:brightness-105">{guardando ? 'Guardando…' : 'Registrar'}</Button>
        </PieDialogo>
      </div>
    </Dialogo>
  )
}

const EXPLICACION: Record<PasoLlave, string> = {
  repaso: 'Se retoca la misma llave. No gasta modelo ni cobra nada.',
  rehecha: 'Se hace otra sin cobrar. El modelo gastado sale del inventario.',
  devolucion: 'Se le devuelve el dinero al cliente. La llave cortada no vuelve al inventario.',
}

function PasoDialogo({ duplicado: d, tipo, modelos, personas, usuarioId, cerrar }: {
  duplicado: DuplicadoLlave; tipo: PasoLlave; modelos: ModeloLlave[]; personas: PersonaLlave[]; usuarioId: string; cerrar: () => void
}) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const quedan = enGarantia(d)
  const conMotivo = pideMotivo(d, tipo)
  const [cantidad, setCantidad] = useState(quedan === 1 ? '1' : '')
  const [hechoPor, setHechoPor] = useState(usuarioId)
  const [modelo, setModelo] = useState(d.producto_id)
  const [medio, setMedio] = useState<string>('efectivo')
  const [monto, setMonto] = useState(String(modelos.find(m => m.id === d.producto_id)?.precio ?? ''))
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const n = Number(cantidad)
  const cantidadValida = Number.isInteger(n) && n >= 1 && n <= quedan

  const guardar = async () => {
    if (!cantidadValida) { toast.error(`Escribe cuántas llaves, de 1 a ${quedan}`); return }
    if (conMotivo && !nota.trim()) { toast.error('Escribe por qué'); return }
    if (tipo === 'devolucion' && !d.venta_id && !(Number(monto) > 0)) { toast.error('Escribe cuánto dinero se devuelve'); return }
    setGuardando(true)
    const { data, error } = await supabase.rpc('garantia_duplicado_llave', {
      p_duplicado_id: d.id, p_tipo: tipo, p_cantidad: n, p_nota: nota.trim() || undefined,
      ...(tipo === 'devolucion' ? { p_medio: medio, ...(d.venta_id ? {} : { p_monto: Number(monto) }) } : { p_hecho_por: hechoPor }),
      ...(tipo === 'rehecha' ? { p_producto_id: modelo } : {}),
    })
    setGuardando(false)
    if (error) { toast.error('No se registró la garantía', { description: error.message }); return }
    const r = data as { monto?: number; deuda?: number } | null
    const partes = tipo === 'devolucion'
      ? [Number(r?.monto) > 0 ? `Devuelve ${pesos(Number(r!.monto))}` : '', Number(r?.deuda) > 0 ? `Se descontaron ${pesos(Number(r!.deuda))} de su deuda` : ''].filter(Boolean)
      : []
    toast.success(HECHO_PASO[tipo], partes.length ? { description: `${partes.join('. ')}.` } : undefined)
    cerrar()
    router.refresh()
  }

  return (
    <Dialogo abierto alCambiar={a => { if (!a) cerrar() }} titulo={ACCION_PASO[tipo]} descripcion={EXPLICACION[tipo]}>
      <div className="space-y-3">
        <p className="rounded-xl bg-superficie-2 px-3.5 py-2.5 text-[15px] text-tinta">{d.nombre_modelo}{d.cliente_nombre ? `, de ${d.cliente_nombre}` : ''}</p>
        {quedan > 1 && (
          <div className="space-y-1">
            <label htmlFor="paso-cantidad" className={ETIQUETA}>Cuántas de las {quedan} llaves</label>
            <Input id="paso-cantidad" type="number" inputMode="numeric" min={1} max={quedan} value={cantidad} onChange={e => setCantidad(e.target.value)} className={CAMPO} />
          </div>
        )}
        {tipo === 'rehecha' && <SelectorModelo id="paso-modelo" valor={modelo} onCambio={setModelo} modelos={modelos} conStock />}
        {tipo !== 'devolucion' && <SelectorPersona id="paso-persona" valor={hechoPor} onCambio={setHechoPor} personas={personas} />}
        {tipo === 'devolucion' && (
          <>
            {d.venta_id
              ? <p className="text-[15px] text-suave">Se devuelve lo que pagó en el ticket #{d.ticket ?? '?'}{d.precio && cantidadValida ? `: ${pesos(d.precio * n)}, menos el descuento de la venta si lo tuvo` : ''}. Si fue a crédito, primero baja su deuda.</p>
              : (
                <div className="space-y-1">
                  <label htmlFor="paso-monto" className={ETIQUETA}>Dinero que se devuelve</label>
                  <Input id="paso-monto" type="number" inputMode="numeric" min={1} value={monto} onChange={e => setMonto(e.target.value)} className={CAMPO} />
                </div>
              )}
            <div className="space-y-1">
              <label htmlFor="paso-medio" className={ETIQUETA}>De dónde sale</label>
              <select id="paso-medio" value={medio} onChange={e => setMedio(e.target.value)} className={CAMPO}>
                {MEDIOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </div>
          </>
        )}
        <div className="space-y-1">
          <label htmlFor="paso-nota" className={ETIQUETA}>{conMotivo ? (tipo === 'rehecha' ? 'Por qué no se repasó antes' : 'Por qué no se hizo otra antes') : 'Nota'}</label>
          <Textarea id="paso-nota" rows={2} maxLength={500} value={nota} onChange={e => setNota(e.target.value)} placeholder={conMotivo ? 'Obligatorio' : 'Opcional'} className="border-linea bg-superficie-2 text-tinta placeholder:text-tenue" />
        </div>
        <PieDialogo>
          <Button type="button" variant="outline" onClick={cerrar} className="border-linea bg-superficie-2 text-tinta hover:bg-velo/5 hover:text-tinta">Cancelar</Button>
          <Button type="button" onClick={guardar} disabled={guardando}
            className={tipo === 'devolucion' ? 'bg-sale font-bold text-white hover:brightness-110' : 'bg-accion font-bold text-sobre-accion hover:brightness-105'}>
            {guardando ? 'Guardando…' : ACCION_PASO[tipo]}
          </Button>
        </PieDialogo>
      </div>
    </Dialogo>
  )
}
