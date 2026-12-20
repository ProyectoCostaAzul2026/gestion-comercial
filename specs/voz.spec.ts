// Avisos de pago por voz: el monto en letras y el texto que se dice en voz alta.

import { activarVoz, desactivarVoz, numeroEnLetras, textoPagoRecibido, vozActivada } from '../src/lib/voz.ts'

describe('Voz: números en letras', () => {
  it('dice las cifras de una venta común', () => {
    expect(numeroEnLetras(0)).toBe('cero')
    expect(numeroEnLetras(100)).toBe('cien')
    expect(numeroEnLetras(101)).toBe('ciento un')
    expect(numeroEnLetras(1000)).toBe('mil')
    expect(numeroEnLetras(21000)).toBe('veintiún mil')
    expect(numeroEnLetras(31000)).toBe('treinta y un mil')
    expect(numeroEnLetras(49500)).toBe('cuarenta y nueve mil quinientos')
    expect(numeroEnLetras(116900)).toBe('ciento dieciséis mil novecientos')
  })

  it('dice millones', () => {
    expect(numeroEnLetras(1_000_000)).toBe('un millón')
    expect(numeroEnLetras(2_500_000)).toBe('dos millones quinientos mil')
    expect(numeroEnLetras(20_000_000)).toBe('veinte millones')
  })

  it('redondea los centavos y no dice signos', () => {
    expect(numeroEnLetras(1999.6)).toBe('dos mil')
    expect(numeroEnLetras(-500)).toBe('quinientos')
  })
})

describe('Voz: texto del aviso', () => {
  it('nombra el medio que informó Wompi', () => {
    expect(textoPagoRecibido(49500, 'NEQUI')).toBe('Pago recibido por Nequi: cuarenta y nueve mil quinientos pesos')
    expect(textoPagoRecibido(25000, 'CARD', 'mostrador')).toBe('Pago recibido por tarjeta: veinticinco mil pesos')
  })

  it('dice de dónde viene el pago web y usa «de pesos» con millones exactos', () => {
    expect(textoPagoRecibido(1_000_000, null, 'web')).toBe('Pago de la tienda web recibido: un millón de pesos')
    expect(textoPagoRecibido(1_200_000, null, 'web')).toBe('Pago de la tienda web recibido: un millón doscientos mil pesos')
  })

  it('un medio desconocido se dice tal cual, en minúscula', () => {
    expect(textoPagoRecibido(5000, 'SU_PLUS')).toBe('Pago recibido por su_plus: cinco mil pesos')
  })
})

describe('Voz: queda activada en el equipo', () => {
  afterEach(() => desactivarVoz())

  it('guarda la elección en el equipo y no solo en la pestaña', () => {
    desactivarVoz()
    expect(vozActivada()).toBe(false)
    activarVoz()
    expect(window.localStorage.getItem('voz-pagos')).toBe('si')
    expect(vozActivada()).toBe(true)
  })

  it('reconoce la elección guardada por la versión anterior', () => {
    desactivarVoz()
    window.sessionStorage.setItem('voz-pagos', 'si')
    expect(vozActivada()).toBe(true)
    expect(window.localStorage.getItem('voz-pagos')).toBe('si')
  })

  it('apagarla borra la elección', () => {
    activarVoz()
    desactivarVoz()
    expect(vozActivada()).toBe(false)
    expect(window.localStorage.getItem('voz-pagos')).toBeNull()
  })
})
