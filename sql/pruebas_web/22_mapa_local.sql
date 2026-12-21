-- Prueba local de sql/mapa_local.sql. Termina en rollback: no deja nada.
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

-- Mapa de prueba (lo arma la base, como el sembrado real)
insert into public.mapa_plantas (id, nombre, nivel, ancho_m, fondo_m, altura_m) values ('P1', 'Piso 1', 0, 10.5, 12, 3), ('P2', 'Piso 2', 1, 10.5, 12, 2.6);
insert into public.mapa_estructura (planta_id, tipo, nombre, x, y, ancho, fondo, alto, destino_planta_id) values
  ('P1', 'muro', 'Fachada', 0, 0, 10.5, 0.15, 3, null), ('P1', 'escalera', 'Escalera a la bodega', 9, 8, 1, 3, 3, 'P2');
insert into public.ubicaciones (id, codigo, nombre, tipo, area, planta_id, padre_id, x, y, ancho, fondo, alto, z) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ALM-A', 'Almacén pasillo A', 'zona', 'almacen', 'P1', null, 0, 2, 3, 6, 0, 0),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'ALM-A-E01', 'Estante 1', 'estante', 'almacen', 'P1', 'aaaaaaaa-0000-0000-0000-000000000001', 0.1, 2, 2, 0.5, 2.2, 0),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'ALM-A-E01-N2', 'Nivel 2', 'nivel', 'almacen', 'P1', 'aaaaaaaa-0000-0000-0000-000000000002', null, null, null, null, 0.4, 0.5),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'B2', 'Bodega piso 2', 'zona', 'bodega', 'P2', null, 0, 0, 10.5, 12, 0, 0),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'B2-R01', 'Rack 1', 'rack', 'bodega', 'P2', 'aaaaaaaa-0000-0000-0000-000000000004', 1, 1, 2, 0.6, 2, 0),
  ('aaaaaaaa-0000-0000-0000-000000000006', 'B2-R02', 'Rack 2', 'rack', 'bodega', 'P2', 'aaaaaaaa-0000-0000-0000-000000000004', 4, 1, 2, 0.6, 2, 0);
update public.ubicaciones set activo = false where codigo = 'B2-R02';
select pg_temp.falla('código en minúscula', $$insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id) values ('alm-x', 'X', 'zona', 'almacen', 'P1')$$, 'check');
select pg_temp.falla('tipo raro', $$insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id) values ('ALM-X', 'X', 'bolsa', 'almacen', 'P1')$$, 'check');
select pg_temp.igual('la ruta se lee de la zona al nivel', public.ruta_ubicacion('aaaaaaaa-0000-0000-0000-000000000003'), 'Almacén pasillo A › Estante 1 › Nivel 2');

