'use client'

// Verificación en dos pasos (TOTP con una app autenticadora: Google Authenticator, Microsoft Authenticator, Authy...).
// Es gratis en Supabase. Los pagos (configuración y secretos) exigen haberla confirmado en la sesión (nivel aal2).

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'

type Factor = { id: string; friendly_name?: string | null; status: string }

function CampoCodigo({ valor, onCambio, id }: { valor: string; onCambio: (v: string) => void; id: string }) {
  return (
    <Input id={id} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Código de 6 dígitos"
      value={valor} onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 6))} className="text-center tracking-[0.4em]" />
  )
}

/** En Mi perfil: activar o quitar la verificación en dos pasos */
export function VerificacionDosPasos() {
  const supabase = createClient()
  const [factores, setFactores] = useState<Factor[] | null>(null)
  const [alta, setAlta] = useState<{ id: string; qr: string; secreto: string } | null>(null)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const verificados = (data: { totp?: unknown[] } | null) => ((data?.totp ?? []) as Factor[]).filter((f) => f.status === 'verified')
  async function cargar() {
    const { data } = await supabase.auth.mfa.listFactors()
    setFactores(verificados(data))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- carga una vez
  useEffect(() => { supabase.auth.mfa.listFactors().then(({ data }) => setFactores(verificados(data))) }, [])

  async function empezar() {
    setOcupado(true)
    // Si quedó un alta a medias, se borra antes de empezar otra
    const { data: todos } = await supabase.auth.mfa.listFactors()
    for (const f of (todos?.all ?? []) as Factor[]) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Celular ${new Date().toLocaleDateString('es-CO')}` })
    setOcupado(false)
    if (error || !data) return toast.error('No se pudo empezar', { description: error?.message })
    setAlta({ id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret })
  }

  async function verificar() {
    if (!alta || codigo.length !== 6) return
    setOcupado(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: alta.id, code: codigo })
    setOcupado(false)
    if (error) return toast.error('Código incorrecto', { description: 'Revisa la hora del celular y escribe el código que se ve ahora.' })
    toast.success('Verificación en dos pasos activada')
    setAlta(null)
    setCodigo('')
    cargar()
  }

  async function quitar(f: Factor) {
    const ok = await confirmar({ titulo: 'Quitar la verificación en dos pasos', mensaje: 'Sin ella no podrás cambiar la configuración de pagos.', tono: 'peligro', textoConfirmar: 'Quitar' })
    if (!ok) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    if (error) return toast.error('No se quitó', { description: error.message })
    cargar()
  }

  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <h2 className="flex items-center gap-2 font-bold text-tinta"><ShieldCheck className="size-5" aria-hidden />Verificación en dos pasos</h2>
      <p className="text-sm text-suave">Además de la contraseña, un código de 6 dígitos de una app autenticadora en tu celular (Google Authenticator, Microsoft Authenticator o Authy). Se pide para cambiar la configuración de pagos.</p>
      {factores === null ? <Loader2 className="size-4 animate-spin" aria-hidden /> : factores.length > 0 && !alta ? (
        <div className="space-y-2">
          <p className="text-sm text-entra">Activada.</p>
          {factores.map((f) => <Button key={f.id} variant="outline" size="sm" onClick={() => quitar(f)}>Quitar ({f.friendly_name ?? 'app'})</Button>)}
        </div>
      ) : alta ? (
        <div className="space-y-3">
          <p className="text-sm text-tinta">1. En la app autenticadora, agrega una cuenta y escanea este código.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR que entrega Supabase como imagen SVG */}
          <img src={alta.qr} alt="Código QR para la app autenticadora" className="mx-auto w-48 rounded-xl bg-white p-2" />
          <p className="break-all text-xs text-tenue">Si no puedes escanear, escribe esta clave: {alta.secreto}</p>
          <label htmlFor="codigo-alta" className="block text-sm text-tinta">2. Escribe el código que muestra la app.</label>
          <CampoCodigo id="codigo-alta" valor={codigo} onCambio={setCodigo} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => { setAlta(null); setCodigo('') }}>Cancelar</Button>
            <Button disabled={ocupado || codigo.length !== 6} onClick={verificar}>Activar</Button>
          </div>
        </div>
      ) : (
        <Button disabled={ocupado} onClick={empezar}><KeyRound className="size-4" aria-hidden />Activar verificación en dos pasos</Button>
      )}
    </section>
  )
}

/** Donde se exige: confirma la identidad con el código para subir la sesión a aal2 */
export function ConfirmarIdentidad() {
  const supabase = createClient()
  const router = useRouter()
  const [factor, setFactor] = useState<Factor | null | undefined>(undefined)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  // eslint-disable-next-line react-hooks/exhaustive-deps -- carga una vez
  useEffect(() => { supabase.auth.mfa.listFactors().then(({ data }) => setFactor(((data?.totp ?? []) as Factor[]).find((f) => f.status === 'verified') ?? null)) }, [])

  async function confirmarCodigo() {
    if (!factor || codigo.length !== 6) return
    setOcupado(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo })
    setOcupado(false)
    if (error) return toast.error('Código incorrecto')
    toast.success('Identidad confirmada')
    router.refresh()
  }

  if (factor === undefined) return null
  return (
    <section className="space-y-2 rounded-2xl bg-superficie-2 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-aviso"><ShieldCheck className="size-4" aria-hidden />Confirma tu identidad para hacer cambios</p>
      {factor ? (
        <div className="flex gap-2">
          <CampoCodigo id="codigo-identidad" valor={codigo} onCambio={setCodigo} />
          <Button disabled={ocupado || codigo.length !== 6} onClick={confirmarCodigo}>Confirmar</Button>
        </div>
      ) : (
        <p className="text-suave">Primero activa la verificación en dos pasos en <a href="/dashboard/mi-perfil#seguridad" className="text-enlace underline">Mi perfil</a>.</p>
      )}
    </section>
  )
}
