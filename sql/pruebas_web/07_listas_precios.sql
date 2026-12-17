-- Prueba local de sql/listas_precios.sql (con sql/promociones.sql ya aplicado). Corre en una transacción que termina
-- en rollback: no deja nada. Cada caso avisa "ok ..." y cualquier resultado inesperado corta con "FALLA ...".
-- Datos: Tubo 1000 (costo 600, desde 10: 900, desde 20: 800), Codo 500 (costo 300), Pegante 9000 (costo 5000),
-- Cinta 3000 (costo 2900). Cliente A con la lista "Contratistas" (10 % y Codo a 380), cliente B sin lista.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.productos(id, nombre, codigo, unidad_medida, marca, precio_venta, precio_costo_base, stock_almacen) values
 ('a0000000-0000-0000-0000-000000000001','Tubo PVC','TUB-0001','1/2 Pulgada','Pavco',1000,600,500),
 ('a0000000-0000-0000-0000-000000000002','Codo PVC','COD-0002','1/2 Pulgada','Pavco',500,300,500),
 ('a0000000-0000-0000-0000-000000000003','Cinta','CIN-0003','18 Metro','3M',3000,2900,50),
 ('a0000000-0000-0000-0000-000000000004','Pegante PVC','PEG-0004','1/4 Galón','Pavco',9000,5000,50);
insert into public.precios_cantidad(producto_id, cantidad_minima, precio_unitario) values
 ('a0000000-0000-0000-0000-000000000001',10,900),('a0000000-0000-0000-0000-000000000001',20,800);
insert into public.clientes(id, nombre, es_cliente_generico) values
 ('c0000000-0000-0000-0000-00000000000a','Cliente A',false),('c0000000-0000-0000-0000-00000000000b','Cliente B',false),
 ('c0000000-0000-0000-0000-00000000000f','Cliente general prueba',true);

create temp table t(clave text primary key, valor uuid);
grant all on t to authenticated;
set local role authenticated;

-- Funciones de apoyo: precio que cobra la base para el cliente, y una venta que tiene que fallar
create function pg_temp.precio(c text, p text) returns numeric language sql as $$
  select coalesce((select precio from public.precio_especial(c::uuid, p::uuid)), (select precio_venta from public.productos where id = p::uuid)) $$;
create function pg_temp.igual(etiqueta text, a anyelement, b anyelement) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALLA %: % y se esperaba %', etiqueta, a, b; end if;
  raise notice 'ok %', etiqueta;
