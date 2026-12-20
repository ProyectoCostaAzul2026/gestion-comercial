'use client'

// Inteligencia artificial del asistente de WhatsApp (Claude Haiku 5.5): la llave de la API de Anthropic (cifrada en
// Vault), el presupuesto mensual y el interruptor. Apagada, el asistente sigue solo con las reglas. Todo exige la
// verificación en dos pasos. El simulador de abajo la puede probar con la llave guardada aunque esté apagada.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, KeyRound, Loader2, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/avisos'
import { ConfirmarIdentidad } from '@/components/modulos/verificacion-dos-pasos'

interface Props {
  activa: boolean
  presupuesto: number
  gastoMes: number | null
  llaveGuardada: string | null
  dosPasos: boolean
}

const dolares = (n: number) => `US$${n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function AsistenteIAConfig({ activa: activaInicial, presupuesto: presupuestoInicial, gastoMes, llaveGuardada, dosPasos }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [activa, setActiva] = useState(activaInicial)
  const [presupuesto, setPresupuesto] = useState(String(presupuestoInicial))
  const [llave, setLlave] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const sinPresupuesto = gastoMes !== null && gastoMes >= presupuestoInicial

  async function guardar() {
    const p = Number(presupuesto.replace(',', '.'))
    if (!Number.isFinite(p) || p < 0 || p > 500) return toast.error('El presupuesto va de 0 a 500 dólares al mes')
    if (activa && !llaveGuardada) return toast.error('Primero guarda la llave de la API de Anthropic')
    setOcupado('config')
    const { error } = await supabase.from('asistente_config').update({ ia_activa: activa, ia_presupuesto_usd: p } as never).eq('id', true)
    setOcupado(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success(activa ? 'IA encendida' : 'IA apagada', { description: activa ? 'Los clientes que acepten la autorización nueva hablan con la IA.' : 'El asistente sigue solo con las reglas.' })
    router.refresh()
  }

  async function guardarLlave(valor: string) {
    setOcupado('llave')
    const { error } = await supabase.rpc('guardar_secreto_whatsapp' as never, { p_nombre: 'anthropic_api_key', p_valor: valor.trim() } as never)
    setOcupado(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    setLlave('')
    toast.success(valor ? 'Llave guardada' : 'Llave borrada', { description: 'Queda cifrada en la base y no se vuelve a mostrar.' })
    router.refresh()
  }

  return (
    <section className="space-y-4 rounded-2xl bg-superficie p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-tinta"><Sparkles className="size-5 text-enlace" aria-hidden />Inteligencia artificial (Claude Haiku 5.5)</h2>
      <p className="text-sm text-suave">
        Entiende lo que el cliente escribe como le sale y busca en el catálogo. Precios y existencias salen siempre del
        catálogo; los pedidos, la entrega y la confirmación siguen por las reglas, y todo pedido lo revisa una persona.
        Cuesta alrededor de un centavo de dólar por conversación.
      </p>
      {activaInicial && llaveGuardada && !sinPresupuesto
        ? <p className="flex items-center gap-2 text-sm text-entra"><CheckCircle2 className="size-4" aria-hidden />Encendida para los clientes de WhatsApp.</p>
        : <p className="flex gap-2 text-sm text-aviso"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{!llaveGuardada ? 'Falta la llave de la API de Anthropic.' : sinPresupuesto ? 'Se acabó el presupuesto del mes: el asistente sigue con las reglas.' : 'Apagada: el asistente responde solo con las reglas.'}</span></p>}
      {gastoMes !== null && <p className="text-sm text-tinta">Gasto de este mes: <span className="cifra">{dolares(gastoMes)}</span> de <span className="cifra">{dolares(presupuestoInicial)}</span>.</p>}
      {!dosPasos && <ConfirmarIdentidad />}

      <div className="space-y-1">
        <Label htmlFor="ia-llave"><KeyRound className="mr-1 inline size-4" aria-hidden />Llave de la API de Anthropic</Label>
        <p className="text-xs text-tenue">
          En platform.claude.com › API keys (empieza por sk-ant-). Antes, en Billing, compra créditos (mínimo US$5) y pon un
          límite de gasto mensual. {llaveGuardada ? `Guardada el ${llaveGuardada.slice(0, 10)}.` : 'Sin guardar.'}
        </p>
        <div className="flex gap-2">
          <Input id="ia-llave" type="password" autoComplete="off" disabled={!dosPasos} value={llave} onChange={(e) => setLlave(e.target.value.trim())} placeholder="sk-ant-…" />
          <Button variant="outline" disabled={!dosPasos || !llave || ocupado === 'llave'} onClick={() => guardarLlave(llave)}>Guardar</Button>
          {llaveGuardada && <Button variant="outline" disabled={!dosPasos || ocupado === 'llave'} onClick={() => guardarLlave('')}>Borrar</Button>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="ia-presupuesto">Presupuesto al mes (dólares)</Label>
          <Input id="ia-presupuesto" inputMode="decimal" disabled={!dosPasos} value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} />
          <p className="text-xs text-tenue">Al llegar, la IA se detiene sola hasta el mes siguiente.</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-tinta sm:pt-6">
          <input type="checkbox" className="mt-1" checked={activa} disabled={!dosPasos} onChange={(e) => setActiva(e.target.checked)} />
          <span><span className="font-semibold">IA encendida para los clientes.</span> Solo con quien acepte la autorización que la menciona.</span>
        </label>
      </div>
      <Button disabled={!dosPasos || ocupado === 'config'} onClick={guardar}>{ocupado === 'config' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar</Button>
    </section>
  )
}
