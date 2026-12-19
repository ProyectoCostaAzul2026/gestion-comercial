'use client'

// Conexión con Meta desde el sistema: identificador del número, interruptores y secretos (cifrados en Vault).
// Antes eran variables de Vercel; el token de prueba de Meta vence cada 24 horas y ahora se cambia aquí sin desplegar.
// Todo exige la verificación en dos pasos.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, Copy, KeyRound, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/avisos'
import { ConfirmarIdentidad } from '@/components/modulos/verificacion-dos-pasos'

interface Props {
  inicial: { conectado: boolean; avisos_activo: boolean; telefono_id: string | null }
  guardados: { nombre: string; actualizado: string }[]
  falta: string[]
  dosPasos: boolean
  urlWebhook: string
}

const SECRETOS = [
  { nombre: 'whatsapp_token', etiqueta: 'Token de acceso', ayuda: 'Meta for Developers › tu app › WhatsApp › Configuración de la API. El de prueba vence cada 24 horas; el permanente sale de un usuario del sistema en el portafolio de empresa.' },
  { nombre: 'whatsapp_secreto_app', etiqueta: 'Clave secreta de la app', ayuda: 'Meta for Developers › tu app › Configuración de la app › Básica. Sirve para comprobar que los mensajes vienen de Meta.' },
  { nombre: 'whatsapp_token_verificacion', etiqueta: 'Token de verificación del webhook', ayuda: 'Una frase larga inventada: la misma que escribes en Meta al conectar el webhook. Puedes generar una aquí.' },
]

