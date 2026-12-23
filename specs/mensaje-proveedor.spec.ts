import { correoProveedor } from '@/lib/correo/mensaje'
import { detalleDiferencia, enlaceCorreo, mensajeGarantia, mensajeRecepcion } from '@/lib/mensaje-proveedor'
import { margenEscrito, preciosDelRenglon } from '@/lib/recepcion'

const renglon = (nombre: string, facturada: number, contada: number | null, averiada = 0, referencia: string | null = null) =>
  ({ nombre, referencia, cantidad_facturada: facturada, cantidad_contada: contada, cantidad_averiada: averiada })

describe('Mensajes al vendedor del proveedor', () => {
  it('dice qué falta, qué sobra y qué llegó averiado', () => {
    expect(detalleDiferencia(renglon('Codo', 10, 8))).toBe('facturaron 10 y llegaron 8: faltan 2')
    expect(detalleDiferencia(renglon('Codo', 10, 11))).toBe('facturaron 10 y llegaron 11: sobra 1')
    expect(detalleDiferencia(renglon('Codo', 10, 9, 1))).toBe('facturaron 10 y llegaron 9: falta 1; 1 llegó averiada')
    expect(detalleDiferencia(renglon('Codo', 10, 10))).toBeNull()
    expect(detalleDiferencia(renglon('Codo', 10, null))).toBeNull()
  })

  it('la reclamación lleva solo los renglones con diferencia y las observaciones', () => {
    const t = mensajeRecepcion({
      negocio: 'Ferretería X', contacto: 'Carlos', numeroFactura: 'FE-10', fecha: '2026-12-20', observaciones: ' Caja golpeada ',
      renglones: [renglon('Codo 1/2 Pulgada', 10, 8, 0, 'C12'), renglon('Tee', 5, 5)],
    })
    expect(t).toContain('Buen día, Carlos. Les escribe Ferretería X.')
    expect(t).toContain('de la factura FE-10 del 2026-12-20')
    expect(t).toContain('• Codo 1/2 Pulgada (Ref. C12): facturaron 10 y llegaron 8: faltan 2')
    expect(t).toContain('Observaciones: Caja golpeada')
    expect(t).not.toContain('Tee')
  })

  it('la garantía lista los productos con lo que les pasa', () => {
    const t = mensajeGarantia({ negocio: 'X', contacto: null, garantias: [{ nombre: 'Taladro', cantidad: 1, observaciones: 'No prende' }, { nombre: 'Bombillo', cantidad: 3, observaciones: null }] })
    expect(t).toContain('Buen día. Les escribe X.')
    expect(t).toContain('• Taladro, 1 unidad. No prende')
    expect(t).toContain('• Bombillo, 3 unidades\n')
  })

  it('el correo escapa lo escrito y el enlace del correo no deja agregar destinatarios', () => {
    const c = correoProveedor('X <b>', 'Reclamación\r\nBcc: a@b.co', 'Hola <script>\nadiós')
    expect(c.asunto).not.toMatch(/[\r\n]/)
    expect(c.html).toContain('Hola &lt;script&gt;<br>adiós')
    expect(enlaceCorreo('a@b.co?bcc=c@d.co', 'S', 'T & U')).toBe('mailto:a@b.co%3Fbcc%3Dc@d.co?subject=S&body=T%20%26%20U')
  })
})

describe('Margen propio de un renglón de la recepción', () => {
  it('acepta de 0 a menos de 100, con coma o punto', () => {
    expect(['35', '35,5', '0', '99.9'].map(margenEscrito)).toEqual([35, 35.5, 0, 99.9])
    expect(['', ' ', '100', '-1', 'x', undefined].map(margenEscrito)).toEqual([null, null, null, null, null, null])
  })

  it('cada producto calcula su precio con su margen: costo $15.000 sin IVA, 40 % da $29.800 y 30 % da $25.500', () => {
    const iva = { tieneIva: true, ivaIncluido: false, porcentajeIva: 19 }
    expect(preciosDelRenglon(15000, false, iva, 40, 0).sugerido).toBe(29800)
    expect(preciosDelRenglon(15000, false, iva, 30, 0).sugerido).toBe(25500)
  })
})
