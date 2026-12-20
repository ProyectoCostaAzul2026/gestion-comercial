'use client'

// Simulador del asistente de WhatsApp: el mismo motor del webhook, con el catálogo real de la tienda, pero sin enviar
// nada ni crear pedidos. Sirve para probar las respuestas (con la configuración guardada) y enseñar al personal. Las
// conversaciones reales se atienden en la bandeja (/dashboard/whatsapp).

import { useMemo, useRef, useState } from 'react'
import { CircleAlert, List, MapPin, RotateCcw, Send, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/lib/avisos'
import { buscarCatalogo, negocioAsistente, similaresCatalogo } from '@/lib/asistente/catalogo'
import { CONFIG_POR_DEFECTO, estadoInicial, responder, type Accion, type ConfigAsistente, type ConsultaIA, type ContextoAsistente, type Entrada, type EstadoConversacion, type ResultadoIA, type Salida } from '@/lib/asistente/motor'

type Burbuja =
  | { de: 'cliente'; texto: string }
  | { de: 'asistente'; salida: Salida }
  | { de: 'sistema'; texto: string }

function describirAccion(a: Accion, horas: number): string {
  switch (a.tipo) {
    case 'consentimiento': return a.acepta ? 'Se guarda la autorización de datos con fecha y texto.' : 'El cliente no autorizó: no se le atiende por el chat.'
    case 'crear_pedido': return `Se crearía el pedido (${a.pedido.items.length} productos, ${a.pedido.entrega === 'domicilio' ? 'domicilio' : 'recoger'}) en Pedidos web. En el simulador no se crea.`
    case 'pasar_a_persona': return `La conversación pasa a la bandeja por ${horas} horas: el asistente deja de responder y la app avisa al equipo.`
    case 'baja': return 'El número queda de baja: no se le vuelve a escribir.'
  }
}

/** Texto con los enlaces que se pueden tocar (en WhatsApp salen con su vista previa) */
function ConEnlaces({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s]+)/g)
  return <>{partes.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="text-enlace underline underline-offset-2">{p}</a>
    : p)}</>
}

