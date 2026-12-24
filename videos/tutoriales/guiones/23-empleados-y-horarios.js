const { boton, texto, ve, llenar, si, sql, elegir, publica } = require('./comun')
module.exports = {
  id: '23-empleados-y-horarios', numero: 23, titulo: 'Empleados y horarios', serie: 'Solo para administradores', rol: 'admin', usuario: 'daniela', inicio: '/dashboard/empleados',
  presentacion: 'Video veintitrés. Agregar una persona al equipo, darle acceso, y organizar los turnos.',
  siguiente: 'Nómina y bonos',
  cierre: 'Con los turnos al día, la nómina se arma sola. Justo de eso es el siguiente video.',
  capitulos: [
    { titulo: 'Agregar a alguien', pasos: [
      { voz: 'En Empleados está tu equipo: quién trabaja hoy, su teléfono, y cuánto gana al día. Toca: Agregar empleado.', hacer: async (p, h) => { await h.bajar(260, 1.5); await h.bajar(-400, .7); await h.palabra('Agregar', .1); await h.tocar(p.getByRole('link', { name: 'Agregar empleado' }).first()); await p.waitForURL('**/nuevo') } },
      { voz: 'Escribe su correo, con cuidado, porque con ese va a entrar. Luego el nombre completo, y el celular.', hacer: async (p, h) => { await h.escribir(p.getByLabel(/^(Email|Correo de acceso)/).first(), 'camila@costaazul.example', { ritmo: 45 }); await h.palabra('el nombre', 0); await h.escribir(p.getByLabel(/^Nombre completo/), 'Camila Ortiz', { ritmo: 60 }); await h.escribir(p.getByLabel('Teléfono'), '3005550306', { ritmo: 45 }) } },
      { voz: 'Elige el rol. Un empleado vende, cuenta y recibe mercancía. Un administrador, además, ve la caja, los costos y la nómina, y puede cambiar todo. Dale ese rol solo a quien de verdad lo necesite.', hacer: async (p, h) => { await h.senalar(p.getByLabel('Rol').first(), 2.2) } },
      { voz: 'Pon el sueldo por día, y toca: Crear cuenta y generar enlace.', hacer: async (p, h) => { await llenar(h, p.getByLabel('Salario base'), '58000'); await h.palabra('Crear', .1); await h.tocar(boton(p, 'Crear cuenta y generar enlace')); await p.getByText(/entrar\//).waitFor(); await publica(p); await h.esperar(1) }, pausa: .8 },
      { voz: 'Sale un enlace. Mándaselo por WhatsApp: la persona lo abre, escribe su contraseña, y ya está adentro. Sirve por siete días.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.palabra('Mándaselo', .1); await h.senalar(p.getByText('Enviar por WhatsApp'), 2) } },
      { voz: 'Si se le olvida la contraseña, entra a su ficha, y genera un enlace nuevo. El anterior deja de servir.', hacer: async (p, h) => { await ve(p, h, '/dashboard/empleados/' + sql("select id from profiles where nombre_completo='Andrés Gil'")); await h.palabra('genera', .1); await h.senalar(boton(p, /Generar enlace/), 2) } },
      { voz: 'Cuando alguien se va, toca Editar, y al final: Desactivar empleado. Ya no puede entrar, pero sus ventas quedan.', hacer: async (p, h) => { await h.palabra('toca Editar', .1); await h.tocar(p.getByRole('link', { name: 'Editar' }).first()); await p.waitForURL('**/editar'); await h.palabra('Desactivar', .2); await h.bajar(3000, .8); await h.senalar(boton(p, 'Desactivar empleado'), 1.7) } },
    ] },
    { titulo: 'Los turnos', pasos: [
      { voz: 'En la pestaña Horario organizas los turnos. Se repiten todas las semanas, así que los pones una sola vez.', hacer: async (p, h) => { await ve(p, h, '/dashboard/empleados/horario'); await h.palabra('Se repiten', 0); await h.bajar(330, 1.4) } },
      { voz: 'Para agregar uno, toca el más de ese día. Elige la persona, a qué hora entra, a qué hora sale, y guarda.', hacer: async (p, h) => { await h.tocar(boton(p, /^Lun 21/)); await h.palabra('Elige', .1); await elegir(p, h, p.getByRole('combobox', { name: 'Empleado del turno' }).or(p.getByLabel('Empleado del turno')).first(), /Andrés/); await h.palabra('a qué hora entra', .1); await h.senalar(p.locator('main input[type=time]').first(), .9); await h.senalar(p.locator('main input[type=time]').nth(1), .9); await h.palabra('guarda', .1); await h.tocar(p.getByRole('button', { name: 'Guardar', exact: true }).first()); await h.esperar(.8) }, pausa: .7 },
      { voz: 'Con la caneca quitas un turno. Ojo: se quita de todas las semanas, no solo de esta.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.senalar(p.getByLabel(/Quitar turno/).first(), 2) } },
      { voz: 'Los festivos los reconoce solo, y ese día muestra la jornada corta. No tienes que cambiar nada.', hacer: async (p, h) => { await h.corte(() => p.evaluate(() => scrollTo(0, 0))); await h.senalar(p.getByText(/es festivo/).first(), 2.2) } },
    ] },
    { titulo: 'Permisos', pasos: [
      { voz: 'Al final están los permisos. Cada persona saca el suyo, y tú lo ves en el inicio. También lo puedes registrar por alguien.', hacer: async (p, h) => { await h.bajar(4000, 1.6) } },
      { voz: 'El día del permiso, la persona no sale en la nómina.' },
    ] },
  ],
}
