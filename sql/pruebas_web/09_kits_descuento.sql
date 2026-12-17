-- Prueba local de sql/kits_descuento.sql (con sql/kits.sql, sql/promociones.sql y sql/listas_precios.sql ya
-- aplicados). Corre en una transacción que termina en rollback: no deja nada. Cada caso avisa "ok ..." y cualquier
-- resultado inesperado corta con "FALLA ...".
-- Datos (IVA 19 % sobre el costo): Lámpara 25.000 (costo 15.000, piso 17.850), Cable 2.000 (costo 1.200, piso 1.428,
-- desde 10: 1.700), Caja 1.500 (costo 1.150, piso 1.368,50: con 10 % quedaría en 1.350, bajo el costo), Pegante 9.000.
-- Kit "Instalación de lámpara": 1 lámpara, 5 de cable, 1 caja, con 8 %: 23.000 + 5 × 1.850 + 1.400 = 33.650.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Eléctricos');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Lámpara'),('f0000000-0000-0000-0000-000000000002','Cable'),('f0000000-0000-0000-0000-000000000003','Caja'),('f0000000-0000-0000-0000-000000000004','Pegante');
insert into public.productos(id, nombre, codigo, unidad_medida, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('b0000000-0000-0000-0000-000000000001','Lámpara LED','LAM-0001','Unidad',25000,15000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001'),
 ('b0000000-0000-0000-0000-000000000002','Cable 12','CAB-0002','Metro',2000,1200,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002'),
 ('b0000000-0000-0000-0000-000000000003','Caja octogonal','CAJ-0003','Unidad',1500,1150,100,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000003'),
 ('b0000000-0000-0000-0000-000000000004','Pegante','PEG-0004','Unidad',9000,5000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000004');
insert into public.precios_cantidad(producto_id, cantidad_minima, precio_unitario) values ('b0000000-0000-0000-0000-000000000002',10,1700);
insert into public.clientes(id, nombre, es_cliente_generico) values
 ('c0000000-0000-0000-0000-00000000000a','Cliente A',false),('c0000000-0000-0000-0000-00000000000b','Cliente B',false);

create temp table t(clave text primary key, valor uuid);
grant all on t to authenticated;
set local role authenticated;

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
-- Líneas del kit para n kits, con el precio que muestra la pantalla
create function pg_temp.lineas(n int, kit uuid, p1 numeric, p2 numeric, p3 numeric) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('producto_id','b0000000-0000-0000-0000-000000000001','cantidad',n,'precio_unitario',p1,'kit_id',kit),
    jsonb_build_object('producto_id','b0000000-0000-0000-0000-000000000002','cantidad',5*n,'precio_unitario',p2,'kit_id',kit),
    jsonb_build_object('producto_id','b0000000-0000-0000-0000-000000000003','cantidad',n,'precio_unitario',p3,'kit_id',kit)) $$;
create function pg_temp.pago(m numeric) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('metodo','efectivo','monto',m)) $$;

\set productos '''[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1},{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":5},{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":1}]'''

-- 1. Quién y cuánto
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('vendedora no pone descuento', format('select public.guardar_kit(null,%L,null,null,true,true,1,%L,5,true)', 'x', :productos), 'administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('más de 10 %', format('select public.guardar_kit(null,%L,null,null,true,true,1,%L,10.5,false)', 'x', :productos), 'entre 0 y 10');
select pg_temp.falla('dos decimales', format('select public.guardar_kit(null,%L,null,null,true,true,1,%L,5.25,false)', 'x', :productos), 'entre 0 y 10');
select pg_temp.falla('negativo', format('select public.guardar_kit(null,%L,null,null,true,true,1,%L,-1,false)', 'x', :productos), 'entre 0 y 10');
select pg_temp.falla('un solo producto con descuento', $$select public.guardar_kit(null,'x',null,null,true,true,1,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":2}]',5,false)$$, 'al menos dos');
select pg_temp.falla('10 % deja la caja bajo el costo y dice el máximo', format('select public.guardar_kit(null,%L,null,null,true,true,1,%L,10,false)', 'x', :productos), 'máximo es 8,7');
select pg_temp.igual('nada se guardó', (select count(*) from public.kits), 0::bigint);
insert into t values ('kit', public.guardar_kit(null,'Instalación de lámpara',null,null,true,true,1,:productos,8,true));
select pg_temp.igual('guardado con 8 % y banner', (select (descuento_pct, banner)::text from public.kits where id=(select valor from t where clave='kit')), '(8.0,t)');
insert into t values ('viejo', public.guardar_kit(null,'Viejo',null,null,true,false,2,:productos));
select pg_temp.igual('la versión de 8 datos sigue sirviendo (sin descuento)', (select descuento_pct from public.kits where id=(select valor from t where clave='viejo')), 0.0::numeric);

-- 2. Precio de kit: nunca más del porcentaje (redondeo hacia arriba a $50) ni bajo el costo
select pg_temp.igual('precios de kit', (select string_agg(public.precio_kit(id, 8)::text, ' ' order by codigo) from public.productos where codigo in ('LAM-0001','CAB-0002','CAJ-0003')), '1850 1400 23000');
select pg_temp.igual('con 10 % la caja se queda en su precio', public.precio_kit('b0000000-0000-0000-0000-000000000003', 10), 1500::numeric);
select pg_temp.igual('kits_venta para la pantalla', (select (descuento_pct, jsonb_path_query_array(componentes, '$[*].precio_kit'))::text from public.kits_venta() where nombre='Instalación de lámpara'), '(8.0,"[23000, 1850, 1400]")');
reset role;
select pg_temp.igual('la tienda recibe descuento, banner y precios de kit', (select (descuento_pct, banner, jsonb_path_query_array(componentes, '$[*].precio_kit'))::text from web.kits where kit_id=(select valor from t where clave='kit')), '(8.0,t,"[23000, 1850, 1400]")');
set local role authenticated;

-- 3. Ventas con el kit completo
insert into t values ('v1', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400), pg_temp.pago(33700)));
select pg_temp.igual('1 kit: total 33.650 redondeado a 33.700', (select total from public.ventas where id=(select valor from t where clave='v1')), 33700::numeric);
select pg_temp.igual('1 kit: líneas marcadas con el kit, sin descuento por línea', (select string_agg((precio_unitario, kit_id is not null, descuento_habilitado)::text, ' ' order by nombre_producto) from public.venta_items where venta_id=(select valor from t where clave='v1')), '(1850.00,t,f) (1400.00,t,f) (23000.00,t,f)');
insert into t values ('v2', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', pg_temp.lineas(2,(select valor from t where clave='kit'),23000,1700,1400), pg_temp.pago(65800)));
select pg_temp.igual('2 kits: el cable lleva 10 y su precio por cantidad (1.700) gana al de kit', (select (precio_unitario, precio_cantidad_desde)::text from public.venta_items where venta_id=(select valor from t where clave='v2') and producto_id='b0000000-0000-0000-0000-000000000002'), '(1700.00,10)');
insert into t values ('v3', public.registrar_venta_credito('c0000000-0000-0000-0000-00000000000b', pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400)));
select pg_temp.igual('crédito con kit', (select sum(subtotal_linea) from public.venta_items where venta_id=(select valor from t where clave='v3')), 33650::numeric);

-- 4. Kit incompleto o combinado: se rechaza en caja
select pg_temp.falla('falta la caja', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400) - 2, pg_temp.pago(32300)), 'no está completo');
select pg_temp.falla('cantidades que no son de kits enteros', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  jsonb_set(pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400), '{1,cantidad}', '6'), pg_temp.pago(35600)), 'no está completo');
select pg_temp.falla('descuento por línea en el kit', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  jsonb_set(pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400), '{0,descuento_porcentaje}', '5'), pg_temp.pago(32500)), 'no está completo');
select pg_temp.falla('descuento global con kit', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L,true,%L,5)', 'contado',
  pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400), pg_temp.pago(32000), 'porcentaje'), 'en kit');
