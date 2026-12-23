const { boton, texto, menu } = require('./comun')
module.exports = {
  id: '14-tareas-horario-permisos', numero: 14, titulo: 'Tareas, horario y permisos', serie: 'Para todo el equipo', rol: 'todos', usuario: 'jhon', inicio: '/dashboard',
  presentacion: 'Video catorce. Tus tareas, tu horario, y cómo pedir un permiso.',
  siguiente: null,
  cierre: 'Con este video terminas la serie del equipo. Si se te olvida algo, vuelve al video de ese tema, o entra a Instrucciones en la app.',
  capitulos: [
    { titulo: 'Tareas', pasos: [
      { voz: 'Abre Más, y toca Tareas.', hacer: async (p, h) => { await menu(p, h, 'Tareas', 'Tareas') } },
      { voz: 'En Mis tareas están las tuyas, con la prioridad y la fecha límite. Las rojas van primero.', hacer: async (p, h) => { await h.palabra('la prioridad', .2); await h.senalar(p.getByText('Contar la tornillería').first().locator('xpath=../..'), 2, { margen: 4 }) } },
      { voz: 'En Libres están las que puede hacer cualquiera. Si tienes un rato, toma una.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Libres/ }).or(p.getByRole('tab', { name: /^Libres/ })).first()); await h.esperar(.5) }, pausa: .7 },
      { voz: 'Cuando termines, toca el cuadro, y confirma. Puedes dejar una nota, por ejemplo: faltaron dos cajas.', hacer: async (p, h) => { await h.tocar(p.getByRole('button', { name: /^Mis tareas/ }).or(p.getByRole('tab', { name: /^Mis tareas/ })).first()); await h.palabra('toca el cuadro', .1); await h.tocar(p.getByRole('button', { name: /Marcar como hecha/ }).first()); await h.palabra('dejar una', .1); await h.escribir(p.getByLabel(/^Nota/), 'Faltaron 2 cajas', { ritmo: 60, fijo: true }); await h.tocar(p.getByRole('button', { name: /Sí, la hice/ }), { fijo: true }) }, pausa: .8 },
      { rol: 'admin', voz: 'Crear, asignar y borrar tareas le corresponde a un administrador.' },
    ] },
    { titulo: 'Horario', pasos: [
      { voz: 'En: Horario y permisos, ves los turnos de toda la semana, día por día.', hacer: async (p, h) => { await h.corte(async () => { await p.goto(h.base + '/dashboard'); await p.waitForTimeout(500) }); await menu(p, h, 'Horario y permisos'); await h.bajar(320, 1.2) } },
      { voz: 'Los festivos salen marcados, y ese día la jornada es más corta: de nueve de la mañana a cinco de la tarde.', hacer: async (p, h) => { await h.bajar(-600, .6); await h.senalar(p.getByText(/es festivo/).first(), 3) } },
      { voz: 'Con: Por empleado, ves solo tus horas de la semana. Y con las flechas miras las semanas que vienen.', hacer: async (p, h) => { await h.tocar(boton(p, 'Por empleado')); await h.palabra('las flechas', .1); await h.tocar(p.getByLabel('Semana siguiente')); await h.esperar(.4) }, pausa: .7 },
    ] },
    { titulo: 'Pedir un permiso', pasos: [
      { voz: 'Si un día no puedes venir, baja hasta el final, elige el día, escribe el motivo, y toca: Sacar permiso.', hacer: async (p, h) => { await h.palabra('elige el', .5); const d = p.getByLabel('Día'); await h.tocar(d); await d.fill('2026-12-30'); await h.palabra('escribe', .1); await h.escribir(p.getByLabel(/^Motivo/), 'Cita médica', { ritmo: 60 }); await h.palabra('Sacar', .1); await h.tocar(boton(p, 'Sacar permiso')); await h.esperar(.8) }, pausa: .8 },
      { voz: 'Al administrador le sale el aviso. Hazlo con tiempo, y confírmalo también en persona. Ese día no entra en el pago.', hacer: async (p, h) => { await h.cerrarAvisos(); await h.en(.3) } },
      { rol: 'admin', voz: 'Los turnos solo los cambia un administrador.' },
    ] },
  ],
}
