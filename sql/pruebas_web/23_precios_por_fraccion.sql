-- Prueba local de sql/precios_por_fraccion.sql. Termina en rollback: no deja nada.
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


create function pg_temp.pago(m numeric) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('metodo','efectivo','monto',m)) $$;
create temp table t(k text primary key, v uuid);
grant all on t to authenticated;
insert into public.clientes (id, nombre) values ('c0000000-0000-0000-0000-00000000000a', 'Cliente Fracción');
-- El rollo del ejemplo: 100 metros, $100.000 completo, $1.400 el metro, se vende de a medio metro
insert into public.productos (id, nombre, codigo, categoria_id, familia_id, caracteristica, marca, unidad_medida, precio_venta, precio_costo_base,
  stock_almacen, stock_bodega, vender_por_fraccion, medida_venta, cantidad_total_unidad, cantidad_minima_venta, precio_por_unidad_medida, tiene_iva, porcentaje_iva, web_publicar) values
 ('b0000000-0000-0000-0000-0000000000f1', 'Alambre - Dulce', 'ALA-9001', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000002', 'Dulce', 'Generica', '18 Calibre',
  100000, 60000, 20, 0, true, 'metro', 100, 0.5, 1400, true, 19, true),
 ('b0000000-0000-0000-0000-0000000000f2', 'Tuerca - Prueba', 'TUE-9001', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000003', 'Prueba', 'Generica', '1 Unidad',
  1000, 400, 20, 0, false, null, null, null, null, false, 0, true);
\set al '"b0000000-0000-0000-0000-0000000000f1"'

-- 1. Quién los pone y con qué reglas
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('el empleado no los cambia', $$select public.guardar_precios_cantidad('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","tramos":[]}]')$$, 'Solo un administrador');
select pg_temp.falla('ni escribe directo', $$insert into public.precios_fraccion (producto_id, cantidad_minima, precio_unitario) values ('b0000000-0000-0000-0000-0000000000f1', 50, 1200)$$, 'permission denied');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
create function pg_temp.guardar(prod text, u jsonb, f jsonb) returns integer language sql as $$
  select public.guardar_precios_cantidad(jsonb_build_array(jsonb_build_object('producto_id', prod, 'tramos', u) || case when f is null then '{}'::jsonb else jsonb_build_object('tramos_fraccion', f) end)) $$;
