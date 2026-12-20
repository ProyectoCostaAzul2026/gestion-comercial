'use client'

// Correo del sistema (Configuración › Correo): con qué cuenta salen las facturas electrónicas por correo. Pensado para
// Gmail con contraseña de aplicación (gratis). La contraseña se guarda cifrada en Vault y no se vuelve a mostrar.
// Todo exige la verificación en dos pasos.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, KeyRound, Loader2, Send, Mail, ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/avisos'
import { correoValido } from '@/lib/correo/mensaje'
import { OpcionConfig } from './opcion-config'
import { ConfirmarIdentidad } from '@/components/modulos/verificacion-dos-pasos'

export interface CorreoInicial {
  activo: boolean
  servidor: string
  puerto: number
  usuario: string | null
  remitente_nombre: string | null
  responder_a: string | null
  enviar_facturas: boolean
}

interface Props {
  inicial: CorreoInicial
  claveGuardada: string | null
  falta: string[]
  dosPasos: boolean
  correoPropio: string | null
}

export function CorreoConfig({ inicial, claveGuardada, falta, dosPasos, correoPropio }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [c, setC] = useState(inicial)
  const [clave, setClave] = useState('')
  const [destinoPrueba, setDestinoPrueba] = useState(correoPropio ?? '')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const gmail = c.servidor === 'smtp.gmail.com'

  async function guardar() {
    if (c.usuario && !correoValido(c.usuario)) return toast.error('El correo que envía no es válido')
    if (c.responder_a && !correoValido(c.responder_a)) return toast.error('El correo para respuestas no es válido')
    if (!/^[a-z0-9.-]{3,120}$/i.test(c.servidor)) return toast.error('El servidor no es válido')
    setOcupado('config')
    const { error } = await supabase.from('correo_config' as never).update({
      activo: c.activo, servidor: c.servidor.trim().toLowerCase(), puerto: c.puerto, usuario: c.usuario?.trim() || null,
      remitente_nombre: c.remitente_nombre?.trim() || null, responder_a: c.responder_a?.trim() || null, enviar_facturas: c.enviar_facturas,
    } as never).eq('id' as never, true as never)
    setOcupado(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Correo guardado', { description: c.activo ? 'Las facturas aceptadas salen por correo al cliente.' : 'El correo queda apagado.' })
    router.refresh()
  }

  async function guardarClave(valor: string) {
    setOcupado('clave')
    const { error } = await supabase.rpc('guardar_secreto_correo' as never, { p_valor: valor } as never)
    setOcupado(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    setClave('')
    toast.success(valor ? 'Contraseña guardada' : 'Contraseña borrada', { description: 'Queda cifrada en la base y no se vuelve a mostrar.' })
    router.refresh()
  }

  async function probar() {
    setOcupado('prueba')
    try {
      const r = await fetch('/api/correo/prueba', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo: destinoPrueba }) })
      const res = (await r.json().catch(() => ({}))) as { ok?: boolean; mensaje?: string }
      if (res.ok) toast.success('Correo enviado', { description: res.mensaje })
      else toast.error('El correo no salió', { description: res.mensaje ?? `Error ${r.status}` })
    } catch {
      toast.error('El correo no salió', { description: 'Revisa la conexión e intenta otra vez.' })
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section className="space-y-4 rounded-2xl bg-superficie p-4">
      <div className="-mx-4 -mt-4 rounded-t-2xl bg-linear-to-br from-[#10598d] to-[#092541] p-4 text-blue-50">
        <div className="flex items-center gap-3">
          <Mail aria-hidden className="size-6 shrink-0 text-[#ffdf16]" />
          <h2 className="text-xl font-bold text-white">Envío de facturas</h2>
        </div>
        {falta.length === 0
          ? <p className="mt-3 flex items-center gap-2 text-sm"><CheckCircle2 className="size-4" aria-hidden />Listo para enviar correos</p>
          : <>
              <p className="mt-3 flex gap-2 text-sm font-semibold text-[#ffdf16]"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Envío inactivo. Falta completar</p>
              <ul className="mt-1 list-disc pl-6 text-sm marker:text-blue-200">{falta.map(f => <li key={f} className="first-letter:uppercase">{f}</li>)}</ul>
            </>}
      </div>
      {!dosPasos && <ConfirmarIdentidad />}
      <details className="group rounded-xl border border-linea px-3 text-sm text-suave">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 font-semibold text-enlace">
          Cómo configurar Gmail<ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
        </summary>
        <p>Gratis, hasta unos 500 correos al día.</p>
        <ol className="list-decimal space-y-2 py-3 pl-4 wrap-anywhere marker:font-bold">
          <li>En la cuenta de Google del negocio, activa la verificación en dos pasos en myaccount.google.com › Seguridad.</li>
          <li>Crea una contraseña de aplicación en myaccount.google.com/apppasswords con el nombre «Sistema Costa Azul». Google muestra 16 letras.</li>
          <li>Guarda el correo de Gmail y luego las 16 letras en «Contraseña de aplicación». No uses tu contraseña habitual.</li>
        </ol>
      </details>

      <h3 className="text-lg font-bold text-tinta">Cuenta de envío</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="correo-usuario">Correo que envía</Label>
          <Input id="correo-usuario" type="email" autoComplete="off" disabled={!dosPasos} value={c.usuario ?? ''} placeholder="tienda@gmail.com"
            onChange={(e) => setC((x) => ({ ...x, usuario: e.target.value.trim() }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="correo-nombre">Nombre que ve el cliente</Label>
          <Input id="correo-nombre" disabled={!dosPasos} value={c.remitente_nombre ?? ''} placeholder="Ferreléctricos Costa Azul" maxLength={80}
            onChange={(e) => setC((x) => ({ ...x, remitente_nombre: e.target.value.replace(/[<>"\r\n]/g, '') }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="correo-responder">Las respuestas llegan a (opcional)</Label>
          <Input id="correo-responder" type="email" disabled={!dosPasos} value={c.responder_a ?? ''} placeholder="Correo de envío"
            onChange={(e) => setC((x) => ({ ...x, responder_a: e.target.value.trim() }))} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
          <div className="space-y-1">
            <Label htmlFor="correo-servidor">Servidor</Label>
            <Input id="correo-servidor" disabled={!dosPasos} value={c.servidor} onChange={(e) => setC((x) => ({ ...x, servidor: e.target.value.trim().toLowerCase() }))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="correo-puerto">Puerto</Label>
            <select id="correo-puerto" disabled={!dosPasos} value={c.puerto} onChange={(e) => setC((x) => ({ ...x, puerto: Number(e.target.value) }))}
              className="h-12 w-full rounded-xl border border-linea bg-superficie-2 px-2 text-sm text-tinta">
              <option value={465}>465</option>
              <option value={587}>587</option>
            </select>
          </div>
        </div>
      </div>
      {!gmail && <p className="text-sm text-suave wrap-anywhere">Para Gmail: servidor smtp.gmail.com y puerto 465.</p>}

      <div className="grid gap-2">
        <OpcionConfig titulo="Activar correo" ayuda="Al desactivarlo se detienen todos los envíos."
          bloqueada={!dosPasos} valor={c.activo} cambiar={activo => setC(x => ({ ...x, activo }))} />
        <OpcionConfig titulo="Envío automático" ayuda="Envía cada factura aceptada si el cliente tiene correo. También puedes enviarla desde la venta."
          bloqueada={!dosPasos} valor={c.enviar_facturas} cambiar={enviar_facturas => setC(x => ({ ...x, enviar_facturas }))} />
      </div>
      <Button className="h-12 w-full" disabled={!dosPasos || ocupado === 'config'} onClick={guardar}>{ocupado === 'config' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar configuración</Button>

      <div className="space-y-2 border-t border-linea pt-4">
        <Label htmlFor="correo-clave"><KeyRound className="mr-1 inline size-4" aria-hidden />Contraseña de aplicación</Label>
        <p className="text-sm text-suave wrap-anywhere">{claveGuardada ? `Guardada el ${claveGuardada.slice(0, 10)}.` : 'Sin guardar.'} Se guarda cifrada y no se vuelve a mostrar.</p>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <Input className="min-w-0 sm:flex-1" id="correo-clave" type="password" autoComplete="new-password" disabled={!dosPasos} value={clave} onChange={(e) => setClave(e.target.value)} />
          <Button variant="outline" className="min-h-11 grow sm:grow-0" disabled={!dosPasos || !clave.trim() || ocupado === 'clave'} onClick={() => guardarClave(clave)}>Guardar contraseña</Button>
          {claveGuardada && <Button variant="outline" className="min-h-11 grow text-sale sm:grow-0" disabled={!dosPasos || ocupado === 'clave'} onClick={() => guardarClave('')}>Borrar</Button>}
        </div>
      </div>

      <div className="space-y-2 border-t border-linea pt-4">
        <Label htmlFor="correo-prueba">Destinatario de prueba</Label>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <Input className="min-w-0 sm:flex-1" id="correo-prueba" type="email" value={destinoPrueba} onChange={(e) => setDestinoPrueba(e.target.value.trim())} />
          <Button variant="outline" className="min-h-11 grow sm:grow-0" disabled={falta.length > 0 || ocupado === 'prueba' || !correoValido(destinoPrueba)} onClick={probar}>
            {ocupado === 'prueba' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Enviar prueba
          </Button>
        </div>
      </div>
    </section>
  )
}
