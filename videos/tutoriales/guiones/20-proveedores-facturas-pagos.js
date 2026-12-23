const { boton, texto, ve, llenar, si, sql, elegir } = require('./comun')
const prov = q => sql(`select id from proveedores where nombre like '${q}%'`)
module.exports = {
  id: '20-proveedores-facturas-pagos', numero: 20, titulo: 'Proveedores, facturas y pagos', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/proveedores',
  presentacion: 'Video veinte. A quién le compras, cuánto le debes, cuándo hay que pagar, y qué pedirle.',
  siguiente: 'Caja: gastos, retiros y traslados',
  cierre: 'Si revisas esto cada semana, no se te vence ninguna factura. En el siguiente video, la caja.',
  capitulos: [
    { titulo: 'Qué hay que pagar', pasos: [
      { voz: 'Arriba está lo urgente: lo que se paga hoy, y lo que vence en los próximos siete días.', hacer: async (p, h) => { await h.palabra('lo que se paga', .1); await h.senalar(texto(p, 'Pagos para hoy').locator('xpath=../..'), 1.8, { margen: 2 }); await h.palabra('próximos', .1); await h.senalar(texto(p, 'Próximos 7 días').locator('xpath=../..'), 1.6, { margen: 2 }) } },
      { voz: 'Debajo, cada proveedor con cuánto le debes, y su teléfono. Toca uno para entrar.', hacer: async (p, h) => { await h.bajar(330, 1.3); await h.palabra('Toca uno', .1); await h.tocar(p.getByRole('link', { name: 'Pinturas La Brocha' }).first()); await p.waitForURL(/proveedores\/[0-9a-f-]{20}/) } },
      { voz: 'Si es nuevo, lo creas con: Agregar proveedor. Pon el celular y el correo del vendedor, porque ahí llegan los pedidos y los reclamos.', hacer: async (p, h) => { await h.palabra('Pon el', .1); await h.bajar(120, .8) } },
    ] },
    { titulo: 'Facturas', pasos: [
      { voz: 'Al final están sus facturas. Las de las recepciones aparecen solas.', hacer: async (p, h) => { await h.acercar(boton(p, 'Nueva factura'), 130, 300); await h.senalar(texto(p, /^Factura #/), 1.8) } },
      { voz: 'Si no es de mercancía, la agregas a mano, con: Nueva factura.', hacer: async (p, h) => { await h.palabra('Nueva', .1); await h.tocar(boton(p, 'Nueva factura')) }, pausa: .4 },
      { voz: 'Escribe el número, el total, y las fechas. Si la vas a pagar por partes, agrega las cuotas, y el sistema te recuerda cada una.', hacer: async (p, h) => { await h.escribir(p.getByLabel(/^N° Factura/), 'FV-4301', { ritmo: 70 }); await llenar(h, p.getByLabel(/^Monto total/), '250000'); await h.palabra('las cuotas', .1); await h.senalar(boton(p, 'Agregar cuota'), 1.7) } },
    ] },
    { titulo: 'Pagar', pasos: [
      { voz: 'Para pagar una factura, toca: Registrar pago.', hacer: async (p, h) => { await ve(p, h, '/dashboard/proveedores/' + prov('Pinturas'), async () => { const x = p.getByRole('link', { name: 'Registrar pago' }).first(); await x.scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 120)) }); await h.palabra('Registrar', .1); await h.tocar(p.getByRole('link', { name: 'Registrar pago' }).first()); await p.waitForURL('**/pagar') } },
      { voz: 'Viene el saldo completo. Si es un abono, escribe cuánto. Luego elige por qué medio lo pagas.', hacer: async (p, h) => { await h.palabra('escribe', .1); await llenar(h, p.getByLabel(/^Monto a pagar/), '200000'); await h.palabra('elige', .1); await elegir(p, h, p.getByRole('combobox', { name: 'Método de pago' }).or(p.getByLabel('Método de pago')).first(), /Nequi/) } },
      { voz: 'Confirma, y el dinero sale de ese medio. La factura queda con lo que falta.', hacer: async (p, h) => { await h.tocar(boton(p, 'Registrar pago')); await si(p, h, 'Registrar pago') }, pausa: .9 },
    ] },
    { titulo: 'Hacer un pedido', pasos: [
      { voz: 'El sistema también te ayuda a pedir. Entra al proveedor, y toca: Hacer pedido.', hacer: async (p, h) => { await ve(p, h, '/dashboard/proveedores/' + prov('Distribuidora')); await h.palabra('toca', .1); await h.tocar(boton(p, 'Hacer pedido')); await h.esperar(.4) } },
      { voz: 'Escribe para cuántos días quieres surtir, y toca: Calcular cantidades. Lo saca de lo que se ha vendido en los últimos tres meses.', hacer: async (p, h) => { await h.palabra('Calcular', .1); await h.tocar(boton(p, 'Calcular cantidades')); await h.esperar(1.2) }, pausa: .5 },
      { voz: 'Ajusta lo que necesites. Lo puedes descargar en P.D.F., o mandarlo por WhatsApp al vendedor.', hacer: async (p, h) => { await h.bajar(420, 1.4); await h.palabra('mandarlo', 0); await h.senalar(p.getByRole('button', { name: /WhatsApp/ }).or(p.getByRole('link', { name: /WhatsApp/ })).first(), 1.8) } },
    ] },
  ],
}
