'use client'

import { useSyncExternalStore } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { activarVoz, alCambiarVoz, desactivarVoz, vozActivada } from '@/lib/voz'

/**
 * Enciende o apaga los avisos de pago en voz alta en este celular. Queda guardado: al abrir la app otra vez, la voz se
 * arma sola con el primer toque en la pantalla (el navegador no deja hablar antes de un toque).
 */
export function BotonVozPagos({ className = '', compacto = false }: { className?: string; compacto?: boolean }) {
  const voz = useSyncExternalStore(alCambiarVoz, vozActivada, () => false)
  return (
    <button type="button" aria-pressed={voz} className={`inline-flex min-h-11 items-center gap-2 text-left text-sm font-semibold text-enlace [&_svg]:shrink-0 ${className}`}
      onClick={() => { if (voz) desactivarVoz(); else activarVoz() }}>
      {voz ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
      {compacto ? (voz ? 'Desactivar voz' : 'Activar voz') : voz ? 'Avisos por voz activados en este equipo' : 'Activar avisos por voz (pagos y WhatsApp)'}
    </button>
  )
}
