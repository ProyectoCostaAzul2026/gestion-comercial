'use client'

import { useState } from 'react'
import { Package } from 'lucide-react'

type Props = {
  src?: string | null
  alt: string
  className: string
  icono: string
}

/** Conserva el espacio de la imagen incluso si el alojamiento externo no responde. */
export function FotoInventario({ src, alt, className, icono }: Props) {
  const [fallida, setFallida] = useState<string | null>(null)
  if (!src || src === fallida) {
    return (
      <span className={`grid place-items-center bg-superficie-2 ${className}`}>
        <Package className={`${icono} text-suave`} strokeWidth={1.5} aria-hidden />
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      draggable={false}
      className={`bg-white object-contain ${className}`}
      ref={img => {
        if (img?.complete && !img.naturalWidth) setFallida(src)
      }}
      onError={() => setFallida(src)}
    />
  )
}
