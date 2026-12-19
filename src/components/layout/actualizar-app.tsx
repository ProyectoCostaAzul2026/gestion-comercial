'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { actualizarApp, consultarVersion, hayVersionNueva } from '@/lib/version-app'

// Marca de esta versión (next.config.ts la pone al construir)
const VERSION_APP: string = process.env.VERSION_APP ?? ''
const CADA_MS = 10 * 60 * 1000
const CLAVE_AVISADA = 'version-nueva-avisada'

/**
 * Recarga con la versión nueva. En una tarea (vender, cotizar, caja, un formulario) pregunta antes: lo que no se ha
 * guardado se pierde al recargar.
 */
export async function pedirActualizar(enTarea: boolean, alEmpezar?: () => void) {
  if (enTarea) {
    const ok = await confirmar({
      titulo: 'Actualizar la app',
      mensaje: 'La app se recarga con la versión más reciente. Si tienes una venta o un formulario sin guardar, termínalo primero.',
      textoConfirmar: 'Actualizar',
    })
    if (!ok) return
  }
  alEmpezar?.()
  await actualizarApp()
}

/**
 * Revisa al abrir, al volver a la app y cada 10 minutos si hay una versión nueva publicada. La primera vez que la
 * encuentra en la sesión, avisa con el botón «Actualizar».
 */
export function useVersionNueva(enTarea: boolean): boolean {
  const [nueva, setNueva] = useState(false)
  const tareaRef = useRef(enTarea)
  useEffect(() => { tareaRef.current = enTarea }, [enTarea])

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    let vivo = true
    const revisar = async () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return
      const v = await consultarVersion()
      if (!vivo || !hayVersionNueva(VERSION_APP, v)) return
      setNueva(true)
      let avisada = false
      try { avisada = sessionStorage.getItem(CLAVE_AVISADA) === v; sessionStorage.setItem(CLAVE_AVISADA, v!) } catch { /* sin almacenamiento */ }
      if (!avisada) {
        toast.info('Hay una versión nueva de la app', {
          description: 'Actualiza para tener los últimos cambios.',
          duration: 60000,
          action: { label: 'Actualizar', onClick: () => { pedirActualizar(tareaRef.current) } },
        })
      }
    }
    revisar()
    const t = setInterval(revisar, CADA_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { vivo = false; clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [])
  return nueva
}

/** Botón del menú (lateral del computador y panel «Más» del celular), junto a Salir */
export function BotonActualizarApp({ nueva, enTarea, lateral = false }: { nueva: boolean; enTarea: boolean; lateral?: boolean }) {
  const [actualizando, setActualizando] = useState(false)
  return (
    <button type="button" disabled={actualizando}
      onClick={() => { pedirActualizar(enTarea, () => setActualizando(true)) }}
      className={`mt-1 flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] font-medium transition-colors ${
        lateral ? 'text-sidebar-foreground hover:bg-white/5 hover:text-white' : 'text-suave hover:bg-velo/5 hover:text-tinta active:bg-velo/10'}`}>
      <RefreshCw size={20} strokeWidth={1.75} className={`shrink-0 ${actualizando ? 'animate-spin' : ''}`} aria-hidden />
      <span className="flex-1 text-left">{actualizando ? 'Actualizando…' : 'Actualizar la app'}</span>
      {nueva && !actualizando && (
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${lateral ? 'bg-letrero text-tinta-fija' : 'bg-accion text-sobre-accion'}`}>Nueva versión</span>
      )}
    </button>
  )
}
