const { boton, texto, elegir } = require('./comun')
const fila = (p, t) => p.locator('li, article, div.rounded-2xl').filter({ hasText: t }).last()
module.exports = {
  id: '09-conteo-agotados-garantias', numero: 9, titulo: 'Conteo, agotados y garantías', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard/inventario',
  presentacion: 'Video nueve. Contar el inventario, saber qué se está acabando, y manejar las garantías con el proveedor.',
  siguiente: 'Mapa del local',
  cierre: 'Con esto el inventario se mantiene al día. En el siguiente video, el mapa del local.',
  capitulos: [
    { titulo: 'Contar el inventario', pasos: [
      { voz: 'En Inventario, toca Contar.', hacer: async (p, h) => { await h.palabra('toca Contar', .1); await h.tocar(p.getByRole('link', { name: 'Contar', exact: true }).first()); await p.waitForURL('**/conteo') } },
      { voz: 'Elige una ubicación o una categoría, o busca el producto. Lo mejor es ir estante por estante.', hacer: async (p, h) => { await h.palabra('una ubicación', .1); await h.senalar(p.getByLabel('Ubicación'), 1, { margen: 2 }); await h.palabra('busca', .1); await h.escribir(p.getByPlaceholder(/Buscar por nombre/), 'tornillo drywall', { ritmo: 70 }) } },
      { voz: 'Arriba de cada casilla dice lo que cree el sistema. Escribe lo que contaste de verdad, en almacén y en bodega.', hacer: async (p, h) => { await h.senalar(p.getByText(/^Sistema:/).first(), 1.7); await h.palabra('Escribe', .1); await h.escribir(p.getByLabel(/^Almacén/).first(), '1730', { ritmo: 110 }) } },
      { voz: 'Si son muchos, toca: Contar por peso. Escribes el peso total, lo que pesa el recipiente, y el sistema calcula cuántos son.', hacer: async (p, h) => { await h.palabra('Contar por', .1); await h.tocar(boton(p, 'Contar por peso').nth(1)); await h.esperar(.4); await h.bajar(230, .8) }, pausa: .6 },
      { voz: 'Lo que dejes en blanco no cambia. Y si te interrumpen, no se pierde: queda guardado en ese celular hasta que lo termines.', hacer: async (p, h) => { await h.en(.4) } },
      { voz: 'Al final, toca: Revisar y guardar. Te muestra las diferencias. Si están bien, guárdalas, y queda anotado quién contó.', hacer: async (p, h) => { await h.palabra('Revisar', .1); await h.tocar(boton(p, 'Revisar y guardar'), { fijo: true }); await h.palabra('guárdalas', .1); await h.tocar(p.getByRole('button', { name: /^Guardar \d+ ajuste/ }), { fijo: true }); await h.esperar(.8) }, pausa: 1 },
    ] },
    { titulo: 'Agotados y por acabarse', pasos: [
      { voz: 'En Agotados está lo que se acabó, y lo que está por debajo del mínimo.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/inventario'); await p.waitForTimeout(500) }); await h.tocar(p.getByRole('link', { name: 'Agotados' }).first()); await p.waitForURL('**/agotados') } },
      { voz: 'Puedes filtrar por estado, por prioridad, o por proveedor. Revísalo todos los días, y avisa lo urgente.', hacer: async (p, h) => { await h.palabra('por proveedor', .3); await h.senalar(p.getByText('Todos los proveedores').first(), 1.3); await h.palabra('Revísalo', 0); await h.bajar(380, 1.6) } },
      { voz: 'Si eliges un proveedor, el sistema arma el pedido sugerido, según lo que se ha vendido.', hacer: async (p, h) => { await h.bajar(-500, .5); await elegir(p, h, p.getByText('Todos los proveedores').first(), /Ferretera Andina/); await h.palabra('arma el', .2); await h.tocar(boton(p, 'Armar pedido')); await h.esperar(.6) }, pausa: 1 },
      { rol: 'admin', voz: 'Hablar con los proveedores y hacer los pedidos le toca al administrador.' },
    ] },
    { titulo: 'Garantías', pasos: [
      { voz: 'En Garantías están los productos que salieron malos, y que el proveedor debe cambiar.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/inventario'); await p.waitForTimeout(500) }); await h.tocar(p.getByRole('link', { name: 'Garantías' }).first()); await p.waitForURL('**/garantias') } },
      { rol: 'admin', voz: 'Se crean cuando un administrador hace la devolución de la venta y marca el producto como defectuoso. Si un cliente llega con algo malo, llámalo.' },
      { voz: 'Con: Enviar al vendedor, le mandas el aviso al proveedor por WhatsApp o por correo.', hacer: async (p, h) => { await h.senalar(p.getByRole('button', { name: /Enviar al vendedor/ }).first(), 2.2) } },
      { voz: 'Cuando el proveedor traiga el cambio, elige si va al almacén o a la bodega, y toca: Garantía recibida. El producto vuelve al inventario.', hacer: async (p, h) => { await h.palabra('elige', .1); await h.senalar(p.locator('main select').first(), 1.7); await h.palabra('Garantía', .1); await h.tocar(boton(p, 'Garantía recibida').first()); await h.esperar(.7); const s = p.getByRole('dialog').getByRole('button').filter({ hasText: /[Rr]ecib|Sí|Confirmar/ }).last(); if (await s.isVisible().catch(() => false)) await h.tocar(s, { fijo: true }) }, pausa: 1 },
    ] },
    { titulo: 'Desactivados', pasos: [
      { voz: 'Y en Desactivados está lo que ya no se vende. Si vuelve a llegar, lo activas ahí mismo.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard/inventario'); await p.waitForTimeout(500) }); await h.senalar(p.getByRole('link', { name: 'Desactivados' }).first(), 2) } },
    ] },
  ],
}