/** La IA se prueba en el servidor (la llave nunca llega al navegador) */
async function iaDelServidor(c: ConsultaIA): Promise<ResultadoIA | null> {
  const r = await fetch('/api/whatsapp/ia-simulador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) })
  const res = (await r.json().catch(() => ({}))) as { estado?: string; resultado?: ResultadoIA }
  return res.estado === 'ok' && res.resultado ? res.resultado : null
}

export function AsistenteSimulador({ web, falta, config = CONFIG_POR_DEFECTO, iaDisponible = false }: { web: string | null; falta: string[]; config?: ConfigAsistente; iaDisponible?: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const [estado, setEstado] = useState<EstadoConversacion>(estadoInicial())
  const [burbujas, setBurbujas] = useState<Burbuja[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [listaAbierta, setListaAbierta] = useState<number | null>(null)
  const [conIA, setConIA] = useState(iaDisponible)
  const negocio = useRef<ContextoAsistente['negocio'] | null>(null)
  const fondo = useRef<HTMLDivElement>(null)

  async function enviar(entrada: Entrada, mostrar: string) {
    if (ocupado) return
    setOcupado(true)
    setListaAbierta(null)
    setBurbujas((b) => [...b, { de: 'cliente', texto: mostrar }])
    try {
      negocio.current ??= await negocioAsistente(supabase, web)
      const ctx: ContextoAsistente = {
        negocio: negocio.current,
        config,
        ahora: new Date(),
        buscar: (t) => buscarCatalogo(supabase, t),
        similares: (p) => similaresCatalogo(supabase, p),
        ia: conIA ? iaDelServidor : undefined,
        estadoPedido: async (codigo) => {
          const { data } = await supabase.from('pedidos_web').select('estado, tipo, total').eq('codigo', codigo).maybeSingle()
          return data ? { estado: String(data.estado), tipo: String(data.tipo), total: Number(data.total) } : null
        },
      }
      const r = await responder(entrada, estado, ctx)
      setEstado(r.estado)
      setBurbujas((b) => [
        ...b,
        ...r.salidas.map((salida): Burbuja => ({ de: 'asistente', salida })),
        ...r.acciones.map((a): Burbuja => ({ de: 'sistema', texto: describirAccion(a, config.horasConPersona) })),
        ...(r.salidas.length === 0 ? [{ de: 'sistema' as const, texto: 'El asistente no responde (atiende una persona o el número está de baja).' }] : []),
      ])
    } catch (e) {
      toast.error('El asistente falló', { description: e instanceof Error ? e.message : '' })
    } finally {
      setOcupado(false)
      requestAnimationFrame(() => fondo.current?.scrollIntoView({ block: 'nearest' }))
    }
  }

  function reiniciar(ia = conIA) {
    setConIA(ia)
    setEstado(estadoInicial())
    setBurbujas([])
    setListaAbierta(null)
  }



  return (
    <div id="simulador" className="scroll-mt-20 space-y-4 wrap-anywhere">
      {falta.length > 0 && (
        <div className="flex gap-2 rounded-xl bg-superficie-2 p-3 text-sm text-aviso">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <details><summary className="cursor-pointer font-semibold">WhatsApp sin conectar · Ver requisitos</summary>
            <ul className="list-disc pl-4 pt-2 text-suave">{falta.map(f => <li key={f}>{f}</li>)}</ul>
          </details>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-linea bg-superficie">
        <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-2">
          <p className="font-semibold text-tinta">Simulador</p>
          <div className="flex flex-wrap items-center gap-2">
            {iaDisponible && (
              <label className="flex min-h-11 items-center gap-2 text-sm text-tinta" title="Cambiarlo reinicia la conversación">
                <input type="checkbox" checked={conIA} disabled={ocupado} onChange={(e) => reiniciar(e.target.checked)} />
                <Sparkles className="size-4 text-enlace" aria-hidden /> Con IA (gasta del presupuesto)
              </label>
            )}
            <Button variant="outline" className="h-11" disabled={ocupado} onClick={() => reiniciar()}><RotateCcw className="size-4" aria-hidden /> Reiniciar</Button>
          </div>
        </div>
        <div className="max-h-[60vh] min-h-72 space-y-2 overflow-y-auto bg-fondo p-3" aria-live="polite">
          {burbujas.length === 0 && (
            <div className="mx-auto max-w-sm space-y-3 py-6 text-center">
              <h3 className="font-bold text-tinta">Prueba una conversación</h3>
              <p className="text-sm text-suave">Usa la configuración guardada y el catálogo real. No envía mensajes ni crea pedidos.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {['Hola', 'Horario', 'Codo PVC 1/2', 'Asesor'].map(ejemplo =>
                  <Button key={ejemplo} variant="outline" disabled={ocupado} onClick={() => enviar({ tipo: 'texto', texto: ejemplo }, ejemplo)}>{ejemplo}</Button>)}
              </div>
            </div>
          )}
          {burbujas.map((b, i) => {
            if (b.de === 'cliente') return <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-accion/20 px-3 py-2 text-sm text-tinta whitespace-pre-wrap">{b.texto}</div>
            if (b.de === 'sistema') return <p key={i} className="mx-auto max-w-[90%] rounded-lg bg-superficie-2 px-2 py-1 text-center text-xs text-suave">{b.texto}</p>
            const s = b.salida
            return (
              <div key={i} className="max-w-[85%] space-y-1">
                <div className="rounded-2xl rounded-bl-sm bg-superficie px-3 py-2 text-sm text-tinta whitespace-pre-wrap shadow-sm"><ConEnlaces texto={s.texto} /></div>
                {s.tipo === 'botones' && (
                  <div className="flex flex-wrap gap-1">
                    {s.botones.map((x) => (
                      <Button key={x.id} variant="outline" size="sm" disabled={ocupado} onClick={() => enviar({ tipo: 'boton', id: x.id }, x.titulo)}>{x.titulo}</Button>
                    ))}
                  </div>
                )}
                {s.tipo === 'lista' && (
                  <div>
                    <Button variant="outline" size="sm" onClick={() => setListaAbierta(listaAbierta === i ? null : i)}><List className="size-4" aria-hidden /> {s.boton}</Button>
                    {listaAbierta === i && (
                      <ul className="mt-1 divide-y divide-linea overflow-hidden rounded-xl border border-linea bg-superficie">
                        {s.filas.map((f) => (
                          <li key={f.id}>
                            <button type="button" className="w-full px-3 py-2 text-left hover:bg-superficie-2" disabled={ocupado} onClick={() => enviar({ tipo: 'boton', id: f.id }, f.titulo)}>
                              <span className="block text-sm text-tinta">{f.titulo}</span>
                              {f.descripcion && <span className="block text-xs text-suave">{f.descripcion}</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <div ref={fondo} />
        </div>
        <form className="flex gap-2 border-t border-linea p-2" onSubmit={(e) => {
          e.preventDefault()
          const t = texto.trim()
          if (!t) return
          setTexto('')
          enviar({ tipo: 'texto', texto: t }, t)
        }}>
          <Button type="button" variant="outline" aria-label="Compartir una ubicación de prueba" disabled={ocupado}
            onClick={() => enviar({ tipo: 'ubicacion', lat: 4.6097, lng: -74.0817 }, 'Ubicación compartida')}>
            <MapPin className="size-4" aria-hidden />
          </Button>
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe un mensaje" aria-label="Mensaje" />
          <Button type="submit" disabled={ocupado || !texto.trim()} aria-label="Enviar"><Send className="size-4" aria-hidden /></Button>
        </form>
      </section>

    </div>
  )
}
