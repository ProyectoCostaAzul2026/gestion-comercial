'use client'

import { Flexometro } from './flexometro'
import { use, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Parametros = { motivo?: string; error?: string; recuperar?: string }

export default function LoginPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { motivo, error, recuperar } = use(searchParams)
  const aviso = motivo === 'cuenta_desactivada'
    ? 'Esta cuenta está desactivada. Consulta con la persona que administra la tienda.'
    : error === 'perfil_no_encontrado'
      ? 'Tu cuenta no tiene un perfil configurado todavía. Pídele a un administrador que revise tu usuario.'
      : ''
  const enlaceVencido = error === 'enlace_invalido'
  const recuperarClave = enlaceVencido || recuperar === '1'
  return (
    <FormularioAcceso
      key={aviso || (enlaceVencido ? 'vencido' : recuperarClave ? 'recuperar' : 'login')}
      aviso={aviso}
      recuperar={recuperarClave}
      enlaceVencido={enlaceVencido}
    />
  )
}

function FormularioAcceso({ aviso, recuperar, enlaceVencido }: {
  aviso: string
  recuperar: boolean
  enlaceVencido: boolean
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(aviso)
  const [loading, setLoading] = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [modoRecuperar, setModoRecuperar] = useState(recuperar)
  const [recuperarEmail, setRecuperarEmail] = useState('')
  const [recuperarMsg, setRecuperarMsg] = useState(enlaceVencido ? 'El enlace venció o ya se usó. Escribe tu correo para recibir uno nuevo.' : '')
  const [recuperarLoading, setRecuperarLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError('El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.')
      setLoading(false)
      return
    }

    router.replace('/dashboard')
  }

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault()
    setRecuperarMsg('')
    setRecuperarLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(recuperarEmail, {
      // La dirección de esta misma app (no depende de una variable de entorno que puede faltar o estar mal)
      redirectTo: `${window.location.origin}/auth/confirm`,
    })

    setRecuperarLoading(false)

    if (error) {
      setRecuperarMsg('No pudimos enviar el correo. Comprueba tu conexión y vuelve a intentarlo.')
      return
    }

    setRecuperarMsg('Si el correo existe, te enviamos un enlace. Si no te llega en unos minutos, pídele al administrador un enlace para crear tu contraseña: lo genera desde tu ficha en Empleados.')
  }

  const inputCls = 'h-[52px] w-full rounded-[10px] border border-linea-fuerte bg-superficie px-3.5 text-[17px] text-tinta placeholder:text-tenue focus:border-accion focus:outline-none focus:ring-3 focus:ring-accion/30'
  const labelCls = 'mb-1.5 block text-sm font-semibold text-suave'
  const botonCls = 'h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion transition hover:brightness-105 active:scale-[.99] disabled:opacity-60'

  return (
    <main className="acceso">
      <div className="acceso-panel">
        <div className="acceso-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-costa-azul.webp" alt="Ferroeléctricos Costa Azul" width={1200} height={400} />
        </div>
        <div className="acceso-formulario">
          <Flexometro />
          {modoRecuperar ? (
            <form onSubmit={handleRecuperar} className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-[32px] font-bold leading-tight">Recupera tu contraseña</h1>
                <p className="text-base text-suave">Te enviamos un enlace al correo para crear una nueva.</p>
              </div>
              <div>
                <label htmlFor="correo-recuperar" className={labelCls}>Correo</label>
                <input id="correo-recuperar" type="email" name="email" spellCheck={false} required autoComplete="email" value={recuperarEmail}
                  onChange={(e) => setRecuperarEmail(e.target.value)} className={inputCls} placeholder="nombre@correo.com" />
              </div>
              {recuperarMsg && <p role="status" className="rounded-xl bg-superficie px-4 py-3 text-[15px] text-tinta">{recuperarMsg}</p>}
              <button type="submit" disabled={recuperarLoading} className={botonCls}>
                {recuperarLoading ? 'Enviando…' : 'Enviar enlace'}
              </button>
              <button type="button" onClick={() => { setModoRecuperar(false); setRecuperarMsg('') }}
                className="mx-auto block h-12 px-3 text-base font-semibold text-enlace">
                Volver a ingresar
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-[32px] font-bold leading-tight">Costa Azul Gestión</h1>
                <p className="text-base text-suave">Ingresa con tu correo y contraseña.</p>
              </div>
              <div>
                <label htmlFor="correo" className={labelCls}>Correo</label>
                <input id="correo" type="email" name="email" spellCheck={false} required autoComplete="email" value={email}
                  onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="nombre@correo.com" />
              </div>
              <div>
                <label htmlFor="clave" className={labelCls}>Contraseña</label>
                <div className="relative">
                  <input id="clave" name="password" type={verClave ? 'text' : 'password'} required autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} className={`${inputCls} pr-14`} />
                  <button type="button" onClick={() => setVerClave(v => !v)} aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-0.5 top-0.5 flex size-12 items-center justify-center rounded-lg text-suave hover:text-tinta">
                    {verClave ? <EyeOff className="size-[22px]" strokeWidth={1.75} /> : <Eye className="size-[22px]" strokeWidth={1.75} />}
                  </button>
                </div>
              </div>
              {error && <p role="alert" className="rounded-xl bg-[color-mix(in_oklab,var(--sale)_13%,transparent)] px-4 py-3 text-[15px] text-tinta">{error}</p>}
              <button type="submit" disabled={loading} className={botonCls}>
                {loading ? 'Entrando…' : 'Entrar'}
              </button>
              <button type="button" onClick={() => { setModoRecuperar(true); setRecuperarEmail(email) }}
                className="mx-auto block h-12 px-3 text-base font-semibold text-enlace">
                Olvidé mi contraseña
              </button>
            </form>
          )}
          <p className="mt-5 text-center text-sm text-suave">Ferroeléctricos Costa Azul, Bogotá</p>
        </div>
      </div>
    </main>
  )
}
