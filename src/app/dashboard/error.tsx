'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const [cerrandoSesion, setCerrandoSesion] = useState(false)

  useEffect(() => {
    console.error('Error en el dashboard:', error)
  }, [error])

  const handleCerrarSesion = async () => {
    setCerrandoSesion(true)
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
    } finally {
      window.location.replace(new URL('/login', window.location.origin))
    }
  }

  return (
    <div className="flex min-h-[60dvh] items-center justify-center px-4 text-tinta">
      <div className="w-full max-w-md space-y-5 rounded-2xl bg-superficie p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-red/15 text-sale">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" /></svg>
        </div>
        <div>
          <h1 className="font-display text-xl font-bold">No pudimos cargar la página</h1>
          <p className="mt-2 text-sm text-suave">
            Comprueba tu conexión y vuelve a intentarlo para ver la información completa.
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => retry()}
            className="w-full rounded-xl min-h-12 bg-accion px-4 py-3 text-base font-bold text-sobre-accion hover:brightness-95"
          >
            Intentar de nuevo
          </button>
          <button
            type="button"
            onClick={handleCerrarSesion}
            disabled={cerrandoSesion}
            className="min-h-12 w-full rounded-xl border border-linea-fuerte bg-transparent px-4 py-3 text-sm font-bold text-tinta hover:bg-velo/5 disabled:opacity-50"
          >
            {cerrandoSesion ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </div>
    </div>
  )
}