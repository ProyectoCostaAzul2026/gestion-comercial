'use client'

// Encender el envío real de facturas a la DIAN o por Siigo (antes variables de Vercel). Exige la verificación en dos
// pasos: la base lo rechaza sin ella (trigger trg_facturacion_envio_real).

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { ConfirmarIdentidad } from '@/components/modulos/verificacion-dos-pasos'

export function EnvioRealFactura({ dian, siigo, dosPasos }: { dian: boolean; siigo: boolean; dosPasos: boolean }) {
  const router = useRouter()
  const supabase = createClient()
  const [ocupado, setOcupado] = useState<'dian' | 'siigo' | null>(null)

  async function cambiar(cual: 'dian' | 'siigo', valor: boolean) {
    if (valor) {
      const ok = await confirmar({
        titulo: cual === 'dian' ? 'Encender el envío real a la DIAN' : 'Encender el envío real por Siigo',
        mensaje: 'Desde ahora, «Facturar» envía la factura de verdad con el conector elegido. En el ambiente de pruebas no tiene validez fiscal; en producción sí.',
        textoConfirmar: 'Encender',
      })
      if (!ok) return
    }
    setOcupado(cual)
    const { error } = await supabase.from('facturacion_config').update(cual === 'dian' ? { dian_activa: valor } : { siigo_activa: valor } as never).eq('id', true)
    setOcupado(null)
    if (error) return toast.error('No se cambió', { description: error.message })
    toast.success(valor ? 'Envío real encendido' : 'Envío real apagado')
    router.refresh()
  }

  const fila = (cual: 'dian' | 'siigo', titulo: string, valor: boolean) => (
    <label className="flex items-center justify-between gap-3 rounded-xl bg-superficie-2 p-3 text-sm">
      <span><span className="font-semibold text-tinta">{titulo}</span><span className="block text-xs text-suave">{valor ? 'Encendido' : 'Apagado: «Facturar» no envía nada por este conector'}</span></span>
      <span className="flex items-center gap-2">
        {ocupado === cual && <Loader2 className="size-4 animate-spin" aria-hidden />}
        <input type="checkbox" className="size-5" checked={valor} disabled={!dosPasos || ocupado !== null} onChange={(e) => cambiar(cual, e.target.checked)} aria-label={titulo} />
      </span>
    </label>
  )

  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <h2 className="text-lg font-bold text-tinta">Envío real</h2>
      <p className="text-sm text-suave">El modo simulado no necesita esto. Enciende el envío solo cuando el conector tenga todo lo que pide abajo.</p>
      {!dosPasos && <ConfirmarIdentidad />}
      {fila('dian', 'Directo con la DIAN', dian)}
      {fila('siigo', 'Por Siigo', siigo)}
    </section>
  )
}
