const { buscar, resultado, cobrar, boton, estante } = require('./comun')

module.exports = {
  id: '02-registrar-una-venta', numero: 2, titulo: 'Registrar una venta', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video dos. Registrar una venta, de principio a fin. Esto lo puede hacer todo el equipo.',
  siguiente: 'Ventas especiales: por metro, por kilo, kits y servicios',
  cierre: 'Eso es todo. En el siguiente video vemos las ventas especiales: por metro, por kilo, kits y servicios.',
  capitulos: [
    { titulo: 'Abrir una venta', pasos: [
      { voz: 'Desde cualquier pantalla, toca el botón amarillo Vender, abajo en el centro.', hacer: async (p, h) => {
        const b = p.getByRole('link', { name: 'Vender' }).last()
        await h.palabra('botón amarillo'); await h.senalar(b, 1.3, { fijo: true }); await h.tocar(b, { fijo: true }); await p.waitForURL('**/nueva') } },
      { voz: 'Esta es la pantalla de venta. Arriba buscas los productos, en el centro se arma la lista, y abajo, en amarillo, siempre ves el total.', hacer: async (p, h) => {
        await h.palabra('Arriba buscas'); await h.senalar(buscar(p), 1.5, { fijo: true }); await h.palabra('y abajo'); await h.senalar(p.locator('div.fixed.bottom-0').filter({ has: cobrar(p) }).locator('> div'), 1.9, { fijo: true, margen: 2 }) } },
    ] },
    { titulo: 'Buscar y agregar', pasos: [
      { voz: 'Escribe el nombre y la medida, o el código. No hace falta escribirlo completo.', hacer: async (p, h) => { await h.en(.1); await h.escribir(buscar(p), 'bombillo 9', { fijo: true, ritmo: 130 }) } },
      { voz: 'Sale primero la medida que pediste. Cada resultado trae la foto, el precio, y cuántos hay en almacén.', hacer: async (p, h) => {
        const r = resultado(p, 'BOM-0002'); await h.senalar(r.getByText('9 W', { exact: true }), 1.5, { fijo: true }); await h.palabra('la foto'); await h.senalar(r, 2.6, { fijo: true, margen: 0 }) } },
      { voz: 'Si no sabes dónde está, toca: Ver ubicación. Te muestra el estante, con el nivel y la casilla marcados. Vuelve a tocarlo, y se cierra.', hacer: async (p, h) => {
        const u = p.getByText('Ver ubicación').first(); await h.palabra('toca', .1); await h.tocar(u, { fijo: true }); await estante(p).waitFor(); await h.palabra('el estante', .1); await h.acercar(estante(p), 120, 245); await h.palabra('Vuelve a', .5); await h.acercar(u, 200, 170); await h.tocar(u, { fijo: true }); await h.bajar(-400, .4) } },
      { voz: 'Lo toco, y queda en la venta. Fíjate siempre en la medida, porque cada una es un producto distinto.', hacer: async (p, h) => { await h.tocar(resultado(p, 'BOM-0002'), { fijo: true, fy: .3 }) } },
    ] },
    { titulo: 'Cantidades y precio por cantidad', pasos: [
      { voz: 'Con más y menos cambias la cantidad. También puedes tocar el número y escribirla.', hacer: async (p, h) => {
        await h.palabra('más y menos'); await h.tocar(p.getByLabel('Agregar uno').first(), { fijo: true }); await h.palabra('tocar el número'); await h.senalar(p.getByLabel(/^Cantidad de/).first(), 1.4, { fijo: true }) } },
      { voz: 'Mira este aviso: si el cliente lleva seis, cada bombillo le sale más barato. Vale la pena decírselo.', hacer: async (p, h) => { await h.palabra('aviso'); await h.senalar(p.getByText(/Lleve 6/).first(), 3.2, { fijo: true }) } },
      { voz: 'Escribo seis, y el sistema baja el precio solo. No tienes que calcular nada.', hacer: async (p, h) => {
        const c = p.getByLabel(/^Cantidad de/).first(); await h.palabra('seis', .5); await h.tocar(c, { fijo: true, despues: .2 }); await c.fill(''); await p.keyboard.type('6'); await p.keyboard.press('Tab'); await h.palabra('baja el precio', 0); await h.senalar(p.getByText(/\$5\.000 c\/u/).first(), 1.8, { fijo: true }) } },
      { voz: 'Si te equivocas de producto, lo quitas con la caneca.', hacer: async (p, h) => { await h.palabra('la caneca', .5); await h.senalar(p.locator('button[aria-label^="Quitar"]').filter({ has: p.locator('svg.lucide-trash-2, svg.lucide-trash') }).first(), 1.3, { fijo: true }) } },
      { voz: 'También puedes verlo en el mapa del local: abre Ver ubicación, y toca Ver en el mapa. Te muestra el estante, y el camino para llegar.', hacer: async (p, h) => {
        await h.palabra('abre Ver', .3); await h.tocar(p.getByText('Ver ubicación').first(), { fijo: true }); await estante(p).waitFor(); await h.palabra('Ver en el', .8); await h.tocar(boton(p, 'Ver en el mapa')); await h.en(1); await h.esperar(1.2) }, pausa: .3 },
      { voz: 'Más abajo está el código del lugar, y el estante, con la casilla exacta marcada.', hacer: async (p, h) => { await h.bajar(445, 1.8); await h.palabra('el estante', .1); await h.acercar(estante(p.getByRole('dialog')), 120, 60) }, pausa: 1 },
      { voz: 'Cierras el mapa, y sigues en la misma venta.', hacer: async (p, h) => {
        await h.bajar(-900, .35); await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).first(), { fijo: true }); await h.bajar(-900, .5); await h.tocar(p.getByText('Ver ubicación').first(), { fijo: true }) } },
    ] },
    { titulo: 'Si no hay en almacén', pasos: [
      { voz: 'Solo se vende lo que está en almacén. Este pegante dice, en rojo: solo en bodega.', hacer: async (p, h) => {
        await h.escribir(buscar(p), 'pegante 500', { fijo: true, ritmo: 85 }); await h.palabra('Este pegante', 0); await h.senalar(p.getByText(/Solo en bodega/).first(), 2.2, { fijo: true }) } },
      { voz: 'Al tocarlo, el sistema te deja pasarlo de bodega a almacén ahí mismo. Primero tráelo, y luego toca Pasar a almacén.', hacer: async (p, h) => {
        await h.tocar(resultado(p, 'PEG-0002'), { fijo: true, fy: .3 }); await h.palabra('pasarlo de bodega', 0); await h.senalar(p.getByLabel('Unidades a pasar de bodega'), 1.7, { fijo: true }); await h.palabra('toca Pasar', -.2); await h.tocar(p.getByRole('button', { name: 'Pasar a almacén' }), { fijo: true }) }, pausa: .8 },
      { voz: 'Lo vuelves a buscar, y ahora sí entra a la venta.', hacer: async (p, h) => {
        await h.escribir(buscar(p), 'pegante', { fijo: true, ritmo: 70 }); await p.getByText('PEG-0002').waitFor(); await h.esperar(.4); await h.tocar(resultado(p, 'PEG-0002'), { fijo: true, fy: .3 }) }, pausa: .7 },
    ] },
    { titulo: 'El cliente', pasos: [
      { voz: 'Si no pones cliente, la venta queda como cliente de mostrador. Para una venta de contado está bien.', hacer: async (p, h) => { await h.palabra('cliente de mostrador', .3); await h.senalar(p.getByRole('button', { name: 'Mostrador' }), 1.7, { fijo: true }) } },
      { voz: 'Ponlo cuando compra a crédito, quiere factura, o tiene precios especiales. Toca el ícono de la persona y búscalo por nombre, teléfono o cédula.', hacer: async (p, h) => {
        await h.palabra('Toca el ícono', 0); await h.tocar(p.getByRole('button', { name: 'Mostrador' }), { fijo: true }); await h.palabra('por nombre', .3); await h.escribir(p.getByLabel('Buscar cliente'), 'marta', { fijo: true, ritmo: 120 }) } },
      { voz: 'La toco, y su nombre queda arriba. Si es nuevo, lo creas ahí mismo con el botón Nuevo.', hacer: async (p, h) => { 
        await p.getByText('Marta Jiménez').waitFor(); await h.tocar(p.getByText('Marta Jiménez').first(), { fijo: true }); await h.palabra('queda arriba', .2); await h.senalar(p.locator('header button').filter({ hasText: 'Marta' }), 1.5, { fijo: true })
        await h.palabra('lo creas ahí', .4); await h.tocar(p.locator('header button').filter({ hasText: 'Marta' }), { fijo: true }); await h.senalar(p.getByRole('button', { name: 'Nuevo', exact: true }), 1.2, { fijo: true }); await h.tocar(p.locator('header button').filter({ hasText: 'Marta' }), { fijo: true }) } },
    ] },
    { titulo: 'Descuentos', pasos: [
      { voz: 'Para dar un descuento, toca el botón Descuento. En la tarjeta del producto aparece un interruptor.', hacer: async (p, h) => {
        await h.palabra('toca el botón', .1); await h.tocar(p.getByRole('button', { name: 'Descuento', exact: true })); await h.palabra('aparece un', .3); const s = p.getByLabel('Descuento en este producto').last(); await h.acercar(s, 200, 330); await h.senalar(s, 1.2, { fijo: true, margen: 8 }) } },
      { voz: 'Actívalo, y escribe el porcentaje. El máximo es diez por ciento.', hacer: async (p, h) => {
        await h.tocar(p.getByLabel('Descuento en este producto').last(), { fijo: true }); const c = p.getByLabel('Porcentaje de descuento').last()
        await h.palabra('escribe el', .1); await h.tocar(c, { fijo: true, despues: .15 }); await c.fill('5'); await h.palabra('El máximo', 0); await h.senalar(p.getByText(/máx\. 10/).last(), 1.7, { fijo: true }) } },
      { voz: 'Los bombillos no lo permiten, porque ya tienen precio por cantidad. Un descuento no se suma con otro.', hacer: async (p, h) => { await h.bajar(-900, 1); await h.palabra('ya tienen precio', 0); await h.senalar(p.getByText(/sin descuento adicional/).first(), 2.2, { fijo: true }) } },
      { rol: 'admin', voz: 'El tope del diez por ciento y los precios de los productos solo los cambia un administrador. Si un cliente pide más, consúltalo primero.' },
    ] },
    { titulo: 'Cobrar en efectivo', pasos: [
      { voz: 'Con la lista completa, toca Cobrar.', hacer: async (p, h) => { await h.palabra('toca Cobrar', .2); await h.tocar(cobrar(p), { fijo: true }) } },
      { voz: 'Primero confirma el total con el cliente. Luego elige cómo paga.', hacer: async (p, h) => { await h.palabra('el total', .2); await h.senalar(p.locator('p.cifra').first(), 1.5, { fijo: true }); await h.palabra('Luego elige', 0); await h.senalar(p.locator('fieldset').first(), 1.7, { fijo: true }) } },
      { voz: 'En efectivo, toca el billete con el que paga, o escribe otro valor.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: 'Efectivo' }), { fijo: true }); await h.palabra('toca el billete', -.1); await h.tocar(p.getByRole('button', { name: '$100.000' })) } },
      { voz: 'Y aquí está el vuelto, ya calculado.', hacer: async (p, h) => { await h.acercar(p.getByText('Vuelto', { exact: true }), 200, 260); await h.senalar(p.locator('div').filter({ has: p.getByText('Vuelto', { exact: true }) }).last(), 1.7, { fijo: true }) }, pausa: .7 },
    ] },
    { titulo: 'Otros medios de pago', pasos: [
      { voz: 'Con Nequi, DaviPlata o tarjeta, revisa que el pago sí llegó antes de registrar. No te fíes solo del pantallazo del cliente.', hacer: async (p, h) => { await h.bajar(-1200, .8); await h.tocar(p.getByRole('button', { name: 'Nequi' }).first(), { fijo: true }); await h.palabra('revisa que', 0); await h.senalar(p.getByText(/Confirma que el pago llegó/), 2.4) } },
      { voz: 'Si paga una parte en efectivo y otra por Nequi, usa Varios medios.', hacer: async (p, h) => { await h.palabra('usa Varios', .3); await h.tocar(p.getByRole('button', { name: 'Varios medios' }), { fijo: true }) } },
      { voz: 'Activa cada medio, y escribe cuánto va por cada uno. En efectivo, escribe también cuánto recibes. La suma tiene que dar el total; si falta algo, el sistema te avisa.', hacer: async (p, h) => {
        const m = p.getByLabel('Monto'); await h.tocar(m.first(), { despues: .1 }); await m.first().fill('20000'); await h.palabra('escribe también', .2); await h.tocar(p.getByLabel(/^Recibido/).first(), { despues: .1 }); await p.getByLabel(/^Recibido/).first().fill('20000'); await h.senalar(p.getByText(/Falta repartir/), 1.3); await h.tocar(p.locator('[role=switch]').nth(1), { despues: .3 }); const b = p.getByLabel('Monto').nth(1); await h.tocar(b, { despues: .1 }); await b.fill(String(await p.evaluate(() => Number([...document.querySelectorAll('p.cifra')].map(e => e.textContent).find(t => /\$/.test(t)).replace(/\D/g, '')) - 20000))) }, pausa: .9 },
      { voz: 'Crédito es para fiar. Y Cobrar con {QR|cu erre} tiene su propio video.', hacer: async (p, h) => { await h.bajar(-1200, .8); await h.senalar(p.getByRole('button', { name: 'Crédito' }), 1.1, { fijo: true }); await h.palabra('Cobrar con', .7); await h.tocar(p.getByRole('button', { name: 'Efectivo' }).first(), { fijo: true }); await h.senalar(p.getByRole('button', { name: 'Cobrar con QR' }), 1.4, { fijo: true }) } },
    ] },
    { titulo: 'Registrar y entregar el recibo', pasos: [
      { voz: 'Esta venta es en efectivo. Pongo con cuánto paga, y toco Registrar una sola vez.', hacer: async (p, h) => { await h.palabra('con cuánto', .3); await h.tocar(p.getByRole('button', { name: '$100.000' })); await h.palabra('Registrar', .3); await h.tocar(p.getByRole('button', { name: 'Registrar', exact: true }).last(), { fijo: true }); await p.waitForURL(/ventas\/[0-9a-f-]{20}/) }, pausa: 1 },
      { voz: 'Listo. La venta quedó guardada, el inventario bajó solo, y el dinero ya está en la caja.', hacer: async (p, h) => { await h.quieta(); await h.en(.8); await h.cerrarAvisos() } },
      { voz: 'En Recibo lo imprimes en la impresora de tirilla, o se lo mandas al cliente por WhatsApp.', hacer: async (p, h) => {
        await h.tocar(p.getByRole('link', { name: 'Recibo' }).or(p.getByRole('button', { name: 'Recibo' })).first(), { fijo: true }); await p.getByRole('button', { name: 'Imprimir recibo' }).waitFor(); await h.palabra('lo imprimes', .1); await h.senalar(p.getByRole('button', { name: 'Imprimir recibo' }), 1.4, { fijo: true }); await h.palabra('se lo mandas', .2); await h.senalar(p.getByLabel('WhatsApp cliente'), 1.8, { fijo: true }) } },
      { voz: 'Más abajo ves cómo queda. Si el cliente no quiere recibo, al cobrar usa: Registrar sin recibo.', hacer: async (p, h) => { await h.bajar(420, 1.4) }, pausa: .6 },
    ] },
    { titulo: 'Si algo salió mal', pasos: [
      { voz: 'Antes de registrar puedes corregir todo: vuelve con la flecha de arriba, y cambia lo que necesites.', hacer: async (p, h) => {
        await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas/nueva'); await p.waitForLoadState('networkidle').catch(() => {}); await buscar(p).fill('alicate'); await resultado(p, 'ALI-0001').click(); await p.waitForTimeout(400); await cobrar(p).click() })
        await h.palabra('la flecha', .3); await h.tocar(p.getByLabel('Volver a la venta'), { fijo: true }) } },
      { voz: 'Si sales sin registrar, el sistema te pregunta, porque esa venta no se guarda.', hacer: async (p, h) => { await h.tocar(p.getByLabel('Salir de la venta'), { fijo: true }); await h.en(.95); await h.tocar(p.getByRole('button', { name: 'Cancelar venta' }), { fijo: true }) }, pausa: .7 },
      { rol: 'admin', voz: 'Pero si la venta ya quedó registrada, anularla, devolver un producto o cambiarlo solo lo puede hacer un administrador.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas') }) } },
      { rol: 'admin', voz: 'Dile el número del recibo, que está en la lista de ventas, y no hagas otra venta para compensar, porque descuadras la caja y el inventario.', hacer: async (p, h) => { await h.bajar(260, 1.2); await h.palabra('el número', .1); await h.senalar(p.getByText(/#\s?\d+/).first(), 1.8) } },
    ] },
  ],
}
