const { boton, texto, menu, estante, girarEstante } = require('./comun')
module.exports = {
  id: '10-mapa-del-local', numero: 10, titulo: 'Mapa del local', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video diez. El mapa del local: encontrar en qué estante está cada cosa, y mantener ese mapa al día.',
  siguiente: 'Recibir mercancía',
  cierre: 'Así nadie se queda buscando. En el siguiente video, recibimos la mercancía de un proveedor.',
  capitulos: [
    { titulo: 'Conocer el mapa', pasos: [
      { voz: 'Abre Más, y toca: Mapa del local.', hacer: async (p, h) => { await menu(p, h, 'Mapa del local', 'Mapa'); await p.waitForTimeout(1200) } },
      { voz: 'Es la ferretería completa: el almacén y la bodega en el primer piso, y la bodega del segundo. Gíralo con un dedo, y acércalo con dos.', hacer: async (p, h) => { await h.palabra('Gíralo', .1); await girar(p, 150, 0) } },
      { voz: 'Arriba puedes ver un solo piso, o verlo por plantas, desde arriba.', hacer: async (p, h) => { await h.palabra('un solo piso', .1); await h.tocar(boton(p, 'Piso 1')); await h.palabra('por plantas', .1); await h.tocar(boton(p, 'Por plantas')); await h.esperar(.6) }, pausa: 1 },
    ] },
    { titulo: 'Buscar un producto', pasos: [
      { voz: 'Busca lo que necesitas: codo de media.', hacer: async (p, h) => { await h.corte(async () => { await boton(p, '3D').click(); await p.waitForTimeout(400); await boton(p, 'Todo').click(); await p.waitForTimeout(900) }); await h.escribir(p.getByLabel('Buscar un producto o una ubicación'), 'codo 1/2', { ritmo: 100 }) } },
      { voz: 'Tócalo. El mueble se pinta de amarillo, y la línea verde es el camino desde el centro del almacén.', hacer: async (p, h) => { await h.esperar(.4); await h.tocar(p.locator('button').filter({ hasText: '1/2 Pulgada, Tubex' }).first()); await h.quieta(); await h.palabra('El mueble', .2); await h.bajar(-900, .8) }, pausa: 1.2 },
      { voz: 'Abajo ves el estante, como es de verdad, con el nivel y la casilla marcados. Con el dedo lo giras. El nivel uno siempre es el de abajo, y se cuenta hacia arriba.', hacer: async (p, h) => { await h.acercar(texto(p, '¿Dónde está?')); await h.palabra('como es', .3); await h.acercar(estante(p), 110, 110); await h.palabra('Con el dedo', .1); await girarEstante(p, h, estante(p)) } },
      { voz: 'Si no estás en el almacén, toca Cambiar, y elige desde dónde sales.', hacer: async (p, h) => { await h.palabra('toca Cambiar', .1); await h.senalar(texto(p, 'Cambiar', true), 1.8) } },
    ] },
    { titulo: 'Ver qué hay en un mueble', pasos: [
      { voz: 'También al revés. Toca un mueble, y se abre en grande, con todos sus cubículos. Con estos botones lo ves de lado, o de frente.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/mapa?u=ALM-B-E01&ruta=1'); await p.waitForTimeout(1800); }); await h.palabra('se abre', .4); await h.tocar(boton(p, 'Abrir en 3D')); await p.waitForTimeout(700); await h.palabra('de lado', .1); await h.tocar(p.getByLabel('Ver lado izquierdo'), { fijo: true }); await h.palabra('de frente', .1); await h.tocar(p.getByLabel('Ver de frente'), { fijo: true }); await h.esperar(.6) } },
      { voz: 'Cada cubículo muestra la foto de lo que tiene. Toca uno para ver la lista. Con: Volver al estante, regresas al mueble.', hacer: async (p, h) => { await h.palabra('Toca uno', .2); await h.tocar(p.getByRole('dialog').getByRole('button', { name: /: \d+ producto/ }).last()); await h.esperar(.5) }, pausa: .8 },
    ] },
    { titulo: 'Mantener el mapa al día', pasos: [
      { voz: 'Cuando guardes algo nuevo en ese lugar, toca: Agregar producto, búscalo, y elígelo.', hacer: async (p, h) => { await h.palabra('Agregar', .1); await h.tocar(p.getByRole('button', { name: /Agregar (un|otro) producto/ }).last()); await h.esperar(.4); await h.escribir(p.getByLabel('Buscar un producto').last(), 'cautin', { fijo: true, ritmo: 90 }); await h.esperar(.5); await h.tocar(p.getByRole('dialog').last().getByRole('button', { name: /^Cautin/ }).first(), { fijo: true }) }, pausa: 1 },
      { voz: 'Con Organizar marcas varios productos, y los confirmas, los mueves a otro estante, o los quitas de ahí.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500); await h.cerrarAvisos() }); await h.palabra('Organizar', .1); await h.tocar(boton(p, 'Organizar').last()) }, pausa: .8 },
      { voz: 'Los que dicen: Por confirmar, se pusieron por suposición. Si están donde dice el mapa, confírmalos. Si no, muévelos.' },
      { rol: 'admin', voz: 'Los muebles, sus medidas y sus fotos solo los cambia un administrador, con el lápiz.' },
    ] },
  ],
}
/** Gira el modelo con el dedo */
async function girar(p, dx, dy) {
  const c = await p.locator('canvas').first().boundingBox(), x = c.x + c.width / 2 - dx / 2, y = c.y + c.height * .55
  await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 45; i++) { await p.mouse.move(x + dx * i / 45, y + dy * i / 45); await p.waitForTimeout(28) } await p.mouse.up()
}
