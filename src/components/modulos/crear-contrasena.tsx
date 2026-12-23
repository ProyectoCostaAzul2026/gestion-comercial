'use client'

import { useActionState, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { crearContrasena } from '@/app/actions/empleados'

const CAMPO = 'h-[52px] w-full rounded-[10px] border border-linea-fuerte bg-superficie px-3.5 text-[17px] text-tinta placeholder:text-tenue focus:border-accion focus:outline-none focus:ring-3 focus:ring-accion/30'
const ETIQUETA = 'mb-1.5 block text-sm font-semibold text-suave'

export function CrearContrasena({ codigo, nombre, email }: { codigo: string; nombre: string; email: string }) {
  const [estado, enviar, guardando] = useActionState(crearContrasena.bind(null, codigo), null)
  // Controlados: React limpia el formulario después de cada envío, y con un error habría que escribir todo otra vez
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [ver, setVer] = useState(false)
  return (
    <form action={enviar} className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-[32px] font-bold leading-tight">Hola, {nombre.trim().split(/\s+/)[0]}</h1>
        <p className="text-base text-suave">Escribe la contraseña que vas a usar y entras al sistema.</p>
      </div>
      <div>
        <label htmlFor="correo" className={ETIQUETA}>Tu correo para entrar</label>
        <input id="correo" type="email" autoComplete="username" readOnly value={email} className={`${CAMPO} bg-superficie-2 text-suave`} />
      </div>
      <div>
        <label htmlFor="clave" className={ETIQUETA}>Contraseña</label>
        <div className="relative">
          <input id="clave" name="clave" type={ver ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={clave}
            onChange={e => setClave(e.target.value)} className={`${CAMPO} pr-13`} placeholder="Mínimo 8 caracteres" />
          <button type="button" onClick={() => setVer(v => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'}
            className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-suave hover:text-tinta">
            {ver ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </button>
        </div>
      </div>
      <div>
        <label htmlFor="repetida" className={ETIQUETA}>Repite la contraseña</label>
        <input id="repetida" name="repetida" type={ver ? 'text' : 'password'} required autoComplete="new-password" value={repetida}
          onChange={e => setRepetida(e.target.value)} className={CAMPO} />
      </div>
      {estado?.error && <p role="alert" className="rounded-xl bg-superficie px-4 py-3 text-[15px] text-sale">{estado.error}</p>}
      <button type="submit" disabled={guardando} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion transition hover:brightness-105 active:scale-[.99] disabled:opacity-60">
        {guardando ? 'Entrando…' : 'Guardar y entrar'}
      </button>
    </form>
  )
}
