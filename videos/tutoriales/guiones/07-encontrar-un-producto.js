const { boton, texto, estante, girarEstante } = require('./comun')
const tarjeta = (p, n) => p.getByRole('button', { name: n }).first()
const migas = p => p.getByText('Categorias', { exact: true }).or(p.getByRole('button', { name: 'Categorías' })).first()
module.exports = {
  id: '07-encontrar-un-producto', numero: 7, titulo: 'Encontrar un producto', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/inventario',
  presentacion: 'Video siete. El inventario: cómo está organizado, cómo encontrar un producto, y qué dice su ficha.',
  siguiente: 'Crear, completar y revisar productos',
  cierre: 'Ya sabes encontrar cualquier cosa. En el siguiente video, creamos, completamos y revisamos productos.',
  capitulos: [
    { titulo: 'Buscar', pasos: [
      { voz: 'Entra a Inventario. Lo más rápido es buscar: escribe el nombre, la marca, la medida, o el código.', hacer: async (p, h) => { await h.palabra('escribe', .1); await h.escribir(p.getByPlaceholder(/código/), 'codo 1/2', { ritmo: 110 }) } },
      { voz: 'Cada resultado muestra la medida, el código, cuántos hay, y el precio.', hacer: async (p, h) => { await h.bajar(210, .8); await h.palabra('la medida', .1); await h.senalar(p.getByText('COD-0001').first().locator('xpath=../..'), 2.4, { fijo: true, margen: 0 }) } },
      { voz: 'Con la equis borras la búsqueda.', hacer: async (p, h) => { await h.tocar(boton(p, 'Borrar búsqueda')); await h.bajar(-900, .5) } },
    ] },
    { titulo: 'Categorías, familias y grupos', pasos: [
      { voz: 'También puedes ir por tarjetas. Primero la categoría: iluminación.', hacer: async (p, h) => { await h.palabra('iluminación', .4); await h.tocar(tarjeta(p, /^Iluminacion/)) } },
      { voz: 'Después la familia, que es el tipo de producto: bombillo LED, o panel LED.', hacer: async (p, h) => { await h.palabra('bombillo', .1); await h.tocar(tarjeta(p, /^Bombillo LED/)) } },
      { voz: 'Luego el grupo, que es la variedad y la marca: luz blanca, marca Lúmina.', hacer: async (p, h) => { await h.palabra('luz blanca', .1); await h.tocar(tarjeta(p, /^Luz Blanca/)) } },
      { voz: 'Y al final las medidas. Es el mismo bombillo, en siete, nueve, doce, quince y dieciocho vatios. Cada medida tiene su propio precio y sus propias existencias.', hacer: async (p, h) => { await h.palabra('Es el mismo', 0); await h.bajar(420, 2.4) } },
      { voz: 'Arriba está el camino. Toca cualquiera de esos nombres para devolverte.', hacer: async (p, h) => { await h.bajar(-420, .8); await h.palabra('Toca', .1); await h.senalar(p.getByRole('button', { name: 'Bombillo LED', exact: true }).first(), 1.6) } },
    ] },
    { titulo: 'La ficha del producto', pasos: [
      { voz: 'Toca una medida, y se abre la ficha. Arriba están la foto, el código, la marca y el precio.', hacer: async (p, h) => { await h.tocar(tarjeta(p, /^9 W/)); await p.waitForURL(/inventario\/[0-9a-f-]{20}/); await h.palabra('el precio', .3); await h.senalar(p.getByText('Precio de venta').locator('xpath=../..').first(), 1.3, { margen: 0 }) } },
      { voz: 'En Existencias ves cuántos hay en almacén, que es lo que está a la mano, y cuántos en bodega. La raya marca el mínimo: por debajo de ahí, toca pedir.', hacer: async (p, h) => { await h.acercar(texto(p, 'La raya marca')); await h.palabra('en almacén', .1); await h.senalar(p.getByText('Almacén', { exact: true }).first().locator('xpath=..'), 1.4, { margen: 0 }); await h.palabra('en bodega', .1); await h.senalar(p.getByText('Bodega', { exact: true }).first().locator('xpath=..'), 1.2, { margen: 0 }); await h.palabra('La raya', .1); await h.senalar(texto(p, 'La raya marca'), 1.6) } },
      { voz: 'Más abajo dice dónde está: el estante, con el nivel y la casilla marcados. Con el dedo lo giras. Y también puedes ver el recorrido en el mapa.', hacer: async (p, h) => { await h.acercar(texto(p, '¿Dónde está?')); await h.palabra('el estante', .1); await h.acercar(estante(p), 110, 110); await h.palabra('Con el dedo', .1); await girarEstante(p, h, estante(p)); await h.palabra('ver el recorrido', .5); await h.senalar(p.getByRole('link', { name: /recorrido en el mapa/ }), 1.8) } },
      { voz: 'Si sigues bajando están los precios por cantidad, y los demás datos: la categoría, la ubicación completa y la descripción.', hacer: async (p, h) => { await h.bajar(620, 2.2); await h.palabra('los demás', 0); await h.bajar(420, 1.6) } },
    ] },
    { titulo: 'Pasar de bodega a almacén', pasos: [
      { voz: 'Si bajas mercancía de la bodega, regístralo, para que el almacén quede bien. En la ficha, toca Editar.', hacer: async (p, h) => { await h.palabra('En la ficha', .5); await h.bajar(-3000, .9); await h.tocar(p.getByRole('link', { name: 'Editar', exact: true }).first()); await p.waitForURL('**/editar**') } },
      { voz: 'Busca la parte de Stock. Elige de bodega a almacén, escribe cuántas unidades, y toca Mover.', hacer: async (p, h) => { await h.acercar(boton(p, 'Mover'), 200, 260); await h.palabra('escribe', .1); await h.escribir(p.getByPlaceholder('Cantidad').first(), '10', { ritmo: 150 }); await h.palabra('toca Mover', .1); await h.tocar(boton(p, 'Mover')) }, pausa: .8 },
      { voz: 'El total no cambia, solo el lugar. Y queda guardado con tu nombre.' },
    ] },
    { titulo: 'Mover y desactivar', pasos: [
      { voz: 'Con: Mover, sacar del grupo o desactivar, puedes cambiar un producto de familia, o quitarlo del inventario cuando ya no se vende.', hacer: async (p, h) => { await h.corte(async () => { await p.goBack(); await p.waitForTimeout(900); await h.cerrarAvisos() }); await h.palabra('Mover', .1); await h.tocar(p.getByRole('button', { name: /Mover, sacar del grupo/ }).or(p.getByLabel(/Mover, sacar/)).first()) }, pausa: .7 },
      { rol: 'admin', voz: 'Los precios de venta de un producto que ya existe, solo los cambia un administrador. Tú los ves, pero no los puedes modificar.' },
    ] },
  ],
}
