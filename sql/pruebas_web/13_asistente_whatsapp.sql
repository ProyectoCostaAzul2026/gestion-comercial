-- Prueba local de sql/asistente_whatsapp.sql. Corre en una transacción que termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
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

-- 1. La app no escribe turnos; el servidor sí
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('la app no abre turnos', $$select public.abrir_turno_asistente('573001112233','Ana','wamid.1','{}')$$, 'permission denied');
reset role;
set local role service_role;
select pg_temp.igual('primer mensaje permitido', public.abrir_turno_asistente('573001112233','Ana','wamid.1','{"tipo":"texto","texto":"hola"}') ->> 'permitido', 'true');
select pg_temp.igual('el mismo mensaje reintentado por Meta no se procesa dos veces', public.abrir_turno_asistente('573001112233','Ana','wamid.1','{}') ->> 'repetido', 'true');
select public.cerrar_turno_asistente('573001112233', '{"paso":"menu","humanoHasta":null}', '[{"tipo":"texto","texto":"Hola"}]', '[{"tipo":"consentimiento","acepta":true,"texto":"asistente-2026-12-17: texto"}]');
select pg_temp.igual('guarda la autorización con su texto', (select (consentimiento, consentimiento_texto, estado ->> 'paso')::text from public.asistente_conversaciones where telefono = '573001112233'), '(t,"asistente-2026-12-17: texto",menu)');
select pg_temp.igual('mensajes de entrada y salida', (select count(*) from public.asistente_mensajes where telefono = '573001112233'), 2::bigint);
select pg_temp.igual('el segundo trae el estado guardado', public.abrir_turno_asistente('573001112233',null,'wamid.2','{}') -> 'estado' ->> 'paso', 'menu');
select pg_temp.igual('límite diario', public.abrir_turno_asistente('573001112233',null,'wamid.3','{}',2) ->> 'permitido', 'false');
select public.cerrar_turno_asistente('573001112233', '{"paso":"humano","humanoHasta":"2030-01-01T00:00:00Z"}', '[]', '[{"tipo":"pasar_a_persona"}]');
select pg_temp.igual('pasa a una persona', (select humano_hasta from public.asistente_conversaciones where telefono = '573001112233'), '2030-01-01T00:00:00Z'::timestamptz);
select public.cerrar_turno_asistente('573001112233', '{"paso":"baja"}', '[]', '[{"tipo":"baja"}]');
select pg_temp.igual('después de la baja no se responde', public.abrir_turno_asistente('573001112233',null,'wamid.4','{}') ->> 'permitido', 'false');
select pg_temp.falla('conversación inexistente', $$select public.cerrar_turno_asistente('570000000000','{}','[]','[]')$$, 'no existe');
select public.abrir_turno_asistente('573004445566','Beto','wamid.9','{}');
reset role;

-- 2. Lectura y borrado
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
-- Antes de bandeja_whatsapp solo el administrador las veía; después, todo el personal activo (atiende la bandeja)
select pg_temp.igual('el empleado ve conversaciones solo con la bandeja', (select count(*) from public.asistente_conversaciones),
  (select case when exists (select 1 from pg_policies where policyname = 'asistente_conversaciones_personal') then 2 else 0 end)::bigint);
select pg_temp.falla('el empleado no borra', $$select public.borrar_conversacion_asistente('573004445566')$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('el administrador las ve', (select count(*) from public.asistente_conversaciones), 2::bigint);
select public.borrar_conversacion_asistente('573004445566');
select public.borrar_conversacion_asistente('573001112233');
select pg_temp.igual('borra al que no pidió baja', (select count(*) from public.asistente_conversaciones where telefono = '573004445566'), 0::bigint);
select pg_temp.igual('del que pidió baja queda solo la marca', (select (baja, nombre, consentimiento)::text from public.asistente_conversaciones where telefono = '573001112233'), '(t,,)');
select pg_temp.igual('sin mensajes', (select count(*) from public.asistente_mensajes), 0::bigint);
reset role;
set local role anon;
select pg_temp.falla('anon no lee conversaciones', $$select * from public.asistente_conversaciones$$, 'permission denied');
reset role;
select pg_temp.igual('tarea de limpieza programada', (select count(*) from cron.job where jobname = 'purgar-mensajes-asistente'), 1::bigint);
rollback;
