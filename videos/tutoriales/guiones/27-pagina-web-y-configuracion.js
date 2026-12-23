const { boton, texto, ve, llenar } = require('./comun')
const pest = (p, h, n) => h.tocar(boton(p, n).first())
module.exports = {
  id: '27-pagina-web-y-configuracion', numero: 27, titulo: 'Página web, configuración y bitácora', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/pagina-web',
  presentacion: 'Video veintisiete. Manejar la tienda de internet desde el sistema, los datos del negocio, el correo, y la bitácora.',
  siguiente: 'Pagos, facturas, WhatsApp y seguridad',
  cierre: 'Con esto la tienda y el sistema quedan a tu gusto. En el último video: pagos en línea, factura electrónica, WhatsApp, y seguridad.',
  capitulos: [
    { titulo: 'La tienda, en resumen', pasos: [
      { voz: 'En Página web, el resumen te dice cuántos productos hay publicados, y qué le falta a la tienda. Cada cosa tiene su botón.', hacer: async (p, h) => { await h.palabra('cuántos', .1); await h.senalar(texto(p, 'Productos en la web').locator('xpath=..'), 1.6, { margen: 4 }); await h.palabra('qué le falta', 0); await h.bajar(360, 1.8) } },
    ] },
    { titulo: 'Los productos de la tienda', pasos: [
      { voz: 'En Productos decides qué se ve. Con este interruptor lo publicas o lo escondes.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await pest(p, h, 'Productos'); await h.palabra('este interruptor', .1); await h.senalar(p.locator(':not(option)').getByText('En la web', { exact: true }).locator('visible=true').first(), 2) } },
      { voz: 'Con Destacar sale en la portada. Y con el lápiz le pones un nombre más claro para el cliente, sin cambiar el del sistema.', hacer: async (p, h) => { await h.tocar(boton(p, 'Destacar').first()); await h.palabra('el lápiz', .1); await h.senalar(p.getByLabel(/^Cambiar el nombre de/).first(), 1.8) } },
      { voz: 'El precio y las existencias no se tocan aquí: se copian solos del inventario.' },
    ] },
    { titulo: 'Portada, horario y búsquedas', pasos: [
      { voz: 'En Portada cambias el orden con las flechas, escondes partes con el ojo, y agregas banners.', hacer: async (p, h) => { await h.corte(async () => { await p.evaluate(() => scrollTo(0, 0)); await h.cerrarAvisos() }); await pest(p, h, 'Portada'); await h.esperar(.3); await h.palabra('las flechas', .1); await h.senalar(p.getByLabel(/^Bajar Ofertas/), 1.2); await h.palabra('el ojo', .1); await h.senalar(p.getByLabel(/^Ocultar Ofertas/), 1.2) } },
      { voz: 'En Horario y domicilios pones a qué hora abren, y cuánto vale llevar un pedido a cada zona.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await pest(p, h, 'Horario y domicilios'); await h.bajar(480, 1.6) } },
      { voz: 'Y en: Lo que buscan, ves lo que la gente escribió y no encontró. Si muchos buscan manguera, tal vez vale la pena traerla.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await pest(p, h, 'Lo que buscan'); await h.esperar(.3); await h.palabra('Si muchos', .1); await h.senalar(p.getByText(/Manguera para jard/i).first(), 2.2) } },
    ] },
    { titulo: 'Configuración del negocio', pasos: [
      { voz: 'En Configuración, abre: Datos del negocio. Ahí están el nombre, la dirección y el teléfono, que salen en los recibos.', hacer: async (p, h) => { await ve(p, h, '/dashboard/configuracion'); await h.palabra('Datos del', .1); await h.tocar(p.getByText('Datos del negocio').first()); await h.bajar(330, 1.2) } },
      { voz: 'También la base de la caja, el margen normal, y el descuento máximo que puede dar el equipo.', hacer: async (p, h) => { await h.bajar(620, 1.8) } },
      { voz: 'Más abajo agregas categorías de gastos, servicios, y unidades de medida.', hacer: async (p, h) => { await h.acercar(p.getByText('Categorías de gastos').first(), 200, 260); await h.tocar(p.getByText('Servicios', { exact: true }).first()); await h.esperar(.4) }, pausa: .6 },
    ] },
    { titulo: 'El correo', pasos: [
      { voz: 'En: Correo del sistema, conectas una cuenta de Gmail, para mandar las facturas a los clientes, y los reclamos a los proveedores.', hacer: async (p, h) => { await ve(p, h, '/dashboard/configuracion/correo'); await h.bajar(230, 1.4) } },
      { voz: 'No se usa la contraseña normal, sino una contraseña de aplicación, que se crea en tu cuenta de Google. Aquí mismo están los pasos.', hacer: async (p, h) => { await h.palabra('Aquí mismo', -.3); await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.tocar(p.getByText('Cómo configurar Gmail').first()) }, pausa: .9 },
    ] },
    { titulo: 'La bitácora', pasos: [
      { voz: 'La bitácora guarda todo cambio importante: precios, sueldos, ventas anuladas, inventario, y permisos. Quién lo hizo, y a qué hora.', hacer: async (p, h) => { await ve(p, h, '/dashboard/bitacora'); await h.bajar(330, 2) } },
      { voz: 'Puedes filtrar por tema y por fecha. Toca un registro, y ves cómo estaba antes, y cómo quedó.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.senalar(p.locator('main select').first(), 1.3); await h.palabra('Toca un', .1); await h.tocar(p.locator('main button').filter({ hasText: /^#/ }).first()) }, pausa: .8 },
      { voz: 'Nadie la puede borrar, ni siquiera un administrador. No es para desconfiar: es para aclarar.' },
    ] },
  ],
}
