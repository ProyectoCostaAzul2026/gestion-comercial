// Bandeja de WhatsApp: estado de cada conversación, ventana de 24 horas, motivos para no responder, lectura de los
// mensajes guardados y orden de la lista. Replica las reglas de preparar_respuesta_asesor en la base.

import {
  estadoBandeja, lineasMensaje, motivoSinRespuesta, ordenarBandeja, textoVentana, ventanaRespuesta, type ConversacionBandeja,
} from '../src/lib/asistente/bandeja.ts'

const YO = 'yo'
const ahora = new Date('2026-12-18T15:00:00Z')
const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000).toISOString()
const conv = (extra: Partial<ConversacionBandeja> = {}): ConversacionBandeja => ({
  telefono: '573001112233', nombre: 'Ana', consentimiento: true, baja: false, humano_hasta: null, atendida_por: null,
  pide_asesor_en: null, ultimo_mensaje_en: hace(1), ultimo_entrante_en: hace(1), atendida: null, ...extra,
})

describe('Bandeja de WhatsApp: estado', () => {
  it('distingue baja, quien pide asesor, la tuya, la de otro, sin autorización y el asistente', () => {
    expect(estadoBandeja(conv({ baja: true, pide_asesor_en: hace(1) }), YO, ahora)).toBe('baja')
    expect(estadoBandeja(conv({ pide_asesor_en: hace(1) }), YO, ahora)).toBe('pide_asesor')
    expect(estadoBandeja(conv({ atendida_por: YO, humano_hasta: hace(-3) }), YO, ahora)).toBe('mia')
    expect(estadoBandeja(conv({ atendida_por: 'otro', humano_hasta: hace(-3) }), YO, ahora)).toBe('otra_persona')
    expect(estadoBandeja(conv({ consentimiento: null }), YO, ahora)).toBe('sin_autorizacion')
    expect(estadoBandeja(conv(), YO, ahora)).toBe('asistente')
  })

  it('si se acabó el tiempo con persona ya no está a nombre de nadie', () => {
    expect(estadoBandeja(conv({ atendida_por: YO, humano_hasta: hace(1) }), YO, ahora)).toBe('asistente')
  })
})

describe('Bandeja de WhatsApp: responder', () => {
  it('ventana de 24 horas desde el último mensaje del cliente', () => {
    const v = ventanaRespuesta(hace(20.5), ahora)
    expect(v.abierta).toBeTrue()
    expect(v.minutos).toBe(210)
    expect(textoVentana(v)).toBe('Quedan 3 h 30 min para responder.')
    expect(ventanaRespuesta(hace(24), ahora).abierta).toBeFalse()
    expect(ventanaRespuesta(null, ahora).abierta).toBeFalse()
  })

  it('dice por qué no se puede responder', () => {
    const mia = { atendida_por: YO, humano_hasta: hace(-3) }
    expect(motivoSinRespuesta(conv(mia), YO, ahora)).toBeNull()
    expect(motivoSinRespuesta(conv(), YO, ahora)).toBe('Toma la conversación para responder.')
    expect(motivoSinRespuesta(conv({ atendida_por: 'otro', humano_hasta: hace(-3), atendida: { nombre_completo: 'Beto' } }), YO, ahora)).toBe('La atiende Beto.')
    expect(motivoSinRespuesta(conv({ ...mia, consentimiento: false }), YO, ahora)).toContain('no ha autorizado')
    expect(motivoSinRespuesta(conv({ ...mia, baja: true }), YO, ahora)).toContain('baja')
    expect(motivoSinRespuesta(conv({ ...mia, ultimo_entrante_en: hace(30) }), YO, ahora)).toContain('24 horas')
  })
})

describe('Bandeja de WhatsApp: mensajes y orden', () => {
  it('lee lo que entra y lo que sale', () => {
    expect(lineasMensaje('entra', { tipo: 'texto', texto: 'hola' })).toEqual([{ texto: 'hola' }])
    expect(lineasMensaje('entra', { tipo: 'boton', id: 'acepto' })[0].texto).toBe('Tocó la opción «acepto»')
    expect(lineasMensaje('entra', { tipo: 'ubicacion', lat: 4.6, lng: -74.08 })[0].mapa).toBe('https://www.google.com/maps?q=4.6,-74.08')
    expect(lineasMensaje('entra', { tipo: 'otro' })[0].texto).toContain('no lee')
    expect(lineasMensaje('sale', [{ tipo: 'texto', texto: 'Hola' }, { tipo: 'botones', texto: '¿Aceptas?', botones: [{ id: 'a', titulo: 'Acepto' }] }]))
      .toEqual([{ texto: 'Hola', opciones: undefined }, { texto: '¿Aceptas?', opciones: ['Acepto'] }])
    expect(lineasMensaje('sale', null)).toEqual([])
  })

  it('primero quien pide asesor (el que más espera), luego las tuyas y el resto por fecha', () => {
    const lista = [
      conv({ telefono: 'a', ultimo_mensaje_en: hace(0.1) }),
      conv({ telefono: 'b', pide_asesor_en: hace(0.2) }),
      conv({ telefono: 'c', atendida_por: YO, humano_hasta: hace(-2) }),
      conv({ telefono: 'd', pide_asesor_en: hace(0.5) }),
      conv({ telefono: 'e', baja: true, ultimo_mensaje_en: hace(0) }),
    ]
    expect(ordenarBandeja(lista, YO, ahora).map((c) => c.telefono)).toEqual(['d', 'b', 'c', 'a', 'e'])
  })
})