-- 1. El empleado ve el mapa y asigna; no cambia el mapa ni escribe directo las asignaciones
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado ve las ubicaciones', (select count(*) from public.ubicaciones), 6::bigint);
select pg_temp.igual('y la estructura', (select count(*) from public.mapa_estructura), 2::bigint);
select pg_temp.falla('el empleado no crea ubicaciones', $$insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id) values ('ALM-Z', 'Z', 'zona', 'almacen', 'P1')$$, 'row-level security');
update public.ubicaciones set nombre = 'Otro nombre' where codigo = 'ALM-A';
select pg_temp.igual('el empleado no renombra (no ve cambios)', (select nombre from public.ubicaciones where codigo = 'ALM-A'), 'Almacén pasillo A');
select pg_temp.falla('el empleado no escribe directo las asignaciones', $$insert into public.producto_ubicaciones (producto_id, ubicacion_id) values ('33333333-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003')$$, 'permission denied');
select pg_temp.falla('ni vacía el mapa', $$truncate public.ubicaciones cascade$$, 'permission denied');
select pg_temp.igual('asigna almacén y bodega', public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000001', array['aaaaaaaa-0000-0000-0000-000000000005','aaaaaaaa-0000-0000-0000-000000000003']::uuid[]), 2);
select pg_temp.igual('quedan confirmadas a su nombre', (select string_agg(estado || '/' || origen || '/' || (asignado_por = '33333333-3333-3333-3333-333333333333'), ',') from public.producto_ubicaciones where producto_id = '33333333-0000-0000-0000-000000000001'), 'confirmada/manual/true,confirmada/manual/true');
select pg_temp.igual('el texto del producto lleva primero el almacén', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000001'), 'Almacén pasillo A › Estante 1 › Nivel 2 / Bodega piso 2 › Rack 1');
select pg_temp.falla('una ubicación desactivada no se asigna', $$select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000002', array['aaaaaaaa-0000-0000-0000-000000000006']::uuid[])$$, 'desactivada');
select pg_temp.falla('una que no existe tampoco', $$select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000002', array['99999999-0000-0000-0000-000000000006']::uuid[])$$, 'no existe');
select pg_temp.falla('máximo 10', $$select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000002', array(select 'aaaaaaaa-0000-0000-0000-000000000003'::uuid from generate_series(1, 11)))$$, 'Máximo 10');
select pg_temp.falla('producto que no existe', $$select public.asignar_ubicaciones_producto('99999999-0000-0000-0000-000000000002', array[]::uuid[])$$, 'Producto no encontrado');
select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000001', array['aaaaaaaa-0000-0000-0000-000000000005']::uuid[]);
select pg_temp.igual('al quitar una, el texto se actualiza', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000001'), 'Bodega piso 2 › Rack 1');
select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000001', array[]::uuid[]);
select pg_temp.igual('sin ubicaciones el texto queda vacío', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000001'), null::text);
reset role;

-- 2. Lo inferido queda por confirmar hasta que alguien termina la revisión
insert into public.producto_ubicaciones (producto_id, ubicacion_id, estado, origen) values ('33333333-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000003', 'por_confirmar', 'inferida');
select pg_temp.igual('el sembrado también escribe el texto', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000002'), 'Almacén pasillo A › Estante 1 › Nivel 2');
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000002', array['aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000005']::uuid[]);
select pg_temp.igual('editar sin revisar no confirma lo inferido, lo nuevo sí', (select string_agg(estado || '/' || origen, ',' order by ubicacion_id) from public.producto_ubicaciones where producto_id = '33333333-0000-0000-0000-000000000002'), 'por_confirmar/inferida,confirmada/manual');
select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000002', array['aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000005']::uuid[], true);
select pg_temp.igual('al terminar la revisión todo queda confirmado a su nombre', (select string_agg(estado || '/' || (asignado_por = '33333333-3333-3333-3333-333333333333'), ',') from public.producto_ubicaciones where producto_id = '33333333-0000-0000-0000-000000000002'), 'confirmada/true,confirmada/true');

-- 3. Quien no puede
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.falla('un perfil inactivo no asigna', $$select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000003', array[]::uuid[])$$, 'personal activo');
reset role;
set local role anon;
select pg_temp.falla('sin sesión no se ve el mapa', $$select * from public.ubicaciones$$, 'permission denied');
select pg_temp.falla('sin sesión no se ven las asignaciones', $$select * from public.producto_ubicaciones$$, 'permission denied');
select pg_temp.falla('sin sesión no se asigna', $$select public.asignar_ubicaciones_producto('33333333-0000-0000-0000-000000000003', array[]::uuid[])$$, 'permission denied');
reset role;

-- 4. El administrador renombra y borra: los textos de los productos se rehacen
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
update public.ubicaciones set nombre = 'Almacén pared izquierda' where codigo = 'ALM-A';
select pg_temp.igual('renombrar la zona cambia el texto de sus productos', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000002'), 'Almacén pared izquierda › Estante 1 › Nivel 2 / Bodega piso 2 › Rack 1');
delete from public.ubicaciones where codigo = 'B2-R01';
select pg_temp.igual('borrar un mueble quita sus asignaciones y el texto', (select ubicacion from public.productos where id = '33333333-0000-0000-0000-000000000002'), 'Almacén pared izquierda › Estante 1 › Nivel 2');
reset role;
rollback;
