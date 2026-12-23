const { boton, texto, ve, llenar } = require('./comun')
const seccion = async (p, h, n) => { const b = boton(p, n); await b.scrollIntoViewIfNeeded(); await h.tocar(b, { fijo: true }); await h.esperar(.5) }
module.exports = {
  id: '25-reportes', numero: 25, titulo: 'Reportes', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/reportes',
  presentacion: 'Video veinticinco. Los reportes: cómo va el negocio, qué se vende, qué no se mueve, y cuánto dinero habrá en las próximas semanas.',
  siguiente: 'Contabilidad y Excel del contador',
  cierre: 'Saca un rato cada semana para mirar esto. Las mejores decisiones salen de aquí. En el siguiente video: contabilidad.',
  capitulos: [
    { titulo: 'Elegir el periodo', pasos: [
      { voz: 'Primero elige qué quieres ver: el día, la semana, el mes, el año, o un rango de fechas. Con las flechas pasas al anterior.', hacer: async (p, h) => { await h.palabra('el día', .1); await h.senalar(p.getByRole('tab', { name: 'Mes' }).locator('xpath=..'), 2.4); await h.palabra('Con las flechas', .1); await h.senalar(p.getByRole('button', { name: 'Periodo anterior' }), 1.5) } },
    ] },
    { titulo: 'El resumen', pasos: [
      { voz: 'Baja al resumen. Las ventas totales, cuántas ventas fueron, y el promedio de cada una. La flecha verde dice que vas mejor que el mes pasado.', hacer: async (p, h) => { await h.acercar(texto(p, 'Ventas totales'), 130, 400); await h.senalar(texto(p, 'Ventas totales').locator('xpath=..'), 2.4, { margen: 4 }); await h.palabra('La flecha', .1); await h.senalar(p.getByText(/%$/).first(), 1.5) } },
      { voz: 'El número más importante es el Resultado: lo que quedó, después de pagar la mercancía, los gastos y la nómina.', hacer: async (p, h) => { await h.palabra('el Resultado', .1); await h.senalar(texto(p, 'Resultado', true).locator('xpath=..'), 2.6, { margen: 4 }) } },
      { voz: 'Vender mucho no siempre es ganar mucho. Por eso hay que mirar los dos.', hacer: async (p, h) => { await h.bajar(520, 1.8) } },
      { voz: 'Más abajo está la cuenta completa, paso a paso. En las gráficas, toca Ampliar, y gira el celular.', hacer: async (p, h) => { await h.bajar(420, 1.2); await h.palabra('toca Ampliar', .1); await h.tocar(p.getByRole('button', { name: /^Ampliar la gráfica/ }).first()); await h.esperar(1) }, pausa: 1 },
    ] },
    { titulo: 'Las demás secciones', pasos: [
      { voz: 'Con esta fila de botones cambias de sección. Contra el anterior, compara los dos periodos.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.getByRole('button', { name: 'Resumen', exact: true }).scrollIntoViewIfNeeded(); }); await h.palabra('Contra', .1); await seccion(p, h, 'Contra el anterior') } },
      { voz: 'Flujo y ventas muestra a qué horas y qué días se vende más. Sirve para organizar los turnos.', hacer: async (p, h) => { await seccion(p, h, 'Flujo y ventas'); await h.bajar(520, 2) } },
      { voz: 'Productos dice cuáles se venden más, y cuáles dejan más dinero. No siempre son los mismos.', hacer: async (p, h) => { await seccion(p, h, 'Productos'); await h.bajar(300, 1.4) } },
      { voz: 'Y Categorías, qué parte del negocio deja más ganancia.', hacer: async (p, h) => { await seccion(p, h, 'Categorías'); await h.bajar(260, 1) } },
    ] },
    { titulo: 'Flujo de caja proyectado', pasos: [
      { voz: 'Este calcula cuánto dinero habrá en las próximas semanas, contando las ventas, los gastos, y las facturas por pagar.', hacer: async (p, h) => { await ve(p, h, '/dashboard/reportes/flujo'); await h.bajar(420, 2.2) } },
      { voz: 'Si el mensaje sale en verde, alcanza. Si no, te dice en qué semana va a faltar, y tienes tiempo de prepararte.', hacer: async (p, h) => { await h.acercar(p.getByText(/el dinero alcanza/).first(), 160, 300); await h.senalar(p.getByText(/el dinero alcanza/).first(), 2.4) } },
    ] },
    { titulo: 'Cartera', pasos: [
      { voz: 'La cartera es quién te debe, y hace cuánto. En naranja, lo que lleva más de un mes vencido: a esos hay que llamarlos primero.', hacer: async (p, h) => { await ve(p, h, '/dashboard/reportes/cartera'); await h.palabra('En naranja', .1); await h.senalar(p.getByRole('button', { name: /^31 a 60 días/ }), 2) } },
      { voz: 'Toca un cliente para ver cada cuenta. Y en: Debo, está lo que le debes a los proveedores.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Marta Jiménez/ })); await h.palabra('Debo', .1); await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.tocar(p.getByRole('tab', { name: /^Debo/ })) }, pausa: .7 },
    ] },
    { titulo: 'Sin movimiento', pasos: [
      { voz: 'Y aquí está lo que tienes guardado y no se vende. Es dinero quieto. Decide si lo rematas, si lo exhibes mejor, o si no lo vuelves a pedir.', hacer: async (p, h) => { await ve(p, h, '/dashboard/reportes/sin-movimiento'); await h.senalar(texto(p, 'Dinero quieto (a costo)').locator('xpath=..'), 2.2, { margen: 4 }); await h.palabra('Decide', 0); await h.bajar(380, 1.6) } },
    ] },
  ],
}
