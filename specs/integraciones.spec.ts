// Integraciones configurables desde el sistema: conexión con WhatsApp (lo guardado manda, Vercel de respaldo) y datos
// de las cuentas de clientes de la tienda (solo valores públicos válidos; la base revisa lo mismo).

import { combinarConexion } from '../src/lib/asistente/whatsapp-api.ts'
import { revisarCuentasClientes, leerCuentasClientes } from '../src/lib/cuentas-clientes.ts'

const secretosCompletos = { whatsapp_token: 'EAAG-token-del-sistema', whatsapp_secreto_app: 'secreto-app-123456', whatsapp_token_verificacion: 'frase-verificacion-larga' }

describe('Integraciones: conexión con WhatsApp', () => {
  it('con todo guardado en el sistema y encendida, queda conectada', () => {
    const r = combinarConexion({ conectado: true, telefono_id: '123456789012' }, secretosCompletos, {})
    expect(r.falta).toEqual([])
    expect(r.config).toEqual({ token: 'EAAG-token-del-sistema', telefonoId: '123456789012', secretoApp: 'secreto-app-123456', tokenVerificacion: 'frase-verificacion-larga' })
  })

  it('lo del sistema manda sobre Vercel, y Vercel sirve de respaldo', () => {
    const env = { WHATSAPP_TOKEN: 'token-viejo-de-vercel', WHATSAPP_TELEFONO_ID: '999999', WHATSAPP_SECRETO_APP: 'x', WHATSAPP_TOKEN_VERIFICACION: 'y', WHATSAPP_ASISTENTE_ACTIVO: 'si' }
    expect(combinarConexion({ conectado: false, telefono_id: '123456789012' }, { whatsapp_token: 'token-nuevo' }, env).config?.token).toBe('token-nuevo')
    expect(combinarConexion(null, {}, env).config?.telefonoId).toBe('999999')
  })

  it('dice qué falta en palabras, sin valores, y apagada no conecta', () => {
    const r = combinarConexion({ conectado: false }, { whatsapp_token: 'EAAG' }, {})
    expect(r.config).toBeNull()
    expect(r.falta).toEqual(['el identificador del número', 'la clave secreta de la app de Meta', 'el token de verificación del webhook', 'encender la conexión'])
    expect(r.falta.join(' ')).not.toContain('EAAG')
  })

  it('los avisos solo quedan listos con su interruptor, token y número', () => {
    expect(combinarConexion({ avisos_activo: true, telefono_id: '123456789012' }, secretosCompletos, {}).avisos).toBeTrue()
    expect(combinarConexion({ avisos_activo: true }, secretosCompletos, {}).avisos).toBeFalse()
    expect(combinarConexion({ avisos_activo: false, telefono_id: '123456789012' }, secretosCompletos, {}).avisos).toBeFalse()
  })
})

describe('Integraciones: cuentas de clientes de la tienda', () => {
  const sistema = 'https://qmeegynucijohagywdcr.supabase.co'
  it('acepta un proyecto aparte con su clave publicable y limpia lo sobrante', () => {
    const r = revisarCuentasClientes({ url: 'https://otroproyecto.supabase.co/', clave_publicable: ' sb_publishable_abcdefghijklmnop ', google: true }, sistema)
    expect(r).toEqual({ ok: true, valor: { url: 'https://otroproyecto.supabase.co', clave_publicable: 'sb_publishable_abcdefghijklmnop', google: true } })
  })

  it('rechaza el proyecto del sistema, una clave secreta y direcciones raras', () => {
    expect(revisarCuentasClientes({ url: sistema, clave_publicable: 'sb_publishable_abcdefghijklmnop' }, sistema).ok).toBeFalse()
    expect(revisarCuentasClientes({ url: 'https://otroproyecto.supabase.co', clave_publicable: 'sb_secret_abcdefghijklmnop' }, sistema).ok).toBeFalse()
    expect(revisarCuentasClientes({ url: 'https://malo.example.com', clave_publicable: 'sb_publishable_abcdefghijklmnop' }, sistema).ok).toBeFalse()
    expect(revisarCuentasClientes({ url: 'https://otroproyecto.supabase.co', clave_publicable: 'sb_publishable_abcdefghijklmnop', turnstile_sitio: 'con espacios no' }, sistema).ok).toBeFalse()
  })

  it('todo vacío apaga las cuentas, y lee con cuidado lo guardado', () => {
    expect(revisarCuentasClientes({}, sistema)).toEqual({ ok: true, valor: {} })
    expect(leerCuentasClientes({ url: 5, google: 'si' })).toEqual({ url: undefined, clave_publicable: undefined, google: false, turnstile_sitio: undefined })
  })
})
