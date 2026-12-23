const { boton, texto, ve, llenar, si, sql, elegir } = require('./comun')
const prod = c => sql(`select id from productos where codigo='${c}'`)
module.exports = {
  id: '17-precios-y-margenes', numero: 17, titulo: 'Precios y márgenes', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/inventario',
  presentacion: 'Video diecisiete. Cambiar precios, poner márgenes, precios por cantidad, y precios especiales para tus clientes frecuentes.',
  siguiente: 'Promociones, kits y cupones',
  cierre: 'Con los precios al día, el negocio gana lo que debe. En el siguiente video: promociones, kits y cupones.',
  capitulos: [
    { titulo: 'Qué es el margen', pasos: [
      { voz: 'El margen es la parte del precio que te queda. Si algo te cuesta seis mil, y lo vendes en diez mil, te quedan cuatro mil: un margen del cuarenta por ciento.', hacer: async (p, h) => { const c = require('./comun'); await c.lamina(p, 'El margen', ['Te cuesta: $6.000', 'Lo vendes en: $10.000', 'Te quedan $4.000: margen del 40 %']); await h.palabra('te cuesta', .1); await c.renglon(p, 1); await h.palabra('lo vendes', .1); await c.renglon(p, 2); await h.palabra('te quedan', .1); await c.renglon(p, 3) }, pausa: .8 },
      { voz: 'El costo incluye el I.V.A. que le pagas al proveedor. El sistema ya lo tiene en cuenta.' },
    ] },
    { titulo: 'El precio de un producto', pasos: [
      { voz: 'Entra al producto. Más abajo, en Costo y ganancia, ves cuánto cuesta y cuánto te deja. Esa parte el equipo no la ve.', hacer: async (p, h) => { await h.corte(async () => { await require('./comun').quitarLamina(p); await p.goto(h.base + '/dashboard/inventario/' + prod('COD-0001')); await p.waitForTimeout(900) }); await h.acercar(texto(p, 'Costo y ganancia'), 90, 200); await h.senalar(texto(p, 'Costo y ganancia'), 2) } },
      { voz: 'Para cambiarlo, toca Editar, y baja hasta los proveedores.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.palabra('toca Editar', .1); await h.tocar(p.getByRole('link', { name: 'Editar' }).first()); await p.waitForURL('**/editar'); await h.acercar(p.getByLabel('Margen deseado %'), 200, 200) } },
      { voz: 'Escribe el margen que quieres, y toca: Calcular precio sugerido. O escribe tú el precio de venta.', hacer: async (p, h) => { await llenar(h, p.getByLabel('Margen deseado %'), '45'); await h.tocar(boton(p, 'Calcular precio sugerido')); await h.palabra('O escribe', .1); await h.senalar(p.getByLabel(/^Precio de venta/).first(), 1.7) } },
      { voz: 'Al guardar, el cambio queda en el historial, con la fecha y quién lo hizo.', hacer: async (p, h) => { await h.tocar(boton(p, 'Guardar cambios'), { fijo: true }); await h.esperar(1.2) }, pausa: .8 },
    ] },
    { titulo: 'Precios de todo un grupo', pasos: [
      { voz: 'Para cambiar todas las medidas a la vez, entra al grupo, y toca Precios.', hacer: async (p, h) => { await ve(p, h, '/dashboard/inventario/' + prod('BOM-0002') + '/grupo/precios'); await h.en(.4) } },
      { voz: 'Escribe el margen. En cada medida sale el costo, el precio actual, y en azul el sugerido.', hacer: async (p, h) => { await llenar(h, p.getByLabel('Margen %').first(), '43'); await h.palabra('En cada medida', 0); await h.bajar(330, 1.3) } },
      { voz: 'Toca: Usar precios sugeridos, o toca solo el de una medida. También puedes escribir el tuyo.', hacer: async (p, h) => { await h.tocar(boton(p, 'Usar precios sugeridos')); await h.palabra('También', 0); await h.bajar(330, 1) } },
      { voz: 'Si una medida grande queda más barata que una pequeña, o queda por debajo del costo, te avisa. Cuando esté bien, guarda.', hacer: async (p, h) => { await h.palabra('guarda', .1); await h.tocar(p.getByRole('button', { name: /^Guardar/ }).last(), { fijo: true }); await h.esperar(1) }, pausa: .8 },
    ] },
    { titulo: 'Precios por cantidad', pasos: [
      { voz: 'Para que salga más barato por cantidad, edita el producto y baja hasta: Precios por cantidad.', hacer: async (p, h) => { await ve(p, h, '/dashboard/inventario/' + prod('CAN-0002') + '/editar'); await h.acercar(texto(p, 'Precios por cantidad'), 110, 260); await h.senalar(texto(p, 'Precios por cantidad'), 1.6) } },
      { voz: 'Enciéndelo. Escribe desde cuántas unidades, y cuánto vale el paquete completo. El sistema te dice cuánto queda cada una, y el margen que te deja.', hacer: async (p, h) => { const caja = texto(p, 'Precios por cantidad').locator('xpath=ancestor::*[.//*[@role="switch"]][1]'); await h.tocar(caja.getByRole('switch').first()); await h.esperar(.3); if (!await p.getByLabel(/^Desde/).first().isVisible().catch(() => false)) await h.tocar(boton(p, 'Agregar precio por cantidad')); await h.palabra('desde cuántas', .1); await llenar(h, p.getByLabel(/^Desde/).first(), '3'); await h.palabra('cuánto vale', .1); await llenar(h, p.getByLabel('Precio del paquete').first(), '78000'); await h.palabra('El sistema te', .3); await h.senalar(p.getByText(/c\/u · margen/).first(), 1.8) } },
      { voz: 'Puedes poner hasta cinco. Al vender, el precio cambia solo, y le avisa al vendedor cuánto le falta al cliente para el siguiente.', hacer: async (p, h) => { await h.en(.3) } },
      { voz: 'En lo que se vende por metros o por kilos hay dos listas: una para el rollo completo, y otra para los metros.' },
    ] },
    { titulo: 'Clientes con precio especial', pasos: [
      { voz: 'Para clientes frecuentes, como maestros o constructoras, están las Listas de precios, en el menú Más.', hacer: async (p, h) => { await ve(p, h, '/dashboard/listas-precios'); await h.palabra('las Listas', .1); await h.tocar(boton(p, 'Nueva lista')) } },
      { voz: 'Ponle un nombre, y el descuento para todo. O pon un precio fijo a algunos productos.', hacer: async (p, h) => { await h.escribir(p.getByLabel('Nombre', { exact: true }), 'Plomeros frecuentes', { ritmo: 60 }); await llenar(h, p.getByLabel(/^Descuento para todo/), '5') } },
      { voz: 'Agrega los clientes, y guarda. Al elegir ese cliente en la venta, el precio sale solo. Nunca queda por debajo del costo.', hacer: async (p, h) => { await h.escribir(p.getByPlaceholder('Buscar cliente para agregar…'), 'Carlos', { ritmo: 90 }); await h.esperar(.5); await h.tocar(p.getByRole('button', { name: /Carlos Rodríguez/ }).first()); await h.palabra('guarda', 0); await h.tocar(boton(p, 'Guardar lista')); await h.esperar(.9) }, pausa: .8 },
    ] },
  ],
}
