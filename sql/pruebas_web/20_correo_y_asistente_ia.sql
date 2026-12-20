-- Prueba local de sql/correo_y_asistente_ia.sql. Termina en rollback: no deja nada.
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

-- 1. Correo
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.igual('el empleado no ve el correo', (select count(*) from public.correo_config), 0::bigint);
select pg_temp.falla('el empleado no guarda la contraseña', $$select public.guardar_secreto_correo('abcd efgh ijkl mnop')$$, 'Solo un administrador');
select pg_temp.falla('la app no lee la contraseña', $$select public.secretos_correo()$$, 'permission denied');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal1"}', true) \g /dev/null
select pg_temp.falla('sin dos pasos no guarda la contraseña', $$select public.guardar_secreto_correo('abcd efgh ijkl mnop')$$, 'verificación en dos pasos');
update public.correo_config set activo = true;
select pg_temp.igual('sin dos pasos no se enciende', (select activo from public.correo_config), false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.falla('contraseña corta', $$select public.guardar_secreto_correo('abc')$$, 'no parece válida');
select public.guardar_secreto_correo('abcd efgh ijkl mnop');
select pg_temp.igual('el administrador ve que está guardada', (select string_agg(nombre, ',') from public.secretos_correo_guardados()), 'correo_clave');
update public.correo_config set activo = true, usuario = '  Tienda@Gmail.com ', remitente_nombre = ' Ferreléctricos Costa Azul ';
select pg_temp.igual('con dos pasos se enciende, en minúscula y con autor', (select (activo, usuario, remitente_nombre, actualizado_por)::text from public.correo_config), '(t,tienda@gmail.com,"Ferreléctricos Costa Azul",11111111-1111-1111-1111-111111111111)');
select pg_temp.falla('usuario que no es correo', $$update public.correo_config set usuario = 'no-es-correo'$$, 'check');
select pg_temp.falla('puerto raro', $$update public.correo_config set puerto = 25$$, 'check');
select pg_temp.falla('servidor raro', $$update public.correo_config set servidor = 'smtp.gmail.com/../x'$$, 'check');
select pg_temp.falla('nombre con saltos de línea', $$update public.correo_config set remitente_nombre = E'Hola\r\nBcc: x@y.co'$$, 'check');
select pg_temp.falla('no se crea otro registro', $$insert into public.correo_config (id) values (true)$$, 'permission denied');
reset role;
set local role service_role;
select pg_temp.igual('el servidor lee la contraseña sin espacios', (select s ->> 'correo_clave' from public.secretos_correo() s), 'abcdefghijklmnop');
reset role;
set local role anon;
select pg_temp.falla('sin sesión no se ve el correo', $$select * from public.correo_config$$, 'permission denied');
select pg_temp.falla('sin sesión no se guarda nada', $$select public.guardar_secreto_correo('abcdefghijkl')$$, 'permission denied');
reset role;

-- 2. Asistente con IA
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal1"}', true) \g /dev/null
select pg_temp.igual('la IA nace apagada con presupuesto de 5 dólares', (select (ia_activa, ia_presupuesto_usd)::text from public.asistente_config), '(f,5.00)');
select pg_temp.falla('sin dos pasos no se enciende la IA', $$update public.asistente_config set ia_activa = true$$, 'verificación en dos pasos');
select pg_temp.falla('sin dos pasos no cambia el presupuesto', $$update public.asistente_config set ia_presupuesto_usd = 50$$, 'verificación en dos pasos');
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.falla('llave que no es de Anthropic', $$select public.guardar_secreto_whatsapp('anthropic_api_key','EAAGabcdefghijklmnopqrstuvwxyz')$$, 'sk-ant-');
select public.guardar_secreto_whatsapp('anthropic_api_key', 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789');
select pg_temp.igual('la llave aparece guardada, sin valor', (select count(*) from public.secretos_whatsapp_guardados() where nombre = 'anthropic_api_key'), 1::bigint);
update public.asistente_config set ia_activa = true, ia_presupuesto_usd = 10;
select pg_temp.igual('con dos pasos se enciende', (select (ia_activa, ia_presupuesto_usd)::text from public.asistente_config), '(t,10.00)');
select pg_temp.falla('presupuesto fuera de rango', $$update public.asistente_config set ia_presupuesto_usd = 1000$$, 'check');
select pg_temp.falla('la app no escribe el uso', $$insert into public.asistente_ia_uso (origen, modelo, resultado) values ('whatsapp','x','respondio')$$, 'permission denied');
reset role;
set local role service_role;
select pg_temp.igual('el servidor lee la llave', (select left(s ->> 'anthropic_api_key', 7) from public.secretos_whatsapp() s), 'sk-ant-');
insert into public.asistente_ia_uso (origen, modelo, tokens_entrada, tokens_salida, costo_usd, resultado) values
  ('whatsapp', 'claude-haiku-5-5', 4000, 400, 0.0006, 'respondio'),
  ('simulador', 'claude-haiku-5-5', 3000, 300, 0.00045, 'asesor');
insert into public.asistente_ia_uso (creado_en, origen, modelo, costo_usd, resultado) values (now() - interval '40 days', 'whatsapp', 'claude-haiku-5-5', 9, 'respondio');
select pg_temp.igual('el gasto del mes no cuenta los meses anteriores', public.gasto_asistente_ia_mes(), 0.001050::numeric);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado no ve el uso', (select count(*) from public.asistente_ia_uso), 0::bigint);
select pg_temp.igual('al empleado el gasto le da cero', public.gasto_asistente_ia_mes(), 0::numeric);
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('el administrador ve el gasto del mes', public.gasto_asistente_ia_mes(), 0.001050::numeric);
reset role;
set local role anon;
select pg_temp.falla('sin sesión no se ve el uso', $$select * from public.asistente_ia_uso$$, 'permission denied');
select pg_temp.falla('sin sesión no se ve el gasto', $$select public.gasto_asistente_ia_mes()$$, 'permission denied');
reset role;

-- 3. Facturas: columnas del correo
select pg_temp.igual('la factura anota el correo', (select count(*) from information_schema.columns where table_name = 'facturas_electronicas' and column_name in ('correo_enviado_a', 'correo_enviado_en', 'correo_error')), 3::bigint);
rollback;
