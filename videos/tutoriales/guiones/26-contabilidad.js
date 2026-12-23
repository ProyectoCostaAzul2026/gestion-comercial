const { boton, texto, ve } = require('./comun'), c = require('./comun')
module.exports = {
  id: '26-contabilidad', numero: 26, titulo: 'Contabilidad y Excel del contador', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/contabilidad',
  presentacion: 'Video veintiséis. La contabilidad: de dónde sale cada peso, y el archivo de Excel para tu contador.',
  siguiente: 'Página web, configuración y bitácora',
  cierre: 'Manda ese archivo cada mes, y el contador te lo va a agradecer. En el siguiente video: la página web, la configuración, y la bitácora.',
  capitulos: [
    { titulo: 'La utilidad', pasos: [
      { voz: 'Elige el mes. Lo primero que ves es la utilidad: lo que de verdad ganó el negocio.', hacer: async (p, h) => { await h.palabra('la utilidad', .1); await h.senalar(p.getByText('Utilidad del periodo').locator('xpath=..'), 2.2, { margen: 4 }) } },
      { voz: 'Debajo está cómo se llega a ese número. Las ventas, menos lo que costó la mercancía, menos los gastos, menos la nómina.', hacer: async (p, h) => { await h.bajar(300, 1.6); await h.palabra('menos lo que', .1); await h.senalar(texto(p, 'Costo de la mercancía vendida'), 1.6) } },
      { voz: 'Los retiros del dueño no están aquí, porque no son un gasto. Es ganancia que se sacó.' },
    ] },
    { titulo: 'El detalle', pasos: [
      { voz: 'Cada parte se abre y se cierra. En Ingresos está venta por venta. Toca una y te lleva al recibo.', hacer: async (p, h) => { await h.acercar(p.getByRole('button', { name: /^Ingresos/ }), 90, 380); await h.palabra('Toca una', .1); await h.senalar(p.getByRole('link', { name: /^Ticket #/ }).first(), 1.6) } },
      { voz: 'En Costo de la mercancía ves producto por producto, y puedes filtrar por proveedor. También hay gastos, nómina, y las cuentas por cobrar y por pagar.', hacer: async (p, h) => { const b = p.getByRole('button', { name: /^Ingresos/ }); await h.tocar(b); await h.esperar(.3); await h.bajar(500, 1.8); await h.bajar(700, 2) } },
      { voz: 'Si falta un gasto, regístralo aquí o en la caja. Es el mismo formulario, y no se duplica.' },
    ] },
    { titulo: 'El Excel del contador', pasos: [
      { voz: 'Arriba está el botón: Excel para el contador. Descarga un archivo con todo el periodo que elegiste.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.palabra('Excel', .1); await h.senalar(p.getByRole('link', { name: 'Excel para el contador' }), 2.4) } },
      { voz: 'Trae el resumen, las ventas, las compras, los gastos, la nómina, y lo que se debe. Cada cosa en su hoja, y con las fórmulas a la vista.', hacer: async (p, h) => { await c.lamina(p, 'El Excel trae', ['Resumen del periodo', 'Ventas y su costo', 'Compras y proveedores', 'Gastos y nómina', 'Cuentas por cobrar y por pagar']); for (const [n, w] of [[1, 'el resumen'], [2, 'las ventas'], [3, 'las compras'], [4, 'los gastos'], [5, 'lo que se debe']]) { await h.palabra(w, .1); await c.renglon(p, n) } }, pausa: .8 },
      { voz: 'Antes de mandarlo, revisa tres cosas: que estén todos los gastos, que la caja esté cerrada todos los días, y que no falte ninguna factura de proveedor.', hacer: async (p, h) => { await h.corte(() => c.quitarLamina(p)); await c.lamina(p, 'Antes de mandarlo', ['Todos los gastos registrados', 'La caja cerrada todos los días', 'Las facturas de proveedores completas']); await h.palabra('todos los gastos', .1); await c.renglon(p, 1); await h.palabra('la caja', .1); await c.renglon(p, 2); await h.palabra('ninguna factura', .1); await c.renglon(p, 3) }, pausa: .8 },
      { voz: 'El I.V.A. que aparece es solo informativo. Cualquier duda sobre impuestos, consúltala con tu contador.' },
    ] },
  ],
}
