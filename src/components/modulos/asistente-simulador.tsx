'use client'

// Simulador del asistente de WhatsApp: el mismo motor del webhook, con el catálogo real de la tienda, pero sin enviar
// nada ni crear pedidos. Sirve para probar las respuestas y enseñar al personal. Debajo, las conversaciones reales
// (cuando el número esté conectado) con la opción de borrar los datos de un número que lo pida.

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CircleAlert, List, MapPin, RotateCcw, Send, Trash2, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { buscarCatalogo, negocioAsistente } from '@/lib/asistente/catalogo'
import { estadoInicial, responder, type Accion, type ContextoAsistente, type Entrada, type EstadoConversacion, type Salida } from '@/lib/asistente/motor'

export interface ConversacionReal {
  telefono: string
  nombre: string | null
  consentimiento: boolean | null
  baja: boolean
  humano_hasta: string | null
  ultimo_mensaje_en: string | null
  mensajes_dia: number
}

type Burbuja =
  | { de: 'cliente'; texto: string }
  | { de: 'asistente'; salida: Salida }
  | { de: 'sistema'; texto: string }

function describirAccion(a: Accion): string {
  switch (a.tipo) {
    case 'consentimiento': return a.acepta ? 'Se guarda la autorización de datos con fecha y texto.' : 'El cliente no autorizó: no se le atiende por el chat.'
    case 'crear_pedido': return `Se crearía el pedido (${a.pedido.items.length} productos, ${a.pedido.entrega === 'domicilio' ? 'domicilio' : 'recoger'}) en Pedidos web. En el simulador no se crea.`
    case 'pasar_a_persona': return 'La conversación pasa a una persona por 12 horas: el asistente deja de responder.'
    case 'baja': return 'El número queda de baja: no se le vuelve a escribir.'
  }
}

export function AsistenteSimulador({ web, falta, conversaciones }: { web: string | null; falta: string[]; conversaciones: ConversacionReal[] | null }) {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [estado, setEstado] = useState<EstadoConversacion>(estadoInicial())
  const [burbujas, setBurbujas] = useState<Burbuja[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [listaAbierta, setListaAbierta] = useState<number | null>(null)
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
        ahora: new Date(),
        buscar: (t) => buscarCatalogo(supabase, t),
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
        ...r.acciones.map((a): Burbuja => ({ de: 'sistema', texto: describirAccion(a) })),
        ...(r.salidas.length === 0 ? [{ de: 'sistema' as const, texto: 'El asistente no responde (atiende una persona o el número está de baja).' }] : []),
      ])
    } catch (e) {
      toast.error('El asistente falló', { description: e instanceof Error ? e.message : '' })
    } finally {
      setOcupado(false)
      requestAnimationFrame(() => fondo.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }))
    }
  }

  function reiniciar() {
    setEstado(estadoInicial())
    setBurbujas([])
    setListaAbierta(null)
  }

  async function borrar(c: ConversacionReal) {
    const ok = await confirmar({
      titulo: 'Borrar los datos de este número',
      mensaje: `Se borran los mensajes, el nombre y la autorización de ${c.telefono}. Si pidió la baja, se guarda solo esa marca para no volver a escribirle.`,
      tono: 'peligro', textoConfirmar: 'Borrar',
    })
    if (!ok) return
    const { error } = await supabase.rpc('borrar_conversacion_asistente', { p_telefono: c.telefono })
    if (error) return toast.error('No se borró', { description: error.message })
    toast.success('Datos borrados')
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {falta.length > 0 && (
        <div className="flex gap-2 rounded-xl bg-superficie-2 p-3 text-sm text-aviso">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>Conexión con WhatsApp no disponible todavía. Falta en Vercel: {falta.join('; ')}. Mientras tanto, el simulador funciona con el catálogo real.</p>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-linea bg-superficie">
        <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-2">
          <p className="font-semibold text-tinta">Simulador</p>
          <Button variant="outline" size="sm" onClick={reiniciar}><RotateCcw className="size-4" aria-hidden /> Reiniciar</Button>
        </div>
        <div className="max-h-[60vh] min-h-72 space-y-2 overflow-y-auto bg-fondo p-3" aria-live="polite">
          {burbujas.length === 0 && <p className="py-8 text-center text-sm text-suave">Escribe como si fueras un cliente: «hola», «codo pvc 1/2», «horario»...</p>}
          {burbujas.map((b, i) => {
            if (b.de === 'cliente') return <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-accion/20 px-3 py-2 text-sm text-tinta whitespace-pre-wrap">{b.texto}</div>
            if (b.de === 'sistema') return <p key={i} className="mx-auto max-w-[90%] rounded-lg bg-superficie-2 px-2 py-1 text-center text-xs text-suave">{b.texto}</p>
            const s = b.salida
            return (
              <div key={i} className="max-w-[85%] space-y-1">
                <div className="rounded-2xl rounded-bl-sm bg-superficie px-3 py-2 text-sm text-tinta whitespace-pre-wrap shadow-sm">{s.texto}</div>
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

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-tinta">Conversaciones reales</h2>
        {conversaciones === null ? (
          <p className="text-sm text-suave">Falta activar el asistente en la base de datos (migración asistente_whatsapp).</p>
        ) : conversaciones.length === 0 ? (
          <p className="text-sm text-suave">Todavía no hay conversaciones: el número no está conectado.</p>
        ) : (
          <ul className="divide-y divide-linea rounded-2xl bg-superficie">
            {conversaciones.map((c) => (
              <li key={c.telefono} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-tinta"><UserRound className="mr-1 inline size-4" aria-hidden />{c.nombre ?? 'Sin nombre'} · {c.telefono}</p>
                  <p className="text-xs text-suave">
                    {c.baja ? 'De baja' : c.consentimiento ? 'Autorizó sus datos' : 'Sin autorización'}
                    {c.humano_hasta && new Date(c.humano_hasta) > new Date() ? ' · Lo atiende una persona' : ''}
                    {c.ultimo_mensaje_en ? ` · Último mensaje ${new Date(c.ultimo_mensaje_en).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}` : ''}
                  </p>
                </div>
                <Button variant="outline" size="sm" aria-label={`Borrar los datos de ${c.telefono}`} onClick={() => borrar(c)}><Trash2 className="size-4" aria-hidden /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
