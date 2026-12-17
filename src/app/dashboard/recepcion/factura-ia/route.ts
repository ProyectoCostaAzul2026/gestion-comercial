import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { estadoFacturaIa } from '@/lib/factura-ia'

// Lectura de una foto o un PDF escaneado de factura con IA. PRE IMPLEMENTADA Y DETENIDA: es un servicio de pago,
// así que responde siempre "no disponible todavía" sin leer el archivo ni llamar a nadie. La petición y la validación
// de la respuesta ya están en src/lib/factura-ia.ts; cómo activarla, en docs/pendientes.md.
// POST /dashboard/recepcion/factura-ia (solo administradores)

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 })
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') {
    return NextResponse.json({ error: 'Solo un administrador puede importar facturas.' }, { status: 403 })
  }

  const estado = estadoFacturaIa()
  // Corte: mientras no esté disponible, aquí termina. Cuando se active, aquí va: validar tipo y tamaño del archivo
  // (TIPOS_FACTURA_IA, MAXIMO_ARCHIVO_IA), llamar a Claude con armarPeticionFacturaIa() usando el SDK oficial,
  // revisar stop_reason (refusal, max_tokens) y devolver facturaDesdeIa(respuesta).
  return NextResponse.json({ disponible: estado.disponible, error: estado.motivo }, { status: 503 })
}