function generarToken(): string {
  const b = new Uint8Array(24)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export function WhatsAppConexionConfig({ inicial, guardados, falta, dosPasos, urlWebhook }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [telefonoId, setTelefonoId] = useState(inicial.telefono_id ?? '')
  const [conectado, setConectado] = useState(inicial.conectado)
  const [avisos, setAvisos] = useState(inicial.avisos_activo)
  const [secretos, setSecretos] = useState<Record<string, string>>({})
  const [visible, setVisible] = useState<string | null>(null)
  const [guardando, setGuardando] = useState<string | null>(null)

  async function guardar() {
    const id = telefonoId.replace(/\D/g, '')
    if (id && !/^[0-9]{6,30}$/.test(id)) return toast.error('El identificador del número son solo números (6 a 30)')
    setGuardando('conexion')
    const { error } = await supabase.from('whatsapp_conexion').update({ telefono_id: id || null, conectado, avisos_activo: avisos } as never).eq('id', true)
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Conexión guardada', { description: conectado ? 'El webhook empieza a atender con estos datos.' : 'La conexión queda apagada.' })
    router.refresh()
  }

  async function guardarSecreto(nombre: string) {
    setGuardando(nombre)
    const { error } = await supabase.rpc('guardar_secreto_whatsapp' as never, { p_nombre: nombre, p_valor: secretos[nombre] ?? '' } as never)
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    setSecretos((s) => ({ ...s, [nombre]: '' }))
    setVisible(null)
    toast.success('Guardado', { description: 'Queda cifrado en la base y no se vuelve a mostrar.' })
    router.refresh()
  }

  return (
    <section id="conexion" className="space-y-4 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
      <h2 className="text-lg font-bold text-tinta">Conexión con Meta</h2>
      {falta.length === 0
        ? <p className="flex items-center gap-2 text-sm text-entra"><CheckCircle2 className="size-4" aria-hidden />Conectado: el asistente responde y la bandeja puede contestar.</p>
        : <details className="group rounded-xl border border-aviso/30 bg-aviso/5 text-sm">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-semibold text-aviso">
            <CircleAlert className="size-4 shrink-0" aria-hidden />Sin conexión
            <span className="ml-auto text-enlace underline underline-offset-2"><span className="group-open:hidden">Ver</span><span className="hidden group-open:inline">Ocultar</span> pendientes ({falta.length})</span>
          </summary>
          <ul className="list-disc space-y-1 px-8 pb-3 text-suave">{falta.map(item => <li key={item} className="first-letter:uppercase">{item}</li>)}</ul>
        </details>}
      {!dosPasos && <ConfirmarIdentidad />}

      <div className="space-y-1 rounded-xl bg-superficie-2 p-3 text-sm">
        <p className="font-semibold text-tinta">URL del webhook para Meta</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 break-all text-xs text-suave">{urlWebhook}</code>
          <Button variant="outline" className="size-11" aria-label="Copiar la URL del webhook" onClick={() => navigator.clipboard?.writeText(urlWebhook).then(() => toast.success('Copiada'))}><Copy className="size-4" aria-hidden /></Button>
        </div>
        <p className="text-xs text-tenue">En Meta: WhatsApp › Configuración › Webhook. Pega esta URL y el token de verificación, y suscríbete al campo «messages».</p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="wa-telefono">Identificador del número</Label>
        <Input id="wa-telefono" inputMode="numeric" value={telefonoId} onChange={(e) => setTelefonoId(e.target.value.replace(/\D/g, ''))} placeholder="Ejemplo: 123456789012345" disabled={!dosPasos} />
        <p className="text-xs text-tenue">Meta for Developers › tu app › WhatsApp › Configuración de la API (no es el número de celular).</p>
      </div>
      <div className="divide-y divide-linea">
        <label className="flex items-center justify-between gap-4 py-3 text-sm">
          <span className="text-suave"><strong className="block text-tinta">Activar conexión</strong>Recibir mensajes y responder desde la bandeja.</span>
          <Switch aria-label="Activar conexión" checked={conectado} disabled={!dosPasos} onCheckedChange={setConectado} />
        </label>
        <label className="flex items-center justify-between gap-4 py-3 text-sm">
          <span className="text-suave"><strong className="block text-tinta">Avisos de pedidos por WhatsApp</strong>Meta cobra por cada mensaje que inicia el negocio con una plantilla.</span>
          <Switch aria-label="Avisos de pedidos por WhatsApp" checked={avisos} disabled={!dosPasos} onCheckedChange={setAvisos} />
        </label>
      </div>
      <Button className="h-12 w-full" disabled={!dosPasos || guardando === 'conexion'} onClick={guardar}>{guardando === 'conexion' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar conexión</Button>

      <div className="space-y-3 border-t border-linea pt-3">
        <p className="font-semibold text-tinta">Datos secretos</p>
        {SECRETOS.map((s) => {
          const g = guardados.find((x) => x.nombre === s.nombre)
          return (
            <div key={s.nombre} className="space-y-2 rounded-xl border border-linea p-3">
              <Label htmlFor={s.nombre}><KeyRound className="mr-1 inline size-4" aria-hidden />{s.etiqueta}</Label>
              <p className="text-xs text-tenue">{s.ayuda} {g ? `Guardado el ${g.actualizado.slice(0, 10)}.` : 'Sin guardar.'}</p>
              <div className="flex flex-wrap gap-2">
                <Input className="sm:flex-1" id={s.nombre} type={visible === s.nombre ? 'text' : 'password'} autoComplete="off" disabled={!dosPasos}
                  value={secretos[s.nombre] ?? ''} onChange={(e) => setSecretos((x) => ({ ...x, [s.nombre]: e.target.value.trim() }))} />
                {s.nombre === 'whatsapp_token_verificacion' && (
                  <Button className="h-11 grow sm:grow-0" variant="outline" disabled={!dosPasos} onClick={() => { setSecretos((x) => ({ ...x, [s.nombre]: generarToken() })); setVisible(s.nombre) }}>Generar</Button>
                )}
                <Button className="h-11 grow sm:grow-0" variant="outline" disabled={!dosPasos || !secretos[s.nombre] || guardando === s.nombre} aria-label={`Guardar ${s.etiqueta}`} onClick={() => guardarSecreto(s.nombre)}>Guardar</Button>
              </div>
              {visible === s.nombre && secretos[s.nombre] && <p className="text-xs text-aviso">Cópialo ahora para pegarlo en Meta: después de guardarlo no se vuelve a mostrar.</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}
