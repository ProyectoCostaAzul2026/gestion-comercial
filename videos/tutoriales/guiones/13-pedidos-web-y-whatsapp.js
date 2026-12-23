const { boton, texto, menu } = require('./comun')
/** Desplaza la página, no la lista de mensajes que tiene su propio desplazamiento */
const pagina = async (p, y) => { await p.evaluate(y => scrollTo({ top: y, behavior: 'smooth' }), y); await p.waitForTimeout(650) }
module.exports = {
  id: '13-pedidos-web-y-whatsapp', numero: 13, titulo: 'Pedidos de internet y WhatsApp', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video trece. Los pedidos que llegan por la tienda de internet, y los clientes que escriben por WhatsApp.',
  siguiente: 'Tareas, horario y permisos',
  cierre: 'Con esto atiendes también a los clientes de internet. En el siguiente video: tareas, horario y permisos.',
  capitulos: [
    { titulo: 'Alistar un pedido', pasos: [
      { voz: 'Abre Más, y toca: Pedidos web. Aquí llegan los pedidos que hay que alistar.', hacer: async (p, h) => { await menu(p, h, 'Pedidos web', 'Pedidos') } },
      { rol: 'admin', voz: 'Los pedidos nuevos los revisa y los acepta un administrador. Tú ves los que ya están aceptados.' },
      { voz: 'Abre el pedido. Ves si ya está pagado, si lo recogen o es a domicilio, y qué productos lleva.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Pedro Salazar/ })); await h.palabra('ya está pagado', .2); await h.senalar(texto(p, 'Pagado en línea'), 1.1, { fijo: true }); await h.palabra('qué productos', .3); await h.bajar(230, .9) } },
      { voz: 'Toca: Empezar a alistar, para que los demás sepan que ya lo tienes tú.', hacer: async (p, h) => { await h.tocar(boton(p, 'Empezar a alistar'), { fijo: true }); await h.esperar(.8) }, pausa: .8 },
      { voz: 'Cuando tengas todo en la bolsa, toca: Marcar listo. Con: Escribirle por WhatsApp, le avisas al cliente. El mensaje ya va escrito.', hacer: async (p, h) => { await h.cerrarAvisos(); if (!await boton(p, 'Marcar listo').isVisible().catch(() => false)) { await h.corte(async () => { await p.getByRole('button', { name: /^Pedro Salazar/ }).click(); await p.waitForTimeout(500) }) } await h.palabra('Marcar', .1); await h.tocar(boton(p, 'Marcar listo'), { fijo: true }); await h.esperar(.8) }, pausa: .8 },
    ] },
    { titulo: 'Entregarlo', pasos: [
      { voz: 'Al entregar, abre el pedido en Listos, y toca: Convertir en venta.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/pedidos-web'); await p.waitForTimeout(600) }); await h.tocar(p.getByRole('button', { name: /^Listos/ }).or(p.getByRole('tab', { name: /^Listos/ })).first()); await h.tocar(p.getByRole('button', { name: /^Jorge Patiño/ })); await h.palabra('Convertir', .1); await h.tocar(p.getByRole('link', { name: 'Convertir en venta' }), { fijo: true }); await p.waitForURL('**/ventas/nueva**') } },
      { voz: 'La venta se abre con los productos y el cliente ya puestos. Cobras, registras, y el pedido queda entregado. Si no la registras, el inventario no baja.', hacer: async (p, h) => { await h.en(.2); await h.bajar(200, .9) } },
    ] },
    { titulo: 'WhatsApp', pasos: [
      { voz: 'En WhatsApp, un asistente automático responde lo sencillo: precios, si hay existencias, y cómo va un pedido.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard'); await p.waitForTimeout(500) }); await menu(p, h, 'WhatsApp') } },
      { voz: 'Cuando el cliente pide hablar con una persona, aparece en: Por atender. Si activas la voz, el celular te avisa.', hacer: async (p, h) => { await h.palabra('Por atender', .1); await h.senalar(p.getByRole('button', { name: /^Por atender/ }).or(p.getByRole('tab', { name: /^Por atender/ })).first(), 1.7); await h.palabra('activas', .1); await h.senalar(p.getByRole('button', { name: /avisos por voz/ }).first(), 1.5) } },
      { voz: 'Entra al chat, lee qué necesita, y toca: Tomar conversación. Desde ahí el asistente se calla, y respondes tú.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /Nubia Castaño/ }).first()); await h.palabra('Tomar', .1); await h.tocar(boton(p, 'Tomar conversación')); await h.esperar(.6) } },
      { voz: 'Escribe la respuesta, y envíala. Le llega al WhatsApp del cliente, con el número del negocio. Nunca uses tu número personal.', hacer: async (p, h) => { await pagina(p, 9999); await h.escribir(p.getByLabel('Respuesta'), 'Hola, Nubia. Sí tenemos: a $28.200 cada uno.', { ritmo: 45, fijo: true }); await h.tocar(p.getByLabel('Enviar'), { fijo: true }); await h.esperar(.8) }, pausa: .8 },
      { voz: 'Solo se puede responder dentro de las veinticuatro horas después de su último mensaje. Por eso, contesta pronto.', hacer: async (p, h) => { await h.en(.5) } },
      { voz: 'Al terminar, toca: Devolver al asistente.', hacer: async (p, h) => { await h.cerrarAvisos(); await pagina(p, 110); await h.palabra('Devolver', .1); await h.tocar(boton(p, 'Devolver al asistente'), { fijo: true }); await h.esperar(.4); await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Devolver', exact: true }), { fijo: true }); await h.esperar(.5) }, pausa: .8 },
    ] },
  ],
}
