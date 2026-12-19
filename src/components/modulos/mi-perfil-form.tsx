'use client'

import { KeyRound, Mail, Phone } from 'lucide-react'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SelectorTema } from '@/components/tema/selector-tema'
import type { Tema } from '@/lib/tema'

interface Perfil {
  id: string
  nombre_completo: string
  email: string | null
  telefono: string | null
  rol: string
  foto_url: string | null
}

export function MiPerfilForm({ perfil, temaInicial, children }: { children: React.ReactNode; perfil: Perfil; temaInicial: Tema }) {
  const [passwordActual, setPasswordActual] = useState('')
  const [passwordNueva, setPasswordNueva] = useState('')
  const [passwordConfirmar, setPasswordConfirmar] = useState('')
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const [loading, setLoading] = useState(false)

  const handleCambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setExito('')

    if (passwordNueva.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres')
      return
    }
    if (passwordNueva !== passwordConfirmar) {
      setError('Las contraseñas nuevas no coinciden')
      return
    }
    if (!perfil.email) {
      setError('No se encontró el correo de tu cuenta')
      return
    }

    setLoading(true)
    const supabase = createClient()

    // Reautenticar con la contraseña actual antes de cambiarla
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: perfil.email,
      password: passwordActual,
    })

    if (authError) {
      setLoading(false)
      setError('La contraseña actual es incorrecta')
      return
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: passwordNueva })
    setLoading(false)

    if (updateError) {
      setError('Error al actualizar la contraseña: ' + updateError.message)
      return
    }

    setExito('Contraseña actualizada correctamente')
    setPasswordActual('')
    setPasswordNueva('')
    setPasswordConfirmar('')
  }

  const iniciales = perfil.nombre_completo
    .split(' ')
    .slice(0, 2)
    .map(n => n[0])
    .join('')
    .toUpperCase()

  const inputCls = 'w-full rounded-xl border border-linea bg-superficie-2 px-4 py-3 text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25 focus:outline-none'
  const labelCls = 'mb-1 block text-sm font-semibold text-suave'

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <section aria-label="Información de la cuenta" className="overflow-hidden rounded-2xl border border-linea bg-superficie">
          <div className="flex items-center gap-4 bg-linear-to-br from-[#10598d] to-[#092541] p-5 text-white">
            {perfil.foto_url ? (
              <img src={perfil.foto_url} alt="" className="size-16 shrink-0 rounded-full border-2 border-[#ffdf16] object-cover" />
            ) : (
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#ffdf16] font-display text-2xl font-bold text-[#092541]">{iniciales}</span>
            )}
            <div>
              <h2 className="text-2xl leading-tight font-bold wrap-anywhere">{perfil.nombre_completo}</h2>
              <p className="mt-1 text-sm font-semibold text-[#ffdf16]">{perfil.rol === 'administrador' ? 'Administrador' : 'Empleado'}</p>
            </div>
          </div>
          <dl className="divide-y divide-linea px-5 text-sm">
            {[
              { titulo: 'Correo', valor: perfil.email, icono: Mail },
              { titulo: 'Teléfono', valor: perfil.telefono, icono: Phone },
            ].map(({ titulo, valor, icono: Icono }) => (
              <div key={titulo} className="relative py-3 pl-8">
                <dt className="text-suave">
                  <Icono aria-hidden className="absolute top-1/2 left-0 size-5 -translate-y-1/2 text-enlace" />
                  {titulo}
                </dt>
                <dd className="font-semibold wrap-anywhere text-tinta">{valor || 'Sin registrar'}</dd>
              </div>
            ))}
          </dl>
        </section>
        <SelectorTema temaInicial={temaInicial} />
      </div>
      <div className="min-w-0 space-y-4">
        <div id="seguridad" className="scroll-mt-16">{children}</div>
        <details className="group rounded-2xl border border-linea bg-superficie">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 font-bold text-tinta [&::-webkit-details-marker]:hidden">
            <KeyRound className="size-5" aria-hidden />Cambiar contraseña
            <span aria-hidden className="ml-auto text-xl text-enlace group-open:rotate-45">+</span>
          </summary>
          <form onSubmit={handleCambiarPassword} className="space-y-4 px-4 pb-4">
            <div>
              <label htmlFor="clave-actual" className={labelCls}>Contraseña actual</label>
              <input id="clave-actual"
                type="password"
                required
                value={passwordActual}
                onChange={(e) => setPasswordActual(e.target.value)}
                className={inputCls}
                placeholder="********"
              />
            </div>

            <div>
              <label htmlFor="clave-nueva" className={labelCls}>Nueva contraseña</label>
              <input id="clave-nueva"
                type="password"
                required
                value={passwordNueva}
                onChange={(e) => setPasswordNueva(e.target.value)}
                className={inputCls}
                placeholder="Mínimo 8 caracteres"
              />
            </div>

            <div>
              <label htmlFor="clave-repetir" className={labelCls}>Confirmar nueva contraseña</label>
              <input id="clave-repetir"
                type="password"
                required
                value={passwordConfirmar}
                onChange={(e) => setPasswordConfirmar(e.target.value)}
                className={inputCls}
                placeholder="Repite la nueva contraseña"
              />
            </div>

            {error && <p className="text-sm text-sale">{error}</p>}
            {exito && <p className="text-sm text-emerald-400">{exito}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-brand-yellow px-4 py-3 text-sm font-bold text-steel-900 transition-colors hover:brightness-95 disabled:opacity-50"
            >
              {loading ? 'Guardando...' : 'Actualizar contraseña'}
            </button>
          </form>
        </details>
      </div>
    </div>
  )
}