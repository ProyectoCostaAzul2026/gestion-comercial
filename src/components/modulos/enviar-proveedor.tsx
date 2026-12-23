'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Mail, MessageCircle } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Dialogo, PieDialogo } from '@/components/ui/dialogo'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { correoValido } from '@/lib/correo/mensaje'
import { enlaceCorreo, MAX_MENSAJE } from '@/lib/mensaje-proveedor'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { INPUT_CLS, LABEL_CLS } from './producto-form'

/**
 * Ventana para mandarle al vendedor de un proveedor una reclamación o una garantía, por WhatsApp o por correo. Se abre
 * desde cualquier parte y espera a que la persona termine:
 *
 *   await enviarAlProveedor({ proveedorId, titulo, asunto, texto: (negocio, contacto) => mensajeGarantia({ ... }) })
 *
 * El número y el correo salen de la ficha del proveedor y se pueden cambiar; el texto también. `VentanaEnviarProveedor`
 * (en NavigationShell) la dibuja.
 */
export interface EnvioProveedor {
  proveedorId: string
  titulo: string
  asunto: string
  texto: (negocio: string, contacto: string | null) => string
}

type Peticion = EnvioProveedor & { terminar: () => void }

let actual: Peticion | null = null
const oyentes = new Set<() => void>()
const cambiar = (p: Peticion | null) => { actual = p; oyentes.forEach(o => o()) }
const suscribir = (oyente: () => void) => { oyentes.add(oyente); return () => { oyentes.delete(oyente) } }

export function enviarAlProveedor(envio: EnvioProveedor): Promise<void> {
  actual?.terminar()
  return new Promise(resolver => cambiar({ ...envio, terminar: resolver }))
}

export function VentanaEnviarProveedor({ esAdmin }: { esAdmin: boolean }) {
  const envio = useSyncExternalStore(suscribir, () => actual, () => null)
  if (!envio) return null
  return <Ventana key={`${envio.proveedorId}-${envio.titulo}`} envio={envio} esAdmin={esAdmin}
    cerrar={() => { cambiar(null); envio.terminar() }} />
}

interface Ficha { nombre: string; telefono: string; email: string }

function Ventana({ envio, esAdmin, cerrar }: { envio: EnvioProveedor; esAdmin: boolean; cerrar: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [ficha, setFicha] = useState<Ficha | null>(null)
  const [telefono, setTelefono] = useState('')
  const [correo, setCorreo] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vigente = true
    Promise.all([
      supabase.from('proveedores').select('nombre, contacto, telefono, email').eq('id', envio.proveedorId).maybeSingle(),
      supabase.from('configuracion_negocio').select('nombre').limit(1).maybeSingle(),
    ]).then(([{ data: p }, { data: n }]) => {
      if (!vigente) return
      setFicha({ nombre: p?.nombre ?? 'Proveedor', telefono: p?.telefono ?? '', email: p?.email ?? '' })
      setTelefono(p?.telefono ?? '')
      setCorreo(p?.email ?? '')
      setTexto(envio.texto(n?.nombre ?? 'la ferretería', p?.contacto ?? null).slice(0, MAX_MENSAJE))
    })
    return () => { vigente = false }
  }, [supabase, envio])

  const whatsapp = enlaceWhatsApp(telefono, texto)
  const nuevo = ficha != null && ((!!whatsapp && telefono.trim() !== ficha.telefono) || (correoValido(correo) && correo.trim() !== ficha.email))

  const guardarFicha = async () => {
    const cambios = {
      ...(whatsapp && telefono.trim() !== ficha!.telefono ? { telefono: telefono.trim() } : {}),
      ...(correoValido(correo) && correo.trim() !== ficha!.email ? { email: correo.trim() } : {}),
    }
    const { data, error } = await supabase.from('proveedores').update(cambios).eq('id', envio.proveedorId).select('id')
    if (error || !data?.length) { toast.error('No se guardó en la ficha del proveedor', { description: error?.message }); return }
    setFicha(f => f && { ...f, telefono: cambios.telefono ?? f.telefono, email: cambios.email ?? f.email })
    toast.success('Quedó en la ficha del proveedor')
  }

  const porCorreo = async () => {
    if (!correoValido(correo)) { toast.error('Escribe un correo válido'); return }
    setEnviando(true)
    try {
      const res = await fetch('/api/correo/proveedor', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ proveedorId: envio.proveedorId, correo: correo.trim(), asunto: envio.asunto, texto }),
      })
      const r = (await res.json().catch(() => null)) as { ok: boolean; mensaje: string; sinCorreo?: boolean } | null
      if (r?.ok) { toast.success('Correo enviado', { description: r.mensaje }); cerrar(); return }
      if (r?.sinCorreo) {
        // El correo del sistema no está configurado: se abre el de este equipo con el mensaje escrito
        window.location.href = enlaceCorreo(correo, envio.asunto, texto)
        toast.info('Se abrió tu correo con el mensaje', { description: 'Para que salga solo, configura el correo del sistema en Configuración, Correo.' })
        return
      }
      toast.error('El correo no salió', { description: r?.mensaje ?? 'Intenta de nuevo.' })
    } catch {
      toast.error('El correo no salió', { description: 'Revisa la conexión a internet.' })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialogo abierto alCambiar={a => { if (!a) cerrar() }} titulo={envio.titulo} className="max-w-lg"
      descripcion={ficha ? `Para ${ficha.nombre}. Puedes cambiar el texto antes de enviarlo.` : 'Preparando el mensaje…'}>
      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="envio-texto" className={LABEL_CLS}>Mensaje</Label>
          <Textarea id="envio-texto" rows={8} maxLength={MAX_MENSAJE} value={texto} onChange={e => setTexto(e.target.value)}
            className="max-h-64 border-linea bg-superficie-2 text-[15px] text-tinta" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="envio-telefono" className={LABEL_CLS}>WhatsApp del vendedor</Label>
            <Input id="envio-telefono" type="tel" inputMode="tel" value={telefono} onChange={e => setTelefono(e.target.value)} placeholder="300 123 4567" className={`h-11 ${INPUT_CLS}`} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="envio-correo" className={LABEL_CLS}>Correo del vendedor</Label>
            <Input id="envio-correo" type="email" inputMode="email" autoCapitalize="none" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="vendedor@correo.com" className={`h-11 ${INPUT_CLS}`} />
          </div>
        </div>
        {esAdmin && nuevo && (
          <button type="button" onClick={guardarFicha} className="min-h-11 text-[15px] font-semibold text-enlace hover:underline">Guardar estos datos en la ficha del proveedor</button>
        )}
        <PieDialogo className="mt-2">
          <Button type="button" variant="outline" disabled={!ficha || enviando || !texto.trim() || !correo.trim()} onClick={porCorreo}
            className="border-linea bg-superficie-2 text-tinta hover:bg-velo/5 hover:text-tinta">
            <Mail className="size-4.5" aria-hidden />{enviando ? 'Enviando…' : 'Correo'}
          </Button>
          <Button type="button" disabled={!ficha || !whatsapp || !texto.trim()}
            onClick={() => { window.open(whatsapp!, '_blank', 'noopener'); cerrar() }}
            className="bg-accion font-bold text-sobre-accion hover:brightness-105">
            <MessageCircle className="size-4.5" aria-hidden />WhatsApp
          </Button>
        </PieDialogo>
      </div>
    </Dialogo>
  )
}
