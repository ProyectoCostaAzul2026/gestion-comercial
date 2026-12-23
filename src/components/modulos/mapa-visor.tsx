'use client'

import { useEffect } from 'react'
import dynamic from 'next/dynamic'

const cargar = () => import('./mapa-3d')

/** El visor 3D usa WebGL: se carga solo en el navegador y en su propio paquete (three.js no entra en las demás páginas) */
export const MapaVisor = dynamic(cargar, {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-suave">Cargando el mapa…</div>,
})

/** Empieza a bajar el visor antes de tener los datos del mapa: las dos descargas van a la vez */
export function PrecargarVisor() {
  useEffect(() => { void cargar() }, [])
  return null
}