select pg_temp.falla('total editado con kit', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L,true,%L,0,false,null,null,33000)', 'contado',
  pg_temp.lineas(1,(select valor from t where clave='kit'),23000,1850,1400), pg_temp.pago(33000), 'manual'), 'en kit');
select pg_temp.falla('precio normal en pantalla con marca de kit', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  pg_temp.lineas(1,(select valor from t where clave='kit'),25000,1850,1400), pg_temp.pago(35700)), 'cambió');
select pg_temp.falla('kit de otro', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  pg_temp.lineas(1,'d0000000-0000-0000-0000-000000000009',23000,1850,1400), pg_temp.pago(33700)), 'no está completo');

-- 5. Sin kit, nada cambia: precio normal, descuento por línea y global como siempre
insert into t values ('v4', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":25000,"descuento_habilitado":true,"descuento_porcentaje":5}]', pg_temp.pago(23800)));
select pg_temp.igual('lámpara sola con 5 % por línea', (select total from public.ventas where id=(select valor from t where clave='v4')), 23800::numeric);
insert into t values ('v5', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', pg_temp.lineas(1,null,25000,2000,1500), pg_temp.pago(36500)));
select pg_temp.igual('los mismos productos sin marca de kit: precio normal', (select total from public.ventas where id=(select valor from t where clave='v5')), 36500::numeric);
insert into t values ('v6', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":9000}]', pg_temp.pago(8600), true, 'porcentaje', 5));
select pg_temp.igual('pegante con 5 % global', (select total from public.ventas where id=(select valor from t where clave='v6')), 8600::numeric);

-- 6. Con promoción: la línea del kit se cobra al menor de los dos, nunca los dos descuentos juntos
select public.guardar_promocion(null,'Navidad',5,now()-interval '1 hour',now()+interval '7 days',true,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000001","precio":20000},{"producto_id":"b0000000-0000-0000-0000-000000000002"}]') \g /dev/null
insert into t values ('v7', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', pg_temp.lineas(1,(select valor from t where clave='kit'),20000,1850,1400), pg_temp.pago(30700)));
select pg_temp.igual('lámpara: promoción (20.000) gana al kit (23.000); cable: kit (1.850) gana a la promoción (1.900)',
  (select string_agg((precio_unitario, promocion_id is not null)::text, ' ' order by nombre_producto) from public.venta_items where venta_id=(select valor from t where clave='v7')),
  '(1850.00,f) (1400.00,f) (20000.00,t)');
select pg_temp.falla('no se suman: lámpara a 20.000 menos 8 % se rechaza', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000b'',%L,%L,%L)', 'contado',
  pg_temp.lineas(1,(select valor from t where clave='kit'),18400,1850,1400), pg_temp.pago(28900)), 'cambió');
insert into t values ('v8', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":1,"precio_unitario":1900}]', pg_temp.pago(1900)));
select pg_temp.igual('cable solo sigue con su promoción', (select (precio_unitario, promocion_id is not null)::text from public.venta_items where venta_id=(select valor from t where clave='v8')), '(1900.00,t)');

-- 7. Con lista de precios del cliente: también el menor de los dos
insert into t values ('lista', public.guardar_lista_precios(null,'Contratistas',10,true,'Prueba','[]'));
select public.asignar_lista_cliente('c0000000-0000-0000-0000-00000000000a',(select valor from t where clave='lista')) \g /dev/null
insert into t values ('v9', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', pg_temp.lineas(1,(select valor from t where clave='kit'),20000,1800,1400), pg_temp.pago(30400)));
select pg_temp.igual('cliente con lista: cable a lista (1.800), caja a kit (su lista quedaría bajo el costo), lámpara a promoción',
  (select string_agg((precio_unitario, lista_precio_id is not null, promocion_id is not null)::text, ' ' order by nombre_producto) from public.venta_items where venta_id=(select valor from t where clave='v9')),
  '(1800.00,t,f) (1400.00,f,f) (20000.00,f,t)');

-- 8. Pedidos web: mismo precio que caja con el kit completo; incompleto, precio de siempre
reset role;
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion)
select 'W-KTA22','Cliente','3001234567', jsonb_agg(e - 'precio_unitario' || '{"modo":"u"}'), true, 'x'
from jsonb_array_elements(pg_temp.lineas(1,(select valor from t where clave='kit'),0,0,0)) e;
select pg_temp.igual('pedido con kit completo', (select (subtotal, jsonb_path_query_array(items, '$[*].precio'), jsonb_path_query_array(items, '$[*].kit'))::text from public.pedidos_web where codigo='W-KTA22'),
  '(30650,"[20000.00, 1850, 1400]","[""Instalación de lámpara"", ""Instalación de lámpara"", ""Instalación de lámpara""]")');
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion)
select 'W-KTB22','Cliente','3001234567', jsonb_agg(e - 'precio_unitario' || '{"modo":"u"}'), true, 'x'
from jsonb_array_elements(pg_temp.lineas(1,(select valor from t where clave='kit'),0,0,0) - 2) e;
select pg_temp.igual('pedido sin la caja: precios de siempre y sin kit', (select (subtotal, jsonb_path_query_array(items, '$[*].kit_id'))::text from public.pedidos_web where codigo='W-KTB22'), '(29500,"[null, null]")');
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion)
select 'W-KTC22','Cliente','3001234567', jsonb_agg(e - 'precio_unitario' || '{"modo":"u"}') || '[{"producto_id":"b0000000-0000-0000-0000-000000000002","modo":"u","cantidad":5}]', true, 'x'
from jsonb_array_elements(pg_temp.lineas(1,(select valor from t where clave='kit'),0,0,0)) e;
select pg_temp.igual('kit + 5 de cable aparte: 10 de cable en total, precio por cantidad en los dos renglones',
  (select (subtotal, jsonb_path_query_array(items, '$[*].precio'))::text from public.pedidos_web where codigo='W-KTC22'), '(38400,"[20000.00, 1700.00, 1400, 1700.00]")');
select pg_temp.falla('el mismo producto dos veces en el kit', $$insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion) values ('W-KTD22','Cliente','3001234567',
  '[{"producto_id":"b0000000-0000-0000-0000-000000000003","modo":"u","cantidad":1,"kit_id":"d0000000-0000-0000-0000-000000000009"},{"producto_id":"b0000000-0000-0000-0000-000000000003","modo":"u","cantidad":1,"kit_id":"d0000000-0000-0000-0000-000000000009"}]',true,'x')$$, 'dos veces');
select pg_temp.falla('marca de kit mal escrita', $$insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion) values ('W-KTE22','Cliente','3001234567',
  '[{"producto_id":"b0000000-0000-0000-0000-000000000003","modo":"u","cantidad":1,"kit_id":"x"}]',true,'x')$$, 'incompleto');

