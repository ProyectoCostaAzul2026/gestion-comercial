-- Prueba local de sql/revision_productos.sql. Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local'),('44444444-4444-4444-4444-444444444444','retirado@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true),('44444444-4444-4444-4444-444444444444','Retirado Prueba','empleado',false);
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

select pg_temp.igual('los productos nacen sin revisar', (select count(*) from public.productos where revisado_en is not null), 0::bigint);
create temp table antes as select id, precio_venta, stock_actual, nombre from public.productos;
grant select on antes to authenticated;

-- 1. El empleado marca dos productos
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('marca los dos productos', public.marcar_productos_revisados(array['33333333-0000-0000-0000-000000000001','33333333-0000-0000-0000-000000000002']::uuid[]), 2);
select pg_temp.igual('quedan a su nombre', (select count(*) from public.productos where revisado_por = '33333333-3333-3333-3333-333333333333' and revisado_en > now() - interval '1 minute'), 2::bigint);
select pg_temp.igual('un id que no existe no cuenta', public.marcar_productos_revisados(array['99999999-0000-0000-0000-000000000001']::uuid[]), 0);
select pg_temp.falla('lista vacía', $$select public.marcar_productos_revisados(array[]::uuid[])$$, 'no válida');
select pg_temp.falla('lista nula', $$select public.marcar_productos_revisados(null)$$, 'no válida');
select pg_temp.falla('más de 500', $$select public.marcar_productos_revisados(array(select gen_random_uuid() from generate_series(1, 501)))$$, 'no válida');
select pg_temp.falla('el empleado no escribe la fecha a mano', $$update public.productos set revisado_en = now() - interval '1 year' where id = '33333333-0000-0000-0000-000000000003'$$, 'Marcar como revisado');
select pg_temp.falla('ni pone a otro como revisor', $$update public.productos set revisado_por = '11111111-1111-1111-1111-111111111111' where id = '33333333-0000-0000-0000-000000000001'$$, 'Marcar como revisado');
update public.productos set descripcion = coalesce(descripcion, '') where id = '33333333-0000-0000-0000-000000000001';
select pg_temp.igual('editar otra cosa no borra la revisión', (select revisado_por from public.productos where id = '33333333-0000-0000-0000-000000000001'), '33333333-3333-3333-3333-333333333333'::uuid);

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('el administrador tampoco la escribe a mano', $$update public.productos set revisado_en = null where id = '33333333-0000-0000-0000-000000000001'$$, 'Marcar como revisado');

-- 2. El administrador vuelve a marcar uno: la fecha y el nombre cambian
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('el administrador marca uno', public.marcar_productos_revisados(array['33333333-0000-0000-0000-000000000001']::uuid[]), 1);
select pg_temp.igual('queda a nombre del último que revisó', (select revisado_por from public.productos where id = '33333333-0000-0000-0000-000000000001'), '11111111-1111-1111-1111-111111111111'::uuid);
select pg_temp.igual('no cambia precio, stock ni nombre', (select count(*) from public.productos p join antes a using (id) where (p.precio_venta, p.stock_actual, p.nombre) is distinct from (a.precio_venta, a.stock_actual, a.nombre)), 0::bigint);

-- 3. Quien no puede
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.falla('un perfil inactivo no marca', $$select public.marcar_productos_revisados(array['33333333-0000-0000-0000-000000000003']::uuid[])$$, 'personal activo');
select set_config('request.jwt.claim.sub', '', true) \g /dev/null
select pg_temp.falla('sin usuario no marca', $$select public.marcar_productos_revisados(array['33333333-0000-0000-0000-000000000003']::uuid[])$$, 'personal activo');
reset role;
set local role anon;
select pg_temp.falla('sin sesión no se puede llamar', $$select public.marcar_productos_revisados(array['33333333-0000-0000-0000-000000000003']::uuid[])$$, 'permission denied');
reset role;

-- 4. La base (arreglos por lotes) sí puede
update public.productos set revisado_en = now() - interval '45 days' where id = '33333333-0000-0000-0000-000000000003';
select pg_temp.igual('desde la base se corrige la fecha', (select revisado_en < now() - interval '44 days' from public.productos where id = '33333333-0000-0000-0000-000000000003'), true);

-- 5. Si se borra el perfil, la fecha queda y el nombre se va
delete from public.profiles where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.igual('la revisión del empleado borrado queda sin nombre', (select (revisado_en is not null, revisado_por is null)::text from public.productos where id = '33333333-0000-0000-0000-000000000002'), '(t,t)');
rollback;
