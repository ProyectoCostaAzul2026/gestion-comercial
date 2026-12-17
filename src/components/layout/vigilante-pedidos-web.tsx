'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { nuevosPedidos } from '@/lib/avisos/vigilancia'

const CADA_MS = 60000
const CLAVE_VISTOS = 'pedidos-web-vistos'

/**
 * Aviso dentro de la app (administradores): cada minuto, mientras la app está a la vista, busca pedidos nuevos de la
 * página web en estado "recibido" y muestra un aviso con el botón Ver. Los pedidos que ya estaban al abrir la app no
 * avisan: los cuenta el tablero.
 */
export function VigilantePedidosWeb() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const ruta = usePathname()
  const rutaRef = useRef(ruta)
  useEffect(() => { rutaRef.current = ruta }, [ruta])
  const ocupado = useRef(false)
  const apagado = useRef(false)

  const revisar = useCallback(async () => {
    if (ocupado.current || apagado.current || document.visibilityState === 'hidden') return
    ocupado.current = true
    try {
      const { data, error } = await supabase.from('pedidos_web').select('id, codigo, tipo, nombre')
        .eq('estado', 'recibido').order('creado_en', { ascending: false }).limit(50)
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') apagado.current = true
        return
      }
      let vistos: string[] | null = null
      try { const v = sessionStorage.getItem(CLAVE_VISTOS); vistos = v ? JSON.parse(v) as string[] : null } catch { /* sin almacenamiento */ }
      const { nuevos, ids } = nuevosPedidos(vistos, data ?? [])
      try { sessionStorage.setItem(CLAVE_VISTOS, JSON.stringify(ids)) } catch { /* sin almacenamiento */ }
      if (nuevos.length === 0) return
      const enPedidos = rutaRef.current?.startsWith('/dashboard/pedidos-web') ?? false
      if (enPedidos) router.refresh()
      const titulo = nuevos.length === 1
        ? `${nuevos[0].tipo === 'cotizacion' ? 'Cotización nueva' : 'Pedido nuevo'} de la página web`
        : `${nuevos.length} pedidos nuevos de la página web`
      const descripcion = nuevos.length === 1 ? `${nuevos[0].codigo}, ${nuevos[0].nombre.split(' ')[0]}` : nuevos.map(p => p.codigo).join(', ')
      toast.info(titulo, {
        description: descripcion,
        duration: 15000,
        action: enPedidos ? undefined : { label: 'Ver', onClick: () => router.push('/dashboard/pedidos-web') },
      })
    } finally {
      ocupado.current = false
    }
  }, [supabase, router])

  useEffect(() => {
    revisar()
    const t = setInterval(revisar, CADA_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') revisar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [revisar])

  return null
}
