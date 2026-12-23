const { boton, texto, menu, buscar, resultado, poner } = require('./comun')
module.exports = {
  id: '12-garantia-de-llaves', numero: 12, titulo: 'Garantía de llaves', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/ventas/nueva',
  presentacion: 'Video doce. Los duplicados de llaves tienen garantía del cien por ciento. Aquí ves cómo anotarlos, y qué hacer si una llave no abre.',
  siguiente: 'Pedidos de internet y WhatsApp',
  cierre: 'Así cada llave queda respaldada. En el siguiente video: los pedidos de internet, y WhatsApp.',
  capitulos: [
    { titulo: 'Anotar la llave al venderla', pasos: [
      { voz: 'Vende la llave como cualquier producto. Al agregarla, aparece este cuadro: Duplicado de llave.', hacer: async (p, h) => { await h.escribir(buscar(p), 'llave virgen kw1', { fijo: true, ritmo: 70 }); await h.esperar(.4); await h.tocar(resultado(p, 'LLA-0007'), { fijo: true, fy: .3 }); await h.palabra('Duplicado', .2); await h.senalar(p.getByText('Duplicado de llave').first(), 1.6) } },
      { voz: 'Elige quién la hizo, y escribe el nombre y el celular del cliente. Eso es lo que permite encontrarla si vuelve.', hacer: async (p, h) => { await h.senalar(p.getByLabel('Quién la hizo').first(), 1); await h.palabra('el nombre', .2); await h.escribir(p.getByLabel('Nombre del cliente').first(), 'Óscar Peña', { ritmo: 60 }); await h.escribir(p.getByLabel('Celular').first(), '3005550244', { ritmo: 50 }) } },
      { voz: 'Cobras y registras como siempre. La garantía queda anotada sola.', hacer: async (p, h) => { await h.en(.3) } },
    ] },
    { titulo: 'Si no la anotaste', pasos: [
      { voz: 'Si no alcanzaste a anotarla, no pasa nada. Entra a Más, y Llaves.', hacer: async (p, h) => { await h.corte(async () => { await boton(p, 'Vaciar').click(); await p.waitForTimeout(300); await p.goto(h.base + '/dashboard'); await p.waitForTimeout(500) }); await menu(p, h, 'Llaves', 'y Llaves') } },
      { voz: 'Arriba salen las vendidas sin registrar. Toca Registrar, y completa el cliente.', hacer: async (p, h) => { await h.palabra('Toca Registrar', .1); await h.tocar(p.getByRole('button', { name: /^Llave Virgen.*Ticket/ }).first()); await h.esperar(.4); await h.escribir(p.getByRole('dialog').getByLabel('Cliente'), 'Gloria Mesa', { ritmo: 70, fijo: true }) }, pausa: .7 },
    ] },
    { titulo: 'La llave no abre', pasos: [
      { voz: 'Si el cliente vuelve, búscalo por nombre, celular, o número de recibo.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500) }); await h.palabra('búscalo', .1); await h.escribir(p.getByLabel('Buscar duplicados'), 'marta', { ritmo: 120 }) } },
      { voz: 'Primero, siempre se repasa la misma llave. Toca Repasar, y confirma. No gasta otra llave, ni se cobra.', hacer: async (p, h) => { await h.palabra('Toca Repasar', .1); await h.tocar(boton(p, 'Repasar').first()); await h.palabra('confirma', .1); await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Repasar' }).last(), { fijo: true }); await h.esperar(.7) }, pausa: .8 },
      { voz: 'Si vuelve otra vez y sigue sin abrir, toca: Hacer otra. Sale una llave nueva del inventario, y tampoco se cobra.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('Hacer otra', .1); await h.tocar(boton(p, 'Hacer otra').first()); await h.palabra('tampoco', .2); await h.tocar(p.getByRole('dialog').getByRole('button', { name: 'Hacer otra' }).last(), { fijo: true }); await h.esperar(.7) }, pausa: .8 },
      { rol: 'admin', voz: 'Y si ni así funciona, se le devuelve el dinero. Eso lo hace un administrador, desde aquí mismo, y queda registrado en la caja.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('Eso lo', .1); await h.senalar(p.getByText(/un administrador puede devolver el dinero/).first(), 2.4) } },
    ] },
    { titulo: 'El resumen', pasos: [
      { voz: 'Al final de la página está el resumen del mes: cuántas llaves se han hecho, cuántas se repasaron, y quién las hizo.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.getByLabel('Buscar duplicados').fill('') }); await h.bajar(4000, 1.8) } },
    ] },
  ],
}
