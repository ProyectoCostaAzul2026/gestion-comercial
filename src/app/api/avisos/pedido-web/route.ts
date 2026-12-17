import { NextResponse } from 'next/server'
import { clienteServicio, enviarAvisos, obtenerClavesVapid, type Suscripcion } from '@/lib/avisos/enviar'
import { clavesIguales, mensajePedidoNuevo, type PedidoParaAviso } from '@/lib/avisos/textos'

export const dynamic = 'force-dynamic'

/**
 * La base de datos llama aquí (trigger avisar_pedido_web con pg_net) cada vez que entra un pedido de la página.
 * Solo responde a quien trae la clave compartida (secreto avisos_clave de Supabase Vault, que la base compara sin
 * entregarla; o AVISOS_CLAVE del servidor, si existe). Con ella, avisa a los administradores activos que activaron
 * los avisos en su celular.
 */
export async function POST(req: Request) {
  const supabase = clienteServicio()
  if (!supabase) return NextResponse.json({ estado: 'no_configurado' }, { status: 503 })
  const recibida = req.headers.get('x-avisos-clave') ?? ''
  const claveServidor = process.env.AVISOS_CLAVE
  const valida = claveServidor
    ? clavesIguales(recibida, claveServidor)
    : recibida.length >= 32 && (await supabase.rpc('avisos_clave_valida', { p_clave: recibida })).data === true
  if (!valida) return NextResponse.json({ estado: 'no_autorizado' }, { status: 401 })
  if (!(await obtenerClavesVapid(supabase))) return NextResponse.json({ estado: 'no_configurado' }, { status: 503 })

  let id: unknown
  try { id = ((await req.json()) as { id?: unknown }).id } catch { /* cuerpo inválido */ }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ estado: 'pedido_invalido' }, { status: 400 })

  const { data: pedido } = await supabase.from('pedidos_web')
    .select('codigo, tipo, nombre, total, entrega, barrio').eq('id', id).maybeSingle()
  if (!pedido) return NextResponse.json({ estado: 'pedido_no_existe' }, { status: 404 })

  const { data: admins } = await supabase.from('profiles').select('id').eq('rol', 'administrador').eq('activo', true)
  const ids = (admins ?? []).map(a => a.id as string)
  if (ids.length === 0) return NextResponse.json({ estado: 'sin_destinatarios', enviados: 0 })
  const { data: suscripciones } = await supabase.from('suscripciones_push')
    .select('id, endpoint, p256dh, auth').in('usuario_id', ids)

  const resultado = await enviarAvisos(supabase, (suscripciones ?? []) as Suscripcion[], mensajePedidoNuevo(pedido as PedidoParaAviso), new URL(req.url).origin)
  return NextResponse.json({ estado: 'ok', ...resultado })
}
