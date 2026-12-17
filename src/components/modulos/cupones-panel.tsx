'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, Copy, Pause, Pencil, Play, Plus, Ticket, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Aviso } from '@/components/ui/aviso'
import { Vista } from './vista-tienda'
import { CabeceraOfertas } from './cabecera-ofertas'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { aHoraLocal, deHoraLocal } from '@/lib/promociones-precio'
import {
  DISPARADORES, type BorradorCupon, type DisparadorCupon, type TipoCupon, erroresCupon, estadoCupon, formatoEmitido,
  normalizarCodigo, numeroCupon, textoDisparador,
} from '@/lib/cupones'

export interface CuponAdmin {
  id: string
  nombre: string
  tipo: TipoCupon
  disparador: DisparadorCupon | null
  codigo: string | null
  descuento_pct: number
  minimo_compra: number
  monto_disparo: number | null
  dias_vigencia: number | null
  desde: string | null
  hasta: string | null
  usos_max: number | null
  categorias: string[]
  descripcion: string | null
  activo: boolean
  usos: number
  descontado: number
}

export interface EmitidoAdmin {
  id: string
  cupon: string
  codigo: string
  telefono: string
  descuento_pct: number
  vence: string
  anulado: boolean
  usado: boolean
}

interface Borrador extends BorradorCupon {
  id: string | null
  desde: string
  hasta: string
  categorias: string[]
  descripcion: string
  activo: boolean
}

const ETIQUETA = {
  vigente: { texto: 'Vigente', clase: 'bg-[color-mix(in_oklab,var(--entra)_14%,transparent)] text-entra' },
  programado: { texto: 'Programado', clase: 'bg-accion/15 text-tinta' },
  vencido: { texto: 'Vencido', clase: 'bg-realce text-suave' },
  pausado: { texto: 'Pausado', clase: 'bg-realce text-suave' },
  agotado: { texto: 'Agotado', clase: 'bg-realce text-suave' },
} as const

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`
const fecha = (s: string) => new Date(s).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' })

function borradorNuevo(tipo: TipoCupon): Borrador {
  return {
    id: null, tipo, nombre: '', codigo: '', disparador: 'compra_mayor', pct: '5', minimo: '', monto: '', dias: '30',
    usosMax: '', desde: '', hasta: '', categorias: [], descripcion: '', activo: true,
  }
}

function borradorDe(c: CuponAdmin): Borrador {
  return {
    id: c.id, tipo: c.tipo, nombre: c.nombre, codigo: c.codigo ?? '', disparador: c.disparador ?? 'compra_mayor',
    pct: String(c.descuento_pct), minimo: c.minimo_compra > 0 ? String(c.minimo_compra) : '',
    monto: c.monto_disparo == null ? '' : String(c.monto_disparo), dias: c.dias_vigencia == null ? '30' : String(c.dias_vigencia),
    usosMax: c.usos_max == null ? '' : String(c.usos_max), desde: c.desde ? aHoraLocal(c.desde) : '',
    hasta: c.hasta ? aHoraLocal(c.hasta) : '', categorias: c.categorias, descripcion: c.descripcion ?? '', activo: c.activo,
  }
}

function argumentos(b: Borrador) {
  const n = (s: string) => { const v = numeroCupon(s); return v == null || Number.isNaN(v) ? null : v }
  return {
    p_id: b.id,
    p_nombre: b.nombre.trim(),
    p_tipo: b.tipo,
    p_disparador: b.tipo === 'automatico' ? b.disparador : null,
    p_codigo: b.tipo === 'codigo' ? normalizarCodigo(b.codigo) : null,
    p_descuento_pct: n(b.pct) ?? 0,
    p_minimo_compra: n(b.minimo) ?? 0,
    p_monto_disparo: b.tipo === 'automatico' && b.disparador === 'compra_mayor' ? n(b.monto) : null,
    p_dias_vigencia: b.tipo === 'automatico' ? n(b.dias) : null,
    p_desde: b.desde ? deHoraLocal(b.desde) : null,
    p_hasta: b.hasta ? deHoraLocal(b.hasta) : null,
    p_usos_max: b.tipo === 'codigo' ? n(b.usosMax) : null,
    p_categorias: b.categorias.length > 0 ? b.categorias : null,
    p_descripcion: b.descripcion.trim() || null,
    p_activo: b.activo,
  }
}

function Opcion({ activa, onClick, children, apagada }: { activa: boolean; onClick: () => void; children: React.ReactNode; apagada?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activa}
      className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${activa ? 'border-accion bg-accion/10 font-semibold text-tinta' : 'border-linea bg-superficie-2 text-tinta hover:bg-velo/5'} ${apagada ? 'opacity-70' : ''}`}>
      {children}
    </button>
  )
}

