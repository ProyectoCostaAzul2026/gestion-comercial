'use client'

import dynamic from 'next/dynamic'

/** El visor 3D usa WebGL: se carga solo en el navegador y en su propio paquete (three.js no entra en las demás páginas) */
export const MapaVisor = dynamic(() => import('./mapa-3d'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-suave">Cargando el mapa…</div>,
})
