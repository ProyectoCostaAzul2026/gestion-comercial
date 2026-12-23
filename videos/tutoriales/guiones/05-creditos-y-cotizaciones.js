const { cobrar, registrar, boton, texto, poner, menu, barra } = require('./comun')
module.exports = {
  id: '05-creditos-y-cotizaciones', numero: 5, titulo: 'Créditos, abonos y cotizaciones', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/ventas/nueva',
  presentacion: 'Video cinco. Vender a crédito, recibir abonos, recordar un pago, hacer cotizaciones, y buscar una venta vieja.',
  siguiente: 'Clientes',
  cierre: 'Con esto manejas créditos y cotizaciones. En el siguiente video, los clientes.',
  capitulos: [
    { titulo: 'Vender a crédito', pasos: [
      { voz: 'Para fiar, la venta necesita un cliente registrado. Toca el muñequito de arriba, y búscalo por nombre o celular.', hacer: async (p, h) => { await h.corte(() => poner(p, 'codo 1/2 presion', 'COD-0001')); await h.palabra('Toca el', .1); await h.tocar(p.getByRole('button', { name: 'Mostrador' }), { fijo: true }); await h.palabra('búscalo', .2); await h.escribir(p.getByLabel('Buscar cliente'), 'roble', { fijo: true }); await h.esperar(.4); await h.tocar(p.getByRole('button', { name: /El Roble/ }).first(), { fijo: true }) } },
      { voz: 'Toca Cobrar, y elige Crédito.', hacer: async (p, h) => { await h.tocar(cobrar(p), { fijo: true }); await h.palabra('Crédito', .1); await h.tocar(p.getByRole('button', { name: 'Crédito', exact: true })) } },
      { voz: 'Pon la fecha en que va a pagar. Es opcional, pero así el sistema te avisa cuando se venza.', hacer: async (p, h) => { const f = p.getByLabel(/Fecha en que pagará/); await h.tocar(f); await f.fill('2027-01-15'); await h.palabra('Es opcional', 0) } },
      { voz: 'Registra. Los productos salen del inventario, y la deuda queda en la cuenta del cliente. A la caja no entra nada todavía.', hacer: async (p, h) => { await h.tocar(registrar(p), { fijo: true }); await p.waitForURL(/ventas\/[0-9a-f-]{20}/, { timeout: 12000 }) }, pausa: .7 },
    ] },
    { titulo: 'Recibir un abono', pasos: [
      { voz: 'Cuando venga a pagar, abre Más, y Clientes. Los que deben tienen el saldo en rojo.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('abre Más', .1); await menu(p, h, 'Clientes', 'y Clientes') } },
      { voz: 'Entro a Obras Rivera. Arriba dice cuánto debe, y abajo está cada crédito con su fecha.', hacer: async (p, h) => { await h.tocar(p.getByRole('link', { name: /Obras Rivera/ }).first()); await p.waitForURL(/clientes\/[0-9a-f-]{20}/); await h.palabra('cuánto debe', .2); await h.senalar(p.getByText('Debe', { exact: true }).locator('xpath=..'), 1.4, { margen: 0 }); await h.palabra('cada crédito', .2); await h.acercar(boton(p, 'Registrar abono')) } },
      { voz: 'Toca: Registrar abono. Sale el saldo completo. Si paga solo una parte, cambia el monto.', hacer: async (p, h) => { await h.tocar(boton(p, 'Registrar abono').first()); await h.palabra('cambia el', .3); const m = p.locator('input[type=number]').first(); await h.tocar(m, { despues: .1 }); await m.fill(''); await h.escribir(m, '10000', { tocar: false }) } },
      { voz: 'Elige cómo te pagó: efectivo, Nequi, Daviplata o tarjeta. Si fue mezclado, agrega otra fuente.', hacer: async (p, h) => { await h.senalar(p.getByText('Fuentes de pago').locator('xpath=../..'), 2.4) } },
      { voz: 'Toca Registrar abono, confirma, y la deuda baja de una vez. Ese dinero sí entra a la caja de hoy.', hacer: async (p, h) => { await h.tocar(boton(p, 'Registrar abono').last()); await h.esperar(.5); await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Registrar abono' }).last(), { fijo: true }); await h.esperar(1); await h.bajar(-900, .8) }, pausa: .7 },
    ] },
    { titulo: 'Recordar un pago', pasos: [
      { voz: 'Para cobrar sin llamar, toca: Recordarle el pago por WhatsApp. El mensaje ya va escrito con el saldo. Solo lo envías.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('Recordarle', .1); await h.senalar(p.getByRole('button', { name: /Recordarle el pago/ }), 3) } },
      { voz: 'Y si acuerdan otro día, toca Cambiar fecha.', hacer: async (p, h) => { await h.palabra('Cambiar', .2); await h.senalar(boton(p, 'Cambiar fecha').first(), 1.5) } },
    ] },
    { titulo: 'Hacer una cotización', pasos: [
      { voz: 'Si el cliente solo quiere saber cuánto le vale, haz una cotización. Entra a Ventas, y toca Cotización.', hacer: async (p, h) => { await h.palabra('Entra a', .1); await h.tocar(barra(p, 'Ventas'), { fijo: true }); await h.palabra('toca Cotización', .1); await h.tocar(p.getByRole('link', { name: 'Cotización' }).first()); await p.waitForURL('**/cotizacion') } },
      { voz: 'Escribe el nombre y el celular del cliente, y cuántos días sostienes el precio.', hacer: async (p, h) => { await h.escribir(p.getByPlaceholder('Nombre del cliente…'), 'Julián Torres', { ritmo: 60 }); await h.palabra('el celular', 0); await h.escribir(p.getByPlaceholder('310 123 4567'), '3005550222', { ritmo: 55 }); await h.senalar(p.getByLabel('Días de validez'), 1) } },
      { voz: 'Busca los productos igual que en una venta, y pon las cantidades.', hacer: async (p, h) => { const b = p.getByPlaceholder('Buscar producto…'); await h.escribir(b, 'tomacorriente', { ritmo: 60 }); await h.esperar(.5); await h.tocar(p.getByRole('button', { name: /Doble Polo a Tierra 15 A/ }).first()); await h.palabra('las cantidades', 0); const c = p.getByText(/^Cantidad/).first().locator('xpath=..').locator('input'); await h.tocar(c, { despues: .1 }); await c.fill(''); await h.escribir(c, '10', { tocar: false }) }, pausa: .6 },
      { voz: 'También puedes agregar servicios, un descuento, y observaciones. Al final está el total.', hacer: async (p, h) => { await h.bajar(420, 1.4); await h.palabra('Al final', .1); await h.senalar(texto(p, 'Total cotizado').locator('xpath=..'), 1.5) } },
      { voz: 'Envíala por WhatsApp, o imprímela en la tirilla o en hoja carta. Una cotización no descuenta el inventario, ni aparta los productos.', hacer: async (p, h) => { await h.senalar(p.getByRole('button', { name: /Enviar WhatsApp/ }), 1.4); await h.palabra('imprímela', .1); await h.senalar(p.getByRole('button', { name: /POS 80/ }), 1.2, { fijo: true }) } },
    ] },
    { titulo: 'Buscar una venta', pasos: [
      { voz: 'Para encontrar una venta vieja, entra a Ventas, y toca Cambiar en la fecha.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas'); await p.waitForTimeout(700) }); await h.palabra('toca Cambiar', .1); await h.tocar(texto(p, 'Cambiar', true)) } },
      { voz: 'Elige desde qué día hasta qué día, y si quieres, la forma de pago. También puedes buscar por el número del recibo, o por el cliente.', hacer: async (p, h) => { const d = p.getByLabel('Desde'); await h.tocar(d); await d.fill('2026-12-01'); await h.quieta(); await h.palabra('También puedes', 0); await h.escribir(p.getByPlaceholder(/Buscar por ticket/), 'marta', { ritmo: 90 }) }, pausa: .7 },
      { voz: 'Abre la venta para ver qué llevó, volver a imprimir el recibo, o mandarlo por WhatsApp.', hacer: async (p, h) => { await h.tocar(p.getByRole('link', { name: /Marta/ }).first()); await p.waitForURL(/ventas\/[0-9a-f-]{20}/); await h.palabra('volver a', .1); await h.senalar(p.getByRole('link', { name: /Recibo/ }).first(), 2) } },
      { rol: 'admin', voz: 'Tú ves tus propias ventas. Un administrador ve las de todos, y es el único que puede anular, devolver o cambiar.' },
    ] },
  ],
}
