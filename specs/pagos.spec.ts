// Pago en línea con Wompi: firma de integridad con el ejemplo de la documentación de Wompi, checksum de los eventos,
// enlace del Web Checkout, enlaces firmados de pago y consulta de la transacción.

import {
  ambienteDeLlave, checksumEvento, consultarTransaccion, estadoDesdeWompi, eventoValido, firmaIntegridad, pagosDisponibles,
  tokenEnlace, tokenValido, urlCheckout, urlEnlacePago, type EventoWompi,
} from '../src/lib/pagos/wompi.ts'
import { claveValida, codigoValido } from '../src/lib/pagos/clave-pedido.ts'

// Evento de ejemplo de la documentación de Wompi (docs.wompi.co, Eventos)
const evento = (): EventoWompi => ({
  event: 'transaction.updated',
  data: { transaction: { id: '1234-1610641025-49201', amount_in_cents: 4490000, reference: 'MZQ3X2DE2SMX', status: 'APPROVED', payment_method_type: 'NEQUI' } },
  environment: 'prod',
  signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: '' },
  timestamp: 1530291411,
})
const SECRETO_EVENTOS = 'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z'
// SHA-256 de "1234-1610641025-49201APPROVED44900001530291411" + secreto (calculado con openssl; el valor que muestra la
// documentación es ilustrativo, "por ejemplo")
const CHECKSUM = '5a18ec5e8fdb7df463e9f94774cba8f583ba21bd04a09ceff2ea68a4bc0aefbe'

describe('Pago en línea: Wompi', () => {
  it('la firma de integridad da la del ejemplo de la documentación de Wompi', async () => {
    expect(await firmaIntegridad('sk8-438k4-xmxm392-sn2m', 2490000, 'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6'))
      .toBe('37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5')
  })

  it('el checksum del evento usa las propiedades en su orden, la hora y el secreto', async () => {
    expect(await checksumEvento(evento(), SECRETO_EVENTOS)).toBe(CHECKSUM)
    const bueno = { ...evento(), signature: { ...evento().signature, checksum: CHECKSUM.toUpperCase() } }
    expect(await eventoValido(bueno, SECRETO_EVENTOS)).toBeTrue()
    const alterado = { ...bueno, data: { transaction: { ...bueno.data.transaction!, amount_in_cents: 100 } } }
    expect(await eventoValido(alterado, SECRETO_EVENTOS)).toBeFalse()
    expect(await eventoValido({ ...bueno, timestamp: undefined }, SECRETO_EVENTOS)).toBeFalse()
    expect(await eventoValido(bueno, '')).toBeFalse()
  })

  it('arma el Web Checkout con el monto en centavos, la firma y los datos del cliente', () => {
    const url = new URL(urlCheckout({
      llavePublica: 'pub_test_abc', referencia: 'W-BBBBB-261217', montoCentavos: 1200000, firma: 'f'.repeat(64),
      urlRegreso: 'https://tienda.example.com/pagar/W-BBBBB/resultado?t=x', cliente: { correo: 'a@example.com', nombre: 'Ana', telefono: '300 111 2233' },
    }))
    expect(url.origin + url.pathname).toBe('https://checkout.wompi.co/p/')
    expect(url.searchParams.get('amount-in-cents')).toBe('1200000')
    expect(url.searchParams.get('signature:integrity')).toBe('f'.repeat(64))
    expect(url.searchParams.get('redirect-url')).toBe('https://tienda.example.com/pagar/W-BBBBB/resultado?t=x')
    expect(url.searchParams.get('customer-data:phone-number')).toBe('3001112233')
  })

  it('reconoce el ambiente por la llave y traduce los estados', () => {
    expect([ambienteDeLlave('pub_test_x1'), ambienteDeLlave('pub_prod_x1'), ambienteDeLlave('prv_test_x1')]).toEqual(['pruebas', 'produccion', null])
    expect(['APPROVED', 'DECLINED', 'VOIDED', 'PENDING', 'ERROR'].map(estadoDesdeWompi)).toEqual(['aprobado', 'rechazado', 'anulado', 'pendiente', 'error'])
  })

  it('el enlace de pago va firmado y no se puede adivinar ni cambiar de pedido', async () => {
    const t = await tokenEnlace('secreto', 'W-BBBBB')
    expect(t).toMatch(/^[0-9a-f]{24}$/)
    expect(await tokenValido('secreto', 'W-BBBBB', t)).toBeTrue()
    expect(await tokenValido('secreto', 'W-CCCCC', t)).toBeFalse()
    expect(await tokenValido('otro', 'W-BBBBB', t)).toBeFalse()
    expect(await tokenValido('secreto', 'W-BBBBB', null)).toBeFalse()
    expect(urlEnlacePago('https://tienda.example.com/', 'W-BBBBB', t)).toBe(`https://tienda.example.com/pagar/W-BBBBB?t=${t}`)
  })

  it('sin llaves ni activación dice qué falta', () => {
    const d = pagosDisponibles({ activo: false, llave_publica: null }, {})
    expect(d.disponible).toBeFalse()
    expect(d.falta.length).toBe(5)
    expect(pagosDisponibles({ activo: true, llave_publica: 'pub_test_a' }, { wompi_integridad: 'a', wompi_eventos: 'b', pagos_enlaces: 'c' })).toEqual({ disponible: true, falta: [], ambiente: 'pruebas' })
  })

  it('consulta la transacción en el sandbox de Wompi', async () => {
    const llamadas: string[] = []
    const falso = (async (url: string) => {
      llamadas.push(url)
      return new Response(JSON.stringify({ data: { id: 't1', reference: 'R', status: 'APPROVED', amount_in_cents: 100 } }))
    }) as unknown as typeof fetch
    expect((await consultarTransaccion('pruebas', 't1', falso))?.status).toBe('APPROVED')
    expect(llamadas).toEqual(['https://sandbox.wompi.co/v1/transactions/t1'])
  })
})

describe('Pago en línea: clave del cliente', () => {
  it('acepta solo claves de 32 bytes en base64url y códigos W-XXXXX', () => {
    expect(claveValida('A'.repeat(43))).toBeTrue()
    expect(claveValida('abc_DEF-123'.padEnd(43, 'x'))).toBeTrue()
    expect(claveValida('A'.repeat(42))).toBeFalse()
    expect(claveValida('A'.repeat(42) + '=')).toBeFalse()
    expect(claveValida(null)).toBeFalse()
    expect(codigoValido('W-4K7PZ')).toBeTrue()
    expect(codigoValido('W-4K7P0')).toBeFalse()
    expect(codigoValido("W-AAAAA' or 1=1")).toBeFalse()
  })
})
