-- Prueba local de sql/bandeja_whatsapp.sql (con asistente_whatsapp ya aplicada). Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local'),('55555555-5555-5555-5555-555555555555','otra@prueba.local'),('44444444-4444-4444-4444-444444444444','inactivo@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true),('55555555-5555-5555-5555-555555555555','Otra Prueba','empleado',true),('44444444-4444-4444-4444-444444444444','Inactivo','empleado',false);
create function pg_temp.igual(etiqueta text, a anyelement, b anyelement) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALLA %: % y se esperaba %', etiqueta, a, b; end if;
  raise notice 'ok %', etiqueta;
end $$;
create function pg_temp.falla(etiqueta text, sql text, mensaje text default '') returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FALLA %: no la rechazó', etiqueta;
exception when others then
  if sqlerrm like 'FALLA%' then raise; end if;
  if sqlerrm not like '%' || mensaje || '%' then raise exception 'FALLA %: mensaje inesperado: %', etiqueta, sqlerrm; end if;
  raise notice 'ok % (%)', etiqueta, sqlerrm;
end $$;
create function pg_temp.conv(t text) returns public.asistente_conversaciones language sql security definer as $$
  select * from public.asistente_conversaciones where telefono = t $$;
grant execute on function pg_temp.conv(text) to authenticated, service_role;

-- 1. Llegan mensajes (servidor)
set local role service_role;
select public.abrir_turno_asistente('573001112233','Ana','wamid.1','{"tipo":"texto","texto":"hola"}');
select public.cerrar_turno_asistente('573001112233', '{"paso":"menu","humanoHasta":null}', '[]', '[{"tipo":"consentimiento","acepta":true,"texto":"t"}]');
select pg_temp.igual('anota la hora del último mensaje del cliente', (pg_temp.conv('573001112233')).ultimo_entrante_en is not null, true);
select public.abrir_turno_asistente('573001112233','Ana','wamid.2','{"tipo":"texto","texto":"asesor"}');
select public.cerrar_turno_asistente('573001112233', jsonb_build_object('paso','humano','humanoHasta', now() + interval '12 hours'), '[]', '[{"tipo":"pasar_a_persona"}]');
select pg_temp.igual('pedir asesor deja la marca para el aviso', (pg_temp.conv('573001112233')).pide_asesor_en is not null, true);
select public.abrir_turno_asistente('573009998877','Sin Permiso','wamid.3','{"tipo":"texto","texto":"hola"}');
select pg_temp.igual('el límite sale de la configuración', (select limite_dia from public.asistente_config), 150::smallint);
reset role;

-- 2. Leer y tomar
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.igual('un inactivo no ve conversaciones', (select count(*) from public.asistente_conversaciones), 0::bigint);
select pg_temp.falla('un inactivo no toma', $$select public.tomar_conversacion('573001112233')$$, 'usuario activo');
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado ve las conversaciones', (select count(*) from public.asistente_conversaciones), 2::bigint);
select pg_temp.igual('y los mensajes', (select count(*) from public.asistente_mensajes) > 0, true);
select pg_temp.falla('nadie escribe directo', $$update public.asistente_conversaciones set atendida_por = null$$, 'permission denied');
select pg_temp.falla('nadie inserta mensajes directo', $$insert into public.asistente_mensajes (telefono, direccion, contenido) values ('573001112233','sale','{}')$$, 'permission denied');
select pg_temp.falla('responder sin tomar', $$select public.preparar_respuesta_asesor('573001112233','Hola Ana')$$, 'Primero toma');
select public.tomar_conversacion('573001112233');
select pg_temp.igual('queda a su nombre y el asistente en pausa', ((pg_temp.conv('573001112233')).atendida_por, (pg_temp.conv('573001112233')).estado ->> 'paso', (pg_temp.conv('573001112233')).pide_asesor_en)::text, '(33333333-3333-3333-3333-333333333333,humano,)');
select pg_temp.igual('el asistente no responde mientras la atiende', ((pg_temp.conv('573001112233')).humano_hasta > now() + interval '11 hours'), true);
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', true) \g /dev/null
select pg_temp.falla('otra persona no se la quita', $$select public.tomar_conversacion('573001112233')$$, 'La atiende Vende Prueba');
select pg_temp.falla('otra persona no la devuelve', $$select public.devolver_conversacion('573001112233')$$, 'Solo quien la atiende');
select pg_temp.falla('otra persona no responde', $$select public.preparar_respuesta_asesor('573001112233','Hola')$$, 'Primero toma');