-- 9. Si el costo sube, el producto deja el precio de kit y la tienda se entera
update public.promociones set activa = false where nombre = 'Navidad';
update public.productos set precio_costo_base = 20000 where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.igual('lámpara con costo 20.000 (piso 23.800): precio de kit = normal', public.precio_kit('b0000000-0000-0000-0000-000000000001', 8), 25000::numeric);
select pg_temp.igual('la tienda tiene el precio nuevo', (select jsonb_path_query_array(componentes, '$[*].precio_kit') from web.kits where kit_id=(select valor from t where clave='kit')), '[25000, 1850, 1400]'::jsonb);
create temp table x as select xmin::text as v from web.kits where kit_id=(select valor from t where clave='kit');
update public.productos set precio_costo_base = 1100, stock_almacen = stock_almacen + 1 where id = 'b0000000-0000-0000-0000-000000000003';
select pg_temp.igual('un cambio que no mueve el precio de kit no reescribe la copia', (select xmin::text from web.kits where kit_id=(select valor from t where clave='kit')), (select v from x));
select pg_temp.igual('sin errores de copia', (select count(*) from web_copia.errores where origen like 'kits%'), 0::bigint);

-- 10. La clave pública no usa nada de esto
select pg_temp.igual('anon sin funciones nuevas', (select bool_or(has_function_privilege('anon', x, 'execute')) from unnest(array[
  'public.precio_kit(uuid, numeric)','public.kits_completos(jsonb, boolean)','public.validar_kits_venta(jsonb)','public.kits_venta()',
  'public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb, numeric, boolean)']) x), false);
select pg_temp.igual('vendedora no llama las de adentro', (select bool_or(has_function_privilege('authenticated', x, 'execute')) from unnest(array[
  'public.kits_completos(jsonb, boolean)','public.validar_kits_venta(jsonb)']) x), false);
rollback;
