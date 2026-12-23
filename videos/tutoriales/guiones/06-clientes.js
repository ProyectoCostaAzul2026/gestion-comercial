const { boton, texto, menu } = require('./comun')
module.exports = {
  id: '06-clientes', numero: 6, titulo: 'Clientes', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video seis. Los clientes: buscarlos, crearlos, y ver qué han comprado y qué deben.',
  siguiente: 'Encontrar un producto',
  cierre: 'Eso es todo sobre clientes. En el siguiente video, aprendes a encontrar cualquier producto del inventario.',
  capitulos: [
    { titulo: 'Buscar y llamar', pasos: [
      { voz: 'Abre Más, y toca Clientes.', hacer: async (p, h) => { await menu(p, h, 'Clientes', 'Clientes') } },
      { voz: 'Cada tarjeta muestra el celular, cuántas compras ha hecho, y cuánto suman. Con el teléfono de la derecha lo llamas directamente.', hacer: async (p, h) => { const c = p.getByRole('link', { name: /^Carlos Rodríguez/ }).first(); await h.senalar(c, 2.4, { margen: 0 }); await h.palabra('Con el teléfono', .1); await h.senalar(p.getByRole('link', { name: 'Llamar a Carlos Rodríguez' }), 1.8, { margen: 0 }) } },
      { voz: 'Búscalo por el nombre, por el teléfono, o por la cédula o el NIT.', hacer: async (p, h) => { await h.escribir(p.getByPlaceholder(/Buscar por nombre/), 'jorge', { ritmo: 120 }) } },
    ] },
    { titulo: 'La ficha del cliente', pasos: [
      { voz: 'Tócalo para abrir su ficha. Ahí ves cuánto debe o cuánto ha comprado, sus datos, y todas sus compras.', hacer: async (p, h) => { await h.tocar(p.getByRole('link', { name: /^Jorge Patiño/ }).first()); await p.waitForURL(/clientes\/[0-9a-f-]{20}/); await h.palabra('sus datos', 0); await h.bajar(260, .9); await h.palabra('todas sus', 0); await h.bajar(330, .9) } },
      { voz: 'Toca una compra, y se abre con todos sus productos. Sirve mucho cuando alguien dice: quiero lo mismo de la otra vez.', hacer: async (p, h) => { await h.tocar(p.getByRole('link', { name: /^Ticket/ }).first()); await p.waitForURL(/ventas\/[0-9a-f-]{20}/); await h.palabra('Sirve mucho', 0); await h.bajar(320, 1.4) } },
    ] },
    { titulo: 'Crear un cliente', pasos: [
      { voz: 'Para crear uno, vuelve a la lista, y toca: Agregar cliente. También puedes hacerlo desde la venta.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/clientes'); await p.waitForTimeout(500) }); await h.palabra('Agregar', .1); await h.tocar(p.getByRole('link', { name: 'Agregar cliente' }).first()); await p.waitForURL('**/nuevo') } },
      { voz: 'Lo único obligatorio es el nombre. Con el celular podrás mandarle el recibo y los recordatorios.', hacer: async (p, h) => { await h.escribir(p.getByLabel(/^Nombre/), 'Rosa Helena Díaz', { ritmo: 65 }); await h.palabra('Con el celular', 0); await h.escribir(p.getByLabel(/^Teléfono/), '3005550233', { ritmo: 60 }) } },
      { voz: 'Antes de guardar sus datos, pídele permiso, y marca esta casilla. Es obligatorio por ley. Si no autoriza, guarda solo el nombre.', hacer: async (p, h) => { const c = p.getByRole('checkbox').first(); await h.palabra('marca', .2); await h.tocar(c, { click: true }); await h.palabra('Es obligatorio', 0); await h.senalar(p.getByText(/El cliente autorizó/), 2) } },
      { voz: 'Si no sabes cómo decírselo, toca: Aviso para leerle al cliente.', hacer: async (p, h) => { await h.palabra('Aviso', .1); await h.senalar(p.getByRole('link', { name: 'Aviso para leerle al cliente' }), 1.8) } },
      { voz: 'La parte de factura electrónica solo se llena si el cliente pide factura: el tipo de documento, el correo, y el municipio.', hacer: async (p, h) => { await h.bajar(330, 1.4); await h.palabra('el tipo de', 0); await h.senalar(p.getByText('Para la factura electrónica').locator('xpath=..'), 2.4, { margen: 0 }) } },
      { voz: 'Toca: Crear cliente, y listo.', hacer: async (p, h) => { await h.tocar(boton(p, 'Crear cliente')); await h.esperar(1) }, pausa: .8 },
    ] },
    { titulo: 'Corregir los datos', pasos: [
      { voz: 'Si cambió de celular o hay un error, entra a su ficha, toca Editar, corrige, y guarda.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/clientes'); await p.getByRole('link', { name: /^Carlos Rodríguez/ }).first().click(); await p.waitForURL(/clientes\/[0-9a-f-]{20}/); await p.waitForTimeout(500) }); await h.palabra('toca Editar', .1); await h.tocar(p.getByRole('link', { name: 'Editar' }).first()); await p.waitForURL('**/editar') } },
      { voz: 'El cliente general es para las ventas de mostrador sin nombre. Ese no se edita, ni se le puede fiar.' },
    ] },
  ],
}
