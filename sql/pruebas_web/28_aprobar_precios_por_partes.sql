-- Prueba local de sql/aprobar_precios_por_partes.sql. Termina en rollback: no deja nada.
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

insert into public.proveedores (id, nombre) values ('a0000000-0000-0000-0000-000000000001', 'Proveedor Prueba');
insert into public.facturas_proveedor (id, proveedor_id, numero_factura, fecha_emision, monto_total, monto_pagado, saldo_pendiente, estado) values
 ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'P-1', current_date, 100000, 0, 100000, 'pendiente'),
 ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'P-2', current_date, 100000, 0, 100000, 'pendiente');
insert into public.recepciones (id, factura_id, proveedor_id, numero_factura, fecha_factura, estado) values
 ('d0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'P-1', current_date, 'abierta'),
 ('d0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'P-2', current_date, 'abierta');
insert into public.recepcion_items (id, recepcion_id, producto_id, descripcion, cantidad_facturada, costo_unitario, created_at) values
 ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 'Martillo', 4, 13000, now()),
 ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000005', 'Tornillo', 100, 60, now()),
 ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000006', 'Inactivo', 1, 50, now()),
 ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000002', 'De otra', 1, 50, now());
create temp table foto as select id, precio_venta, activo from public.productos;
grant select on foto to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('el empleado no aprueba', $$select public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000001","precio_venta":28000}]')$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('se guarda uno solo', public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000001","precio_venta":28000}]'), 1);
reset role;
select pg_temp.igual('los demás renglones siguen sin precio', (select string_agg(coalesce(precio_aprobado::int::text, '-'), ' ' order by id) from public.recepcion_items), '28000 - - -');
select pg_temp.igual('y los demás productos no cambian', (select count(*) from public.productos p join foto f using (id) where (p.precio_venta, p.activo) is distinct from (f.precio_venta, f.activo)), 1::bigint);
select pg_temp.igual('con su costo', (select string_agg(precio_costo::int::text, ' ') from public.producto_proveedores where proveedor_id = 'a0000000-0000-0000-0000-000000000001'), '13000');

set local role authenticated;
select pg_temp.falla('lista vacía', $$select public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[]')$$, 'No hay precios');
select pg_temp.falla('un renglón de otra recepción', $$select public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000004","precio_venta":100}]')$$, 'cambiaron');
select pg_temp.falla('precio en cero', $$select public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000002","precio_venta":0}]')$$, 'mayor que cero');
select pg_temp.falla('sin precio', $$select public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000002"}]')$$, 'Falta el precio');
select pg_temp.igual('la tanda que falta', public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000001', '[{"renglon_id":"e0000000-0000-0000-0000-000000000002","precio_venta":150},{"renglon_id":"e0000000-0000-0000-0000-000000000003","precio_venta":300}]'), 2);
reset role;
select pg_temp.igual('quedan todos', (select string_agg(coalesce(precio_aprobado::int::text, '-'), ' ' order by id) from public.recepcion_items), '28000 150 300 -');
select pg_temp.igual('y el inactivo se activa', (select activo from public.productos where id = '33333333-0000-0000-0000-000000000006'), true);
select pg_temp.igual('la función conserva su límite de tiempo', (select 'statement_timeout=60s' = any(proconfig) from pg_proc where proname = 'aprobar_precios_recepcion'), true);
select pg_temp.igual('y nadie la ejecuta sin sesión', has_function_privilege('anon', 'public.aprobar_precios_recepcion(uuid, jsonb)', 'execute'), false);
rollback;
