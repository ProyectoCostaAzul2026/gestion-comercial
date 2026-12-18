'use client'

// Pide a cada persona del equipo aceptar la versión vigente de las políticas del sistema (datos del equipo, uso y
// confidencialidad). No deja usar el sistema hasta aceptar, salvo en la página donde se leen.

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { toast } from '@/lib/avisos'
import { VERSION_POLITICAS_SISTEMA } from '@/lib/legal'

export function AceptarPoliticas() {
  const ruta = usePathname()
  const router = useRouter()
  const [ocupado, setOcupado] = useState(false)
  const [hecho, setHecho] = useState(false)
  if (hecho || ruta === '/dashboard/legal') return null

  async function aceptar() {
    setOcupado(true)
    const { error } = await createClient().rpc('aceptar_politicas_sistema', { p_version: VERSION_POLITICAS_SISTEMA })
    setOcupado(false)
    if (error) return toast.error('No se guardó', { description: error.message })
    setHecho(true)
    router.refresh()
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-politicas" className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-fondo p-5 shadow-xl">
        <h2 id="titulo-politicas" className="flex items-center gap-2 text-lg font-bold text-tinta"><ShieldCheck className="size-5" aria-hidden />Políticas del sistema</h2>
        <p className="text-sm text-suave">Antes de seguir, lee y acepta cómo usamos tus datos, las reglas de uso del sistema y la confidencialidad de la información del negocio y de los clientes.</p>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/dashboard/legal" className="flex h-11 items-center justify-center rounded-xl border border-linea text-sm font-semibold text-tinta">Leer</Link>
          <Button className="h-11" disabled={ocupado} onClick={aceptar}>Leí y acepto</Button>
        </div>
      </div>
    </div>
  )
}