-- 3. Responder
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('mensaje vacío', $$select public.preparar_respuesta_asesor('573001112233','   ')$$, 'hasta 2000');
select pg_temp.falla('mensaje muy largo', format('select public.preparar_respuesta_asesor(%L, %L)', '573001112233', repeat('a', 2001)), 'hasta 2000');
create temp table m(id bigint);
grant all on m to authenticated;
insert into m select public.preparar_respuesta_asesor('573001112233', '  Hola Ana, sí tenemos el codo.  ');
select pg_temp.igual('mensaje pendiente a su nombre', (select (envio, enviado_por, contenido -> 0 ->> 'texto')::text from public.asistente_mensajes where id = (select id from m)), '(pendiente,33333333-3333-3333-3333-333333333333,"Hola Ana, sí tenemos el codo.")');
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', true) \g /dev/null
select pg_temp.falla('otra persona no marca el envío', format('select public.marcar_envio_asesor(%s, true, %L)', (select id from m), 'wamid.x'), 'No encontré el mensaje');
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select public.marcar_envio_asesor((select id from m), true, 'wamid.ok');
select pg_temp.igual('queda enviado con el id de WhatsApp', (select (envio, whatsapp_id)::text from public.asistente_mensajes where id = (select id from m)), '(enviado,wamid.ok)');
select pg_temp.falla('no se marca dos veces', format('select public.marcar_envio_asesor(%s, false)', (select id from m)), 'No encontré el mensaje');
select pg_temp.falla('sin autorización no se escribe', $$select public.tomar_conversacion('573009998877'); select public.preparar_respuesta_asesor('573009998877','Hola')$$, 'no ha autorizado');
reset role;
update public.asistente_conversaciones set ultimo_entrante_en = now() - interval '25 hours', ultimo_mensaje_en = now() - interval '25 hours' where telefono = '573001112233';
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('pasadas 24 horas no se escribe', $$select public.preparar_respuesta_asesor('573001112233','Hola')$$, '24 horas');
reset role;
update public.asistente_conversaciones set ultimo_entrante_en = now() where telefono = '573001112233';

-- 4. El administrador toma una ajena; devolver al asistente
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select public.tomar_conversacion('573001112233');
select pg_temp.igual('el administrador la toma', (pg_temp.conv('573001112233')).atendida_por, '11111111-1111-1111-1111-111111111111'::uuid);
select public.devolver_conversacion('573001112233');
select pg_temp.igual('devuelta: vuelve al menú y sin nadie', ((pg_temp.conv('573001112233')).atendida_por, (pg_temp.conv('573001112233')).humano_hasta, (pg_temp.conv('573001112233')).estado ->> 'paso')::text, '(,,menu)');
reset role;

-- 5. El cliente vuelve al menú solo: deja de estar a nombre de alguien
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select public.tomar_conversacion('573001112233');
reset role;
set local role service_role;
select public.abrir_turno_asistente('573001112233','Ana','wamid.4','{"tipo":"texto","texto":"menu"}');
select public.cerrar_turno_asistente('573001112233', '{"paso":"menu","humanoHasta":null}', '[]', '[]');
select pg_temp.igual('al volver al menú se libera', (pg_temp.conv('573001112233')).atendida_por, null::uuid);
-- Baja: se libera y no se le escribe
select public.cerrar_turno_asistente('573001112233', '{"paso":"baja"}', '[]', '[{"tipo":"baja"}]');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('de baja no se toma', $$select public.tomar_conversacion('573001112233')$$, 'pidió la baja');

-- 6. Configuración
-- Desde integraciones_configurables el empleado ya no la ve (solo el administrador); antes la leía
select pg_temp.igual('el empleado lee la configuración solo antes de integraciones_configurables', (select activo from public.asistente_config),
  (select case when exists (select 1 from pg_policies where policyname = 'asistente_config_leer' and qual like '%personal_activo%') then true end));
update public.asistente_config set activo = false;
reset role;
select pg_temp.igual('el empleado no la cambia', (select activo from public.asistente_config), true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
update public.asistente_config set activo = false, palabras_asesor = '{"ayuda","cotizar"}', horas_con_persona = 4;
select pg_temp.igual('el administrador la cambia y queda su nombre', (select (activo, horas_con_persona, actualizado_por)::text from public.asistente_config), '(f,4,11111111-1111-1111-1111-111111111111)');
select pg_temp.falla('palabras con mayúsculas o signos', $$update public.asistente_config set palabras_asesor = '{"Ayuda!"}'$$, 'check');
select pg_temp.falla('horario al revés', $$update public.asistente_config set atencion_desde = '18:00', atencion_hasta = '07:00'$$, 'check');
select pg_temp.falla('día que no existe', $$update public.asistente_config set dias_atencion = '{0,8}'$$, 'check');
select pg_temp.falla('no se crea otro registro', $$insert into public.asistente_config (id) values (true)$$, 'permission denied');
reset role;
set local role anon;
select pg_temp.falla('anon no lee la configuración', $$select * from public.asistente_config$$, 'permission denied');
select pg_temp.falla('anon no toma conversaciones', $$select public.tomar_conversacion('573001112233')$$, 'permission denied');
reset role;
select pg_temp.igual('tarea de mensajes pendientes programada', (select count(*) from cron.job where jobname = 'vencer-mensajes-asesor'), 1::bigint);
rollback;
