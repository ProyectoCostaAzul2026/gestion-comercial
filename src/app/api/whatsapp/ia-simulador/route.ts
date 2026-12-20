import { NextResponse } from 'next/server'
import { createClient as crearClienteSupabase } from '@supabase/supabase-js'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { createClient } from '@/lib/supabase/server'
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from '@/lib/supabase/claves'
import { clienteServicio } from '@/lib/avisos/enviar'
import { buscarCatalogo, negocioAsistente } from '@/lib/asistente/catalogo'
import { leerLlaveIA } from '@/lib/asistente/conexion-servidor'
import { responderConIA } from '@/lib/asistente/ia-servidor'
import { leerConfigAsistente } from '@/lib/asistente/motor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 120)).slice(0, 10) : [])

/**
 * Simulador del asistente con IA (solo administrador): la misma llamada que el webhook, sin enviar nada por WhatsApp.
 * Funciona con la llave guardada aunque la IA esté apagada para los clientes, para probarla antes. Gasta del mismo
 * presupuesto y queda anotado como "simulador".
 */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ estado: 'error', mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ estado: 'error', mensaje: 'Inicia sesión' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).maybeSingle()
  if (!perfil?.activo || perfil.rol !== 'administrador') return NextResponse.json({ estado: 'error', mensaje: 'Solo un administrador' }, { status: 403 })

  const cuerpo = (await req.json().catch(() => null)) as { texto?: unknown; carrito?: unknown; ultimos?: unknown } | null
  const texto = typeof cuerpo?.texto === 'string' ? cuerpo.texto.trim().slice(0, 500) : ''
  if (texto.length < 2) return NextResponse.json({ estado: 'error', mensaje: 'Mensaje vacío' }, { status: 400 })

  const servicio = clienteServicio()
  const llave = await leerLlaveIA()
  if (!servicio || !llave) return NextResponse.json({ estado: 'no_disponible', mensaje: 'Falta guardar la llave de la API de Anthropic' })
  const publico = crearClienteSupabase(SUPABASE_URL, SUPABASE_CLAVE_PUBLICA, { auth: { persistSession: false, autoRefreshToken: false } })
  const [{ data: conf }, { data: fila }] = await Promise.all([
    servicio.from('configuracion_negocio').select('web_url').limit(1).maybeSingle(),
    servicio.from('asistente_config').select('*').maybeSingle(),
  ])
  const negocio = await negocioAsistente(publico, (conf as { web_url?: string | null } | null)?.web_url ?? null)
  const r = await responderConIA({ texto, carrito: lista(cuerpo?.carrito), ultimos: lista(cuerpo?.ultimos) }, {
    servicio, llave, origen: 'simulador', negocio, config: leerConfigAsistente(fila),
    buscar: (t) => buscarCatalogo(publico, t), estadoPedido: null,
  })
  if (!r) return NextResponse.json({ estado: 'sin_respuesta', mensaje: 'La IA no respondió (sin presupuesto, error o rechazo): siguen las reglas' })
  return NextResponse.json({ estado: 'ok', resultado: r })
}
