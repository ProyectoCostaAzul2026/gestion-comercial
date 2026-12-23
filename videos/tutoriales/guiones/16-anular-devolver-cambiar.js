const { boton, texto, ve, llenar, si, sql } = require('./comun')
const venta = codigo => sql(`select v.id from ventas v join venta_items i on i.venta_id=v.id join productos p on p.id=i.producto_id where v.estado='completada' and v.tipo_pago<>'credito' and p.codigo='${codigo}' order by v.created_at desc limit 1`)
module.exports = {
  id: '16-anular-devolver-cambiar', numero: 16, titulo: 'Anular, devolver y cambiar una venta', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/ventas',
  presentacion: 'Video dieciséis. Corregir una venta que ya se registró: devolver un producto, cambiarlo por otro, o anular la venta completa.',
  siguiente: 'Precios y márgenes',
  cierre: 'Así la caja y el inventario siempre cuadran. En el siguiente video: precios y márgenes.',
  capitulos: [
    { titulo: 'Cuál usar', pasos: [
      { voz: 'Hay tres caminos. Devolver, si el cliente trae algo y se le regresa el dinero. Cambiar, si se lleva otra cosa a cambio. Y Anular, si toda la venta estuvo mal.', hacer: async (p, h) => { const c = require('./comun'); await c.lamina(p, 'Corregir una venta', ['Devolver: entrega un producto y recibe su dinero', 'Cambiar: entrega un producto y se lleva otro', 'Anular: toda la venta estuvo mal']); await h.palabra('Devolver', .1); await c.renglon(p, 1); await h.palabra('Cambiar', .1); await c.renglon(p, 2); await h.palabra('Anular', .1); await c.renglon(p, 3) }, pausa: .8 },
      { voz: 'Nunca se corrige haciendo otra venta. Eso descuadra la caja y el inventario.' },
    ] },
    { titulo: 'Devolver', pasos: [
      { voz: 'Busca la venta por el número del recibo o por el cliente, y ábrela.', hacer: async (p, h) => { await h.corte(async () => { await require('./comun').quitarLamina(p); await p.goto(h.base + '/dashboard/ventas/' + venta('LLA-0009')); await p.waitForTimeout(800) }) } },
      { voz: 'Al final del detalle están las tres acciones. Solo las ven los administradores. Toca: Devolver productos.', hacer: async (p, h) => { await h.bajar(3000, 1.6); await h.palabra('Toca', .1); await h.tocar(p.getByRole('link', { name: 'Devolver productos' })); await p.waitForURL('**accion=devolver') } },
      { voz: 'Marca lo que devuelve, y cuántas unidades. Aquí devuelve un bombillo de los dos que llevó.', hacer: async (p, h) => { const f = p.locator('main label, main div').filter({ hasText: /^Bombillo LED/ }); const c = p.locator('main input[type=checkbox]').nth(1); await h.tocar(c); await h.palabra('cuántas', .1); await llenar(h, p.locator('main input[type=number]').nth(1), '1') } },
      { voz: 'Si salió dañado, marca: Enviar a garantía. Queda elegido su proveedor. Así no vuelve a la vitrina, y queda pendiente de que lo cambien.', hacer: async (p, h) => { await h.palabra('marca', .1); await h.tocar(p.getByLabel(/Enviar a garantía/).first()) }, pausa: .5 },
      { voz: 'El sistema calcula cuánto se le devuelve, contando los descuentos que tuvo. Elige por dónde sale el dinero.', hacer: async (p, h) => { await h.senalar(texto(p, 'Monto a devolver').locator('xpath=../..'), 2, { margen: 4 }); await h.palabra('Elige por', .1); await h.senalar(p.locator('main select').last(), 1.5) } },
      { voz: 'Escribe la razón, que es obligatoria, y confirma. El sistema te muestra un resumen antes de guardar.', hacer: async (p, h) => { await h.escribir(p.locator('main textarea').last(), 'No enciende', { ritmo: 70 }); await h.palabra('confirma', .1); await h.tocar(boton(p, 'Confirmar devolución')); await si(p, h, 'Registrar devolución') }, pausa: 1 },
    ] },
    { titulo: 'Cambiar por otro', pasos: [
      { voz: 'Ahora un cambio. El cliente llevó un flexómetro, y quiere otro. Toca: Cambiar productos, y marca el que entrega.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas/' + venta('FLE-0003')); await p.waitForTimeout(800); await p.evaluate(() => scrollTo(0, 9999)); await h.cerrarAvisos(); await p.keyboard.press('Escape') }); await h.palabra('Toca', .1); await h.tocar(p.getByRole('link', { name: 'Cambiar productos' })); await p.waitForURL('**accion=cambiar'); await h.palabra('marca el', .1); await h.tocar(p.locator('main input[type=checkbox]').first()) } },
      { voz: 'Toca Siguiente, y busca el que se lleva.', hacer: async (p, h) => { await h.tocar(boton(p, /Siguiente/)); await h.palabra('busca', .1); await h.escribir(p.getByPlaceholder('Buscar producto a agregar…'), 'candado 40', { ritmo: 80 }); await h.esperar(.6); await h.tocar(p.locator('main button').filter({ hasText: /Candado/ }).first()) } },
      { voz: 'El sistema saca la diferencia. Si el nuevo vale más, te dice cuánto cobrar. Si vale menos, cuánto devolver.', hacer: async (p, h) => { await h.palabra('la diferencia', .1); await h.senalar(p.getByText(/[Dd]iferencia|[Cc]obrar|[Dd]evolver/).last(), 2.4) } },
      { voz: 'Escribe la razón, y confirma. Un producto sale, el otro vuelve al inventario, y la caja se ajusta sola.', hacer: async (p, h) => { await h.escribir(p.locator('main textarea').last(), 'Quería otra cosa', { ritmo: 60 }); await h.palabra('confirma', .1); await h.tocar(boton(p, 'Confirmar cambio')); await si(p, h, 'Registrar cambio') }, pausa: 1 },
    ] },
    { titulo: 'Anular', pasos: [
      { voz: 'Para anular la venta completa, toca: Anular venta. Úsalo cuando se registró por error, o se registró dos veces.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas/' + venta('CAB-0002')); await p.waitForTimeout(800); await p.evaluate(() => scrollTo(0, 9999)); await h.cerrarAvisos() }); await h.palabra('Anular venta', .1); await h.tocar(p.getByRole('link', { name: 'Anular venta' })); await p.waitForURL('**accion=anular') } },
      { voz: 'Escribe el motivo, y confirma. Todos los productos vuelven al inventario, y el dinero sale por donde entró.', hacer: async (p, h) => { await h.escribir(p.locator('main textarea').last(), 'Se registró dos veces', { ritmo: 55 }); await h.palabra('confirma', .1); await h.tocar(boton(p, 'Confirmar anulación')); await si(p, h, 'Anular venta') }, pausa: 1 },
      { voz: 'La venta no se borra. Queda marcada como anulada, con el motivo y quién la anuló.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.senalar(p.getByText('Anulada').first(), 2) } },
    ] },
    { titulo: 'Si era a crédito', pasos: [
      { voz: 'Si la venta era fiada, primero se baja la deuda del cliente. Solo se le devuelve dinero si ya había abonado más de lo que queda debiendo. Antes de confirmar, la pantalla te lo muestra.' },
      { voz: 'Y todo lo que hagas aquí queda en la bitácora.' },
    ] },
  ],
}