end $$;
create function pg_temp.falla(etiqueta text, sql text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FALLA %: no la rechazó', etiqueta;
exception when others then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok % (%)', etiqueta, sqlerrm;
end $$;

-- 1. Permisos: una vendedora no crea listas ni las asigna
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('vendedora no crea listas', $$select public.guardar_lista_precios(null,'x',10,true,null,'[]')$$);
select pg_temp.falla('vendedora no asigna listas', $$select public.asignar_lista_cliente('c0000000-0000-0000-0000-00000000000a', gen_random_uuid())$$);

-- 2. Validaciones al guardar
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('precio bajo el costo', $$select public.guardar_lista_precios(null,'x',null,true,null,'[{"producto_id":"a0000000-0000-0000-0000-000000000003","precio":2800}]')$$);
select pg_temp.falla('precio no más barato', $$select public.guardar_lista_precios(null,'x',null,true,null,'[{"producto_id":"a0000000-0000-0000-0000-000000000002","precio":500}]')$$);
select pg_temp.falla('porcentaje de más', $$select public.guardar_lista_precios(null,'x',60,true,null,'[]')$$);
select pg_temp.falla('lista vacía', $$select public.guardar_lista_precios(null,'x',null,true,null,'[]')$$);
insert into t values ('lista', public.guardar_lista_precios(null,'Contratistas',10,true,'Prueba',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000002","precio":380}]'));
select pg_temp.falla('cliente general sin lista', format($$select public.asignar_lista_cliente('c0000000-0000-0000-0000-00000000000f', %L)$$, (select valor from t where clave='lista')));
select public.asignar_lista_cliente('c0000000-0000-0000-0000-00000000000a', (select valor from t where clave='lista'));

-- 3. Precio de cada producto para cada cliente
select pg_temp.igual('A tubo con 10 %', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000001'), 900::numeric);
select pg_temp.igual('A codo con precio fijo', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000002'), 380::numeric);
select pg_temp.igual('A cinta: el 10 % queda bajo el costo, precio normal', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000003'), 3000::numeric);
select pg_temp.igual('B tubo sin lista', pg_temp.precio('c0000000-0000-0000-0000-00000000000b','a0000000-0000-0000-0000-000000000001'), 1000::numeric);

-- 4. Ventas del cliente A
insert into t values ('v1', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":2,"precio_unitario":900},{"producto_id":"a0000000-0000-0000-0000-000000000002","cantidad":1,"precio_unitario":380}]',
  '[{"metodo":"efectivo","monto":2200}]'));
select pg_temp.igual('venta con lista: total', (select total from public.ventas where id=(select valor from t where clave='v1')), 2200::numeric);
select pg_temp.igual('venta con lista: líneas marcadas', (select count(*) from public.venta_items where venta_id=(select valor from t where clave='v1') and lista_precio_id=(select valor from t where clave='lista') and not descuento_habilitado), 2::bigint);
select pg_temp.falla('lista sin descuento por línea', $$select public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":900,"descuento_habilitado":true,"descuento_porcentaje":5}]','[{"metodo":"efectivo","monto":900}]')$$);
select pg_temp.falla('lista sin descuento global', $$select public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":8100}]','[{"metodo":"efectivo","monto":7700}]',true,'porcentaje',5)$$);
select pg_temp.falla('lista sin total editado', $$select public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":8100}]','[{"metodo":"efectivo","monto":8000}]',true,'manual',0,false,null,null,8000)$$);
select pg_temp.falla('precio normal en pantalla se rechaza', $$select public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":1000}]','[{"metodo":"efectivo","monto":1000}]')$$);
insert into t values ('v2', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":20,"precio_unitario":800}]','[{"metodo":"efectivo","monto":16000}]'));
select pg_temp.igual('20 tubos: el precio por cantidad (800) gana a la lista', (select (precio_unitario, lista_precio_id is null, precio_cantidad_desde)::text from public.venta_items where venta_id=(select valor from t where clave='v2')), '(800.00,t,20)');
insert into t values ('v3', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":10,"precio_unitario":900}]','[{"metodo":"efectivo","monto":9000}]'));
select pg_temp.igual('10 tubos: el tramo de 900 no es más barato, sigue la lista', (select (precio_unitario, lista_precio_id is not null, precio_cantidad_desde is null)::text from public.venta_items where venta_id=(select valor from t where clave='v3')), '(900.00,t,t)');
insert into t values ('v4', public.registrar_venta_credito('c0000000-0000-0000-0000-00000000000a',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":8100}]'));
select pg_temp.igual('crédito con lista', (select (precio_unitario, lista_precio_id is not null)::text from public.venta_items where venta_id=(select valor from t where clave='v4')), '(8100.00,t)');
select public.cambiar_productos((select valor from t where clave='v1'), '[]'::jsonb,
  '[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":8100}]', 'prueba', 'efectivo') \g /dev/null
select pg_temp.igual('cambio de productos con la lista del cliente de la venta', (select (precio_unitario, lista_precio_id is not null)::text from public.venta_items where venta_id=(select valor from t where clave='v1') and producto_id='a0000000-0000-0000-0000-000000000004'), '(8100.00,t)');

-- 5. Con una promoción vigente: gana la más barata, nunca se suman
select public.guardar_promocion(null,'Navidad',20,now()-interval '1 hour',now()+interval '7 days',true,
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","precio":850},{"producto_id":"a0000000-0000-0000-0000-000000000002"}]') \g /dev/null
select pg_temp.igual('A tubo: la promoción (850) gana a la lista (900)', (select (tipo, precio)::text from (select e->>'tipo' tipo, (e->>'precio')::numeric precio from public.precios_especiales('c0000000-0000-0000-0000-00000000000a', array['a0000000-0000-0000-0000-000000000001'::uuid]) x(p, e)) y), '(promocion,850.00)');
select pg_temp.igual('A codo: la lista (380) gana a la promoción (400)', (select (tipo, precio)::text from (select e->>'tipo' tipo, (e->>'precio')::numeric precio from public.precios_especiales('c0000000-0000-0000-0000-00000000000a', array['a0000000-0000-0000-0000-000000000002'::uuid]) x(p, e)) y), '(lista,380.00)');
select pg_temp.igual('B codo: solo la promoción', pg_temp.precio('c0000000-0000-0000-0000-00000000000b','a0000000-0000-0000-0000-000000000002'), 400::numeric);
insert into t values ('v5', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":850},{"producto_id":"a0000000-0000-0000-0000-000000000002","cantidad":1,"precio_unitario":380}]',
  '[{"metodo":"efectivo","monto":1300}]'));
select pg_temp.igual('venta con promo y lista', (select string_agg((precio_unitario, promocion_id is not null, lista_precio_id is not null)::text, ' ' order by nombre_producto) from public.venta_items where venta_id=(select valor from t where clave='v5')), '(380.00,f,t) (850.00,t,f)');

-- 6. Si el costo sube por encima del precio de lista, se deja de aplicar (queda la promoción, o el precio normal)
reset role;
update public.productos set precio_costo_base = 330 where id = 'a0000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.igual('A codo con costo 330 (piso 393): la lista (380) ya no aplica, queda la promoción', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000002'), 400::numeric);
reset role;
update public.productos set precio_costo_base = 450 where id = 'a0000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.igual('A codo con costo 450: ni lista ni promoción, precio normal', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000002'), 500::numeric);

-- 7. Lista desactivada y lista eliminada (con el costo del codo de vuelta en 300)
reset role;
update public.productos set precio_costo_base = 300 where id = 'a0000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.igual('A codo con costo 300 otra vez: vuelve la lista', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000002'), 380::numeric);
select public.guardar_lista_precios((select valor from t where clave='lista'),'Contratistas',10,false,'Prueba',
  '[{"producto_id":"a0000000-0000-0000-0000-000000000002","precio":380}]') \g /dev/null
select pg_temp.igual('lista desactivada: pegante a precio normal', pg_temp.precio('c0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-000000000004'), 9000::numeric);
select pg_temp.igual('lista ya cobrada: se desactiva, no se borra', public.eliminar_lista_precios((select valor from t where clave='lista')), 'desactivada');
select pg_temp.igual('el cliente queda sin lista', (select count(*) from public.cliente_listas where cliente_id='c0000000-0000-0000-0000-00000000000a'), 0::bigint);

-- 8. La clave pública no ve ni usa nada de esto
reset role;
select pg_temp.igual('anon sin tablas', (select bool_or(has_table_privilege('anon', x, 'select')) from unnest(array['public.listas_precios','public.lista_precio_productos','public.cliente_listas']) x), false);
select pg_temp.igual('anon sin funciones', (select bool_or(has_function_privilege('anon', x, 'execute')) from unnest(array[
  'public.precio_lista(uuid, uuid)','public.precio_especial(uuid, uuid)','public.precios_especiales(uuid, uuid[])',
  'public.guardar_lista_precios(uuid, text, numeric, boolean, text, jsonb)','public.eliminar_lista_precios(uuid)',
  'public.asignar_lista_cliente(uuid, uuid)']) x), false);
rollback;