select pg_temp.falla('más caro que el metro normal', $$select pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[]', '[{"cantidad_minima":50,"precio_unitario":1400}]')$$, 'debe ser menor que el precio normal');
select pg_temp.falla('bajo el costo del metro (60.000 / 100 + IVA = 714)', $$select pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[]', '[{"cantidad_minima":50,"precio_unitario":713}]')$$, 'bajo el costo');
select pg_temp.falla('cantidad con decimales', $$select pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[]', '[{"cantidad_minima":50.5,"precio_unitario":1200}]')$$, 'número entero');
select pg_temp.falla('el segundo no puede ser más caro', $$select pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[]', '[{"cantidad_minima":20,"precio_unitario":1200},{"cantidad_minima":50,"precio_unitario":1250}]')$$, 'menor que el de 20');
select pg_temp.falla('en un producto que no se vende por fracción', $$select pg_temp.guardar('b0000000-0000-0000-0000-0000000000f2', '[]', '[{"cantidad_minima":50,"precio_unitario":500}]')$$, 'no se vende por fracción');
select pg_temp.igual('rollos y metros juntos', pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[{"cantidad_minima":3,"precio_unitario":95000}]', '[{"cantidad_minima":20,"precio_unitario":1300},{"cantidad_minima":50,"precio_unitario":1200}]'), 1);
select pg_temp.igual('quedan en el historial', (select string_agg(campo || cantidad_minima, ',' order by campo, cantidad_minima) from public.historial_precios where producto_id = 'b0000000-0000-0000-0000-0000000000f1'), 'precio_cantidad3,precio_fraccion20,precio_fraccion50');
select pg_temp.igual('sin la clave, los de fracción no se tocan', pg_temp.guardar('b0000000-0000-0000-0000-0000000000f1', '[{"cantidad_minima":3,"precio_unitario":95000}]', null), 1);
select pg_temp.igual('siguen los dos', (select count(*) from public.precios_fraccion where producto_id = 'b0000000-0000-0000-0000-0000000000f1'), 2::bigint);
select pg_temp.igual('el buscador los trae', (select precios_fraccion->1->>'precio_unitario' from public.buscar_productos('Alambre')), '1200.00');

-- 2. Venta: el ejemplo de Luis
create function pg_temp.vender(items jsonb, total numeric, manual numeric default null) returns uuid language sql as $$
  select public.registrar_venta('c0000000-0000-0000-0000-00000000000a', 'contado', items, pg_temp.pago(total), p_total_manual => manual) $$;
select pg_temp.falla('50 metros no se cobran a 70.000', $$select pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":50}]', 70000)$$);
insert into t values ('v50', pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":50,"precio_unitario":1200}]', 60000));
select pg_temp.igual('50 metros valen 60.000', (select total from public.ventas where id = (select v from t where k = 'v50')), 60000::numeric);
select pg_temp.igual('la línea dice desde cuántos', (select (precio_unitario::float8, precio_cantidad_desde, subtotal_linea::float8, round(iva_unitario, 2)::float8)::text from public.venta_items where venta_id = (select v from t where k = 'v50')), '(1200,50,60000,191.6)');
select pg_temp.igual('se abrió un rollo y sobran 50', (select (stock_actual, remanente_fraccion::float8)::text from public.productos where id = 'b0000000-0000-0000-0000-0000000000f1'), '(19,50)');
insert into t values ('v05', pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":0.5}]', 700));
select pg_temp.igual('medio metro vale 700', (select (precio_cantidad_desde, total::float8)::text from public.venta_items join public.ventas v on v.id = venta_id where venta_id = (select v from t where k = 'v05')), '(,700)');
insert into t values ('v2l', pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":12},{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":8.5}]', 26700));
select pg_temp.igual('dos cortes suman para el precio (20,5 m a 1.300, redondeado a 100)', (select total from public.ventas where id = (select v from t where k = 'v2l')), 26700::numeric);
insert into t values ('vr', pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","cantidad":3,"precio_unitario":95000},{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":10,"precio_unitario":1400}]', 299000));
select pg_temp.igual('3 rollos a 95.000 más 10 metros a precio normal', (select total from public.ventas where id = (select v from t where k = 'vr')), 299000::numeric);
select pg_temp.falla('precio viejo en pantalla', $$select pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":50,"precio_unitario":1400}]', 70000)$$, 'cambió');
select public.devolver_productos((select v from t where k = 'v50'), jsonb_build_array(jsonb_build_object('venta_item_id', (select id from public.venta_items where venta_id = (select v from t where k = 'v50')), 'cantidad_fraccion', 10)), 'sobró', 'efectivo');
select pg_temp.igual('devolver 10 de esos 50 metros devuelve 12.000', (select monto_devolucion from public.ventas where id = (select v from t where k = 'v50')), 12000::numeric);
select pg_temp.falla('sin total editado', $$select pg_temp.vender('[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":50,"precio_unitario":1200}]', 55000, 55000)$$);
insert into t values ('vc', public.registrar_venta_credito('c0000000-0000-0000-0000-00000000000a', '[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","es_fraccionado":true,"cantidad":1,"cantidad_fraccion":60,"precio_unitario":1200}]'));
select pg_temp.igual('a crédito también', (select total from public.ventas where id = (select v from t where k = 'vc')), 72000::numeric);
reset role;

-- 3. Tienda
select pg_temp.igual('el catálogo web los trae', (select precios_fraccion from web.catalogo where producto_id = 'b0000000-0000-0000-0000-0000000000f1'), '[{"desde": 20, "precio": 1300.00}, {"desde": 50, "precio": 1200.00}]'::jsonb);
set local role anon;
insert into web.pedidos(codigo, tipo, nombre, telefono, items, autoriza_datos, texto_autorizacion) values ('W-FRAC2', 'pedido', 'Cliente', '3001234567', '[{"producto_id":"b0000000-0000-0000-0000-0000000000f1","modo":"f","cantidad":50}]', true, 'x');
select pg_temp.falla('la clave pública no lee la tabla', $$select * from public.precios_fraccion$$, 'permission denied');
reset role;
select pg_temp.igual('el pedido web cobra 60.000', (select (items->0->>'precio')::numeric || '/' || total from public.pedidos_web where codigo = 'W-FRAC2'), '1200.00/60000');
update public.precios_fraccion set precio_unitario = 1250 where cantidad_minima = 50;
select pg_temp.igual('un cambio llega a la web', (select precios_fraccion->1->>'precio' from web.catalogo where producto_id = 'b0000000-0000-0000-0000-0000000000f1'), '1250.00');
delete from public.precios_fraccion;
select pg_temp.igual('y al quitarlos también', (select precios_fraccion from web.catalogo where producto_id = 'b0000000-0000-0000-0000-0000000000f1'), '[]'::jsonb);
rollback;
