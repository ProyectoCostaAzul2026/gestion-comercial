-- Prueba local de sql/legal_tienda_y_sistema.sql. Corre en una transacción que termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local'),('44444444-4444-4444-4444-444444444444','inactivo@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true),('44444444-4444-4444-4444-444444444444','Inactivo','empleado',false);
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
create function pg_temp.cli(n text) returns text language sql security definer as $$
  select (autoriza_datos_en is not null)::text || '|' || coalesce(autoriza_datos_por::text, '') || '|' || coalesce(autoriza_datos_canal, '') from public.clientes where nombre = n $$;
grant execute on function pg_temp.cli(text) to authenticated;
-- Las mismas políticas de clientes de producción (la base local solo trae la de lectura)
create policy clientes_insert_all on public.clientes for insert to authenticated with check ((select auth.uid()) is not null);
create policy clientes_update_all on public.clientes for update to authenticated using ((select auth.uid()) is not null);

-- 1. Datos legales en la web
update public.configuracion_negocio set razon_social = 'Titular Prueba', nit = '900123456-8', email = 'correo@example.com', correo_pqr = null, matricula_mercantil = '123';
select pg_temp.igual('la web recibe razón social, NIT y correo', (select legal ->> 'razon_social' || '|' || (legal ->> 'nit') || '|' || (legal ->> 'correo') from web.negocio), 'Titular Prueba|900123456-8|correo@example.com');
update public.configuracion_negocio set correo_pqr = 'pqr@example.com';
select pg_temp.igual('el correo de PQR manda', (select legal ->> 'correo' from web.negocio), 'pqr@example.com');
select pg_temp.falla('correo de PQR mal escrito', $$update public.configuracion_negocio set correo_pqr = 'sin-arroba'$$, 'check constraint');
set local role anon;
select pg_temp.igual('la clave pública lee los datos legales', (select legal ->> 'nit' from web.negocio), '900123456-8');
reset role;

-- 2. Autorización de datos del cliente
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into public.clientes(nombre, es_cliente_generico, autoriza_datos_en, autoriza_datos_por, autoriza_datos_canal) values ('Con Permiso', false, '2000-01-01', '11111111-1111-1111-1111-111111111111', 'whatsapp');
select pg_temp.igual('la fecha y el autor los pone la base', pg_temp.cli('Con Permiso'), 'true|33333333-3333-3333-3333-333333333333|whatsapp');
select pg_temp.igual('fecha de hoy, no la que mandó la pantalla', (select autoriza_datos_en::date = current_date from public.clientes where nombre = 'Con Permiso'), true);
insert into public.clientes(nombre, es_cliente_generico) values ('Sin Permiso', false);
select pg_temp.igual('sin autorización no hay autor', pg_temp.cli('Sin Permiso'), 'false||');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
update public.clientes set autoriza_datos_por = '11111111-1111-1111-1111-111111111111', autoriza_datos_canal = 'web' where nombre = 'Con Permiso';
select pg_temp.igual('no se reescribe quién la tomó', pg_temp.cli('Con Permiso'), 'true|33333333-3333-3333-3333-333333333333|whatsapp');
update public.clientes set autoriza_datos_en = null where nombre = 'Con Permiso';
select pg_temp.igual('revocar la borra', pg_temp.cli('Con Permiso'), 'false||');
update public.clientes set autoriza_datos_en = now() where nombre = 'Sin Permiso';
select pg_temp.igual('autorizar después deja al que la tomó', pg_temp.cli('Sin Permiso'), 'true|11111111-1111-1111-1111-111111111111|mostrador');

-- 3. Políticas del sistema
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select public.aceptar_politicas_sistema('sistema-2026-12-18');
select pg_temp.igual('acepta su propia versión', (select politicas_version from public.profiles where id = '33333333-3333-3333-3333-333333333333'), 'sistema-2026-12-18');
select pg_temp.falla('versión inventada', $$select public.aceptar_politicas_sistema('<script>')$$, 'Versión no válida');
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.falla('un inactivo no acepta', $$select public.aceptar_politicas_sistema('sistema-2026-12-18')$$, 'usuario activo');
reset role;
set local role anon;
select pg_temp.falla('sin sesión no acepta', $$select public.aceptar_politicas_sistema('sistema-2026-12-18')$$, 'permission denied');
reset role;
rollback;
