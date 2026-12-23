const { boton, texto, menu } = require('./comun')
const abrir = async (p, h, prov) => { await p.goto(h.base + '/dashboard/recepcion'); await p.waitForTimeout(400); await p.getByRole('link', { name: prov }).first().click(); await p.waitForURL(/recepcion\/[0-9a-f-]{20}/); await p.waitForTimeout(800) }
const llenar = async (h, c, v) => { await h.tocar(c, { despues: .1 }); await c.fill(''); await h.escribir(c, v, { tocar: false, ritmo: 90 }) }
module.exports = {
  id: '11-recibir-mercancia', numero: 11, titulo: 'Recibir mercancía', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video once. Recibir mercancía: pasar la factura del proveedor al sistema, contar lo que llegó, y dejarlo en el inventario.',
  siguiente: 'Garantía de llaves',
  cierre: 'Con esto la mercancía queda contada y lista para vender. En el siguiente video, la garantía de las llaves.',
  capitulos: [
    { titulo: 'Quién hace qué', rol: 'admin', pasos: [
      { voz: 'Recibir mercancía se hace entre dos. El administrador abre la recepción con los datos de la factura. Tú pasas los productos. El administrador aprueba los precios. Tú cuentas. Y él cierra.', hacer: async (p, h) => { await require('./comun').lamina(p, 'Quién hace qué', ['Administrador: abre la recepción', 'Equipo: pasa los productos de la factura', 'Administrador: aprueba los precios', 'Equipo: cuenta lo que llegó', 'Administrador: revisa y cierra']); for (const [n, w] of [[1, 'El administrador abre'], [2, 'Tú pasas'], [3, 'aprueba'], [4, 'Tú cuentas'], [5, 'Y él']]) { await h.palabra(w, .2); await require('./comun').renglon(p, n) } }, pausa: .9 },
    ] },
    { titulo: 'Pasar la factura', pasos: [
      { voz: 'Abre Más, y toca Recepción. Entra a la del proveedor que acaba de llegar.', hacer: async (p, h) => { await require('./comun').quitarLamina(p); await menu(p, h, 'Recepción', 'toca'); await h.palabra('Entra a', .1); await h.tocar(p.getByRole('link', { name: /^Tornillos y Fijaciones/ }).first()); await p.waitForURL(/recepcion\/[0-9a-f-]{20}/) } },
      { voz: 'Primero, una foto de la factura. Si tiene varias páginas, toma una de cada página.', hacer: async (p, h) => { await h.palabra('una foto', .1); await h.senalar(p.getByRole('button', { name: /Adjuntar foto/ }), 1.9) } },
      { voz: 'Después, en la pestaña Factura, agrega los renglones uno por uno. Busca el producto por el nombre, o por la referencia del proveedor.', hacer: async (p, h) => { await h.palabra('Factura', .2); await h.tocar(texto(p, /^Factura \(/)); await h.palabra('Busca', .1); await h.escribir(p.getByPlaceholder('Nombre, código o referencia'), 'tornillo 6x2', { ritmo: 75 }); await h.esperar(.5); await h.tocar(p.locator('button').filter({ hasText: 'TOR-0003' }).first()) } },
      { voz: 'Si viene por caja o por paquete, enciende este botón. Escribe cuántas cajas, cuántas unidades trae cada una, y cuánto vale la caja.', hacer: async (p, h) => { await h.palabra('enciende', .1); await h.tocar(p.getByRole('switch').first()); await h.palabra('cuántas cajas', .1); await llenar(h, p.getByLabel('Empaques').first(), '2'); await h.palabra('cuántas unidades', .1); await llenar(h, p.getByLabel(/^Unid/).first(), '500'); await h.palabra('cuánto vale', .1); await llenar(h, p.getByLabel(/^Costo c\/u/).first(), '33000') } },
      { voz: 'El sistema saca cuánto cuesta cada unidad. Revísalo contra la factura, y toca: Agregar renglón.', hacer: async (p, h) => { await h.senalar(p.getByText(/^Son /).first(), 1.7); await h.palabra('Agregar', .1); await h.tocar(boton(p, 'Agregar renglón')); await h.esperar(.9) }, pausa: .7 },
      { voz: 'Si el producto no existe, toca: No está en el sistema, y escribe la descripción como viene en la factura.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('No está', .1); await h.tocar(boton(p, 'No está en el sistema')); await h.esperar(.3); await h.escribir(p.getByPlaceholder('Descripción como viene en la factura'), 'Chazo metálico 1/4', { ritmo: 60 }) } },
      { rol: 'admin', voz: 'Ese renglón queda pendiente, y el administrador crea el producto.' },
      { voz: '¿Te equivocaste? Con el lápiz corriges el renglón, y con la caneca lo quitas.', hacer: async (p, h) => { await h.palabra('Con el lápiz', .1); await h.senalar(p.getByLabel('Corregir renglón').first(), 1.1); await h.palabra('la caneca', .1); await h.senalar(p.getByLabel('Quitar renglón').first(), 1.1) } },
    ] },
    { titulo: 'Contar lo que llegó', pasos: [
      { voz: 'Cuando el administrador apruebe los precios, ya puedes contar. Mientras tanto, los renglones salen como: Esperando precio.', hacer: async (p, h) => { await h.corte(() => abrir(p, h, /^Electricos del Centro/)); await h.palabra('Esperando', .3); await h.senalar(p.getByText(/Esperando precio/).first(), 2) } },
      { voz: 'Esta ya está lista. Cada producto trae su precio de venta en grande, para que lo marques de una vez.', hacer: async (p, h) => { await h.corte(() => abrir(p, h, /^Distribuidora Ferretera Andina/)); await h.palabra('su precio', .2); await h.senalar(p.getByText('Precio de venta').first().locator('xpath=..'), 2.4, { margen: 2 }) } },
      { voz: 'Cuenta sin mirar la factura. El sistema no te dice cuántos debían llegar, a propósito, para que cuentes de verdad.', hacer: async (p, h) => { await h.en(.3) } },
      { voz: 'Escribe cuántos llegaron, cuántos vienen dañados, y cuántos dejas en el almacén. Lo que no pongas en almacén, entra a la bodega.', hacer: async (p, h) => { await llenar(h, p.getByLabel('Contadas').first(), '12'); await h.palabra('dañados', .3); await llenar(h, p.getByLabel('Averiadas').first(), '1'); await h.palabra('en el almacén', .2); await llenar(h, p.getByLabel('Al almacén').first(), '6'); await h.palabra('entra a', .2); await h.senalar(p.getByText(/^Entran/).first(), 1.6) } },
      { voz: 'Toca: Marcar contado. En ese momento entra al inventario, y ya se puede vender.', hacer: async (p, h) => { await h.tocar(boton(p, 'Marcar contado').first()); await h.esperar(1) }, pausa: .8 },
      { voz: 'Si te equivocaste, ábrelo de nuevo en Contados, y toca Corregir. Mientras la recepción esté abierta, se puede.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('toca Corregir', .5); await h.senalar(p.getByText('Corregir').last(), 1.8) } },
      { rol: 'admin', voz: 'Al terminar, avísale al administrador. Él revisa las diferencias, le reclama al proveedor si falta algo, y cierra la recepción.' },
    ] },
  ],
}
