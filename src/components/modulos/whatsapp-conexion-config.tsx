'use client'

// Conexión con WhatsApp (Meta) desde el sistema: identificador del número, interruptores y secretos (cifrados en Vault).
// Antes eran variables de Vercel; el token de prueba de Meta vence cada 24 horas y ahora se cambia aquí sin desplegar.
// Todo exige la verificación en dos pasos.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, Copy, KeyRound, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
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
    <section className="space-y-4 rounded-2xl bg-superficie p-4">
      <h2 className="text-lg font-bold text-tinta">Conexión con WhatsApp (Meta)</h2>
      {falta.length === 0
        ? <p className="flex items-center gap-2 text-sm text-entra"><CheckCircle2 className="size-4" aria-hidden />Conectado: el asistente responde y la bandeja puede contestar.</p>
        : <p className="flex gap-2 text-sm text-aviso"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span>No conectado todavía. Falta: {falta.join('; ')}.</span></p>}
      {!dosPasos && <ConfirmarIdentidad />}

      <div className="space-y-1 rounded-xl bg-superficie-2 p-3 text-sm">
        <p className="font-semibold text-tinta">URL del webhook para Meta</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 break-all text-xs text-suave">{urlWebhook}</code>
          <Button variant="outline" size="sm" aria-label="Copiar la URL del webhook" onClick={() => navigator.clipboard?.writeText(urlWebhook).then(() => toast.success('Copiada'))}><Copy className="size-4" aria-hidden /></Button>
        </div>
        <p className="text-xs text-tenue">En Meta: WhatsApp › Configuración › Webhook. Pega esta URL y el token de verificación, y suscríbete al campo «messages».</p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="wa-telefono">Identificador del número</Label>
        <Input id="wa-telefono" inputMode="numeric" value={telefonoId} onChange={(e) => setTelefonoId(e.target.value.replace(/\D/g, ''))} placeholder="Ejemplo: 123456789012345" disabled={!dosPasos} />
        <p className="text-xs text-tenue">Meta for Developers › tu app › WhatsApp › Configuración de la API (no es el número de celular).</p>
      </div>
      <label className="flex items-start gap-2 text-sm text-tinta">
        <input type="checkbox" className="mt-1" checked={conectado} disabled={!dosPasos} onChange={(e) => setConectado(e.target.checked)} />
        <span><span className="font-semibold">Conexión encendida.</span> El webhook atiende los mensajes y la bandeja puede responder.</span>
      </label>
      <label className="flex items-start gap-2 text-sm text-tinta">
        <input type="checkbox" className="mt-1" checked={avisos} disabled={!dosPasos} onChange={(e) => setAvisos(e.target.checked)} />
        <span><span className="font-semibold">Avisos de pedidos por WhatsApp.</span> Queda preparado: los mensajes que inicia el negocio usan plantillas de Meta, que cobran por mensaje.</span>
      </label>
      <Button disabled={!dosPasos || guardando === 'conexion'} onClick={guardar}>{guardando === 'conexion' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar conexión</Button>

      <div className="space-y-3 border-t border-linea pt-3">
        <p className="font-semibold text-tinta">Datos secretos</p>
        {SECRETOS.map((s) => {
          const g = guardados.find((x) => x.nombre === s.nombre)
          return (
            <div key={s.nombre} className="space-y-1">
              <Label htmlFor={s.nombre}><KeyRound className="mr-1 inline size-4" aria-hidden />{s.etiqueta}</Label>
              <p className="text-xs text-tenue">{s.ayuda} {g ? `Guardado el ${g.actualizado.slice(0, 10)}.` : 'Sin guardar.'}</p>
              <div className="flex gap-2">
                <Input id={s.nombre} type={visible === s.nombre ? 'text' : 'password'} autoComplete="off" disabled={!dosPasos}
                  value={secretos[s.nombre] ?? ''} onChange={(e) => setSecretos((x) => ({ ...x, [s.nombre]: e.target.value.trim() }))} />
                {s.nombre === 'whatsapp_token_verificacion' && (
                  <Button variant="outline" disabled={!dosPasos} onClick={() => { setSecretos((x) => ({ ...x, [s.nombre]: generarToken() })); setVisible(s.nombre) }}>Generar</Button>
                )}
                <Button variant="outline" disabled={!dosPasos || !secretos[s.nombre] || guardando === s.nombre} onClick={() => guardarSecreto(s.nombre)}>Guardar</Button>
              </div>
              {visible === s.nombre && secretos[s.nombre] && <p className="text-xs text-aviso">Cópialo ahora para pegarlo en Meta: después de guardarlo no se vuelve a mostrar.</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}
