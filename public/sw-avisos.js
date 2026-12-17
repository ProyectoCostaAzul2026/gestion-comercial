// Service worker de los avisos al celular (pedidos de la página web).
// Solo muestra avisos: no guarda páginas ni intercepta la navegación.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()))

self.addEventListener('push', evento => {
  let datos = {}
  try { datos = evento.data ? evento.data.json() : {} } catch { datos = { cuerpo: evento.data ? evento.data.text() : '' } }
  const titulo = datos.titulo || 'Costa Azul'
  evento.waitUntil(self.registration.showNotification(titulo, {
    body: datos.cuerpo || '',
    tag: datos.etiqueta || 'aviso',
    renotify: true,
    icon: '/icono-192.png?v=ca2',
    badge: '/icono-192.png?v=ca2',
    data: { url: datos.url || '/dashboard/pedidos-web' },
  }))
})

self.addEventListener('notificationclick', evento => {
  evento.notification.close()
  const destino = new URL(evento.notification.data?.url || '/dashboard/pedidos-web', self.location.origin)
  // Solo abre páginas del propio sistema
  if (destino.origin !== self.location.origin) return
  evento.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const v of ventanas) {
      if (new URL(v.url).origin === destino.origin && 'focus' in v) {
        await v.focus()
        if ('navigate' in v) await v.navigate(destino.href)
        return
      }
    }
    await self.clients.openWindow(destino.href)
  })())
})
