'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Paperclip, Trash2 } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { createClient } from '@/lib/supabase/client'
import { confirmar } from '@/components/ui/confirmar'
import { BUCKET_FACTURAS, MAX_ADJUNTOS, esPdf, pesoTexto, type AdjuntoRecepcion } from '@/lib/adjuntos-factura'
import { quitarAdjuntoRecepcion, subirAdjuntoRecepcion } from '@/lib/adjuntos-factura-subida'

/**
 * Fotos o PDF de la factura del proveedor en una recepción. Cualquiera con sesión adjunta mientras la recepción está
 * abierta; cerrada, solo el administrador. Quita el administrador o quien lo subió (con la recepción abierta).
 */
export function RecepcionAdjuntos({ recepcionId, abierta, esAdmin, usuarioId, iniciales }: {
  recepcionId: string
  abierta: boolean
  esAdmin: boolean
  usuarioId: string
  iniciales: AdjuntoRecepcion[]
}) {
  const supabase = useMemo(() => createClient(), [])
  const [adjuntos, setAdjuntos] = useState(iniciales)
  const [enlaces, setEnlaces] = useState<Record<string, string>>({})
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const puedeAgregar = (abierta || esAdmin) && adjuntos.length < MAX_ADJUNTOS

  // Enlaces firmados por una hora: el bucket es privado
  useEffect(() => {
    const faltan = adjuntos.map(a => a.ruta).filter(r => !enlaces[r])
    if (faltan.length === 0) return
    let vigente = true
    supabase.storage.from(BUCKET_FACTURAS).createSignedUrls(faltan, 3600).then(({ data }) => {
      if (!vigente || !data) return
      setEnlaces(prev => {
        const nuevo = { ...prev }
        for (const d of data) if (d.path && d.signedUrl) nuevo[d.path] = d.signedUrl
        return nuevo
      })
    })
    return () => { vigente = false }
  }, [adjuntos, enlaces, supabase])

  const alElegir = async (archivos: FileList | null) => {
    if (!archivos || archivos.length === 0) return
    const lista = Array.from(archivos).slice(0, MAX_ADJUNTOS - adjuntos.length)
    let actual = adjuntos
    for (const [n, archivo] of lista.entries()) {
      setSubiendo(lista.length > 1 ? `Subiendo ${n + 1} de ${lista.length}…` : 'Subiendo…')
      try {
        actual = await subirAdjuntoRecepcion(supabase, recepcionId, archivo, actual.length + 1)
        setAdjuntos(actual)
      } catch (e) {
        toast.error(`No se adjuntó ${archivo.name || 'el archivo'}`, { description: e instanceof Error ? e.message : String(e) })
      }
    }
    if (Array.from(archivos).length > lista.length) toast.info(`Se adjuntaron solo ${lista.length}: el máximo es ${MAX_ADJUNTOS} por recepción`)
    setSubiendo(null)
    if (entrada.current) entrada.current.value = ''
  }

  const quitar = async (a: AdjuntoRecepcion) => {
    if (!(await confirmar({ titulo: '¿Quitar este archivo?', mensaje: a.nombre, tono: 'peligro', textoConfirmar: 'Quitar' }))) return
    try {
      setAdjuntos(await quitarAdjuntoRecepcion(supabase, recepcionId, a.ruta))
      toast.success('Archivo quitado')
    } catch (e) {
      toast.error('No se pudo quitar el archivo', { description: e instanceof Error ? e.message : String(e) })
    }
  }

  const puedeQuitar = (a: AdjuntoRecepcion) => esAdmin || (abierta && a.por === usuarioId)

  return (
    <section className="rounded-2xl border border-linea bg-superficie p-3" aria-label="Factura del proveedor">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-tinta">
          Factura del proveedor{adjuntos.length > 0 ? ` (${adjuntos.length})` : ''}
        </p>
        {puedeAgregar && (
          <>
            <input ref={entrada} type="file" accept="image/*,application/pdf" multiple className="hidden"
              onChange={e => alElegir(e.target.files)} aria-label="Elegir fotos o PDF de la factura" />
            <button type="button" disabled={!!subiendo} onClick={() => entrada.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-linea px-3 text-sm font-semibold text-tinta hover:border-linea-fuerte disabled:opacity-60">
              <Paperclip className="h-4 w-4" aria-hidden />{subiendo ?? 'Adjuntar foto o PDF'}
            </button>
          </>
        )}
      </div>
      {adjuntos.length === 0 ? (
        <p className="mt-1 text-sm text-suave">
          {puedeAgregar ? 'Toma una foto de cada página o sube el PDF para tenerla a mano al contar y al pagar.' : 'Sin archivos.'}
        </p>
      ) : (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {adjuntos.map(a => {
            const url = enlaces[a.ruta]
            return (
              <li key={a.ruta} className="relative overflow-hidden rounded-xl border border-linea bg-fondo">
                <a href={url ?? '#'} target="_blank" rel="noopener noreferrer" aria-disabled={!url}
                  onClick={e => { if (!url) e.preventDefault() }}
                  className="block">
                  {esPdf(a.tipo) ? (
                    <span className="flex aspect-[3/4] flex-col items-center justify-center gap-1 text-suave">
                      <FileText className="h-8 w-8" aria-hidden /><span className="text-xs font-semibold">PDF</span>
                    </span>
                  ) : url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y temporal de un bucket privado
                    <img src={url} alt={a.nombre} className="aspect-[3/4] w-full object-cover" />
                  ) : (
                    <span className="block aspect-[3/4] animate-pulse bg-velo/5" />
                  )}
                  <span className="block truncate px-2 py-1 text-xs text-tinta">{a.nombre}</span>
                  <span className="block px-2 pb-1 text-[11px] text-suave">{pesoTexto(a.peso)}</span>
                </a>
                {puedeQuitar(a) && (
                  <button type="button" onClick={() => quitar(a)} aria-label={`Quitar ${a.nombre}`}
                    className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-lg bg-fondo/90 text-sale shadow-sm">
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
