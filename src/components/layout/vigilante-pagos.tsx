'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { nuevosPedidos } from '@/lib/avisos/vigilancia'
import { anunciar, textoPagoRecibido, vozActivada } from '@/lib/voz'

const CADA_MS = 20000
const CLAVE_VISTOS = 'pagos-web-vistos'
const CLAVE_TARDIOS = 'cobros-tardios-vistos'

interface PagoWeb { id: string; codigo: string; pago_monto: number | null; pago_metodo: string | null }
interface CobroTardio { id: string; monto: number; nota: string | null }

/**
 * Avisa a todo el personal, mientras la app está a la vista, los pagos en línea que Wompi confirmó (evento firmado) para
 * pedidos de la página web: aviso en pantalla y, si la voz está activada en este celular, lo dice en voz alta. Solo
 * cuenta lo que la base marcó como aprobado: nunca un pantallazo ni un mensaje. A los administradores también les avisa
 * los cobros del mostrador que se pagaron después de cancelados o vencidos (quedan para revisar). Lo que ya estaba al
 * abrir la app no avisa.
 */
export function VigilantePagos({ admin }: { admin: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const ruta = usePathname()
  const rutaRef = useRef(ruta)
  useEffect(() => { rutaRef.current = ruta }, [ruta])
  const ocupado = useRef(false)
  const apagado = useRef({ web: false, mostrador: false })

  const leerVistos = (clave: string) => {
    try { const v = sessionStorage.getItem(clave); return v ? JSON.parse(v) as string[] : null } catch { return null }
  }
  const guardarVistos = (clave: string, ids: string[]) => {
    try { sessionStorage.setItem(clave, JSON.stringify(ids.slice(0, 200))) } catch { /* sin almacenamiento */ }
  }

  const revisar = useCallback(async () => {
    if (ocupado.current || document.visibilityState === 'hidden') return
    ocupado.current = true
    try {
      const desde = new Date(Date.now() - 6 * 3600 * 1000).toISOString()
      if (!apagado.current.web) {
        const { data, error } = await supabase.from('pedidos_web').select('id, codigo, pago_monto, pago_metodo')
          .eq('pago_estado', 'aprobado').gte('pago_actualizado_en', desde).order('pago_actualizado_en', { ascending: false }).limit(50)
        if (error) {
          // Sin la migración pagos_en_linea (columna o tabla faltante) se apaga en silencio
          if (['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code ?? '')) apagado.current.web = true
        } else {
          const { nuevos, ids } = nuevosPedidos<PagoWeb>(leerVistos(CLAVE_VISTOS), (data ?? []) as PagoWeb[])
          guardarVistos(CLAVE_VISTOS, ids)
          for (const p of nuevos) {
            const texto = textoPagoRecibido(Number(p.pago_monto ?? 0), null, 'web')
            toast.success('Pago en línea confirmado', {
              description: `${p.codigo}: ${texto}. Confirmado por Wompi.`,
              duration: 20000,
              action: rutaRef.current?.startsWith('/dashboard/pedidos-web') ? undefined : { label: 'Ver', onClick: () => router.push('/dashboard/pedidos-web') },
            })
            if (vozActivada()) anunciar(texto)
          }
          if (nuevos.length > 0 && rutaRef.current?.startsWith('/dashboard/pedidos-web')) router.refresh()
        }
      }
      if (admin && !apagado.current.mostrador) {
        const { data, error } = await supabase.from('cobros_mostrador').select('id, monto, nota')
          .eq('estado', 'aprobado').is('venta_id', null).not('nota', 'is', null).gte('creado_en', desde).order('creado_en', { ascending: false }).limit(50)
        if (error) {
          if (['42P01', 'PGRST205'].includes(error.code ?? '')) apagado.current.mostrador = true
        } else {
          const { nuevos, ids } = nuevosPedidos<CobroTardio>(leerVistos(CLAVE_TARDIOS), (data ?? []) as CobroTardio[])
          guardarVistos(CLAVE_TARDIOS, ids)
          for (const c of nuevos) {
            toast.warning('Cobro del mostrador pagado tarde', {
              description: `${textoPagoRecibido(Number(c.monto), null)}. ${c.nota ?? ''} Revisa si se registró la venta.`,
              duration: 30000,
            })
          }
        }
      }
    } finally {
      ocupado.current = false
    }
  }, [supabase, router, admin])

  useEffect(() => {
    revisar()
    const t = setInterval(revisar, CADA_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [revisar])

  return null
}
