'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { nuevosPedidos } from '@/lib/avisos/vigilancia'
import { anunciar, vozActivada } from '@/lib/voz'

const CADA_MS = 20000
const CLAVE_ASESOR = 'whatsapp-asesor-vistos'
const CLAVE_MIAS = 'whatsapp-mias-vistas'

interface Pedido { id: string; nombre: string | null }

/**
 * Mientras la app está a la vista, avisa a todo el equipo cuando un cliente de WhatsApp pide un asesor y nadie lo ha
 * tomado, y a quien atiende una conversación cuando el cliente le escribe. Con la voz activada lo dice en voz alta.
 * Lo que ya estaba al abrir la app no avisa. En la bandeja no avisa: allí se ve.
 */
export function VigilanteWhatsApp({ usuarioId }: { usuarioId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const ruta = usePathname()
  const rutaRef = useRef(ruta)
  useEffect(() => { rutaRef.current = ruta }, [ruta])
  const ocupado = useRef(false)
  const apagado = useRef(false)

  const leer = (clave: string) => { try { const v = sessionStorage.getItem(clave); return v ? JSON.parse(v) as string[] : null } catch { return null } }
  const guardar = (clave: string, ids: string[]) => { try { sessionStorage.setItem(clave, JSON.stringify(ids.slice(0, 200))) } catch { /* sin almacenamiento */ } }

  const revisar = useCallback(async () => {
    if (ocupado.current || apagado.current || document.visibilityState === 'hidden') return
    ocupado.current = true
    try {
      const { data, error } = await supabase.from('asistente_conversaciones')
        .select('telefono, nombre, atendida_por, pide_asesor_en, ultimo_entrante_en, humano_hasta')
        .or(`pide_asesor_en.not.is.null,atendida_por.eq.${usuarioId}`)
        .order('ultimo_mensaje_en', { ascending: false }).limit(50)
      if (error) {
        // Sin la migración bandeja_whatsapp (o sin permiso de lectura) se apaga en silencio
        if (['42P01', '42703', 'PGRST205'].includes(error.code ?? '')) apagado.current = true
        return
      }
      const filas = (data ?? []) as { telefono: string; nombre: string | null; atendida_por: string | null; pide_asesor_en: string | null; ultimo_entrante_en: string | null; humano_hasta: string | null }[]
      const enBandeja = rutaRef.current === '/dashboard/whatsapp'
      // Piden asesor y nadie la tomó: la clave es el número y la hora en que lo pidió
      const piden = filas.filter((f) => f.pide_asesor_en && !f.atendida_por).map((f): Pedido => ({ id: `${f.telefono}|${f.pide_asesor_en}`, nombre: f.nombre }))
      const a = nuevosPedidos<Pedido>(leer(CLAVE_ASESOR), piden)
      guardar(CLAVE_ASESOR, a.ids)
      // Mías: la clave es el número y la hora del último mensaje del cliente
      const mias = filas.filter((f) => f.atendida_por === usuarioId && f.ultimo_entrante_en).map((f): Pedido => ({ id: `${f.telefono}|${f.ultimo_entrante_en}`, nombre: f.nombre }))
      const m = nuevosPedidos<Pedido>(leer(CLAVE_MIAS), mias)
      guardar(CLAVE_MIAS, m.ids)
      if (enBandeja) return
      const ver = { label: 'Ver', onClick: () => router.push('/dashboard/whatsapp') }
      for (const p of a.nuevos) {
        toast.warning('Un cliente pide un asesor por WhatsApp', { description: p.nombre ?? 'Sin nombre', duration: 20000, action: ver })
        if (vozActivada()) anunciar('Un cliente pide un asesor por WhatsApp')
      }
      for (const p of m.nuevos) {
        toast.info('Mensaje nuevo en WhatsApp', { description: `${p.nombre ?? 'Un cliente'} te escribió.`, duration: 15000, action: ver })
        if (vozActivada()) anunciar('Tienes un mensaje nuevo en WhatsApp')
      }
    } finally {
      ocupado.current = false
    }
  }, [supabase, router, usuarioId])

  useEffect(() => {
    revisar()
    const t = setInterval(revisar, CADA_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [revisar])

  return null
}
