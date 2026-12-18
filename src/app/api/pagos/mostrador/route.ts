import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { esMismoOrigen } from '@/lib/seguridad/mismo-origen'
import { clienteServicio } from '@/lib/avisos/enviar'
import { leerPagos } from '@/lib/pagos/servidor'
import { firmaIntegridad, urlCheckout } from '@/lib/pagos/wompi'

export const dynamic = 'force-dynamic'

/**
 * Cobro con Wompi en el mostrador: la base crea el cobro (con la sesión de quien atiende) y aquí se firma el enlace
 * de pago por el monto exacto. El pago solo se da por recibido con el evento firmado de Wompi.
 */
export async function POST(req: Request) {
  if (!esMismoOrigen(req.headers, req.url)) return NextResponse.json({ mensaje: 'Petición no permitida' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ mensaje: 'Inicia sesión' }, { status: 401 })
  const { monto } = (await req.json().catch(() => ({}))) as { monto?: number }
  if (typeof monto !== 'number' || !Number.isFinite(monto) || monto <= 0) return NextResponse.json({ mensaje: 'Monto no válido' }, { status: 400 })

  const servicio = clienteServicio()
  if (!servicio) return NextResponse.json({ mensaje: 'Falta la clave de servicio en el servidor' }, { status: 503 })
  const pagos = await leerPagos(servicio)
  if (!pagos.disponible || !pagos.config?.llave_publica) {
    return NextResponse.json({ mensaje: `Cobro con Wompi no disponible todavía. Falta: ${pagos.falta.join('; ')}.` }, { status: 503 })
  }
  const { data, error } = await supabase.rpc('crear_cobro_mostrador', { p_tipo: 'wompi', p_monto: monto })
  const cobro = data as { id: string; referencia: string; monto: number; vence_en: string } | null
  if (error || !cobro) return NextResponse.json({ mensaje: error?.message ?? 'No se pudo crear el cobro' }, { status: 400 })

  const centavos = Math.round(Number(cobro.monto) * 100)
  const firma = await firmaIntegridad(cobro.referencia, centavos, pagos.secretos.wompi_integridad!)
  return NextResponse.json({
    id: cobro.id,
    referencia: cobro.referencia,
    vence_en: cobro.vence_en,
    checkout: urlCheckout({ llavePublica: pagos.config.llave_publica, referencia: cobro.referencia, montoCentavos: centavos, firma, urlRegreso: '' }),
  })
}
