'use client'

// Bandeja de WhatsApp: las conversaciones del número del negocio. Cualquier persona del equipo toma una (el asistente
// deja de responder y queda a su nombre), responde desde aquí dentro de las 24 horas y la devuelve al asistente. El
// número del cliente no va en la dirección de la página (no queda en registros); la conversación abierta vive en la
// pantalla.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Bot, CircleAlert, Hand, Loader2, MapPin, Send, Trash2, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import {
  estadoBandeja, lineasMensaje, motivoSinRespuesta, ordenarBandeja, TEXTO_ESTADO, textoVentana, ventanaRespuesta,
  type ConversacionBandeja, type EstadoBandeja,
} from '@/lib/asistente/bandeja'

const COLUMNAS = 'telefono, nombre, consentimiento, baja, humano_hasta, atendida_por, pide_asesor_en, ultimo_mensaje_en, ultimo_entrante_en, atendida:profiles!asistente_conversaciones_atendida_por_fkey(nombre_completo)'

interface Mensaje {
  id: number
  direccion: string
  contenido: unknown
  creado_en: string
  enviado_por: string | null
  envio: string | null
  autor: { nombre_completo: string | null } | null
}

type Filtro = 'atender' | 'mias' | 'todas'

const TONO: Record<EstadoBandeja, string> = {
  pide_asesor: 'text-aviso', mia: 'text-entra', otra_persona: 'text-suave', asistente: 'text-tenue', sin_autorizacion: 'text-tenue', baja: 'text-sale',
}

const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')

