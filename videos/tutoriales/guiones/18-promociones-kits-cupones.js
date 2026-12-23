const { boton, texto, ve, llenar, si } = require('./comun')
module.exports = {
  id: '18-promociones-kits-cupones', numero: 18, titulo: 'Promociones, kits y cupones', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/promociones',
  presentacion: 'Video dieciocho. Tres formas de vender más: promociones por fechas, kits con descuento, y cupones. Sirven en el mostrador, y en la tienda de internet.',
  siguiente: 'Recepción: abrir, aprobar y cerrar',
  cierre: 'Prueba una promoción pequeña, y mira en Reportes cómo te fue. En el siguiente video, la recepción de mercancía, para administradores.',
  capitulos: [
    { titulo: 'Promociones', pasos: [
      { voz: 'Una promoción baja el precio de unos productos, entre dos fechas. Empieza y termina sola.', hacer: async (p, h) => { await h.palabra('Empieza', 0); await h.senalar(p.getByText('Vigente').first(), 1.7) } },
      { voz: 'Toca: Nueva promoción. El nombre lo ve el cliente, así que ponle uno llamativo.', hacer: async (p, h) => { await h.tocar(boton(p, 'Nueva promoción')); await h.palabra('El nombre', .1); await h.escribir(p.getByLabel(/^Nombre/).first(), 'Semana del candado', { ritmo: 65 }) } },
      { voz: 'Elige desde cuándo y hasta cuándo, y el porcentaje de descuento.', hacer: async (p, h) => { await h.palabra('desde cuándo', .1); await h.senalar(p.getByLabel('Desde'), .8); await h.senalar(p.getByLabel('Hasta'), .8); await h.palabra('el porcentaje', .1); await llenar(h, p.getByLabel(/^Descuento general/), '10') } },
      { voz: 'Busca los productos, y tócalos para agregarlos. A cada uno le puedes poner su propio descuento.', hacer: async (p, h) => { await h.escribir(p.getByLabel('Buscar producto'), 'candado', { ritmo: 90 }); await h.esperar(.5); await h.tocar(p.locator('main button').filter({ hasText: /^Candado/ }).nth(0)); await h.esperar(.3); await h.tocar(p.locator('main button').filter({ hasText: /^Candado/ }).nth(1)) }, pausa: .6 },
      { voz: 'Guárdala. Desde la fecha que pusiste, ese precio sale solo, en la caja y en la tienda.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^(Guardar|Crear)/ }).last()); await h.esperar(1) }, pausa: .7 },
      { voz: 'Con Pausar la detienes cuando quieras. Y los descuentos no se suman: el cliente paga el precio más bajo.', hacer: async (p, h) => { await h.palabra('Pausar', .1); await h.senalar(boton(p, 'Pausar').last(), 1.5) } },
    ] },
    { titulo: 'Kits', pasos: [
      { voz: 'Un kit son varios productos que se venden juntos, un poco más baratos.', hacer: async (p, h) => { await ve(p, h, '/dashboard/kits'); await h.senalar(texto(p, 'Kit de instalación eléctrica'), 2) } },
      { voz: 'Toca: Nuevo kit. Ponle nombre, y una frase que diga para qué sirve.', hacer: async (p, h) => { await h.tocar(boton(p, 'Nuevo kit')); await h.palabra('Ponle', .1); await h.escribir(p.getByLabel('Nombre', { exact: true }), 'Kit para colgar cuadros', { ritmo: 55 }); await h.escribir(p.getByLabel(/^Descripción/), 'Todo para colgar en drywall', { ritmo: 45 }) } },
      { voz: 'Agrega los productos con su cantidad, y el descuento. Arriba ves cómo le queda al cliente.', hacer: async (p, h) => { await h.escribir(p.getByPlaceholder('Buscar producto para agregar…'), 'nivel', { ritmo: 90 }); await h.esperar(.5); await h.tocar(p.locator('main button').filter({ hasText: /^Nivel/ }).first()); await h.escribir(p.getByPlaceholder('Buscar producto para agregar…'), 'destornillador', { ritmo: 50 }); await h.esperar(.5); await h.tocar(p.locator('main button').filter({ hasText: /^Destornillador/ }).first()); await llenar(h, p.getByLabel(/^Descuento del kit/), '8'); await h.bajar(-2000, .8) }, pausa: 1 },
      { voz: 'Al guardarlo, queda en el botón Kit de la venta. Si lo publicas, también sale en la tienda.', hacer: async (p, h) => { await h.tocar(boton(p, 'Guardar kit')); await h.esperar(1) }, pausa: .7 },
    ] },
    { titulo: 'Cupones', pasos: [
      { voz: 'Hay dos clases de cupón. Con código: tú inventas la palabra, y la repartes. Cada cliente la usa una vez.', hacer: async (p, h) => { await ve(p, h, '/dashboard/cupones'); await h.palabra('Con código', .1); await h.tocar(boton(p, 'Con código')) } },
      { voz: 'Escribe el código, el descuento, desde qué compra sirve, y las fechas.', hacer: async (p, h) => { await h.escribir(p.getByLabel(/^Nombre/).first(), 'Feria del barrio', { ritmo: 45 }); await h.escribir(p.getByLabel('Código', { exact: true }), 'BARRIO5', { ritmo: 70 }); await llenar(h, p.getByLabel(/^Descuento/).first(), '5'); await h.palabra('desde qué', 0); await llenar(h, p.getByLabel(/^Compra mínima/), '30000') }, pausa: .5 },
      { voz: 'Automático: el sistema le entrega un cupón personal al cliente cuando cumple algo, como su primera compra, o comprar desde cierto valor.', hacer: async (p, h) => { await ve(p, h, '/dashboard/cupones'); await h.palabra('Automático', .1); await h.tocar(boton(p, 'Automático')); await h.palabra('su primera', .1); await h.senalar(boton(p, /^Primera compra/), 1.3); await h.palabra('desde cierto', .1); await h.senalar(boton(p, /^Compra desde un valor/), 1.4) } },
      { voz: 'Para que lo reciba, el cliente tiene que estar en la venta con su celular. Y en la lista ves cuántos se han usado.', hacer: async (p, h) => { await ve(p, h, '/dashboard/cupones'); await h.palabra('Y en la lista', .1); await h.bajar(260, 1); await h.senalar(p.getByText('Nadie lo ha usado').first(), 1.6) } },
      { voz: 'Ojo: entre descuentos, promociones y cupones, revisa siempre que todavía te quede ganancia.' },
    ] },
  ],
}
