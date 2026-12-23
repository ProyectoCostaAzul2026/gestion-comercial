const { boton, texto, ve, llenar, si, sql } = require('./comun')
module.exports = {
  id: '22-cierre-de-caja', numero: 22, titulo: 'Cierre de caja', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/caja',
  presentacion: 'Video veintidós. El cierre de caja: contar el efectivo al final del día, y comprobar que cuadra con el sistema.',
  siguiente: 'Empleados y horarios',
  cierre: 'Cierra todos los días, sin falta. Así, si algo no cuadra, sabes exactamente qué día fue. En el siguiente video: empleados y horarios.',
  preparar: async () => sql(`update saldos_medios_pago set saldo_acumulado=85900 where medio='efectivo'`),
  capitulos: [
    { titulo: 'Antes de cerrar', pasos: [
      { voz: 'Se cierra al final del día, cuando ya no se va a vender más. Antes, registra todo lo que falte: gastos, abonos, y la nómina de hoy.', hacer: async (p, h) => { await h.palabra('la nómina', .2); await h.senalar(p.getByText(/Falta pagar la nómina/).first(), 2) } },
      { voz: 'Después toca: Contar y cerrar la caja.', hacer: async (p, h) => { await h.palabra('Contar', .1); await h.tocar(p.getByRole('link', { name: 'Contar y cerrar la caja' })); await p.waitForURL('**/cierre') } },
    ] },
    { titulo: 'Lo que debe haber', pasos: [
      { voz: 'Arriba el sistema hace la cuenta: lo que entró en efectivo, menos lo que salió. Este último número es lo que debe haber en el cajón, además de la base.', hacer: async (p, h) => { await h.senalar(texto(p, 'Saldo calculado por el sistema').locator('xpath=..'), 3, { margen: 2 }); await h.palabra('Este último', .1); await h.senalar(texto(p, 'Debe haber sobre la base').locator('xpath=..'), 2.4, { margen: 4 }) } },
      { voz: 'Si algún día no cerraste, ese efectivo aparece aparte, como: De días anteriores.' },
    ] },
    { titulo: 'Contar la base', pasos: [
      { voz: 'Saca todo el dinero del cajón. Primero aparta la base para mañana: trescientos mil pesos, ojalá en billetes pequeños y monedas.', hacer: async (p, h) => { await h.palabra('Primero', 0); await h.acercar(texto(p, /^Recuadro 1/), 90, 380); await h.senalar(texto(p, /^Recuadro 1/), 1.8) } },
      { voz: 'Escribe cuántos billetes hay de cada uno, no cuánto suman. El sistema multiplica.', hacer: async (p, h) => { const c = v => p.getByLabel(new RegExp('^Recuadro 1.*cantidad de ' + v + '\\b')).first(); for (const [d, n] of [['20\\.?000', '5'], ['10\\.?000', '10'], ['5\\.?000', '12'], ['2\\.?000', '15']]) await llenar(h, c(d), n, { ritmo: 60 }) } },
      { voz: 'Sigue con las monedas, hasta que el total quede en verde. Si la base no suma completa, no te deja cerrar.', hacer: async (p, h) => { await llenar(h, p.getByLabel(/^Recuadro 1.*cantidad de 1\.?000\b/).last(), '10', { ritmo: 60 }); await h.palabra('el total', .1); await h.senalar(p.getByText(/^Esperado:/).first(), 2) } },
    ] },
    { titulo: 'Contar el sobrante', pasos: [
      { voz: 'Lo demás es el sobrante, y va en el segundo recuadro. Cuéntalo igual.', hacer: async (p, h) => { await h.acercar(texto(p, /^Recuadro 2/), 90, 380); const c = v => p.getByLabel(new RegExp('^Recuadro 2.*cantidad de ' + v + '\\b')).first(); for (const [d, n] of [['50\\.?000', '1'], ['20\\.?000', '1'], ['10\\.?000', '1'], ['5\\.?000', '1']]) await llenar(h, c(d), n, { ritmo: 60 }) } },
      { voz: 'Abajo compara lo que contaste con lo que debe haber. Aquí faltan novecientos pesos.', hacer: async (p, h) => { await h.acercar(p.getByText(/^Esperado:/).last(), 200, 200); await h.palabra('faltan', .1); await h.senalar(p.getByText(/^Esperado:/).last().locator('xpath=..'), 2, { margen: 2 }) } },
      { voz: 'Primero vuelve a contar. Aquí eran las monedas: faltaba escribirlas.', hacer: async (p, h) => { await h.palabra('las monedas', .1); await llenar(h, p.getByLabel(/^Recuadro 2.*cantidad de 500\b/).last(), '1', { ritmo: 60 }); await llenar(h, p.getByLabel(/^Recuadro 2.*cantidad de 200\b/).last(), '2', { ritmo: 60 }) } },
      { voz: 'Si de verdad falta o sobra, igual puedes cerrar, pero tienes que escribir qué pasó. Esa diferencia queda registrada.', hacer: async (p, h) => { await h.en(.3) } },
    ] },
    { titulo: 'Cerrar', pasos: [
      { voz: 'Cuando cuadre, toca: Cerrar caja, y confirma. El sobrante pasa a la caja mayor, y la base queda lista para mañana.', hacer: async (p, h) => { await h.palabra('Cerrar caja', .1); await h.tocar(boton(p, 'Cerrar caja').first()); await si(p, h, 'Cerrar caja') }, pausa: 1 },
      { voz: 'Ahora guarda el sobrante en su sitio, y deja la base en el cajón.', hacer: async (p, h) => { await h.en(.5) } },
      { voz: 'Si vendes algo después de cerrar, no hay problema: esa venta entra en el cierre del día siguiente.' },
    ] },
  ],
}
