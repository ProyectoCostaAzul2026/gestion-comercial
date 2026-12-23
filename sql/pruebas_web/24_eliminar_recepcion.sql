-- Prueba local de sql/eliminar_recepcion.sql. Termina en rollback: no deja nada.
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

insert into public.proveedores (id, nombre) values ('a0000000-0000-0000-0000-000000000001', 'Proveedor Prueba');
insert into public.facturas_proveedor (id, proveedor_id, numero_factura, fecha_emision, monto_total, monto_pagado, saldo_pendiente, estado) values
 ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'P-1', current_date, 100000, 0, 100000, 'pendiente'),
 ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'P-2', current_date, 100000, 50000, 50000, 'parcial'),
 ('f0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'P-3', current_date, 100000, 0, 100000, 'pendiente'),
 ('f0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'P-4', current_date, 100000, 0, 100000, 'pendiente');
-- 1: terminada; 2: incompleta con pagos; 3: incompleta sin pagos; 4: incompleta aprobada antes de guardar «antes»
insert into public.recepciones (id, factura_id, proveedor_id, numero_factura, fecha_factura, estado, nota_cierre, adjuntos, precios_aprobados_at) values
 ('d0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'P-1', current_date, 'reclamacion', 'Faltó uno', '[{"ruta":"d1/uno.pdf","nombre":"uno.pdf"}]', now()),
 ('d0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'P-2', current_date, 'abierta', null, '[{"ruta":"d2/uno.pdf","nombre":"uno.pdf"}]', null),
 ('d0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'P-3', current_date, 'abierta', null, '[{"ruta":"d3/uno.pdf","nombre":"uno.pdf"}]', null),
 ('d0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'P-4', current_date, 'abierta', null, '[]', now());
insert into public.recepcion_items (id, recepcion_id, producto_id, descripcion, referencia, cantidad_facturada, costo_unitario, cantidad_contada, cantidad_almacen, stock_ingresado, ingresado_bodega, ingresado_almacen, precio_aprobado, created_at) values
 ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 'Martillo', null, 5, 12000, 4, 1, 4, 3, 1, 25000, now()),
 ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000002', 'Martillo 20', null, 6, 15000, 6, 6, 6, 0, 6, null, now()),
 -- El martillo viene en dos renglones; el inactivo se activa al aprobar
 ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000001', 'Martillo', 'NUEVA', 4, 13000, 4, 1, 4, 3, 1, null, now()),
 ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000001', 'Martillo otra vez', 'NUEVA', 2, 14000, null, 0, 0, 0, 0, null, now() + interval '1 second'),
 ('e0000000-0000-0000-0000-000000000005', 'd0000000-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000005', 'Tornillo', null, 100, 60, 100, 100, 100, 0, 100, null, now()),
 ('e0000000-0000-0000-0000-000000000006', 'd0000000-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000006', 'Inactivo', null, 1, 50, null, 0, 0, 0, 0, null, now()),
 ('e0000000-0000-0000-0000-000000000007', 'd0000000-0000-0000-0000-000000000004', '33333333-0000-0000-0000-000000000007', 'Vieja', null, 1, 50, null, 0, 0, 0, 0, 100, now());
insert into public.producto_proveedores (producto_id, proveedor_id, precio_costo, referencia_proveedor, es_costo_base_manual) values
 ('33333333-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 12000, 'VIEJA', true);
insert into public.historial_precios (producto_id, campo, precio_anterior, precio_nuevo, origen) values
 ('33333333-0000-0000-0000-000000000007', 'precio_venta', 80, 100, 'recepcion');
update public.productos set stock_almacen = 30, stock_bodega = 500, margen_calculado = 33 where id = '33333333-0000-0000-0000-000000000005';
create temp table foto as select id, stock_bodega, stock_almacen, precio_venta, activo from public.productos;
grant select on foto to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('el empleado no borra', $$select public.eliminar_recepcion('d0000000-0000-0000-0000-000000000001')$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null

-- Terminada: solo se va la recepción
select pg_temp.igual('la terminada se borra sola', public.eliminar_recepcion('d0000000-0000-0000-0000-000000000001')->>'terminada', 'true');
reset role;
select pg_temp.igual('sin tocar productos', (select count(*) from public.productos p join foto f using (id) where (p.stock_bodega, p.stock_almacen, p.precio_venta, p.activo) is distinct from (f.stock_bodega, f.stock_almacen, f.precio_venta, f.activo)), 0::bigint);
select pg_temp.igual('ni movimientos', (select count(*) from public.movimientos_inventario where referencia_tipo = 'recepcion'), 0::bigint);
select pg_temp.igual('la factura queda, con sus adjuntos', (select estado || ' ' || (adjuntos->0->>'ruta') from public.facturas_proveedor where id = 'f0000000-0000-0000-0000-000000000001'), 'pendiente d1/uno.pdf');

-- Incompleta: aprobar cambia precio, costo y estado; borrar lo devuelve todo
set local role authenticated;
select pg_temp.igual('se aprueban los precios', public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000003',
  '[{"renglon_id":"e0000000-0000-0000-0000-000000000003","precio_venta":28000},{"renglon_id":"e0000000-0000-0000-0000-000000000004","precio_venta":28000},{"renglon_id":"e0000000-0000-0000-0000-000000000005","precio_venta":150},{"renglon_id":"e0000000-0000-0000-0000-000000000006","precio_venta":300}]'), 4);
select pg_temp.igual('y se vuelven a aprobar sin perder lo de antes', public.aprobar_precios_recepcion('d0000000-0000-0000-0000-000000000003',
  '[{"renglon_id":"e0000000-0000-0000-0000-000000000003","precio_venta":29000},{"renglon_id":"e0000000-0000-0000-0000-000000000004","precio_venta":29000},{"renglon_id":"e0000000-0000-0000-0000-000000000005","precio_venta":160},{"renglon_id":"e0000000-0000-0000-0000-000000000006","precio_venta":300}]'), 4);
reset role;
select pg_temp.igual('quedaron puestos', (select string_agg(precio_venta || ' ' || activo, ', ' order by id) from public.productos where id::text ~ '000[156]$'), '29000.00 true, 160.00 true, 300.00 true');
select pg_temp.igual('con el costo nuevo', (select precio_costo || ' ' || referencia_proveedor from public.producto_proveedores where producto_id = '33333333-0000-0000-0000-000000000001'), '14000.00 NUEVA');
-- Al tornillo le cambiaron el precio después de aprobar: ese se respeta
update public.productos set precio_venta = 170 where id = '33333333-0000-0000-0000-000000000005';
set local role authenticated;
select pg_temp.igual('borra la incompleta', public.eliminar_recepcion('d0000000-0000-0000-0000-000000000003'),
  '{"terminada":false,"unidades":104,"precios":2,"costos_quedan":0,"factura_borrada":true,"adjuntos":["d3/uno.pdf"]}'::jsonb);
reset role;
select pg_temp.igual('vuelven precio y estado, menos lo que cambió después', (select string_agg(p.precio_venta::numeric(12,0) || ' ' || p.activo, ', ' order by p.id) from public.productos p where id::text ~ '000[156]$'), '25000 true, 170 true, 100 false');
select pg_temp.igual('y el costo con su referencia', (select string_agg(producto_id::text || ' ' || precio_costo::int || ' ' || referencia_proveedor || ' ' || es_costo_base_manual, ', ') from public.producto_proveedores), '33333333-0000-0000-0000-000000000001 12000 VIEJA true');
select pg_temp.igual('el martillo sale de donde entró', (select (stock_bodega, stock_almacen, stock_actual)::text from public.productos where id = '33333333-0000-0000-0000-000000000001'), '(2,4,6)');
select pg_temp.igual('el tornillo, del almacén lo que hay y el resto de bodega', (select (stock_bodega, stock_almacen, stock_actual)::text from public.productos where id = '33333333-0000-0000-0000-000000000005'), '(430,0,430)');
select pg_temp.igual('quedan los movimientos', (select string_agg(cantidad || ':' || stock_anterior || '>' || stock_nuevo, ' ' order by cantidad) from public.movimientos_inventario where notas = 'Recepción incompleta borrada'), '4:10>6 100:530>430');

-- Si ya se vendió, no; y con pagos la factura se queda
set local role authenticated;
select pg_temp.falla('si ya se vendió, dice cuál', $$select public.eliminar_recepcion('d0000000-0000-0000-0000-000000000002')$$, 'Martillo una 20oz');
reset role;
update public.productos set stock_almacen = 6 where id = '33333333-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.igual('la factura con pagos se conserva', public.eliminar_recepcion('d0000000-0000-0000-0000-000000000002')->>'factura_borrada', 'false');
select pg_temp.falla('dos veces no', $$select public.eliminar_recepcion('d0000000-0000-0000-0000-000000000002')$$, 'ya no existe');
-- Aprobada antes de esta migración: el precio sale del historial y avisa que el costo queda
select pg_temp.igual('la vieja', public.eliminar_recepcion('d0000000-0000-0000-0000-000000000004') - 'adjuntos',
  '{"terminada":false,"unidades":0,"precios":1,"costos_quedan":1,"factura_borrada":true}'::jsonb);
reset role;
select pg_temp.igual('vuelve al precio del historial', (select precio_venta::int from public.productos where id = '33333333-0000-0000-0000-000000000007'), 80);
select pg_temp.igual('facturas que quedan', (select string_agg(numero_factura || ' ' || jsonb_array_length(adjuntos), ', ' order by numero_factura) from public.facturas_proveedor), 'P-1 1, P-2 1');
rollback;
