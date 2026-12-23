const { cobrar, registrar, boton, texto, poner, sql } = require('./comun')
module.exports = {
  id: '04-cobrar-con-qr', numero: 4, titulo: 'Cobrar con QR', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/ventas/nueva',
  async preparar(p, base) { await p.goto(base + '/dashboard/ventas/nueva'); await p.waitForTimeout(900) },
  presentacion: 'Video cuatro. Cobrar con código QR, y los avisos por voz cuando entra un pago.',
  siguiente: 'Créditos, abonos y cotizaciones',
  cierre: 'Así cobras con QR sin equivocarte. En el siguiente video: créditos, abonos y cotizaciones.',
  capitulos: [
    { titulo: 'Abrir el cobro', pasos: [
      { voz: 'Con los productos en la venta, toca Cobrar, y después: Cobrar con QR.', hacer: async (p, h) => { await h.corte(async () => { await poner(p, 'candado 40', 'CAN-0002') }); await h.palabra('toca Cobrar', .1); await h.tocar(cobrar(p), { fijo: true }); await h.palabra('Cobrar con', .1); await h.tocar(boton(p, 'Cobrar con QR')) } },
      { voz: 'Hay dos formas. El QR de Wompi, que se confirma solo. Y el QR fijo del negocio, de Nequi o Daviplata, que confirmas tú.', hacer: async (p, h) => { await h.palabra('El QR de', .1); await h.senalar(boton(p, 'Mostrar QR de Wompi'), 1.8, { fijo: true, margen: 4 }); await h.palabra('el QR fijo', .1); await h.senalar(texto(p, 'QR fijo del negocio'), 1.8, { fijo: true }) } },
      { voz: 'Si no lo has hecho, activa aquí los avisos por voz. Sirve en cada celular o computador donde lo actives.', hacer: async (p, h) => { await h.palabra('activa', .2); await h.tocar(p.getByRole('button', { name: /avisos por voz/ }).last(), { fijo: true }) } },
    ] },
    { titulo: 'QR de Wompi: se confirma solo', pasos: [
      { voz: 'Toca: Mostrar QR de Wompi. El código ya lleva el valor exacto de la venta.', hacer: async (p, h) => { await h.tocar(boton(p, 'Mostrar QR de Wompi'), { fijo: true }); await texto(p, 'Esperando confirmación').waitFor({ timeout: 9000 }) } },
      { voz: 'El cliente lo escanea con la cámara del celular, y paga con Nequi, con su banco, o con tarjeta. Tú solo esperas.', hacer: async (p, h) => { await h.palabra('Tú solo', .1); await h.senalar(texto(p, 'Esperando confirmación'), 1.5, { fijo: true, margen: 6 }) } },
      { voz: 'Cuando el pago entra, la app vuelve sola a la venta, y te lo muestra en verde. Y si tienes la voz activada, el celular lo dice.', hacer: async (p, h) => { sql("update cobros_mostrador set estado='aprobado', metodo='NEQUI' where estado='pendiente' and tipo='wompi'"); await texto(p, 'Pagado con QR de Wompi').waitFor({ timeout: 9000 }); await h.senalar(texto(p, 'Pagado con QR de Wompi'), 2.4, { fijo: true }) } },
      { voz: 'Ahora sí, registra la venta. El medio de pago ya quedó elegido: no cambies ni el medio, ni el total.', hacer: async (p, h) => { await h.palabra('El medio', .1); await h.senalar(p.getByRole('button', { name: 'Tarjeta', exact: true }), 1.6, { fijo: true, margen: 2 }); await h.tocar(registrar(p), { fijo: true }) }, pausa: 1 },
    ] },
    { titulo: 'QR fijo: lo confirmas tú', pasos: [
      { voz: 'Ahora con el QR fijo. Toca: Nequi del negocio.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/ventas/nueva'); await p.waitForLoadState('networkidle'); await poner(p, 'alicate 6', 'ALI-0001'); await cobrar(p).click(); await p.waitForTimeout(400); await boton(p, 'Cobrar con QR').click(); await p.waitForTimeout(700) }); await h.palabra('Nequi del', .2); await h.tocar(boton(p, 'Nequi del negocio')) } },
      { voz: 'Muéstrale el código al cliente, y dile el valor, porque aquí lo escribe la persona que paga.', hacer: async (p, h) => { await h.palabra('dile', .1); await h.senalar(p.getByText(/^Cobra \$/), 2, { fijo: true }) } },
      { voz: 'Antes de tocar Recibido, abre la app de Nequi del negocio, y revisa que llegó ese valor. Una foto o un pantallazo del cliente no sirve como prueba.', hacer: async (p, h) => { await h.palabra('Una foto', .1); await h.senalar(p.getByText(/Revisa en la app del negocio/), 3, { fijo: true }) } },
      { voz: 'Si llegó, toca Recibido. Queda guardado que lo confirmaste tú, y a qué hora.', hacer: async (p, h) => { await h.palabra('toca Recibido', .1); await h.tocar(boton(p, 'Recibido'), { fijo: true }) } },
      { voz: 'Si el pago no llega, toca Cancelar, y cobra con otro medio. No registres la venta hasta tener la plata.', hacer: async (p, h) => { await h.en(.4) } },
      { rol: 'admin', voz: 'Conectar Wompi, y subir el código QR del negocio, solo lo hace un administrador, desde Configuración.' },
    ] },
  ],
}