export function CuponesPanel({ cupones, emitidos, categorias, errorCarga }: {
  cupones: CuponAdmin[]
  emitidos: EmitidoAdmin[]
  categorias: { id: string; nombre: string }[]
  errorCarga: string | null
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)

  const errores = useMemo(() => borrador
    ? erroresCupon(borrador, borrador.desde ? deHoraLocal(borrador.desde) : null, borrador.hasta ? deHoraLocal(borrador.hasta) : null)
    : [], [borrador])

  const guardar = async () => {
    if (!borrador || errores.length > 0) return
    setGuardando(true)
    const { error } = await supabase.rpc('guardar_cupon', argumentos(borrador))
    setGuardando(false)
    if (error) { toast.error('No se guardó el cupón', { description: error.message }); return }
    toast.success(borrador.id ? 'Cupón actualizado' : 'Cupón creado')
    setBorrador(null)
    router.refresh()
  }

  const cambiarActivo = async (c: CuponAdmin) => {
    const b = borradorDe(c)
    const { error } = await supabase.rpc('guardar_cupon', argumentos({ ...b, activo: !c.activo }))
    if (error) { toast.error('No se pudo cambiar', { description: error.message }); return }
    toast.success(c.activo ? 'Cupón pausado' : 'Cupón activado')
    router.refresh()
  }

  const eliminar = async (c: CuponAdmin) => {
    const ok = await confirmar({
      titulo: `¿Eliminar "${c.nombre}"?`,
      mensaje: 'Solo se puede eliminar un cupón que nadie ha usado ni recibido. Si ya se usó, pausarlo.',
      tono: 'peligro', textoConfirmar: 'Eliminar',
    })
    if (!ok) return
    const { error } = await supabase.rpc('eliminar_cupon', { p_id: c.id })
    if (error) { toast.error('No se pudo eliminar', { description: error.message }); return }
    toast.success('Cupón eliminado')
    router.refresh()
  }

  const anular = async (e: EmitidoAdmin) => {
    const ok = await confirmar({
      titulo: `¿Anular el cupón ${formatoEmitido(e.codigo)}?`,
      mensaje: 'El cliente ya no podrá usarlo. No se puede deshacer.',
      tono: 'peligro', textoConfirmar: 'Anular',
    })
    if (!ok) return
    const { error } = await supabase.rpc('anular_cupon_emitido', { p_id: e.id })
    if (error) { toast.error('No se pudo anular', { description: error.message }); return }
    toast.success('Cupón anulado')
    router.refresh()
  }

  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast.success('Código copiado') } catch { toast.error('No se pudo copiar') }
  }

  if (borrador) {
    const b = borrador
    const set = (cambio: Partial<Borrador>) => setBorrador({ ...b, ...cambio })
    const disparador = DISPARADORES.find(d => d.valor === b.disparador)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina titulo={b.id ? 'Editar cupón' : b.tipo === 'codigo' ? 'Nuevo cupón con código' : 'Nuevo cupón automático'}
          subtitulo={b.tipo === 'codigo'
            ? 'Tú eliges el código y lo repartes, por ejemplo impreso en un evento. El cliente lo escribe en la tienda web o lo dice en caja.'
            : 'Cada cliente que cumpla la regla recibe su propio código, de un solo uso y solo para su celular.'} />

        <Vista>
          <div className="space-y-2 rounded-xl border border-dashed border-[#455a70] bg-white p-4 text-sm wrap-anywhere">
            <strong className="block text-xl">{b.tipo === 'codigo' ? normalizarCodigo(b.codigo) || 'Tu código' : 'Código personal'} · {b.pct || 0} %</strong>
            <p>{b.descripcion || 'Un uso por cliente. No acumulable.'}</p>
            {!!numeroCupon(b.minimo) && <p>Desde {pesos(numeroCupon(b.minimo) || 0)}</p>}
          </div>
        </Vista>
        <div className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
          <div className="space-y-1.5">
            <Label htmlFor="cupon-nombre">Nombre (para ti; el cliente no lo ve en la tienda)</Label>
            <Input id="cupon-nombre" maxLength={80} value={b.nombre} placeholder={b.tipo === 'codigo' ? 'Ejemplo: Feria de diciembre' : 'Ejemplo: Gracias por tu compra'}
              onChange={e => set({ nombre: e.target.value })} />
          </div>

          {b.tipo === 'codigo' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cupon-codigo">Código</Label>
                <Input id="cupon-codigo" maxLength={24} value={b.codigo} placeholder="Ejemplo: FERIA2026" className="uppercase"
                  onChange={e => set({ codigo: e.target.value })} />
                {b.codigo && <p className="text-xs text-suave">Se guarda como <strong className="text-tinta">{normalizarCodigo(b.codigo) || '…'}</strong>. Mayúsculas o minúsculas, espacios y guiones dan igual.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cupon-usos">Cuántos clientes lo pueden usar</Label>
                <Input id="cupon-usos" inputMode="numeric" value={b.usosMax} placeholder="Sin límite" onChange={e => set({ usosMax: e.target.value })} />
                <p className="text-xs text-suave">Cada celular lo usa una sola vez.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Cuándo se entrega</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {DISPARADORES.map(d => (
                  <Opcion key={d.valor} activa={b.disparador === d.valor} apagada={!d.disponible} onClick={() => set({ disparador: d.valor })}>
                    {d.texto}{!d.disponible && <span className="block text-xs font-normal text-suave">Todavía no se entrega</span>}
                  </Opcion>
                ))}
              </div>
              {disparador && (disparador.disponible
                ? <p className="text-xs text-suave">{disparador.ayuda}</p>
                : <Aviso tono="aviso" icono={Ticket} titulo="Queda listo, pero todavía no se entrega">{disparador.ayuda} Cuando exista, esta regla empezará a funcionar sola.</Aviso>)}
              <div className="grid gap-3 sm:grid-cols-2">
                {b.disparador === 'compra_mayor' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="cupon-monto">Compras desde</Label>
                    <Input id="cupon-monto" inputMode="numeric" value={b.monto} placeholder="Ejemplo: 200000" onChange={e => set({ monto: e.target.value })} />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="cupon-dias">Días que sirve cada cupón entregado</Label>
                  <Input id="cupon-dias" inputMode="numeric" value={b.dias} onChange={e => set({ dias: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cupon-pct">Descuento (%)</Label>
              <Input id="cupon-pct" inputMode="decimal" value={b.pct} onChange={e => set({ pct: e.target.value })} />
              <p className="text-xs text-suave">De 1 % a 10 %.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cupon-minimo">Compra mínima para usarlo</Label>
              <Input id="cupon-minimo" inputMode="numeric" value={b.minimo} placeholder="Sin mínimo" onChange={e => set({ minimo: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cupon-desde">{b.tipo === 'codigo' ? 'Sirve desde' : 'Se entrega desde'}</Label>
              <Input id="cupon-desde" type="datetime-local" value={b.desde} onChange={e => set({ desde: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cupon-hasta">{b.tipo === 'codigo' ? 'Sirve hasta' : 'Se entrega hasta'}</Label>
              <Input id="cupon-hasta" type="datetime-local" value={b.hasta} onChange={e => set({ hasta: e.target.value })} />
            </div>
          </div>

          {categorias.length > 0 && (
            <div className="space-y-2">
              <Label>Solo para estas categorías (ninguna elegida: todas)</Label>
              <div className="flex flex-wrap gap-2">
                {categorias.map(c => {
                  const activa = b.categorias.includes(c.id)
                  return (
                    <Opcion key={c.id} activa={activa}
                      onClick={() => set({ categorias: activa ? b.categorias.filter(x => x !== c.id) : [...b.categorias, c.id] })}>
                      {c.nombre}
                    </Opcion>
                  )
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cupon-texto">Texto para el cliente (opcional)</Label>
            <Textarea id="cupon-texto" maxLength={300} value={b.descripcion} placeholder="Ejemplo: Válido en la tienda de Costa Azul."
              onChange={e => set({ descripcion: e.target.value })} />
          </div>

          <label className="flex items-center gap-3 text-sm text-tinta">
            <Switch checked={b.activo} onCheckedChange={v => set({ activo: v })} />
            Activo
          </label>
          <p className="text-xs text-suave">
            El descuento se aplica solo a productos a precio normal, por unidad. No se suma a promociones, kits, listas de
            precios, precios por cantidad ni a otro descuento, y ningún producto baja de su costo con IVA: si quedaría por
            debajo, ese producto se cobra a precio normal. Los cupones no se anuncian en la tienda: solo hay un espacio
            para escribir el código.
          </p>
        </div>

        {errores.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-suave">{errores.map(e => <li key={e}>{e}</li>)}</ul>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setBorrador(null)} disabled={guardando}>Cancelar</Button>
          <Button onClick={guardar} disabled={guardando || errores.length > 0}>{guardando ? 'Guardando…' : 'Guardar cupón'}</Button>
        </div>
      </div>
    )
  }

  const conCodigo = cupones.filter(c => c.tipo === 'codigo')
  const automaticos = cupones.filter(c => c.tipo === 'automatico')
  const nombreCategorias = (ids: string[]) => ids.map(id => categorias.find(c => c.id === id)?.nombre).filter(Boolean).join(', ')

  const tarjeta = (c: CuponAdmin) => {
    const estado = estadoCupon(c, c.usos)
    const etiqueta = ETIQUETA[estado]
    const sinEntrega = c.tipo === 'automatico' && !DISPARADORES.find(d => d.valor === c.disparador)?.disponible
    return (
      <div key={c.id} className="space-y-2 rounded-2xl border border-linea bg-superficie p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-tinta">{c.nombre}</h3>
            <p className="text-sm text-suave">
              {c.descuento_pct} %
              {c.minimo_compra > 0 && <> · compras desde {pesos(c.minimo_compra)}</>}
              {c.tipo === 'automatico' && <> · {textoDisparador(c.disparador)}{c.monto_disparo != null && ` desde ${pesos(c.monto_disparo)}`} · sirve {c.dias_vigencia} días</>}
              {c.hasta && <> · hasta {fecha(c.hasta)}</>}
              {c.categorias.length > 0 && <> · solo {nombreCategorias(c.categorias)}</>}
            </p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${etiqueta.clase}`}>{sinEntrega && estado === 'vigente' ? 'Lista, sin entregar' : etiqueta.texto}</span>
        </div>
        {c.codigo && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-accion/50 bg-accion/10 p-3">
            <span className="cifra min-w-0 text-xl font-bold tracking-wider break-all text-tinta">{c.codigo}</span>
            <Button className="min-h-11" size="sm" variant="outline" onClick={() => copiar(c.codigo!)}><Copy /> Copiar</Button>
          </div>
        )}
        <p className="text-sm text-tinta">
          {c.usos === 0 ? 'Nadie lo ha usado' : `${c.usos} ${c.usos === 1 ? 'uso' : 'usos'}${c.usos_max != null ? ` de ${c.usos_max}` : ''} · ${pesos(c.descontado)} descontados`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" size="sm" variant="outline" onClick={() => setBorrador(borradorDe(c))}><Pencil /> Editar</Button>
          <Button className="min-h-11" size="sm" variant="outline" onClick={() => cambiarActivo(c)}>{c.activo ? <><Pause /> Pausar</> : <><Play /> Activar</>}</Button>
          <Button className="min-h-11" size="sm" variant="destructive" onClick={() => eliminar(c)}><Trash2 /> Eliminar</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <CabeceraOfertas titulo="Cupones" detalle="Crea códigos de 1 % a 10 % o programa su entrega. Cada cliente puede usar cada cupón una vez.">
        <Button onClick={() => setBorrador(borradorNuevo('codigo'))}><Plus /> Con código</Button>
        <Button variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setBorrador(borradorNuevo('automatico'))}><Plus /> Automático</Button>
      </CabeceraOfertas>
      {errorCarga && <Aviso tono="aviso" icono={Ticket} titulo={errorCarga} />}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-tinta">Con código ({conCodigo.length})</h2>
        {conCodigo.length === 0 && <p className="text-sm text-suave">Para un evento o una publicación impresa: tú eliges el código.</p>}
        {conCodigo.map(tarjeta)}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-tinta">Automáticos ({automaticos.length})</h2>
        {automaticos.length === 0 && <p className="text-sm text-suave">Por ejemplo, un cupón para la próxima compra cuando alguien compra desde cierto valor o compra por primera vez.</p>}
        {automaticos.map(tarjeta)}
      </section>

      {emitidos.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-tinta">Últimos cupones entregados</h2>
          <div className="divide-y divide-linea rounded-2xl border border-linea bg-superficie">
            {emitidos.map(e => {
              const vencido = new Date(e.vence) <= new Date()
              const estado = e.anulado ? 'Anulado' : e.usado ? 'Usado' : vencido ? 'Vencido' : 'Sin usar'
              return (
                <div key={e.id} className="flex flex-wrap items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="cifra font-semibold text-tinta">{formatoEmitido(e.codigo)}</p>
                    <p className="text-xs text-suave">{e.cupon} · {e.descuento_pct} % · celular {e.telefono} · vence {fecha(e.vence)}</p>
                  </div>
                  <span className="text-xs font-semibold text-suave">{estado}</span>
                  {estado === 'Sin usar' && (
                    <Button className="min-h-11" size="sm" variant="outline" onClick={() => anular(e)}><Ban /> Anular</Button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
