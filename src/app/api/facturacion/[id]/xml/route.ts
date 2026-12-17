import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Descarga el XML firmado de una factura o nota (con la sesión de quien lo pide) */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión' }, { status: 401 })
  const { data } = await supabase.from('facturas_electronicas').select('numero_completo, tipo, xml').eq('id', id).maybeSingle()
  if (!data?.xml) return NextResponse.json({ error: 'Esta factura todavía no tiene XML' }, { status: 404 })
  const nombre = `${data.tipo === 'factura' ? 'factura' : 'nota-credito'}-${String(data.numero_completo).replace(/[^A-Za-z0-9-]/g, '')}.xml`
  return new NextResponse(data.xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
    },
  })
}
