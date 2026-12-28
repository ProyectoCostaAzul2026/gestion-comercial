'use client'

import type { RefObject } from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { INPUT_CLS } from './producto-form'

/**
 * Campo para buscar un renglón de la recepción (pestañas Conteo y Precios), con su botón de borrar. La regla de búsqueda
 * es `coincideRenglon` (src/lib/recepcion.ts): nombre, medida, marca, código o referencia.
 */
export function BuscadorRenglones({ ref, valor, onCambio, etiqueta }: {
  ref: RefObject<HTMLInputElement | null>
  valor: string
  onCambio: (texto: string) => void
  /** Para lectores de pantalla: "Buscar producto para contar" */
  etiqueta: string
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-tenue" aria-hidden />
      <Input ref={ref} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={valor}
        onChange={e => onCambio(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        aria-label={etiqueta} placeholder="Nombre, medida o referencia"
        className={`h-12 pl-10 pr-11 ${INPUT_CLS}`} />
      {valor.trim() !== '' && (
        <button type="button" onClick={() => { onCambio(''); ref.current?.focus() }} aria-label="Borrar búsqueda"
          className="absolute right-0 top-0 grid size-12 place-items-center text-suave hover:text-tinta">
          <X className="size-[18px]" aria-hidden />
        </button>
      )}
    </div>
  )
}
