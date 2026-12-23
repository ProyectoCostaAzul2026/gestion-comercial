const { boton, texto, ve, llenar, si } = require('./comun')
module.exports = {
  id: '15-inicio-alertas-y-tareas', numero: 15, titulo: 'Inicio, alertas y tareas', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard',
  presentacion: 'Video quince. Empieza la serie de los administradores. Primero: qué te dice el inicio, los pedidos por aceptar, y cómo repartir tareas.',
  siguiente: 'Anular, devolver y cambiar una venta',
  cierre: 'Con cinco minutos en el inicio cada mañana, sabes cómo va el negocio. En el siguiente video: anular, devolver y cambiar una venta.',
  capitulos: [
    { titulo: 'El inicio', pasos: [
      { voz: 'Esto es lo primero que ves al entrar. Arriba, lo vendido hoy, cuántas ventas van, y por qué medio entró el dinero.', hacer: async (p, h) => { await h.palabra('lo vendido', .1); await h.senalar(texto(p, 'Vendido hoy').locator('xpath=..'), 3, { margen: 4 }) } },
      { voz: 'Debajo, cuántas personas faltan por pagar hoy, y cuánto hay en la caja mayor. Si las tocas, te llevan allá.', hacer: async (p, h) => { await h.senalar(p.getByRole('link', { name: /Nómina de hoy/ }), 1.7); await h.palabra('la caja mayor', .1); await h.senalar(p.getByRole('link', { name: /Caja mayor/ }), 1.7) } },
      { voz: 'En los accesos rápidos están las pantallas que más usas como administrador.', hacer: async (p, h) => { await h.bajar(230, 1.2) } },
    ] },
    { titulo: 'Para tener en cuenta', pasos: [
      { voz: 'Esta parte es la más importante. Son las cosas que necesitan que hagas algo.', hacer: async (p, h) => { await h.acercar(texto(p, 'Para tener en cuenta')); await h.senalar(texto(p, 'Para tener en cuenta'), 1.6) } },
      { voz: 'Pedidos de internet sin responder, permisos del equipo, productos agotados, productos por completar, y facturas de proveedores que están por vencer.', hacer: async (p, h) => { await h.bajar(330, 5) } },
      { voz: 'Cada aviso tiene su botón, y te lleva directo a resolverlo. Cuando lo resuelves, desaparece.', hacer: async (p, h) => { await h.en(.2) } },
      { voz: 'Al final están las últimas ventas del día. Toca una para ver qué se vendió, y quién la hizo.', hacer: async (p, h) => { await h.bajar(2500, 1.6) } },
    ] },
    { titulo: 'Aceptar pedidos de internet', pasos: [
      { voz: 'Los pedidos nuevos de la tienda los aceptas tú. Entra a Pedidos web, y mira: Por revisar.', hacer: async (p, h) => { await ve(p, h, '/dashboard/pedidos-web'); await h.palabra('Por revisar', .1); await h.senalar(p.getByText('Por revisar').first(), 1.6) } },
      { voz: 'Ábrelo. Revisa que haya de todo, la dirección, y el valor del domicilio.', hacer: async (p, h) => { await h.tocar(boton(p, /^Luz Ángela/)); await h.palabra('la dirección', .1); await h.senalar(p.getByText(/^Domicilio: /).first(), 1.6, { fijo: true }) } },
      { voz: 'Si todo está bien, toca Aceptar. Desde ese momento el equipo lo ve, y lo empieza a alistar. Si no se puede cumplir, cancélalo y avísale al cliente.', hacer: async (p, h) => { await h.palabra('toca Aceptar', .1); await h.tocar(boton(p, 'Aceptar'), { fijo: true }); await h.esperar(.9) }, pausa: .8 },
      { voz: 'Si es una cotización, el botón arma la cotización con los productos ya puestos, y se la mandas por WhatsApp.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500); await h.cerrarAvisos() }); await h.tocar(boton(p, /^Obras Rivera/)) }, pausa: .8 },
    ] },
    { titulo: 'Repartir tareas', pasos: [
      { voz: 'En Tareas ves lo de todo el equipo. Para agregar una, toca: Nueva tarea.', hacer: async (p, h) => { await ve(p, h, '/dashboard/tareas'); await h.palabra('Nueva tarea', .1); await h.tocar(boton(p, 'Nueva tarea')) } },
      { voz: 'Escribe qué hay que hacer. Mientras más claro, mejor.', hacer: async (p, h) => { await h.escribir(p.getByLabel('Qué hay que hacer'), 'Ordenar la vitrina de candados', { fijo: true, ritmo: 60 }) } },
      { voz: 'Elige la prioridad, para quién es, y hasta cuándo. Si la dejas libre, la puede hacer cualquiera.', hacer: async (p, h) => { const d = p.getByRole('dialog'); await h.tocar(d.getByRole('radio', { name: 'Alta' }), { fijo: true }); await h.palabra('para quién', .1); await h.tocar(d.getByLabel('Para', { exact: true }), { fijo: true }); await d.getByLabel('Para', { exact: true }).selectOption({ label: 'Marcela Ruiz' }); await h.palabra('hasta cuándo', .1); const f = d.getByLabel('Fecha límite'); await h.senalar(f, .8, { fijo: true }); await f.fill('2026-12-24') } },
      { voz: 'Si es algo que se repite, como el aseo, marca: Guardar también como plantilla. Así, la próxima vez la creas con un solo toque.', hacer: async (p, h) => { await h.palabra('marca', .1); await h.senalar(p.getByText(/Guardar también como plantilla/), 2.2, { fijo: true }) } },
      { voz: 'Toca: Crear tarea. A la persona le aparece en su celular, y cuando la haga, verás aquí quién la hizo, a qué hora, y su nota.', hacer: async (p, h) => { await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Crear tarea' }), { fijo: true }); await h.esperar(.8); await h.palabra('verás aquí', .1); await h.cerrarAvisos(); await h.senalar(p.getByRole('button', { name: /^Hechas en/ }), 1.7) }, pausa: .7 },
    ] },
  ],
}
