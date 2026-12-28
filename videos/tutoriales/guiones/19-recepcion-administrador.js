const { boton, texto, ve, llenar, si, elegir, sql, a } = require('./comun')
const crear = p => p.getByRole('link', { name: 'Crear producto' }).or(p.getByRole('button', { name: 'Crear producto' })).first()
const rec = q => sql(`select r.id from recepciones r join proveedores p on p.id=r.proveedor_id where p.nombre like '${q}%' order by r.created_at desc limit 1`)
module.exports = {
  id: '19-recepcion-administrador', numero: 19, titulo: 'Recepción: abrir, aprobar y cerrar', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/recepcion',
  presentacion: 'Video diecinueve. La parte del administrador al recibir mercancía: abrir la recepción, crear lo nuevo, aprobar los precios, cerrar, y borrar si hubo un error.',
  siguiente: 'Proveedores, facturas y pagos',
  cierre: 'Con esto la mercancía entra bien contada y con buen precio. En el siguiente video: proveedores, facturas y pagos.',
  capitulos: [
    { titulo: 'Abrir', pasos: [
      { voz: 'Cuando llega un pedido, toca: Nueva recepción.', hacer: async (p, h) => { await h.palabra('Nueva', .1); await h.tocar(boton(p, 'Nueva recepción')) } },
      { voz: 'Elige el proveedor, y escribe el número de la factura, el total, y cuándo vence.', hacer: async (p, h) => { await elegir(p, h, p.getByRole('combobox').first(), /Pinturas La Brocha/); await h.escribir(p.getByLabel(/^N° factura/), 'FV-6010', { ritmo: 70 }); await h.palabra('el total', 0); await llenar(h, p.getByLabel(/^Total de la factura/), '480000'); await h.palabra('cuándo vence', 0); const f = p.getByLabel('Vence'); await h.senalar(f, .7); await f.fill('2027-01-22') } },
      { voz: 'Mira la factura: si los precios ya traen el I.V.A., enciende este botón. Es el error más común.', hacer: async (p, h) => { await h.palabra('enciende', .1); await h.senalar(p.getByText('Los costos de los renglones vienen con IVA'), 2.2) } },
      { voz: 'Al abrirla, el equipo ya puede pasar los productos, y la factura queda también en Proveedores, para pagarla.', hacer: async (p, h) => { await h.tocar(boton(p, 'Abrir recepción')); await h.esperar(1.2) }, pausa: .6 },
      { voz: 'Si el proveedor te manda la factura electrónica, usa: Desde factura electrónica. Subes el archivo, y los renglones quedan llenos solos.', hacer: async (p, h) => { await ve(p, h, '/dashboard/recepcion'); await h.palabra('Desde factura', .1); await h.senalar(p.getByText('Desde factura electrónica').first(), 2.3) } },
    ] },
    { titulo: 'Productos nuevos', pasos: [
      { voz: 'El equipo ya pasó esta factura. En la pestaña Factura, este renglón no está en el sistema, y lo tienes que resolver.', hacer: async (p, h) => { await ve(p, h, '/dashboard/recepcion/' + rec('Electricos')); await h.palabra('la pestaña', .1); await h.tocar(p.getByRole('tab', { name: 'Factura' })); await h.esperar(.3); await h.acercar(crear(p), 220, 150); await h.senalar(p.getByText('Sensor de movimiento para techo'), 1.4) } },
      { voz: 'Hay tres opciones. Asociarlo, si ya existía con otro nombre. Agregarlo a una familia, si es otra medida de algo que vendes. O crearlo desde cero.', hacer: async (p, h) => { await h.palabra('Asociarlo', .1); await h.senalar(p.getByText('Ya existe: asociar'), 1.3); await h.palabra('Agregarlo', .1); await h.senalar(p.getByText('Agregar a una familia o grupo'), 1.3); await h.palabra('O crearlo', .1); await h.senalar(crear(p), 1.2) } },
      { voz: 'Este sensor es nuevo del todo, así que toco: Crear producto. Viene con el nombre, el costo y el proveedor ya puestos.', hacer: async (p, h) => { await h.palabra('Crear', .1); await h.tocar(crear(p)); await p.waitForURL('**/nuevo-producto**'); await p.getByLabel(/^Nombre del producto/).waitFor(); await h.palabra('el nombre', 0); await h.acercar(p.getByLabel(/^Nombre del producto/), 220, 200); await h.senalar(p.getByLabel(/^Nombre del producto/), 1.5) } },
      { voz: 'Completa lo que falta: la marca, y el precio de venta. Y toca Crear producto.', hacer: async (p, h) => { await h.palabra('la marca', 0); await h.escribir(p.getByLabel('Marca', { exact: true }), 'Voltia', { ritmo: 70 }); await h.palabra('el precio', 0); await h.tocar(boton(p, 'Calcular precio sugerido')); await h.palabra('Crear producto', .1); await h.tocar(boton(p, 'Crear producto'), { fijo: true }); await p.waitForURL(u => !u.href.includes('nuevo-producto')); await h.esperar(.6) }, pausa: .7 },
    ] },
    { titulo: 'Aprobar precios', pasos: [
      { voz: 'Ahora los precios. Sin esto, el equipo no puede contar. Toca la pestaña Precios.', hacer: async (p, h) => { await h.corte(async () => { await a(p, 0); await h.cerrarAvisos() }); await h.palabra('la pestaña', .1); await h.tocar(p.getByRole('tab', { name: /^Precios/ })); await h.esperar(.4) } },
      { voz: 'Escribe el margen, y toca: Proponer precios. El sistema nunca baja un precio solo: escoge el más alto entre el de hoy y el sugerido.', hacer: async (p, h) => { await llenar(h, p.getByLabel('Margen %').first(), '42'); await h.tocar(boton(p, 'Proponer precios')); await h.esperar(.3) } },
      { voz: 'Revisa uno por uno. Aquí ves cuánto costaba, cuánto cuesta ahora, y si subió. Puedes cambiar el margen o el precio de cada producto.', hacer: async (p, h) => { await h.bajar(420, 1.2); await h.palabra('cuánto costaba', 0); await h.senalar(p.getByText(/^Costo \$/).first(), 1.9); await h.palabra('el margen o', .1); await h.senalar(p.getByLabel('Margen %').nth(1), 1); await h.senalar(p.getByLabel('Precio nuevo').first(), 1) } },
      { voz: 'Cuando un precio esté bien, toca Guardar en ese producto. Se actualiza en todo el sistema, y el equipo ya lo puede contar.', hacer: async (p, h) => { const g = p.getByRole('button', { name: /^Guardar el precio de/ }); await h.palabra('Guardar', .1); await h.tocar(g.first()); for (let i = 1, n = await g.count(); i < n; i++) { await g.nth(i).click(); await h.esperar(.3) } }, pausa: .9 },
    ] },
    { titulo: 'Cerrar', preparar: undefined, pasos: [
      { voz: 'Cuando todo esté contado, revisa las diferencias. En esta recepción, un candado llegó dañado.', hacer: async (p, h) => { await h.corte(async () => { contar(rec('Distribuidora')); await p.goto(h.base + '/dashboard/recepcion/' + rec('Distribuidora')); await p.waitForTimeout(900); await h.cerrarAvisos(); await p.getByRole('tab', { name: 'Conteo' }).click(); await p.waitForTimeout(400) }); await h.palabra('las diferencias', .1); await h.bajar(230, 1); await h.senalar(p.getByText(/^Diferencias/).first(), 2) } },
      { voz: 'En la pestaña Cierre, mira que la suma cuadre con el total de la factura.', hacer: async (p, h) => { await h.corte(() => a(p, 0)); await h.palabra('Cierre', .1); await h.tocar(p.getByRole('tab', { name: 'Cierre' })); await h.esperar(.3); await h.acercar(texto(p, 'Total de la factura'), 160, 200); await h.senalar(texto(p, 'Total de la factura').locator('xpath=../..'), 1.8, { margen: 4 }) } },
      { voz: 'Escribe la nota para el proveedor: qué faltó, o qué llegó dañado. Y ciérrala con reclamación.', hacer: async (p, h) => { await h.escribir(p.locator('main textarea').last(), 'Llegó 1 candado dañado', { ritmo: 60 }); await h.palabra('ciérrala', .1); await h.tocar(boton(p, 'Cerrar con reclamación')); await si(p, h, 'Cerrar recepción') }, pausa: .9 },
      { voz: 'Se abre el reclamo ya escrito para el vendedor. Mándalo por WhatsApp o por correo. Cuando responda, la marcas como resuelta.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('por WhatsApp', .1); await h.senalar(p.getByRole('dialog').getByText('WhatsApp', { exact: true }).last(), 1.8, { fijo: true }) } },
    ] },
    { titulo: 'Borrar', pasos: [
      { voz: 'Abajo está: Borrar esta recepción. Si ya se cerró, solo se quita de la lista. El inventario, los precios y la factura quedan igual.', hacer: async (p, h) => { await h.corte(async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500) }); await h.palabra('Borrar', .1); await h.senalar(boton(p, 'Borrar esta recepción'), 2.4) } },
      { voz: 'Pero si está a medias, se deshace todo: lo contado sale del inventario, y los precios vuelven a los de antes. Por eso te pregunta primero.' },
    ] },
  ],
}
/** Deja contada la recepción de Andina, con una unidad averiada, como lo haría el equipo */
function contar(id) {
  sql(`update facturas_proveedor f set monto_total=379610, saldo_pendiente=379610-f.monto_pagado from recepciones r where r.factura_id=f.id and r.id='${id}'`)
  sql(`do $x$ declare r record; u uuid; begin select id into u from auth.users where email='jhon@costaazul.example'; perform set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true); for r in select i.id, i.cantidad_facturada c, row_number() over(order by i.id) n from recepcion_items i where i.recepcion_id='${id}' loop perform contar_renglon_recepcion(r.id, r.c, case when r.n=1 then 1 else 0 end, 1); end loop; end $x$`)
}
