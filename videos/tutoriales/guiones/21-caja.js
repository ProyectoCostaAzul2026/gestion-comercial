const { boton, texto, ve, llenar, si, elegir } = require('./comun')
module.exports = {
  id: '21-caja', numero: 21, titulo: 'Caja: gastos, retiros y traslados', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/caja',
  presentacion: 'Video veintiuno. La caja: cuánto dinero hay y dónde está, y cómo registrar lo que sale.',
  siguiente: 'Cierre de caja',
  cierre: 'La regla es sencilla: si el dinero se mueve, se registra. En el siguiente video, el cierre de caja.',
  capitulos: [
    { titulo: 'Dónde está el dinero', pasos: [
      { voz: 'Arriba está el efectivo que debe haber en el cajón, además de la base.', hacer: async (p, h) => { await h.palabra('el efectivo', .1); await h.senalar(p.getByText('Efectivo que debe haber sobre la base').locator('xpath=..'), 2.4, { margen: 4 }) } },
      { voz: 'La base son los billetes y monedas con los que se abre cada día, para dar vueltas. Esa plata no se toca.', hacer: async (p, h) => { await h.en(.4) } },
      { voz: 'Más abajo está lo vendido hoy por cada medio, y lo que hay en Nequi, DaviPlata, tarjeta y caja mayor.', hacer: async (p, h) => { await h.bajar(620, 1.8); await h.palabra('lo que hay', 0); await h.bajar(230, 1) } },
      { voz: 'La caja mayor es el efectivo que ya se sacó del cajón, y se guarda aparte.' },
    ] },
    { titulo: 'Registrar un gasto', pasos: [
      { voz: 'Un gasto es lo que se paga para que el negocio funcione: bolsas, transporte, arriendo, servicios. Toca Gasto.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.palabra('Toca Gasto', .1); await h.tocar(p.getByRole('link', { name: 'Gasto', exact: true })); await p.waitForURL('**/gasto'); await p.getByLabel('¿Cuánto se gastó?').waitFor() } },
      { voz: 'Escribe cuánto, en qué, y elige la categoría. Con las categorías sabes en qué se te va el dinero.', hacer: async (p, h) => { await llenar(h, p.getByLabel('¿Cuánto se gastó?'), '12000'); await h.escribir(p.getByLabel('¿En qué se gastó?'), 'Bolsas', { ritmo: 80 }); await h.palabra('la categoría', .1); await h.tocar(p.getByLabel('Categoría').first()); await h.esperar(.3); await h.tocar(p.getByRole('option').nth(1), { fijo: true }) } },
      { voz: 'Elige de dónde salió: del cajón, de la caja mayor, o de Nequi. Si fue de varios, toca: Repartir en varios.', hacer: async (p, h) => { await h.acercar(texto(p, '¿De dónde sale?'), 120, 260); await h.tocar(boton(p, /^Efectivo/)); await h.palabra('toca', .1); await h.senalar(boton(p, 'Repartir en varios'), 1.5) } },
      { voz: 'Registra, y confirma. El dinero sale de una vez de ese saldo.', hacer: async (p, h) => { await h.tocar(boton(p, 'Registrar gasto'), { fijo: true }); await si(p, h, 'Registrar gasto') }, pausa: .8 },
    ] },
    { titulo: 'Retiros', pasos: [
      { voz: 'Un retiro es dinero que sale del negocio, y no es un gasto. Por ejemplo, lo que saca el dueño, o lo que se consigna en el banco.', hacer: async (p, h) => { await ve(p, h, '/dashboard/caja/retiro'); await h.palabra('Por ejemplo', 0) } },
      { voz: 'Pones cuánto, de dónde sale, y el motivo, que es obligatorio.', hacer: async (p, h) => { await llenar(h, p.getByLabel('¿Cuánto se retira?'), '500000'); await h.palabra('de dónde', 0); await h.tocar(boton(p, /^Caja mayor/)); await h.palabra('el motivo', 0); await h.escribir(p.getByLabel(/^Motivo/), 'Consignación al banco', { ritmo: 50 }) }, pausa: .5 },
      { voz: 'No los mezcles. Los gastos bajan la ganancia en los reportes. Los retiros no.' },
    ] },
    { titulo: 'Traslados', pasos: [
      { voz: 'Un traslado pasa dinero de un lugar a otro, sin que salga del negocio. Como cuando sacas en efectivo lo que tenías en Nequi.', hacer: async (p, h) => { await ve(p, h, '/dashboard/caja/traslado') } },
      { voz: 'Escribe cuánto, de dónde sale, y a dónde llega.', hacer: async (p, h) => { await llenar(h, p.getByLabel('¿Cuánto pasas?'), '300000'); await h.palabra('de dónde', 0); await h.tocar(boton(p, /^Nequi/).first()); await h.palabra('a dónde', .1); await h.acercar(texto(p, 'Llega a'), 90, 250); await h.tocar(p.getByRole('button', { name: /^Caja mayor/ }).last()) } },
      { voz: 'Registra, y el total del negocio queda igual. Solo cambió de sitio.', hacer: async (p, h) => { await h.tocar(boton(p, 'Registrar traslado'), { fijo: true }); await si(p, h, 'Registrar traslado') }, pausa: .8 },
    ] },
    { titulo: 'Los movimientos', pasos: [
      { voz: 'Al final de la caja está todo lo que entró y salió hoy. Puedes filtrar por entradas, por salidas, o por medio.', hacer: async (p, h) => { await ve(p, h, '/dashboard/caja'); await h.acercar(boton(p, 'Entradas'), 110, 300); await h.palabra('por salidas', .1); await h.tocar(boton(p, 'Salidas')) }, pausa: .8 },
      { voz: 'También puedes mandarte el resumen del día por WhatsApp, y cambiar billetes por monedas en el registro de denominaciones.', hacer: async (p, h) => { await h.acercar(boton(p, /Enviar el resumen del día/), 200, 200); await h.senalar(boton(p, /Enviar el resumen del día/), 1.8); await h.palabra('cambiar billetes', 0); await h.acercar(boton(p, 'Intercambiar').first(), 200, 200); await h.senalar(boton(p, 'Intercambiar').first(), 1.5) } },
      { voz: 'Los pagos a proveedores, y la nómina, también se hacen desde estos botones, y tienen su propio video.' },
    ] },
  ],
}
