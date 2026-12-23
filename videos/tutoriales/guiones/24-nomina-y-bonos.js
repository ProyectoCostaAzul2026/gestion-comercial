const { boton, texto, ve, llenar, si } = require('./comun')
module.exports = {
  id: '24-nomina-y-bonos', numero: 24, titulo: 'Nómina y bonos', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/empleados/nomina',
  presentacion: 'Video veinticuatro. Pagar el día de trabajo, con descuentos, tiempo extra, y bonos por ventas.',
  siguiente: 'Reportes',
  cierre: 'Paga la nómina antes de cerrar la caja, y el efectivo cuadra. En el siguiente video, los reportes.',
  capitulos: [
    { titulo: 'El pago de hoy', pasos: [
      { voz: 'La nómina se paga por día. Aquí salen solo las personas que tienen turno hoy, y no tienen permiso.', hacer: async (p, h) => { await h.bajar(230, 1.5) } },
      { voz: 'De cada una ves las horas, y cuánto le corresponde. Elige por dónde le pagas: efectivo, Nequi, o caja mayor.', hacer: async (p, h) => { await h.palabra('Elige', .1); await h.senalar(p.getByLabel('Medio de pago de Jhon Castro'), 2) } },
    ] },
    { titulo: 'Ajustes', pasos: [
      { voz: 'Si llegó tarde, trabajó más tiempo, o hay un adelanto, toca Ajustes, antes de pagar.', hacer: async (p, h) => { await h.palabra('toca Ajustes', .1); await h.tocar(boton(p, 'Ajustes').nth(1)) } },
      { voz: 'Enciende: Llegada tarde, y escribe los minutos. El sistema sabe cuánto vale cada minuto.', hacer: async (p, h) => { const d = p.getByRole('dialog'); await h.tocar(d.getByRole('switch').first(), { fijo: true }); await h.palabra('los minutos', .1); await h.escribir(d.getByLabel(/[Mm]inutos/).first(), '20', { fijo: true, ritmo: 120 }) } },
      { voz: 'El tiempo extra es igual, y puedes elegir el recargo. Abajo pones cualquier otro bono o descuento, siempre con su motivo.', hacer: async (p, h) => { const d = p.getByRole('dialog'); await h.palabra('cualquier otro', 0); await h.escribir(d.getByLabel('Monto del bono'), '5000', { ritmo: 80 }); await h.escribir(d.getByLabel('Motivo del bono'), 'Ayudó con el inventario', { ritmo: 35 }) } },
      { voz: 'Mira el total, y guarda. Todavía no se ha pagado: solo quedó listo.', hacer: async (p, h) => { const d = p.getByRole('dialog'); const g = d.getByRole('button', { name: 'Guardar' }); await g.evaluate(e => e.scrollIntoView({ block: 'end', behavior: 'smooth' })); await h.palabra('guarda', .1); await h.tocar(g, { fijo: true }) }, pausa: .6 },
    ] },
    { titulo: 'Pagar', pasos: [
      { voz: 'Toca Pagar, y confirma. El dinero sale de una vez del medio que elegiste.', hacer: async (p, h) => { await h.tocar(boton(p, 'Pagar').nth(1)); await si(p, h, /^Pagar/) }, pausa: .8 },
      { voz: 'O usa: Pagar a todos, y pagas a los que faltan con un solo toque.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('Pagar a', .1); await h.senalar(boton(p, 'Pagar a todos'), 1.8) } },
      { voz: 'En Historial están todos los pagos, con sus bonos y descuentos. Sirve para aclarar cualquier duda.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.tocar(boton(p, 'Historial')); await h.esperar(.5); await h.bajar(280, 1.3) } },
      { voz: 'Si alguien vino sin tener turno, usa: Registrar pago, arriba, y elige la persona y las horas.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.palabra('Registrar', .1); await h.senalar(p.getByRole('link', { name: 'Registrar pago' }), 1.8) } },
    ] },
    { titulo: 'Bonos por ventas', pasos: [
      { voz: 'Puedes premiar las buenas ventas. En Configuración, abre: Bonos por ventas.', hacer: async (p, h) => { await ve(p, h, '/dashboard/configuracion'); await h.palabra('abre', .1); await h.tocar(p.getByText('Bonos por ventas').first()); await h.esperar(.3) } },
      { voz: 'Hay dos clases. El bono para todos: si las ventas del día llegan a la meta, cada uno recibe ese valor.', hacer: async (p, h) => { await h.acercar(texto(p, 'Bono para todos'), 100, 330); await h.senalar(p.getByLabel('Bono para todos: tope 1'), 1.3); await h.senalar(p.getByLabel('Bono para todos: bono del tope 1'), 1.3) } },
      { voz: 'Y el bono individual, por cada venta grande que haga una persona.', hacer: async (p, h) => { await h.acercar(texto(p, 'Bono individual'), 100, 330); await h.senalar(texto(p, 'Bono individual'), 1.7) } },
      { voz: 'Cuando alguien se lo gana, el sistema lo propone en la nómina. Tú decides si lo apruebas o lo quitas.' },
    ] },
  ],
}
