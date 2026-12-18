// Reglas de la bandeja de WhatsApp en el sistema: en qué estado está cada conversación, cuánto queda de la ventana de 24
// horas para responder (regla de WhatsApp: después solo con plantillas aprobadas, que cobran) y cómo se lee cada
// mensaje guardado. La base aplica las mismas reglas al responder (preparar_respuesta_asesor): si cambias una, cambia
// la otra.

export const HORAS_VENTANA = 24

export interface ConversacionBandeja {
  telefono: string
  nombre: string | null
  consentimiento: boolean | null
  baja: boolean
  humano_hasta: string | null
  atendida_por: string | null
  pide_asesor_en: string | null
  ultimo_mensaje_en: string | null
  ultimo_entrante_en: string | null
  atendida?: { nombre_completo: string | null } | null
}

export type EstadoBandeja = 'baja' | 'pide_asesor' | 'mia' | 'otra_persona' | 'sin_autorizacion' | 'asistente'

const vigente = (iso: string | null, ahora: Date) => !!iso && new Date(iso).getTime() > ahora.getTime()

export function estadoBandeja(c: ConversacionBandeja, yo: string, ahora: Date): EstadoBandeja {
  if (c.baja) return 'baja'
  const atendida = !!c.atendida_por && vigente(c.humano_hasta, ahora)
  if (atendida) return c.atendida_por === yo ? 'mia' : 'otra_persona'
  if (c.pide_asesor_en) return 'pide_asesor'
  if (!c.consentimiento) return 'sin_autorizacion'
  return 'asistente'
}

export const TEXTO_ESTADO: Record<EstadoBandeja, string> = {
  baja: 'Pidió la baja',
  pide_asesor: 'Pide un asesor',
  mia: 'La atiendes tú',
  otra_persona: 'La atiende otra persona',
  sin_autorizacion: 'Sin autorización de datos',
  asistente: 'La atiende el asistente',
}

/** Ventana para responder: 24 horas desde el último mensaje del cliente */
export function ventanaRespuesta(ultimoEntrante: string | null, ahora: Date): { abierta: boolean; cierra: Date | null; minutos: number } {
  if (!ultimoEntrante) return { abierta: false, cierra: null, minutos: 0 }
  const cierra = new Date(new Date(ultimoEntrante).getTime() + HORAS_VENTANA * 3_600_000)
  const minutos = Math.max(0, Math.floor((cierra.getTime() - ahora.getTime()) / 60_000))
  return { abierta: minutos > 0, cierra, minutos }
}

/** "Quedan 3 h 20 min para responder" */
export function textoVentana(v: { abierta: boolean; minutos: number }): string {
  if (!v.abierta) return 'Pasaron 24 horas desde su último mensaje: WhatsApp solo deja escribirle cuando vuelva a escribir.'
  const h = Math.floor(v.minutos / 60)
  const m = v.minutos % 60
  return `Quedan ${h ? `${h} h ` : ''}${m} min para responder.`
}

/** Por qué no se puede responder ahora (null si se puede) */
export function motivoSinRespuesta(c: ConversacionBandeja, yo: string, ahora: Date): string | null {
  const e = estadoBandeja(c, yo, ahora)
  if (e === 'baja') return 'El cliente pidió la baja: no se le puede escribir.'
  if (!c.consentimiento) return 'El cliente no ha autorizado sus datos: no se le puede escribir.'
  if (e !== 'mia') return e === 'otra_persona' ? `La atiende ${c.atendida?.nombre_completo ?? 'otra persona'}.` : 'Toma la conversación para responder.'
  const v = ventanaRespuesta(c.ultimo_entrante_en ?? c.ultimo_mensaje_en, ahora)
  if (!v.abierta) return textoVentana(v)
  return null
}

export interface LineaMensaje { texto: string; opciones?: string[]; mapa?: string }

/** Lo que muestra cada mensaje guardado: lo que entra es un objeto; lo que sale, una lista de salidas */
export function lineasMensaje(direccion: string, contenido: unknown): LineaMensaje[] {
  if (direccion === 'entra') {
    const c = (contenido && typeof contenido === 'object' ? contenido : {}) as Record<string, unknown>
    if (c.tipo === 'texto' && typeof c.texto === 'string') return [{ texto: c.texto }]
    if (c.tipo === 'boton' && typeof c.id === 'string') return [{ texto: `Tocó la opción «${c.id}»` }]
    if (c.tipo === 'ubicacion' && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng))) {
      return [{ texto: 'Compartió su ubicación', mapa: `https://www.google.com/maps?q=${Number(c.lat)},${Number(c.lng)}` }]
    }
    return [{ texto: 'Mandó algo que el sistema no lee (foto, audio o archivo). Míralo en el celular del negocio.' }]
  }
  const lista = Array.isArray(contenido) ? contenido : [contenido]
  return lista.flatMap((s): LineaMensaje[] => {
    const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    if (typeof o.texto !== 'string') return []
    const opciones = Array.isArray(o.botones)
      ? o.botones.map((b) => String((b as { titulo?: unknown })?.titulo ?? ''))
      : Array.isArray(o.filas) ? o.filas.map((f) => String((f as { titulo?: unknown })?.titulo ?? '')) : undefined
    return [{ texto: o.texto, opciones: opciones?.filter(Boolean) }]
  })
}

/** Orden de la bandeja: primero quien pide asesor (el más antiguo arriba), luego las tuyas y el resto por fecha */
export function ordenarBandeja(lista: ConversacionBandeja[], yo: string, ahora: Date): ConversacionBandeja[] {
  const peso = (c: ConversacionBandeja) => ({ pide_asesor: 0, mia: 1, otra_persona: 2, asistente: 3, sin_autorizacion: 4, baja: 5 })[estadoBandeja(c, yo, ahora)]
  return [...lista].sort((a, b) => {
    const d = peso(a) - peso(b)
    if (d) return d
    if (estadoBandeja(a, yo, ahora) === 'pide_asesor') return (a.pide_asesor_en ?? '').localeCompare(b.pide_asesor_en ?? '')
    return (b.ultimo_mensaje_en ?? '').localeCompare(a.ultimo_mensaje_en ?? '')
  })
}
