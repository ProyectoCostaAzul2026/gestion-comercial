const { buscar, resultado, cobrar, registrar, boton, texto, poner, ir } = require('./comun')
const cantidad = (p, nombre) => p.getByLabel(new RegExp(`^Cantidad de ${nombre}`)).first()
module.exports = {
  id: '03-ventas-especiales', numero: 3, titulo: 'Ventas especiales', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/ventas/nueva',
  presentacion: 'Video tres. Ventas especiales: por metro o por kilo, tornillería por peso, kits, servicios, cupones, y varias ventas al tiempo. Todo esto lo puede hacer el equipo completo.',
  siguiente: 'Cobrar con QR y avisos por voz',
  cierre: 'Con esto ya puedes vender cualquier cosa de la ferretería. En el siguiente video, cobramos con código QR.',
  capitulos: [
    { titulo: 'Por metro o por kilo', pasos: [
      { voz: 'El cable, el alambre y la malla se venden por rollo completo, o por metro y por kilo. Busco cable doce rojo.', hacer: async (p, h) => { await h.palabra('Busco', .2); await h.escribir(buscar(p), 'cable 12 rojo', { fijo: true, ritmo: 90 }) } },
      { voz: 'Aparecen dos botones. Unidad completa es el rollo entero. Por metro es lo que se corta.', hacer: async (p, h) => {
        const li = p.locator('li').filter({ hasText: '12 Calibre' }).first(); await h.palabra('Unidad completa', .1); await h.senalar(li.getByRole('button', { name: /Unidad completa/ }), 1.6, { fijo: true, margen: 0 }); await h.palabra('Por metro', .1); await h.senalar(li.getByRole('button', { name: /Por Metro/ }), 1.6, { fijo: true, margen: 0 }) } },
      { voz: 'Fíjate que también dice cuántos metros quedan del rollo que está empezado.', hacer: async (p, h) => { await h.palabra('cuántos metros', .2); await h.senalar(p.locator('li').filter({ hasText: '12 Calibre' }).first().getByText(/quedan/), 1.8, { fijo: true }) } },
      { voz: 'Toco Por metro, y escribo los metros que pide el cliente: veinticinco.', hacer: async (p, h) => {
        await h.tocar(p.locator('li').filter({ hasText: '12 Calibre' }).first().getByRole('button', { name: /Por Metro/ }), { fijo: true }); const c = cantidad(p, 'Cable'); await h.palabra('escribo', 0); await h.tocar(c, { despues: .2 }); await c.fill(''); await h.escribir(c, '25', { tocar: false }) } },
      { voz: 'Si lleva cincuenta metros o más, el metro le sale más barato, y el sistema lo aplica solo. Avísale al cliente.', hacer: async (p, h) => { await h.palabra('cincuenta', .3); await h.senalar(p.getByText(/Lleve 50/).first(), 2.6, { fijo: true }) } },
      { voz: 'Al registrar, los metros salen del rollo empezado. Si no alcanzan, el sistema abre otro rollo del almacén. Tú no tienes que descontar nada.' },
    ] },
    { titulo: 'Tornillos por peso', pasos: [
      { voz: 'Los tornillos se cobran por unidad, pero no hay que contarlos: se pesan. Busco el tornillo de seis por uno.', hacer: async (p, h) => { await h.palabra('Busco', .2); await h.escribir(buscar(p), 'tornillo 6x1', { fijo: true, ritmo: 85 }); await h.esperar(.5); await h.tocar(resultado(p, 'TOR-0001'), { fijo: true, fy: .3 }) } },
      { voz: 'Escribo cien, y debajo aparece cuánto deben pesar en la báscula.', hacer: async (p, h) => { const c = cantidad(p, 'Tornillo'); await h.tocar(c, { despues: .15 }); await c.fill(''); await h.escribir(c, '100', { tocar: false }); await h.palabra('cuánto deben', .1); await h.senalar(p.getByText(/pesa|Pesa/).filter({ hasText: / g|kg/ }).last(), 2.2) }, pausa: .6 },
      { voz: 'También sirve al revés. Pesa primero lo que cogiste, escribe los gramos, y el sistema te dice cuántos tornillos son.', hacer: async (p, h) => {
        const i = p.getByLabel('Peso en la báscula (g)').last(); await h.palabra('escribe los', .3); await h.escribir(i, '240', { ritmo: 160 }); await h.palabra('te dice', 0); await h.senalar(p.getByRole('button', { name: /^Son/ }), 1.8) } },
      { voz: 'Tocas el botón, y esa cantidad queda en la venta. Recuerda poner la báscula en cero con la bolsa o el recipiente encima.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Son/ })) } },
    ] },
    { titulo: 'Kits', pasos: [
      { voz: 'Un kit son varios productos que se venden juntos, con un descuento. Toca Kit.', hacer: async (p, h) => { await h.palabra('Toca Kit', .2); await h.tocar(boton(p, 'Kit')) } },
      { voz: 'Elige el kit, y entran todos sus productos de una vez, con el descuento ya puesto.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /Kit de instalación/ }).first()); await h.palabra('con el descuento', .3); await h.bajar(330, 1.2) }, pausa: .8 },
      { rol: 'admin', voz: 'Los kits, sus productos y su descuento solo los arma un administrador.' },
    ] },
    { titulo: 'Servicios', pasos: [
      { voz: 'Si cobras un trabajo, como un corte de tubo o una instalación, toca Servicio.', hacer: async (p, h) => { await h.palabra('toca Servicio', .2); await h.tocar(boton(p, 'Servicio')) } },
      { voz: 'Elige uno de la lista. Si no está, lo creas ahí mismo con su nombre y su precio.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /Instalación de candado/ }).first()); await h.palabra('lo creas', 0) }, pausa: .6 },
      { voz: 'El servicio se suma al total, y sale en el recibo. No toca el inventario.', hacer: async (p, h) => { await h.senalar(p.getByText('Instalación de candado').last(), 2) } },
    ] },
    { titulo: 'Cupones', pasos: [
      { voz: 'Si el cliente trae un cupón de la tienda en internet, toca Cupón, y escribe el código.', hacer: async (p, h) => { await h.palabra('toca Cupón', .2); await h.tocar(boton(p, 'Cupón')); await h.palabra('escribe el', .1); await h.escribir(p.getByLabel('Código del cupón'), 'ANUEVO5', { ritmo: 80 }) } },
      { voz: 'Ponle primero el cliente con su celular, porque cada cupón se usa una sola vez por persona. El sistema revisa la fecha y la compra mínima.', hacer: async (p, h) => { await h.en(.5) } },
    ] },
    { titulo: 'Un producto que no está', pasos: [
      { voz: 'Si vas a vender algo que no está en el sistema, no lo dejes sin registrar. Toca la caja con el más, al lado del buscador.', hacer: async (p, h) => { await h.corte(async () => { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400); await p.getByText('Vaciar', { exact: true }).first().dispatchEvent('click'); await p.waitForTimeout(300) }); await h.palabra('la caja', .2); await h.tocar(p.getByLabel('Crear un producto que no está en el inventario'), { fijo: true }) } },
      { voz: 'Escribe el nombre, el precio de venta, y cuántas unidades hay, contando la que vas a vender.', hacer: async (p, h) => { await h.escribir(p.getByLabel('Nombre del producto'), 'Bisagra - Libro', { ritmo: 60 }); await h.palabra('el precio', 0); await h.escribir(p.getByLabel(/Precio de venta/).first(), '4500', { ritmo: 70 }); await h.palabra('cuántas unidades', .1); const u = p.getByLabel(/Unidades que hay/); await h.tocar(u, { despues: .1 }); await u.fill(''); await h.escribir(u, '12', { tocar: false }) } },
      { voz: 'Toca: Crear y agregar. Queda en la venta, y también en la lista Por completar del inventario, para ponerle después la foto, la categoría y el proveedor.', hacer: async (p, h) => { await h.tocar(boton(p, 'Crear y agregar')); await h.palabra('Queda en la', -.4); await h.cerrarAvisos(); await h.senalar(p.locator('li').filter({ hasText: 'Bisagra' }).first(), 2, { margen: 0 }) } },
    ] },
    { titulo: 'Varias ventas a la vez', pasos: [
      { voz: 'Si llega otro cliente antes de terminar, no borres nada. Toca el más, arriba a la derecha.', hacer: async (p, h) => { await h.palabra('Toca el más', .2); await h.tocar(p.getByLabel('Abrir una venta paralela'), { fijo: true }) } },
      { voz: 'Se abre otra venta en una pestaña. Puedes tener hasta tres, y pasar de una a otra.', hacer: async (p, h) => { await h.palabra('en una pestaña', .1); const n = p.getByRole('navigation', { name: 'Ventas abiertas' }); await h.senalar(n, 1.7, { fijo: true, margen: 0 }); await h.palabra('pasar de una', .1); await h.tocar(n.locator('button').first(), { fijo: true }) } },
      { voz: 'Estas ventas sí se guardan solas, pero no para siempre: si pasan quince minutos sin moverlas, el sistema te avisa, y quince minutos después las borra.' },
      { voz: 'Y si te toca irte, puedes pasarle la venta a un compañero con el avioncito de papel. Él la acepta en su celular, y sigue donde tú ibas.', hacer: async (p, h) => { await h.palabra('avioncito', .2); await h.tocar(p.getByRole('button', { name: 'Pasar la venta a otro vendedor' }).first(), { fijo: true }); await h.esperar(.5) }, pausa: .8 },
    ] },
  ],
}
