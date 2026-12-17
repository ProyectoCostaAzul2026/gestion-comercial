import { redirect } from 'next/navigation'
import { ShieldAlert } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Flexometro } from '../login/flexometro'

const avisos = {
  consulta: ['No pudimos verificar tu acceso', 'Comprueba tu conexión y vuelve a intentarlo. Tu sesión sigue abierta.'],
  perfil: ['Falta completar tu perfil', 'Pide a quien administra la tienda que revise tu cuenta y tu rol. Cuando estén listos, puedes volver a intentar entrar.'],
  desactivada: ['Cuenta desactivada', 'Consulta con quien administra la tienda antes de volver a entrar.'],
  salida: ['No pudimos cerrar la sesión', 'Comprueba la conexión y vuelve a intentarlo antes de dejar este dispositivo.'],
}

async function salir() {
  'use server'
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  redirect(error ? '/acceso?motivo=salida' : '/login')
}

export default async function Acceso({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams
  const [titulo, mensaje] = avisos[motivo === 'perfil' || motivo === 'desactivada' || motivo === 'salida' ? motivo : 'consulta']
  return (
    <main className="acceso">
      <div className="acceso-panel">
        <div className="acceso-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-costa-azul.webp" alt="Ferroeléctricos Costa Azul" width={780} height={260} />
        </div>
        <div className="acceso-formulario">
          <Flexometro />
          <div className="mb-2 flex items-center gap-2 font-semibold text-suave">
            <ShieldAlert className="size-5" aria-hidden /> Costa Azul Gestión
          </div>
          <h1 className="text-[32px] font-bold leading-tight">{titulo}</h1>
          <p className="mb-6 mt-3 text-suave">{mensaje}</p>
          <form action={salir} className="grid gap-3">
            <a href="/dashboard" className="grid min-h-14 place-items-center rounded-xl bg-accion text-lg font-bold text-sobre-accion">Volver a intentar</a>
            <button type="submit" className="min-h-12 rounded-xl border border-linea-fuerte font-semibold">Cerrar sesión en este dispositivo</button>
          </form>
        </div>
      </div>
    </main>
  )
}