export function BandejaWhatsApp({ yo, esAdmin, conectado, falta, inicial }: {
  yo: string
  esAdmin: boolean
  /** Las credenciales de Meta están puestas: se puede responder de verdad */
  conectado: boolean
  falta: string[]
  inicial: ConversacionBandeja[]
}) {
  const supabase = useMemo(() => createClient(), [])
  const [lista, setLista] = useState<ConversacionBandeja[]>(inicial)
  const [filtro, setFiltro] = useState<Filtro>('atender')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [cargados, setCargados] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [ahora, setAhora] = useState(() => new Date())
  const fondo = useRef<HTMLDivElement>(null)

  const cargarLista = useCallback(async () => {
    if (document.visibilityState === 'hidden') return
    const { data, error } = await supabase.from('asistente_conversaciones').select(COLUMNAS)
      .order('ultimo_mensaje_en', { ascending: false, nullsFirst: false }).limit(100)
    if (!error) setLista((data ?? []) as unknown as ConversacionBandeja[])
    setAhora(new Date())
  }, [supabase])

  const cargarMensajes = useCallback(async (telefono: string) => {
    const { data, error } = await supabase.from('asistente_mensajes')
      .select('id, direccion, contenido, creado_en, enviado_por, envio, autor:profiles!asistente_mensajes_enviado_por_fkey(nombre_completo)')
      .eq('telefono', telefono).order('creado_en', { ascending: false }).limit(100)
    if (error) return
    // Del más viejo al más nuevo (se piden los 100 últimos)
    const nuevos = ((data ?? []) as unknown as Mensaje[]).sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id - b.id)
    setCargados(true)
    setMensajes((antes) => {
      if (antes.length !== nuevos.length || antes.at(-1)?.id !== nuevos.at(-1)?.id) {
        requestAnimationFrame(() => fondo.current?.scrollIntoView({ block: 'end' }))
      }
      return nuevos
    })
  }, [supabase])

  // La lista cada 10 segundos; la conversación abierta cada 4
  useEffect(() => {
    const t = setInterval(cargarLista, 10000)
    return () => clearInterval(t)
  }, [cargarLista])
  useEffect(() => {
    if (!abierta) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') cargarMensajes(abierta) }, 4000)
    return () => clearInterval(t)
  }, [abierta, cargarMensajes])

  function abrir(telefono: string) {
    setAbierta(telefono)
    setMensajes([])
    setCargados(false)
    setTexto('')
    cargarMensajes(telefono)
  }

  const ordenada = useMemo(() => ordenarBandeja(lista, yo, ahora), [lista, yo, ahora])
  const visibles = ordenada.filter((c) => {
    const e = estadoBandeja(c, yo, ahora)
    if (filtro === 'atender') return e === 'pide_asesor' || e === 'mia'
    if (filtro === 'mias') return e === 'mia'
    return true
  })
  const cuantasPiden = ordenada.filter((c) => estadoBandeja(c, yo, ahora) === 'pide_asesor').length
  const actual = lista.find((c) => c.telefono === abierta) ?? null

  async function tomar(c: ConversacionBandeja) {
    if (c.atendida_por && c.atendida_por !== yo && estadoBandeja(c, yo, ahora) === 'otra_persona') {
      const ok = await confirmar({ titulo: 'Tomar una conversación ajena', mensaje: `La atiende ${c.atendida?.nombre_completo ?? 'otra persona'}. Como administrador puedes tomarla; avísale.`, textoConfirmar: 'Tomarla' })
      if (!ok) return
    }
    setOcupado(true)
    const { error } = await supabase.rpc('tomar_conversacion', { p_telefono: c.telefono })
    setOcupado(false)
    if (error) return toast.error('No se pudo tomar', { description: error.message })
    toast.success('La conversación es tuya', { description: 'El asistente deja de responder mientras la atiendes.' })
    await cargarLista()
  }

  async function devolver(c: ConversacionBandeja) {
    const ok = await confirmar({ titulo: 'Devolver al asistente', mensaje: 'El asistente vuelve a responder desde el menú. Si el cliente escribe "asesor", vuelve a la bandeja.', textoConfirmar: 'Devolver' })
    if (!ok) return
    setOcupado(true)
    const { error } = await supabase.rpc('devolver_conversacion', { p_telefono: c.telefono })
    setOcupado(false)
    if (error) return toast.error('No se pudo devolver', { description: error.message })
    await cargarLista()
  }

  async function enviar(c: ConversacionBandeja) {
    const t = texto.trim()
    if (!t || ocupado) return
    setOcupado(true)
    try {
      const r = await fetch('/api/whatsapp/responder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono: c.telefono, texto: t }) })
      const d = (await r.json().catch(() => ({}))) as { mensaje?: string }
      if (!r.ok) return toast.error('No se envió', { description: d.mensaje })
      setTexto('')
      await cargarMensajes(c.telefono)
    } finally {
      setOcupado(false)
    }
  }

  async function borrar(c: ConversacionBandeja) {
    const ok = await confirmar({
      titulo: 'Borrar los datos de este número',
      mensaje: `Se borran los mensajes, el nombre y la autorización de ${c.telefono} (derecho de supresión, Ley 1581). Si pidió la baja, queda solo esa marca para no volver a escribirle.`,
      tono: 'peligro', textoConfirmar: 'Borrar',
    })
    if (!ok) return
    const { error } = await supabase.rpc('borrar_conversacion_asistente', { p_telefono: c.telefono })
    if (error) return toast.error('No se borró', { description: error.message })
    toast.success('Datos borrados')
    setAbierta(null)
    await cargarLista()
  }

  const motivo = actual ? motivoSinRespuesta(actual, yo, ahora) : null
  const estadoActual = actual ? estadoBandeja(actual, yo, ahora) : null

  return (
    <div className="space-y-3">
      {!conectado && (
        <div className="flex gap-2 rounded-2xl bg-superficie-2 p-3 text-sm text-suave">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
          <div className="min-w-0">
            <p>WhatsApp no está conectado todavía: no llegan conversaciones y no se puede responder.</p>
            {esAdmin && (
              <details className="mt-1">
                <summary className="cursor-pointer text-enlace">Qué falta en Vercel</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs break-words">{falta.map((f) => <li key={f}>{f}</li>)}</ul>
              </details>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {/* Lista */}
        <section className={`space-y-2 ${abierta ? 'hidden lg:block' : ''}`} aria-label="Conversaciones">
          <div className="rejilla-3 gap-2 sm:grid-cols-3" role="tablist" aria-label="Filtro">
            {([['atender', `Por atender${cuantasPiden ? ` (${cuantasPiden})` : ''}`], ['mias', 'Mías'], ['todas', 'Todas']] as [Filtro, string][]).map(([f, etiqueta]) => (
              <Button key={f} role="tab" aria-selected={filtro === f} variant={filtro === f ? 'default' : 'outline'} size="sm" onClick={() => setFiltro(f)}>{etiqueta}</Button>
            ))}
          </div>
          {visibles.length === 0 ? (
            <p className="rounded-2xl bg-superficie p-4 text-sm text-suave">
              {filtro === 'todas' ? 'Todavía no hay conversaciones.' : 'Nadie está esperando una persona. Cuando un cliente escriba "asesor", aparece aquí y la app avisa.'}
            </p>
          ) : (
            <ul className="divide-y divide-linea overflow-hidden rounded-2xl bg-superficie">
              {visibles.map((c) => {
                const e = estadoBandeja(c, yo, ahora)
                return (
                  <li key={c.telefono}>
                    <button type="button" onClick={() => abrir(c.telefono)} aria-current={abierta === c.telefono}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-superficie-2 ${abierta === c.telefono ? 'bg-superficie-2' : ''}`}>
                      <UserRound className="mt-0.5 size-5 shrink-0 text-suave" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-tinta">{c.nombre ?? 'Sin nombre'}</span>
                        <span className={`block text-xs ${TONO[e]}`}>{e === 'otra_persona' ? `La atiende ${c.atendida?.nombre_completo ?? 'otra persona'}` : TEXTO_ESTADO[e]}</span>
                      </span>
                      <span className="shrink-0 text-xs text-tenue">{hora(c.ultimo_mensaje_en)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Conversación */}
        <section className={`${abierta ? '' : 'hidden lg:block'} min-w-0`} aria-label="Conversación">
          {!actual ? (
            <p className="rounded-2xl bg-superficie p-6 text-center text-sm text-suave">Elige una conversación.</p>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl bg-superficie p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" className="lg:hidden" aria-label="Volver a la lista" onClick={() => setAbierta(null)}><ArrowLeft className="size-4" aria-hidden /></Button>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate font-bold text-tinta">{actual.nombre ?? 'Sin nombre'}</p>
                  <p className="text-xs text-suave">
                    <a className="text-enlace" href={`tel:+${actual.telefono}`}>+{actual.telefono}</a> · {estadoActual && (estadoActual === 'otra_persona' ? `La atiende ${actual.atendida?.nombre_completo ?? 'otra persona'}` : TEXTO_ESTADO[estadoActual])}
                  </p>
                </div>
                {estadoActual === 'mia' ? (
                  <Button variant="outline" size="sm" disabled={ocupado} onClick={() => devolver(actual)}><Bot className="size-4" aria-hidden />Devolver al asistente</Button>
                ) : estadoActual !== 'baja' && (estadoActual !== 'otra_persona' || esAdmin) ? (
                  <Button size="sm" disabled={ocupado} onClick={() => tomar(actual)}><Hand className="size-4" aria-hidden />Tomar conversación</Button>
                ) : null}
                {esAdmin && (
                  <Button variant="ghost" size="sm" aria-label="Borrar los datos de este número" onClick={() => borrar(actual)}><Trash2 className="size-4" aria-hidden /></Button>
                )}
              </div>

              <ol className="max-h-[55vh] space-y-2 overflow-y-auto rounded-xl bg-fondo p-3" aria-live="polite">
                {mensajes.length === 0 && <li className="text-center text-sm text-tenue">{cargados ? 'Sin mensajes guardados (se borran a los 180 días).' : 'Cargando mensajes…'}</li>}
                {mensajes.map((m) => {
                  const entra = m.direccion === 'entra'
                  const lineas = lineasMensaje(m.direccion, m.contenido)
                  if (!lineas.length) return null
                  return (
                    <li key={m.id} className={`flex ${entra ? 'justify-start' : 'justify-end'}`}>
                      <div className={`max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm ${entra ? 'bg-superficie text-tinta' : m.enviado_por ? 'bg-accion text-sobre-accion' : 'bg-superficie-2 text-tinta'}`}>
                        {lineas.map((l, i) => (
                          <div key={i}>
                            <p className="whitespace-pre-wrap break-words">{l.texto}</p>
                            {l.opciones && l.opciones.length > 0 && <p className="text-xs opacity-80">Opciones: {l.opciones.join(' · ')}</p>}
                            {l.mapa && <a className="inline-flex items-center gap-1 text-xs underline" href={l.mapa} target="_blank" rel="noopener noreferrer"><MapPin className="size-3" aria-hidden />Ver en el mapa</a>}
                          </div>
                        ))}
                        <p className="text-[11px] opacity-70">
                          {entra ? 'Cliente' : m.enviado_por ? (m.autor?.nombre_completo ?? 'Equipo') : 'Asistente'} · {hora(m.creado_en)}
                          {m.envio === 'pendiente' ? ' · enviando' : m.envio === 'fallido' ? ' · no se envió' : ''}
                        </p>
                      </div>
                    </li>
                  )
                })}
                <div ref={fondo} />
              </ol>

              {motivo ? (
                <p className="rounded-xl bg-superficie-2 p-3 text-sm text-suave">{motivo}</p>
              ) : (
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); enviar(actual) }}>
                  <p className="text-xs text-tenue">{textoVentana(ventanaRespuesta(actual.ultimo_entrante_en ?? actual.ultimo_mensaje_en, ahora))} No pidas claves, códigos ni datos de tarjetas: el pago va por el enlace de la tienda.</p>
                  <div className="flex gap-2">
                    <Textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, 2000))} placeholder="Escribe la respuesta" aria-label="Respuesta" rows={2}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(actual) } }} />
                    <Button type="submit" disabled={ocupado || !texto.trim() || !conectado} aria-label="Enviar">
                      {ocupado ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
