'use client'

// Configuración del asistente de WhatsApp (solo administrador): encenderlo o apagarlo, saludo, horario de atención,
// mensaje fuera de horario, palabras que piden asesor, horas con persona, límite diario y opciones del menú. La lee el
// webhook en cada mensaje y el simulador de abajo.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/avisos'
import { normalizar, textoAtencion, type ConfigAsistente, type OpcionesMenu } from '@/lib/asistente/motor'

const DIAS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [7, 'Dom']] as const
const OPCIONES: [keyof OpcionesMenu, string][] = [
  ['buscar', 'Buscar un producto'], ['carrito', 'Mi pedido'], ['estado', 'Estado de un pedido'], ['horario', 'Horario y ubicación'], ['persona', 'Hablar con una persona'],
]

export function AsistenteConfigForm({ inicial, limiteDia }: { inicial: ConfigAsistente; limiteDia: number }) {
  const router = useRouter()
  const supabase = createClient()
  const [c, setC] = useState<ConfigAsistente>(inicial)
  const [palabras, setPalabras] = useState(inicial.palabrasAsesor.join(', '))
  const [limite, setLimite] = useState(String(limiteDia))
  const [guardando, setGuardando] = useState(false)
  const cambiar = <K extends keyof ConfigAsistente>(k: K, v: ConfigAsistente[K]) => setC((x) => ({ ...x, [k]: v }))

  async function guardar() {
    if (c.atencionDesde >= c.atencionHasta) return toast.error('La hora de cierre debe ser después de la de apertura')
    if (!c.diasAtencion.length) return toast.error('Elige al menos un día de atención')
    const lista = [...new Set(palabras.split(',').map((p) => normalizar(p).replace(/[^a-z0-9ñ ]/g, '').trim()).filter(Boolean))].slice(0, 20)
    const lim = Math.round(Number(limite))
    if (!Number.isFinite(lim) || lim < 10 || lim > 1000) return toast.error('El límite diario va de 10 a 1000 mensajes')
    setGuardando(true)
    const { error } = await supabase.from('asistente_config').update({
      activo: c.activo,
      saludo: c.saludo?.trim() || null,
      mensaje_fuera_horario: c.mensajeFueraHorario?.trim() || null,
      atencion_desde: c.atencionDesde,
      atencion_hasta: c.atencionHasta,
      dias_atencion: c.diasAtencion,
      palabras_asesor: lista,
      horas_con_persona: c.horasConPersona,
      limite_dia: lim,
      opciones: c.opciones as unknown as never,
    }).eq('id', true)
    setGuardando(false)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Configuración guardada', { description: 'El asistente la usa desde el próximo mensaje.' })
    router.refresh()
  }

  return (
    <section id="respuestas" className="min-w-0 space-y-4 rounded-2xl border border-linea bg-superficie p-4 [&_fieldset]:min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-tinta">Respuestas</h2>
        <a href="#simulador" className="inline-flex min-h-11 items-center text-sm font-semibold text-enlace">Ir al simulador</a>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-superficie-2 p-3 text-sm text-suave">
        <span>
          <span className="mb-1 block font-bold text-tinta">{c.activo ? 'Asistente encendido' : 'Asistente apagado'}</span>
          {c.activo ? 'Responde según el menú y el horario configurados.' : 'Pide autorización de datos y pasa los chats al equipo.'}
        </span>
        <Switch checked={c.activo} onCheckedChange={v => cambiar('activo', v)} />
      </label>

      <div className="space-y-1">
        <Label htmlFor="saludo">Saludo (opcional)</Label>
        <Textarea id="saludo" rows={2} maxLength={300} value={c.saludo ?? ''} onChange={(e) => cambiar('saludo', e.target.value)}
          placeholder="Hola, soy el asistente de la ferretería. Escribe el producto que buscas o elige una opción." />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-tinta">Horario de atención de personas</legend>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
          {DIAS.map(([n, nombre]) => {
            const activo = c.diasAtencion.includes(n)
            return (
              <Button key={n} type="button" className="h-11 px-1" variant={activo ? 'default' : 'outline'} aria-pressed={activo}
                onClick={() => cambiar('diasAtencion', activo ? c.diasAtencion.filter((d) => d !== n) : [...c.diasAtencion, n].sort())}>{nombre}</Button>
            )
          })}
        </div>
        <div className="grid gap-2 min-[370px]:grid-cols-2">
          <div><Label htmlFor="desde">Desde</Label><Input id="desde" type="time" value={c.atencionDesde} onChange={(e) => cambiar('atencionDesde', e.target.value)} /></div>
          <div><Label htmlFor="hasta">Hasta</Label><Input id="hasta" type="time" value={c.atencionHasta} onChange={(e) => cambiar('atencionHasta', e.target.value)} /></div>
        </div>
        <p className="text-xs text-tenue">Queda así: {textoAtencion(c)}.</p>
        <Label htmlFor="fuera">Mensaje fuera de horario (opcional)</Label>
        <Textarea id="fuera" rows={2} maxLength={300} value={c.mensajeFueraHorario ?? ''} onChange={(e) => cambiar('mensajeFueraHorario', e.target.value)}
          placeholder={`Ahora estamos fuera del horario de atención (${textoAtencion(c)}): una persona te responde apenas abramos.`} />
      </fieldset>

      <div className="space-y-1">
        <Label htmlFor="palabras">Palabras que piden asesor, además de «asesor», «persona» y «vendedor»</Label>
        <Input id="palabras" value={palabras} onChange={(e) => setPalabras(e.target.value)} placeholder="cotizar obra, garantia, reclamo" />
        <p className="text-xs text-tenue">Separadas por coma. Se guardan en minúscula y sin tildes.</p>
      </div>

      <div className="grid gap-2 min-[370px]:grid-cols-2">
        <div>
          <Label htmlFor="horas">Horas con persona</Label>
          <Input id="horas" type="number" min={1} max={72} value={c.horasConPersona} onChange={(e) => cambiar('horasConPersona', Math.min(72, Math.max(1, Math.round(Number(e.target.value) || 1))))} />
          <p className="mt-1 text-xs text-tenue">Tiempo que el asistente calla al tomar una conversación.</p>
        </div>
        <div>
          <Label htmlFor="limite">Límite diario por número</Label>
          <Input id="limite" type="number" min={10} max={1000} value={limite} onChange={(e) => setLimite(e.target.value)} />
          <p className="mt-1 text-xs text-tenue">Contra abusos: pasado el límite, el asistente no responde ese día.</p>
        </div>
      </div>

      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold text-tinta">Opciones del menú</legend>
        {OPCIONES.map(([k, nombre]) => (
          <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-superficie-2 px-3 text-sm text-tinta">
            <input className="size-5 accent-accion" type="checkbox" checked={c.opciones[k]} onChange={(e) => cambiar('opciones', { ...c.opciones, [k]: e.target.checked })} /> {nombre}
          </label>
        ))}
        <p className="text-xs text-tenue">Escribir «asesor» siempre funciona, aunque quites la opción del menú.</p>
      </fieldset>

      <Button className="w-full" disabled={guardando} onClick={guardar}>{guardando && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar</Button>
    </section>
  )
}
