// Barrera contra peticiones de otros sitios en las rutas de pago que usa el personal.

import { esMismoOrigen } from '../src/lib/seguridad/mismo-origen.ts'

const URL_APP = 'https://gestion.example.com/api/pagos/mostrador'
const cabeceras = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null })

describe('Seguridad: mismo origen', () => {
  it('acepta el fetch de la propia app con JSON', () => {
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json', origin: 'https://gestion.example.com', 'sec-fetch-site': 'same-origin' }), URL_APP)).toBeTrue()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json; charset=utf-8', origin: 'https://gestion.example.com' }), URL_APP)).toBeTrue()
  })

  it('rechaza otra página, aunque mande JSON', () => {
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json', origin: 'https://malo.example.net', 'sec-fetch-site': 'cross-site' }), URL_APP)).toBeFalse()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json', origin: 'https://gestion.example.com.malo.net' }), URL_APP)).toBeFalse()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json', origin: 'https://gestion.example.com', 'sec-fetch-site': 'same-site' }), URL_APP)).toBeFalse()
  })

  it('rechaza un formulario simple o una petición sin origen', () => {
    expect(esMismoOrigen(cabeceras({ 'content-type': 'text/plain', origin: 'https://gestion.example.com' }), URL_APP)).toBeFalse()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/x-www-form-urlencoded', origin: 'https://gestion.example.com' }), URL_APP)).toBeFalse()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json' }), URL_APP)).toBeFalse()
    expect(esMismoOrigen(cabeceras({ 'content-type': 'application/json', origin: 'null' }), URL_APP)).toBeFalse()
  })
})
