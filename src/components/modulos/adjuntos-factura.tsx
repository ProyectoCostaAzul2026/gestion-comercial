'use client'

import { Paperclip } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { BUCKET_FACTURAS, type AdjuntoRecepcion } from '@/lib/adjuntos-factura'
import { createClient } from '@/lib/supabase/client'

/** Fotos o PDF que la factura conservó de su recepción al borrarla. El bucket es privado: el enlace se firma al abrir. */
export function AdjuntosFactura({ adjuntos }: { adjuntos: AdjuntoRecepcion[] }) {
  if (adjuntos.length === 0) return null
  const abrir = async (a: AdjuntoRecepcion) => {
    // La pestaña se abre con el toque; si se abre después de esperar, el navegador la bloquea
    const pestana = window.open('', '_blank')
    const { data, error } = await createClient().storage.from(BUCKET_FACTURAS).createSignedUrl(a.ruta, 3600)
    if (error || !data) { pestana?.close(); toast.error('No se pudo abrir el archivo', { description: error?.message }); return }
    if (pestana) { pestana.opener = null; pestana.location.href = data.signedUrl } else window.location.assign(data.signedUrl)
  }
  return (
    <div className="mt-1 flex flex-wrap gap-x-3">
      {adjuntos.map(a => (
        <button key={a.ruta} type="button" onClick={() => abrir(a)} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-enlace">
          <Paperclip className="size-3.5" aria-hidden />{a.nombre}
        </button>
      ))}
    </div>
  )
}
