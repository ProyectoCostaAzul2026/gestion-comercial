import type { MetadataRoute } from 'next'

// Permite instalar la app en la pantalla de inicio del celular (se abre sin la barra del navegador).
// Se llama Costa Azul Gestión para no confundirla con la app de la tienda, que se llama Costa Azul Tienda.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Costa Azul Gestión · Ferroeléctricos Costa Azul',
    short_name: 'Costa Azul Gestión',
    description: 'Sistema de gestión comercial',
    start_url: '/dashboard',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'es',
    background_color: '#0c1621',
    theme_color: '#0c1621',
    icons: [
      { src: '/icono-192.png?v=ca2', sizes: '192x192', type: 'image/png' },
      { src: '/icono-512.png?v=ca2', sizes: '512x512', type: 'image/png' },
      { src: '/icono-maskable-512.png?v=ca2', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
