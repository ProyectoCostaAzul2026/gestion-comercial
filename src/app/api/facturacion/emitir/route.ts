import { NextResponse } from 'next/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { disponibilidad, leerConfigYSecretos, procesarFactura } from '@/lib/facturacion/servidor'
import type { Conector } from '@/lib/facturacion/motor'
import { enviarFacturaPorCorreo, leerCorreo } from '@/lib/correo/servidor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Pedido =
  | { accion: 'facturar'; ventaId: string; automatica?: boolean }
  | { accion: 'reintentar'; facturaId: string }
  | { accion: 'nota'; facturaId: string; devolucionId?: string | null }

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Emite la factura electrónica de una venta, reintenta una que no salió o hace la nota crédito de una devolución o
 * anulación. La base reserva el número con la sesión de quien pide; el servidor firma y envía con la clave de servicio.
 */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ estado: 'error', mensajes: ['Inicia sesión'] }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo) return NextResponse.json({ estado: 'error', mensajes: ['Tu usuario está inactivo'] }, { status: 403 })

  const pedido = (await req.json().catch(() => null)) as Pedido | null
  const idPedido = pedido && ('ventaId' in pedido ? pedido.ventaId : 'facturaId' in pedido ? pedido.facturaId : null)
  if (!pedido || !idPedido || !uuid.test(idPedido)) return NextResponse.json({ estado: 'error', mensajes: ['Pedido no válido'] }, { status: 400 })
  if (pedido.accion === 'nota' && perfil.rol !== 'administrador') {
    return NextResponse.json({ estado: 'error', mensajes: ['Solo un administrador hace notas crédito'] }, { status: 403 })
  }

  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ estado: 'error', mensajes: ['Falta la clave de servicio de Supabase en el servidor'] }, { status: 503 })
  let config, secretos
  try {
    ({ config, secretos } = await leerConfigYSecretos(servicio))
  } catch (e) {
    return NextResponse.json({ estado: 'error', mensajes: [e instanceof Error ? e.message : 'Sin configuración'] }, { status: 503 })
  }

  // Desde la caja al vender: solo si el administrador encendió "Emitir sola al vender"
  if (pedido.accion === 'facturar' && pedido.automatica && !config.emitir_al_vender) {
    return NextResponse.json({ estado: 'omitida', mensajes: [] })
  }

  // Antes de reservar un número: ¿el conector puede emitir?
  let conector: Conector = config.conector
  if (pedido.accion !== 'facturar') {
    const { data: fila } = await supabase.from('facturas_electronicas').select('conector, tipo').eq('id', pedido.facturaId).maybeSingle()
    if (!fila) return NextResponse.json({ estado: 'error', mensajes: ['La factura no existe'] }, { status: 404 })
    if (pedido.accion === 'reintentar' && fila.tipo === 'nota_credito' && perfil.rol !== 'administrador') {
      return NextResponse.json({ estado: 'error', mensajes: ['Solo un administrador reintenta notas crédito'] }, { status: 403 })
    }
    conector = fila.conector as Conector
  }
  const disp = disponibilidad({ ...config, conector }, secretos)
  if (!disp.disponible) {
    return NextResponse.json({ estado: 'no_disponible', mensajes: [`Facturación no disponible todavía. Falta: ${disp.falta.join('; ')}.`] })
  }

  let id: string
  if (pedido.accion === 'facturar') {
    const { data, error } = await supabase.rpc('preparar_factura_electronica', { p_venta_id: pedido.ventaId })
    if (error || !data) return NextResponse.json({ estado: 'error', mensajes: [error?.message ?? 'No se pudo preparar la factura'] }, { status: 400 })
    id = data as string
  } else if (pedido.accion === 'nota') {
    const { data, error } = await supabase.rpc('preparar_nota_credito', {
      p_factura_id: pedido.facturaId,
      p_devolucion_id: pedido.devolucionId && uuid.test(pedido.devolucionId) ? pedido.devolucionId : undefined,
    })
    if (error || !data) return NextResponse.json({ estado: 'error', mensajes: [error?.message ?? 'No se pudo preparar la nota'] }, { status: 400 })
    id = data as string
  } else {
    id = pedido.facturaId
  }

  const resultado = await procesarFactura(servicio, id)
  // Aceptada: sale sola por correo si el correo del sistema está encendido y el cliente tiene correo
  if (resultado.estado === 'aceptada') {
    const correo = await leerCorreo(servicio).catch(() => null)
    if (correo?.listo?.config.enviar_facturas) {
      const envio = await enviarFacturaPorCorreo(servicio, id).catch(() => null)
      if (envio) resultado.mensajes = [...resultado.mensajes, envio.ok ? `${envio.mensaje}.` : `No salió por correo: ${envio.mensaje}`]
    }
  }
  return NextResponse.json({ id, ...resultado })
}
