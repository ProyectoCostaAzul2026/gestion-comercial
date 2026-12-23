// Se carga con NODE_OPTIONS=--require en la app de los tutoriales: los mensajes de WhatsApp «salen» sin salir del equipo.
const real = globalThis.fetch
globalThis.fetch = async (u, o) => {
  const url = String(u?.url ?? u)
  if (url.startsWith('https://graph.facebook.com/')) return new Response(JSON.stringify({ messages: [{ id: 'wamid.tutorial' + Date.now() }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  return real(u, o)
}
