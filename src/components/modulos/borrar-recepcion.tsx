'use client'

import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { BUCKET_FACTURAS } from '@/lib/adjuntos-factura'
import { useNavegacion } from '@/lib/navegacion'
import { createClient } from '@/lib/supabase/client'
import { confirmar } from '@/components/ui/confirmar'

/**
 * Borrar una recepción (solo administrador, eliminar_recepcion). Terminada: se va solo la recepción y lo registrado queda.
 * Incompleta: no se guarda ningún cambio (stock, precios, costos y factura vuelven a como estaban).
 */
export function BorrarRecepcion({ recepcionId, terminada, unidades, preciosAprobados }: {
  recepcionId: string
  terminada: boolean
  /** Lo que esta recepción ya metió al inventario */
  unidades: number
  preciosAprobados: boolean
}) {
  const supabase = useMemo(() => createClient(), [])
  const { volver } = useNavegacion()
  const [borrando, setBorrando] = useState(false)

  const borrar = async () => {
    const si = await confirmar(terminada
      ? { titulo: '¿Borrar esta recepción?', mensaje: 'Se borra solo la recepción. El stock, los precios, los costos y la factura del proveedor quedan como están.', tono: 'peligro', textoConfirmar: 'Borrar' }
      : {
          titulo: '¿Borrar esta recepción incompleta?',
          mensaje: 'No se guarda ningún cambio de esta recepción.',
          detalle: [
            { etiqueta: 'Inventario', valor: unidades > 0 ? `Salen las ${unidades} unidades ya marcadas` : 'Sin cambios' },
            { etiqueta: 'Precios y costos', valor: preciosAprobados ? 'Vuelven a los de antes' : 'Sin cambios' },
            { etiqueta: 'Factura', valor: 'Se borra, salvo que tenga pagos' },
          ],
          tono: 'peligro', textoConfirmar: 'Borrar todo',
        })
    if (!si) return
    setBorrando(true)
    const { data, error } = await supabase.rpc('eliminar_recepcion', { p_recepcion_id: recepcionId })
    if (error) { setBorrando(false); toast.error('No se borró la recepción', { description: error.message }); return }
    const r = data as { unidades: number; costos_quedan: number; factura_borrada: boolean; adjuntos: string[] }
    if (r.adjuntos.length > 0) await supabase.storage.from(BUCKET_FACTURAS).remove(r.adjuntos)
    toast.success('Recepción borrada', {
      description: terminada ? 'Lo que registró queda como está.' : [
        r.unidades > 0 ? `Salieron ${r.unidades} unidades del inventario.` : '',
        r.costos_quedan > 0 ? `Revisa el costo de ${r.costos_quedan} producto${r.costos_quedan === 1 ? '' : 's'}: se aprobó antes de que el sistema guardara el anterior.` : '',
        r.factura_borrada ? 'También se borró la factura.' : 'La factura se quedó porque tiene pagos.',
      ].filter(Boolean).join(' '),
    })
    volver('/dashboard/recepcion', { refrescar: true })
  }

  return (
    <button type="button" onClick={borrar} disabled={borrando} className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-sale/25 text-sm font-semibold text-sale hover:bg-sale/5 disabled:opacity-60">
      <Trash2 className="size-4.5" strokeWidth={1.75} aria-hidden />{borrando ? 'Borrando…' : 'Borrar esta recepción'}
    </button>
  )
}
