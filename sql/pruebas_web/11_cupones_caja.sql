-- Prueba local de sql/cupones_caja_y_devoluciones.sql (con sql/cupones.sql, sql/cupones_arreglos.sql y lo anterior ya
-- aplicados). Corre en una transacción que termina en rollback: no deja nada. Cada caso avisa "ok ..." y cualquier
-- resultado inesperado corta con "FALLA ...". Mismos datos que 10_cupones.sql.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Eléctricos'),('e0000000-0000-0000-0000-000000000002','Pinturas');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Lámpara'),('f0000000-0000-0000-0000-000000000002','Cable'),('f0000000-0000-0000-0000-000000000003','Caja'),('f0000000-0000-0000-0000-000000000004','Pegante');
insert into public.productos(id, nombre, codigo, unidad_medida, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('b0000000-0000-0000-0000-000000000001','Lámpara LED','LAM-0001','Unidad',25000,15000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001'),
 ('b0000000-0000-0000-0000-000000000002','Cable 12','CAB-0002','Metro',2000,1200,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002'),
 ('b0000000-0000-0000-0000-000000000003','Caja octogonal','CAJ-0003','Unidad',1500,1150,100,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000003'),
 ('b0000000-0000-0000-0000-000000000004','Pegante','PEG-0004','Unidad',9000,5000,50,'e0000000-0000-0000-0000-000000000002','f0000000-0000-0000-0000-000000000004');
insert into public.precios_cantidad(producto_id, cantidad_minima, precio_unitario) values ('b0000000-0000-0000-0000-000000000002',10,1700);
insert into public.clientes(id, nombre, telefono, es_cliente_generico) values
 ('c0000000-0000-0000-0000-00000000000a','Cliente A','300 999 8888',false),
 ('c0000000-0000-0000-0000-00000000000b','Cliente B','+57 310 111 2222',false),
 ('c0000000-0000-0000-0000-00000000000c','Cliente sin celular',null,false);

create temp table t(clave text primary key, valor uuid);
grant all on t to authenticated;
create temp table r(clave text primary key, valor jsonb);
grant all on r to authenticated;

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
-- Pedido web: lista de [producto, cantidad]
create function pg_temp.pedido(codigo text, tel text, cupon text, items jsonb, tipo text default 'pedido') returns void language sql as $$
  insert into web.pedidos(codigo, tipo, nombre, telefono, items, autoriza_datos, texto_autorizacion, cupon)
  select codigo, tipo, 'Cliente', tel, jsonb_agg(jsonb_build_object('producto_id', e ->> 0, 'modo', 'u', 'cantidad', (e ->> 1)::numeric)), true, 'x', cupon
    from jsonb_array_elements(items) e $$;
\set lam '"b0000000-0000-0000-0000-000000000001"'
\set cab '"b0000000-0000-0000-0000-000000000002"'
\set caj '"b0000000-0000-0000-0000-000000000003"'
\set peg '"b0000000-0000-0000-0000-000000000004"'
create function pg_temp.ventas() returns bigint language sql security definer as $$ select count(*) from public.ventas $$;
-- Usos y cupones entregados de una venta, leídos como dueño de la base (los empleados no ven esas tablas)
create function pg_temp.usos(v uuid) returns text language sql security definer as $$
  select (count(*), max(descuento))::text from public.cupones_usos where venta_id = v and not anulado $$;
create function pg_temp.anulado(v uuid) returns boolean language sql security definer as $$
  select bool_and(anulado) from public.cupones_emitidos where venta_origen_id = v $$;
\set lineas_pegante '[{"producto_id":"b0000000-0000-0000-0000-000000000004","cantidad":2,"precio_unitario":9000,"descuento_habilitado":true,"descuento_porcentaje":5}]'
\set tres_lamparas '[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":3,"precio_unitario":25000}]'

-- 1. Cupones de prueba
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
insert into t values ('caja5', public.guardar_cupon(null,'Caja cinco','codigo',null,'CAJA5',5,0,null,null,null,null,null,null,null,true));
insert into t values ('mayor', public.guardar_cupon(null,'Compra grande','automatico','compra_mayor',null,5,30000,50000,30,null,null,null,null,null,true));

-- 2. Venta de contado con cupón: la venta y el uso quedan juntos
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into r values ('n0', to_jsonb(pg_temp.ventas()));
insert into t values ('v1', public.registrar_venta_con_cupon('caja 5', 'c0000000-0000-0000-0000-00000000000a', 'contado', :'lineas_pegante', pg_temp.pago(17100)));
select pg_temp.igual('la venta queda registrada', pg_temp.ventas(), (select valor::text::bigint + 1 from r where clave='n0'));
select pg_temp.igual('y el uso del cupón con ella: $900', pg_temp.usos((select valor from t where clave='v1')), '(1,900)');

-- 3. Si el cupón no sirve, la venta no se registra
insert into r values ('n1', to_jsonb(pg_temp.ventas()));
select pg_temp.falla('el mismo cliente otra vez', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L)', 'CAJA5', 'c0000000-0000-0000-0000-00000000000a', 'contado', :'lineas_pegante', pg_temp.pago(17100)), 'ya se usó con este número');
select pg_temp.falla('código que no existe', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L)', 'NOEXISTE1', 'c0000000-0000-0000-0000-00000000000b', 'contado', :'lineas_pegante', pg_temp.pago(17100)), 'no existe');
select pg_temp.falla('sin líneas con el descuento del cupón', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L)', 'CAJA5', 'c0000000-0000-0000-0000-00000000000b', 'contado', :'tres_lamparas', pg_temp.pago(75000)), 'no tiene productos con el descuento');
select pg_temp.falla('con descuento global', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L,true,%L,5)', 'CAJA5', 'c0000000-0000-0000-0000-00000000000b', 'contado', :'lineas_pegante', pg_temp.pago(16300), 'total'), 'no admite descuento global');
select pg_temp.falla('con total editado', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L,true,%L,0,false,null,null,17000)', 'CAJA5', 'c0000000-0000-0000-0000-00000000000b', 'contado', :'lineas_pegante', pg_temp.pago(17000), 'manual'), 'no admite descuento global');
select pg_temp.falla('sin código', format('select public.registrar_venta_con_cupon(%L,%L,%L,%L,%L)', ' ', 'c0000000-0000-0000-0000-00000000000b', 'contado', :'lineas_pegante', pg_temp.pago(17100)), 'Escribe el código');
select pg_temp.igual('ninguna de esas ventas quedó', pg_temp.ventas(), (select valor::text::bigint from r where clave='n1'));

-- 4. Venta a crédito con cupón
insert into t values ('v2', public.registrar_venta_credito_con_cupon('CAJA5', 'c0000000-0000-0000-0000-00000000000b', :'lineas_pegante'));
select pg_temp.igual('crédito registrado con su deuda', (select count(*) from public.ventas_credito where venta_id=(select valor from t where clave='v2')), 1::bigint);
select pg_temp.igual('y el uso del cupón con él', pg_temp.usos((select valor from t where clave='v2')), '(1,900)');
select pg_temp.falla('crédito con el cupón ya usado', format('select public.registrar_venta_credito_con_cupon(%L,%L,%L)', 'CAJA5', 'c0000000-0000-0000-0000-00000000000b', :'lineas_pegante'), 'ya se usó con este número');

-- 5. El cupón de compra grande se entrega según lo que de verdad se vendió
insert into t values ('v3', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'tres_lamparas', pg_temp.pago(75000)));
reset role;
update public.ventas set estado = 'modificada', monto_devolucion = 30000 where id = (select valor from t where clave='v3');
set local role authenticated;
select pg_temp.igual('$75.000 con $30.000 devueltos ($45.000): no gana el de $50.000', (public.emitir_cupones_venta((select valor from t where clave='v3')) -> 'cupones'), '[]'::jsonb);

-- 6. Una devolución que deja la venta bajo el valor anula el cupón que no se ha usado
insert into t values ('v4', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'tres_lamparas', pg_temp.pago(75000)));
select pg_temp.igual('compra de $75.000: recibe el cupón', jsonb_array_length(public.emitir_cupones_venta((select valor from t where clave='v4')) -> 'cupones'), 1);
reset role;
update public.ventas set estado = 'modificada', monto_devolucion = 25000 where id = (select valor from t where clave='v4');
select pg_temp.igual('devuelve $25.000 y quedan $50.000: el cupón sigue', pg_temp.anulado((select valor from t where clave='v4')), false);
update public.ventas set monto_devolucion = 25100 where id = (select valor from t where clave='v4');
select pg_temp.igual('quedan $49.900: el cupón se anula', pg_temp.anulado((select valor from t where clave='v4')), true);

-- 7. Un cambio que baja el total también lo anula
set local role authenticated;
insert into t values ('v5', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'tres_lamparas', pg_temp.pago(75000)));
select pg_temp.igual('otra compra de $75.000: recibe otro cupón', jsonb_array_length(public.emitir_cupones_venta((select valor from t where clave='v5')) -> 'cupones'), 1);
reset role;
update public.ventas set estado = 'modificada', total = 40000 where id = (select valor from t where clave='v5');
select pg_temp.igual('el total baja a $40.000: el cupón se anula', pg_temp.anulado((select valor from t where clave='v5')), true);

-- 8. Un cupón ya usado no se anula por una devolución
set local role authenticated;
insert into t values ('v6', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', :'tres_lamparas', pg_temp.pago(75000)));
insert into r values ('cod', public.emitir_cupones_venta((select valor from t where clave='v6')) -> 'cupones' -> 0 -> 'codigo');
reset role;
select pg_temp.pedido('W-CJA22','3101112222', (select valor #>> '{}' from r where clave='cod'), format('[[%s,2]]', :'lam')::jsonb);
select pg_temp.igual('el cliente lo usa en un pedido de la tienda', (select descuento_cupon from public.pedidos_web where codigo='W-CJA22'), 2500::numeric);
update public.ventas set estado = 'modificada', monto_devolucion = 40000 where id = (select valor from t where clave='v6');
select pg_temp.igual('devolución después: el cupón usado se queda como está', pg_temp.anulado((select valor from t where clave='v6')), false);

-- 9. Permisos y errores
select pg_temp.igual('la clave pública no las ejecuta', (select bool_or(has_function_privilege('anon', x, 'execute')) from unnest(array[
  'public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric)',
  'public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric)']) x), false);
select pg_temp.igual('quien tiene sesión sí', (select bool_and(has_function_privilege('authenticated', x, 'execute')) from unnest(array[
  'public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric)',
  'public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric)']) x), true);
select pg_temp.igual('sin errores de copia', (select count(*) from web_copia.errores where origen like 'cupones%'), 0::bigint);
rollback;
