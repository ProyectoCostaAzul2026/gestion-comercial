const crypto = require('crypto')
const { sql, boton, texto, menu, barra, lamina, renglon, quitarLamina } = require('./comun')
const ANDRES = "(select id from profiles where nombre_completo = 'Andrés Gil')"
let codigo
module.exports = {
  id: '01-primeros-pasos', numero: 1, titulo: 'Primeros pasos', serie: 'Para todo el equipo', rol: 'todos', usuario: null, inicio: null,
  presentacion: 'Bienvenido al sistema de Ferreléctricos Costa Azul. En este primer video: cómo entrar por primera vez, instalar la app en tu celular, conocer el menú, y dejar tu perfil listo.',
  siguiente: 'Registrar una venta',
  cierre: 'Ya tienes la app lista en tu celular. En el siguiente video, registramos una venta de principio a fin.',
  async preparar(p, base) {
    const secreto = crypto.randomBytes(24).toString('base64url'), huella = crypto.createHash('sha256').update(secreto).digest('hex'), id = sql(`select ${ANDRES}`)
    sql(`update auth.users set app = coalesce(app,'{}') || '${JSON.stringify({ acceso: { huella, vence: new Date(Date.now() + 5e8).toISOString() } })}' where id = '${id}'`)
    sql(`update profiles set politicas_version = null, politicas_aceptadas_en = null where id = '${id}'`)
    codigo = `${id}.${secreto}`; await p.goto(`${base}/entrar/${codigo}`)
  },
  capitulos: [
    { titulo: 'Entrar por primera vez', pasos: [
      { voz: 'El administrador te manda un enlace por WhatsApp. Es solo tuyo: no lo compartas. Ábrelo, y llegas a esta pantalla.' },
      { voz: 'Aquí sale el correo con el que vas a entrar siempre. Anótalo, porque lo vas a necesitar.', hacer: async (p, h) => { await h.palabra('el correo', .1); await h.senalar(p.locator('input:visible').first(), 2.2, { margen: 8 }) } },
      { voz: 'Escribe una contraseña de ocho caracteres o más, y repítela abajo. Con el ojo puedes ver lo que escribiste.', hacer: async (p, h) => { const c = p.locator('input[type=password]'); await h.escribir(c.first(), 'ferreteria2027', { ritmo: 60 }); await h.palabra('repítela', 0); await h.escribir(p.locator('input[type=password]').last(), 'ferreteria2027', { ritmo: 60 }); await h.palabra('Con el ojo', .1); await h.tocar(p.getByLabel('Ver contraseña').first()) } },
      { voz: 'Toca: Guardar y entrar. Listo, ya estás adentro. El enlace deja de servir, y desde ahora entras con tu correo y tu contraseña.', hacer: async (p, h) => { await h.palabra('Guardar', .2); await h.tocar(boton(p, 'Guardar y entrar')); await p.waitForURL('**/dashboard**', { timeout: 15000 }) } },
      { voz: 'La primera vez aparecen las políticas: cómo se cuidan los datos, y qué información es confidencial. Léelas con calma, y toca: Leí y acepto.', hacer: async (p, h) => { await h.palabra('Léelas', 0); await h.bajar(260, 1.3); await h.palabra('Leí y', .1); await h.tocar(boton(p, 'Leí y acepto')); await h.quieta() } },
    ] },
    { titulo: 'Instalar la app en el celular', pasos: [
      { voz: 'Ahora pon la app en la pantalla de inicio de tu celular, para abrirla con un solo toque.', hacer: async p => { await lamina(p, 'Instalar la app', []) } },
      { voz: 'En un Android, abre el enlace en Chrome. Toca los tres puntos de arriba, y elige: Agregar a la pantalla principal. Confirma con Instalar.', hacer: async (p, h) => { await lamina(p, 'En Android, con Chrome', ['Toca los tres puntos de arriba', 'Elige «Agregar a la pantalla principal»', 'Confirma con «Instalar»']); await h.palabra('Toca los', .1); await renglon(p, 1); await h.palabra('Agregar', .2); await renglon(p, 2); await h.palabra('Confirma', .1); await renglon(p, 3) } },
      { voz: 'En un iPhone, ábrelo en Safari. Toca el botón de compartir, el cuadrado con la flecha, y elige: Agregar a inicio.', hacer: async (p, h) => { await lamina(p, 'En iPhone, con Safari', ['Toca compartir: el cuadrado con la flecha', 'Elige «Agregar a inicio»', 'Toca «Agregar»']); await h.palabra('Toca el', .1); await renglon(p, 1); await h.palabra('Agregar a', .2); await renglon(p, 2); await h.en(.93); await renglon(p, 3) }, pausa: .8 },
      { voz: 'Te queda un ícono amarillo con el nombre Costa Azul Gestión. Desde ahí se abre a pantalla completa, como cualquier otra app.', hacer: async p => { await lamina(p, 'Busca este ícono', []); await p.evaluate(() => { const l = document.getElementById('t-lamina'), i = new Image(); i.src = '/icono-512.png'; i.style.cssText = 'width:150px;border-radius:34px;align-self:center;box-shadow:0 14px 40px rgba(0,0,0,.45)'; const n = document.createElement('div'); n.textContent = 'Costa Azul Gestión'; n.style.cssText = 'text-align:center;font-size:20px;font-weight:600'; l.style.textAlign = 'center'; l.append(i, n) }) } },
    ] },
    { titulo: 'El inicio y el menú', pasos: [
      { voz: 'Esta es tu pantalla de inicio. Arriba, lo que has vendido en el mes.', hacer: async (p, h) => { await quitarLamina(p); await h.palabra('lo que has', .1); await h.senalar(p.getByText('Lo que has vendido en el periodo').locator('xpath=..'), 1.6, { margen: 0 }) } },
      { voz: 'Siguen los accesos rápidos, tu horario de la semana, y la lista de tus ventas.', hacer: async (p, h) => { await h.palabra('accesos', .1); await h.senalar(texto(p, 'Accesos rápidos').locator('xpath=..'), 1.1); await h.palabra('tu horario', .3); await h.bajar(300, .9); await h.palabra('la lista', 0); await h.bajar(420, .9) } },
      { voz: 'Abajo tienes la barra: Inicio, Ventas, Vender, Inventario, y Más.', hacer: async (p, h) => { const b = n => barra(p, n); for (const n of ['Inicio', 'Ventas', 'Vender', 'Inventario', 'Más']) { await h.palabra(n + (n === 'Más' ? '' : ','), .1); await h.senalar(b(n), .35, { fijo: true, margen: 0 }) } } },
      { voz: 'En Más está todo lo demás: el mapa del local, la recepción de mercancía, las llaves, los clientes, los pedidos de internet, WhatsApp, tus tareas y tu horario.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Más/ }).last(), { fijo: true }); await h.palabra('las llaves', 0); await h.bajar(330, 1.6) } },
      { voz: 'Solo ves lo que te corresponde. La caja, la nómina, los reportes y la configuración solo los ve un administrador.', rol: 'admin' },
    ] },
    { titulo: 'Tu perfil', pasos: [
      { voz: 'Toca Mi perfil. Aquí están tus datos, y puedes cambiar cómo se ve la app: clara, oscura, o como tengas el celular.', hacer: async (p, h) => { await h.palabra('Mi perfil', .1); await h.tocar(p.getByRole('link', { name: 'Mi perfil' }).last()); await p.waitForURL('**/mi-perfil'); await h.palabra('oscura', .1); await h.tocar(boton(p, 'Oscuro')); await h.palabra('como tengas', -.6); await h.tocar(boton(p, 'Claro')) }, pausa: .6 },
      { voz: 'Más abajo cambias la contraseña cuando quieras. Es personal: todo lo que se haga con tu cuenta queda a tu nombre.', hacer: async (p, h) => { await h.palabra('cambias', .2); await h.tocar(texto(p, 'Cambiar contraseña')); await h.bajar(220, .8) } },
      { voz: 'Y al final activas los avisos por voz. La app dice en voz alta cuando entra un pago, o cuando un cliente pide un asesor por WhatsApp.', hacer: async (p, h) => { await h.palabra('activas', 0); await h.tocar(boton(p, 'Activar voz')) } },
    ] },
    { titulo: 'Actualizar la app y salir', pasos: [
      { voz: 'Cuando haya una versión nueva, la app te avisa. Toca Más, y Actualizar la app. No pierdes nada de lo que ya guardaste.', hacer: async (p, h) => { await h.palabra('Toca Más', .1); await h.tocar(p.getByRole('button', { name: /^Más/ }).last(), { fijo: true }); await h.bajar(900, .7); await h.palabra('Actualizar', .1); await h.senalar(p.getByRole('button', { name: /Actualizar la app/ }).last(), 2, { fijo: true, margen: 0 }) } },
      { voz: 'Si tienes una duda, en Instrucciones está cada función explicada paso a paso.', hacer: async (p, h) => { await h.palabra('Instrucciones', .1); await h.senalar(p.getByRole('link', { name: 'Instrucciones' }).last(), 1.6, { fijo: true, margen: 0 }) } },
      { voz: 'Y si usas un celular que no es tuyo, toca Salir cuando termines.', hacer: async (p, h) => { await h.palabra('toca Salir', .1); await h.senalar(p.getByRole('button', { name: 'Salir' }).last(), 1.5, { fijo: true, margen: 0 }) } },
      { voz: '¿Olvidaste la contraseña? Pídele a un administrador un enlace nuevo, y creas otra.' },
    ] },
  ],
}
