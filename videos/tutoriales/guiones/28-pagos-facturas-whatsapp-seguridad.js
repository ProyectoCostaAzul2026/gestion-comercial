const { boton, texto, ve, llenar, si, sql, codigo6, publica } = require('./comun')
let clave = ''
const venta = () => sql("select v.id from ventas v join venta_items i on i.venta_id=v.id join productos p on p.id=i.producto_id where v.estado='completada' and p.codigo='TUB-0001' and v.cliente_id is not null and v.tipo_pago<>'credito' order by v.created_at desc limit 1")
module.exports = {
  id: '28-pagos-facturas-whatsapp-seguridad', numero: 28, titulo: 'Pagos, facturas, WhatsApp y seguridad', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/mi-perfil',
  presentacion: 'Video veintiocho, el último. La verificación en dos pasos, el pago en línea, la factura electrónica, y el asistente de WhatsApp.',
  siguiente: null,
  cierre: 'Y con esto terminamos. Ya conoces todo el sistema. Si se te olvida algo, busca el video de ese tema, o entra a Instrucciones. ¡Muchas ventas!',
  capitulos: [
    { titulo: 'Verificación en dos pasos', pasos: [
      { voz: 'Empieza por aquí. Lo que tiene que ver con dinero pide un segundo candado: un código que cambia cada treinta segundos en tu celular.', hacer: async (p, h) => { await h.acercar(texto(p, 'Verificación en dos pasos'), 110, 260); await h.senalar(texto(p, 'Verificación en dos pasos'), 2) } },
      { voz: 'Instala Google Authenticator, que es gratis. Aquí toca: Activar verificación en dos pasos.', hacer: async (p, h) => { await h.palabra('Activar', .1); await h.tocar(boton(p, 'Activar verificación en dos pasos')); await p.getByText(/escribe esta clave/).waitFor(); clave = (await p.getByText(/escribe esta clave/).innerText()).match(/[A-Z2-7]{16,}/)[0] } },
      { voz: 'Con esa app, escanea el cuadro. Si estás en el mismo celular, copia la clave que está debajo.', hacer: async (p, h) => { await h.acercar(p.getByText(/escribe esta clave/), 330, 160); await h.palabra('la clave', .1); await h.senalar(p.getByText(/escribe esta clave/), 1.7) } },
      { voz: 'La app te muestra seis números. Escríbelos, y toca Activar.', hacer: async (p, h) => { await h.palabra('Escríbelos', .1); await h.escribir(p.getByLabel(/^2\. Escribe el código/), codigo6(clave), { ritmo: 130 }); await h.tocar(boton(p, 'Activar')); await h.esperar(1) }, pausa: .8 },
      { voz: 'No borres esa app, ni le des el código a nadie, aunque diga que llama del banco o del sistema.' },
    ] },
    { titulo: 'Pago en línea', pasos: [
      { voz: 'En Configuración, Pago en línea, está la conexión con Wompi. Con ella los clientes pagan sus pedidos por internet, y sirve el Q.R. que se confirma solo.', hacer: async (p, h) => { await ve(p, h, '/dashboard/configuracion/pagos-en-linea', () => publica(p)); await h.bajar(230, 1.6) } },
      { voz: 'Wompi te da unas llaves. La pública va aquí, y las otras en la pestaña Secretos. Esas nunca se le muestran a nadie.', hacer: async (p, h) => { await h.palabra('La pública', .1); await h.senalar(p.getByLabel('Llave pública'), 1.4); await h.palabra('Secretos', .1); await h.tocar(boton(p, 'Secretos')) }, pausa: .5 },
      { voz: 'Si la llave dice test, está en pruebas, y no cobra de verdad. Úsala así hasta que todo funcione.' , hacer: async (p, h) => { await h.corte(async () => { await boton(p, 'Wompi').click(); await p.waitForTimeout(300); await publica(p) }); await h.palabra('dice test', .1); await h.senalar(p.getByLabel('Llave pública'), 1.8) } },
      { voz: 'En la pestaña: {QR|cu erre} fijos, subes la imagen del código de Nequi Negocios o DaviPlata, el que muestra el equipo en el mostrador.', hacer: async (p, h) => { await h.palabra('fijos', -.3); await h.tocar(boton(p, 'QR fijos')); await h.esperar(.3); await h.bajar(260, 1) } },
    ] },
    { titulo: 'Factura electrónica', pasos: [
      { voz: 'La factura electrónica tiene tres modos. Simulado, para practicar, sin validez. Directo con la DIAN. Y por Siigo.', hacer: async (p, h) => { await ve(p, h, '/dashboard/configuracion/factura-electronica'); await h.acercar(p.getByText('Simulado (prueba sin validez fiscal)').first(), 200, 260); await h.senalar(p.getByText('Simulado (prueba sin validez fiscal)').first(), 1.5); await h.palabra('Directo', .1); await h.senalar(p.getByText('Directo con la DIAN').last(), 1.3); await h.palabra('por Siigo', .1); await h.senalar(p.getByText('Siigo Nube').first(), 1.1) } },
      { voz: 'En cada uno, el sistema te dice cuántas cosas faltan. No enciendas el envío real hasta hablarlo con tu contador.', hacer: async (p, h) => { await h.palabra('cuántas', .1); await h.senalar(p.getByText(/pendientes$/).first(), 1.6) } },
      { voz: 'Para facturar, abre la venta, y toca Facturar. El cliente tiene que tener su cédula o su NIT, y su correo.', hacer: async (p, h) => { await ve(p, h, '/dashboard/ventas/' + venta()); await h.palabra('toca Facturar', .1); await h.senalar(boton(p, /^Facturar/), 2.2) } },
    ] },
    { titulo: 'Asistente de WhatsApp', pasos: [
      { voz: 'El asistente responde solo en WhatsApp: precios, horarios y pedidos. Aquí lo configuras.', hacer: async (p, h) => { await ve(p, h, '/dashboard/whatsapp/asistente', () => publica(p)) } },
      { voz: 'En Respuestas cambias el saludo, el horario, y las palabras con las que pasa a una persona.', hacer: async (p, h) => { await h.tocar(p.getByRole('link', { name: 'Respuestas' })); await h.esperar(.6); await h.bajar(300, 1.6) } },
      { voz: 'Antes de encenderlo, pruébalo en el Simulador. Le escribes como si fueras un cliente, y ves qué contesta. No le llega a nadie.', hacer: async (p, h) => { await h.corte(async () => { await p.getByRole('link', { name: 'Simulador' }).first().click(); await p.waitForTimeout(700) }); await h.palabra('Le escribes', .1); await h.tocar(boton(p, 'Hola').last()); await h.esperar(1.2) }, pausa: 1.2 },
      { voz: 'También puede usar inteligencia artificial, para entender mejor lo que escriben. Eso tiene un costo, y por eso viene apagado, con un tope de gasto al mes.', hacer: async (p, h) => { await h.corte(async () => { await p.evaluate(() => scrollTo(0, 0)); await p.getByRole('link', { name: 'Asistente IA' }).click(); await p.waitForTimeout(700) }); await h.palabra('un tope', .1); await h.senalar(p.getByLabel(/^Presupuesto al mes/), 2) } },
    ] },
  ],
}
