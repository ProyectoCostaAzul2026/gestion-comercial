import { NextResponse } from 'next/server'
import { createClient as crearClienteSupabase } from '@supabase/supabase-js'
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from '@/lib/supabase/claves'
import { clienteServicio } from '@/lib/avisos/enviar'
import { buscarCatalogo, negocioAsistente, similaresCatalogo } from '@/lib/asistente/catalogo'
import { estadoInicial, leerConfigAsistente, responder, type ContextoAsistente, type EstadoConversacion, type Respuesta } from '@/lib/asistente/motor'
import { crearPedidoBuzon } from '@/lib/asistente/pedido'
import { enviarWhatsApp, firmaValida, leerMensajes, telefonoLocal } from '@/lib/asistente/whatsapp-api'
import { leerConexionWhatsApp, leerLlaveIA } from '@/lib/asistente/conexion-servidor'
import { responderConIA } from '@/lib/asistente/ia-servidor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Meta verifica el webhook con el token que se escribió al conectarlo (Configuración del asistente o Vercel) */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const { config } = await leerConexionWhatsApp()
  const token = config?.tokenVerificacion
  if (p.get('hub.mode') === 'subscribe' && token && p.get('hub.verify_token') === token) {
    return new NextResponse(p.get('hub.challenge') ?? '', { headers: { 'Content-Type': 'text/plain' } })
  }
  return new NextResponse('No autorizado', { status: 403 })
}

/**
 * Mensajes de WhatsApp. Detenido sin la conexión encendida y sus credenciales (Configuración del asistente; las
 * variables de Vercel quedan de respaldo): responde 200 y no hace nada.
 * Con todo listo: verifica la firma de Meta, anota el turno (una vez por mensaje, con límite diario por número),
 * responde con el motor por reglas (y, si está encendida, con la IA para el texto libre) y guarda el estado.
 */
export async function POST(req: Request) {
  const cuerpo = await req.text()
  const { config } = await leerConexionWhatsApp()
  if (!config) return NextResponse.json({ estado: 'no_disponible' })
  if (!(await firmaValida(cuerpo, req.headers.get('x-hub-signature-256'), config.secretoApp))) {
    return new NextResponse('Firma no válida', { status: 401 })
  }
  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ estado: 'sin_clave_servicio' })
  const publico = crearClienteSupabase(SUPABASE_URL, SUPABASE_CLAVE_PUBLICA, { auth: { persistSession: false, autoRefreshToken: false } })

  let mensajes
  try {
    mensajes = leerMensajes(JSON.parse(cuerpo))
  } catch {
    return new NextResponse('Cuerpo no válido', { status: 400 })
  }
  if (!mensajes.length) return NextResponse.json({ estado: 'ok' })

  const [{ data: conf }, { data: filaConfig }] = await Promise.all([
    servicio.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    // Configuración del administrador (migración bandeja_whatsapp); sin ella, los valores por defecto
    servicio.from('asistente_config').select('*').maybeSingle(),
  ])
  const negocio = await negocioAsistente(publico, (conf as { web_url?: string | null } | null)?.web_url ?? null)
  const configAsistente = leerConfigAsistente(filaConfig)
  // IA (Claude Haiku 5.5): solo encendida y con la llave guardada; el presupuesto lo revisa cada respuesta
  const llaveIA = configAsistente.iaActiva ? await leerLlaveIA() : null

  for (const m of mensajes) {
    const { data: turno, error } = await servicio.rpc('abrir_turno_asistente', {
      p_telefono: m.telefono, p_nombre: m.nombre, p_whatsapp_id: m.id, p_entrada: (m.entrada ?? { tipo: 'otro' }) as never,
    })
    const t = turno as { repetido?: boolean; permitido?: boolean; estado?: Partial<EstadoConversacion>; consentimiento?: boolean } | null
    if (error || !t || t.repetido || !t.permitido) continue

    const tel10 = telefonoLocal(m.telefono)
    const ctx: ContextoAsistente = {
      negocio,
      config: configAsistente,
      ahora: new Date(),
      buscar: (texto) => buscarCatalogo(publico, texto),
      estadoPedido: async (codigo) => {
        const { data } = await servicio.from('pedidos_web').select('estado, tipo, total').eq('codigo', codigo).eq('telefono', tel10).maybeSingle()
        return data ? { estado: String(data.estado), tipo: String(data.tipo), total: Number(data.total) } : null
      },
      crearPedido: (p) => crearPedidoBuzon(publico, p, tel10),
      similares: (p) => similaresCatalogo(publico, p),
    }
    if (llaveIA) {
      ctx.ia = (c) => responderConIA(c, {
        servicio, llave: llaveIA, origen: 'whatsapp', negocio, config: configAsistente,
        buscar: (t) => buscarCatalogo(publico, t), estadoPedido: ctx.estadoPedido,
      })
    }
    const estado: EstadoConversacion = { ...estadoInicial(), ...(t.estado ?? {}), consentimiento: !!t.consentimiento }
    let r: Respuesta
    try {
      r = m.entrada
        ? await responder(m.entrada, estado, ctx)
        : { salidas: [{ tipo: 'texto', texto: 'Por ahora entiendo texto, botones y ubicación. Escribe el producto que buscas o "menú".' }], estado, acciones: [] }
    } catch {
      r = { salidas: [{ tipo: 'texto', texto: 'Tuve un problema para responder. Intenta otra vez o escribe "asesor".' }], estado, acciones: [] }
    }
    for (const s of r.salidas) await enviarWhatsApp(config, m.telefono, s).catch(() => false)
    await servicio.rpc('cerrar_turno_asistente', {
      p_telefono: m.telefono, p_estado: r.estado as never, p_salidas: r.salidas as never, p_acciones: r.acciones as never,
    })
  }
  return NextResponse.json({ estado: 'ok' })
}
