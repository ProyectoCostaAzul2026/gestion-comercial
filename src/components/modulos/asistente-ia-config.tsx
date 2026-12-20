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
import { OpcionConfig } from './opcion-config'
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
    <section id="inteligencia" className="scroll-mt-20 space-y-4 rounded-2xl bg-superficie p-4">
      <div className="-mx-4 -mt-4 space-y-3 rounded-t-2xl bg-linear-to-br from-[#10598d] to-[#092541] p-4 text-blue-50">
        <div className="flex items-center gap-3">
          <Sparkles className="size-6 shrink-0 text-[#ffdf16]" aria-hidden />
          <div>
            <h2 className="text-xl font-bold text-white">Inteligencia artificial</h2>
            <p className="text-sm">Claude Haiku 5.5</p>
          </div>
        </div>
        {activaInicial && llaveGuardada && !sinPresupuesto
          ? <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-4" aria-hidden />Encendida para los clientes de WhatsApp.</p>
          : <p className="flex gap-2 text-sm text-[#ffdf16]"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{!llaveGuardada ? 'Falta la llave de la API de Anthropic.' : sinPresupuesto ? 'Se agotó el presupuesto del mes. El asistente sigue con las reglas.' : 'IA apagada. El asistente responde solo con las reglas.'}</span></p>}
        {gastoMes !== null && (
          <div className="space-y-2 border-t border-white/20 pt-3">
            <p className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
              Consumo del mes
              <span className="tabular-nums"><strong className="text-lg text-white">{dolares(gastoMes)}</strong> de {dolares(presupuestoInicial)}</span>
            </p>
            <div className="h-2 rounded-full bg-white/20" aria-hidden>
              <div className="h-full rounded-full bg-[#ffdf16]" style={{ width: `${presupuestoInicial > 0 ? Math.min(100, gastoMes / presupuestoInicial * 100) : 0}%` }} />
            </div>
            <p className="text-[13px]">Alrededor de un centavo de dólar por conversación.</p>
          </div>
        )}
      </div>
      <p className="text-sm text-suave">
        La IA interpreta los mensajes y busca precios y existencias en el catálogo. Los pedidos, la entrega y la confirmación siguen las reglas. Una persona revisa cada pedido.
        {gastoMes === null && ' El costo aproximado es de un centavo de dólar por conversación.'}
      </p>
      {!dosPasos && <ConfirmarIdentidad />}

      <div className="space-y-2">
        <Label htmlFor="ia-llave"><KeyRound className="mr-1 inline size-4" aria-hidden />Llave de la API de Anthropic</Label>
        <p className="text-sm text-suave wrap-anywhere">
          En platform.claude.com › API keys (empieza por sk-ant-). Antes, en Billing, compra créditos (mínimo US$5) y pon un
          límite de gasto mensual. {llaveGuardada ? `Guardada el ${llaveGuardada.slice(0, 10)}.` : 'Sin guardar.'}
        </p>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <Input className="min-w-0 sm:flex-1" id="ia-llave" type="password" autoComplete="off" disabled={!dosPasos} value={llave} onChange={(e) => setLlave(e.target.value.trim())} placeholder="sk-ant-…" />
          <Button variant="outline" className="min-h-11 grow sm:grow-0" disabled={!dosPasos || !llave || ocupado === 'llave'} onClick={() => guardarLlave(llave)}>Guardar llave</Button>
          {llaveGuardada && <Button variant="outline" className="min-h-11 grow text-sale sm:grow-0" disabled={!dosPasos || ocupado === 'llave'} onClick={() => guardarLlave('')}>Borrar</Button>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ia-presupuesto">Presupuesto al mes (dólares)</Label>
          <Input id="ia-presupuesto" inputMode="decimal" disabled={!dosPasos} value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} />
          <p className="text-sm text-suave wrap-anywhere">Al llegar, la IA se detiene sola hasta el mes siguiente.</p>
        </div>
        <OpcionConfig titulo="Activar IA para clientes" ayuda="Solo para quienes acepten la autorización que menciona la IA."
          bloqueada={!dosPasos} valor={activa} cambiar={setActiva} />
      </div>
      <Button className="h-12 w-full" disabled={!dosPasos || ocupado === 'config'} onClick={guardar}>{ocupado === 'config' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar configuración</Button>
    </section>
  )
}
