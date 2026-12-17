'use client'

import { useEffect, useMemo, useState } from 'react'
import { BellRing, BellOff, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import {
  claveABytes, navegadorSoportaAvisos, nombreDispositivo, pedirClavePublica, RUTA_SW_AVISOS, type EstadoAvisos,
} from '@/lib/avisos/navegador'

async function leerEstado(): Promise<{ estado: EstadoAvisos; clave: string | null }> {
  if (!navegadorSoportaAvisos()) return { estado: 'sin_soporte', clave: null }
  const clave = await pedirClavePublica()
  if (!clave) return { estado: 'no_disponible', clave: null }
  if (Notification.permission === 'denied') return { estado: 'bloqueado', clave }
  const registro = await navigator.serviceWorker.getRegistration(RUTA_SW_AVISOS)
  const suscripcion = await registro?.pushManager.getSubscription()
  return { estado: suscripcion ? 'activo' : 'inactivo', clave }
}

/** Activar o desactivar en este aparato los avisos de pedidos nuevos de la página web (solo administradores) */
export function AvisosCelular() {
  const supabase = useMemo(() => createClient(), [])
  const [estado, setEstado] = useState<EstadoAvisos>('cargando')
  const [ocupado, setOcupado] = useState(false)
  const [clave, setClave] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    leerEstado()
      .catch(() => ({ estado: 'sin_soporte' as EstadoAvisos, clave: null }))
      .then(r => { if (vivo) { setEstado(r.estado); setClave(r.clave) } })
    return () => { vivo = false }
  }, [])

  async function activar() {
    if (!clave) { setEstado('no_disponible'); return }
    setOcupado(true)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') { setEstado(permiso === 'denied' ? 'bloqueado' : 'inactivo'); return }
      const registro = await navigator.serviceWorker.register(RUTA_SW_AVISOS)
      await navigator.serviceWorker.ready
      const suscripcion = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) })
      const datos = suscripcion.toJSON()
      const { error } = await supabase.rpc('guardar_suscripcion_push', {
        p_endpoint: datos.endpoint ?? suscripcion.endpoint,
        p_p256dh: datos.keys?.p256dh ?? '',
        p_auth: datos.keys?.auth ?? '',
        p_dispositivo: nombreDispositivo(navigator.userAgent),
      })
      if (error) { await suscripcion.unsubscribe(); throw error }
      setEstado('activo')
      toast.success('Avisos activados en este aparato', { description: 'Te llegará un aviso con cada pedido nuevo de la página.' })
    } catch (e) {
      toast.error('No se pudieron activar los avisos', { description: (e as Error).message })
    } finally { setOcupado(false) }
  }

  async function desactivar() {
    setOcupado(true)
    try {
      const registro = await navigator.serviceWorker.getRegistration(RUTA_SW_AVISOS)
      const suscripcion = await registro?.pushManager.getSubscription()
      if (suscripcion) {
        await supabase.rpc('quitar_suscripcion_push', { p_endpoint: suscripcion.endpoint })
        await suscripcion.unsubscribe()
      }
      setEstado('inactivo')
      toast.info('Avisos desactivados en este aparato')
    } catch (e) {
      toast.error('No se pudieron desactivar los avisos', { description: (e as Error).message })
    } finally { setOcupado(false) }
  }

  async function probar() {
    setOcupado(true)
    try {
      const r = await fetch('/api/avisos/prueba', { method: 'POST' })
      const datos = await r.json().catch(() => ({})) as { estado?: string; enviados?: number }
      if (r.status === 503) toast.info('Los avisos no están disponibles todavía', { description: 'Falta configurar las claves de avisos en el servidor.' })
      else if (!r.ok) toast.error('No se pudo enviar el aviso de prueba')
      else if (!datos.enviados) toast.info('No hay aparatos con avisos activos', { description: 'Activa los avisos y vuelve a probar.' })
      else toast.success('Aviso de prueba enviado', { description: 'Debe llegar en unos segundos.' })
    } finally { setOcupado(false) }
  }

  const texto: Record<EstadoAvisos, string> = {
    cargando: 'Revisando este aparato…',
    sin_soporte: 'Este navegador no recibe avisos. En iPhone, agrega el sistema a la pantalla de inicio y ábrelo desde ahí.',
    no_disponible: 'No disponible todavía: el servidor de avisos no está listo.',
    bloqueado: 'Los avisos están bloqueados para este sitio. Permítelos en la configuración del navegador.',
    activo: 'Activos en este aparato. Te llega un aviso con cada pedido nuevo de la página.',
    inactivo: 'Recibe un aviso en este aparato cada vez que entra un pedido de la página.',
  }

  return (
    <section className="rounded-2xl border border-linea bg-superficie p-4" aria-label="Avisos de pedidos nuevos">
      <div className="flex flex-wrap items-start gap-3">
        {estado === 'activo' ? <BellRing className="mt-0.5 size-5 text-brand-blue" aria-hidden /> : <BellOff className="mt-0.5 size-5 text-suave" aria-hidden />}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-tinta">Avisos en este aparato</h2>
          <p className="text-sm text-suave">{texto[estado]}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {estado === 'inactivo' && <Button size="sm" onClick={activar} disabled={ocupado}>Activar avisos</Button>}
          {estado === 'activo' && (
            <>
              <Button size="sm" variant="outline" onClick={probar} disabled={ocupado}>Enviar aviso de prueba</Button>
              <Button size="sm" variant="ghost" onClick={desactivar} disabled={ocupado}>Desactivar</Button>
            </>
          )}
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 border-t border-linea pt-3 text-xs text-suave">
        <MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>Aviso por WhatsApp: no disponible todavía. Necesita la API de WhatsApp Business, que es de pago.</span>
      </p>
    </section>
  )
}
