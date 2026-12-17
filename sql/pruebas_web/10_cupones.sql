-- Prueba local de sql/cupones.sql y sql/cupones_arreglos.sql (con sql/kits_descuento.sql, sql/pedido_web_venta_anulada.sql
-- del PR #47 y lo anterior ya aplicados). Corre en una transacción que termina en rollback: no deja nada. Cada caso
-- avisa "ok ..." y cualquier resultado inesperado corta con "FALLA ...".
-- Datos (IVA 19 % sobre el costo): Lámpara 25.000 (costo 15.000), Caja 1.500 (costo 1.150: con 10 % quedaría bajo el
-- costo), Pegante 9.000 (costo 5.000), Cable 2.000 (desde 10: 1.700).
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

-- 1. Solo el administrador, y con reglas claras
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('vendedora no crea cupones', $$select public.guardar_cupon(null,'Feria','codigo',null,'FERIA2026',10,20000,null,null,null,null,2,null,null,true)$$, 'administrador');
select pg_temp.igual('vendedora ve cero cupones (solo administradores)', (select count(*) from public.cupones), 0::bigint);
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('más de 10 %', $$select public.guardar_cupon(null,'x','codigo',null,'FERIA2026',11,0,null,null,null,null,null,null,null,true)$$, '1 % a 10 %');
select pg_temp.falla('dos decimales', $$select public.guardar_cupon(null,'x','codigo',null,'FERIA2026',5.25,0,null,null,null,null,null,null,null,true)$$, '1 % a 10 %');
select pg_temp.falla('código corto', $$select public.guardar_cupon(null,'x','codigo',null,'AB1',5,0,null,null,null,null,null,null,null,true)$$, '5 a 20');
select pg_temp.falla('código con forma de cupón entregado', $$select public.guardar_cupon(null,'x','codigo',null,'CA-2345-6789',5,0,null,null,null,null,null,null,null,true)$$, 'forma de los que se entregan');
select pg_temp.falla('automático sin cuándo', $$select public.guardar_cupon(null,'x','automatico',null,null,5,0,null,30,null,null,null,null,null,true)$$, 'cuándo se entrega');
select pg_temp.falla('compra mayor sin monto', $$select public.guardar_cupon(null,'x','automatico','compra_mayor',null,5,0,null,30,null,null,null,null,null,true)$$, 'desde qué valor');
select pg_temp.falla('automático sin días', $$select public.guardar_cupon(null,'x','automatico','primera_compra',null,5,0,null,null,null,null,null,null,null,true)$$, 'cuántos días');
insert into t values ('feria', public.guardar_cupon(null,'Feria de hogar','codigo',null,'feria-2026',10,20000,null,null,now()-interval '1 hour',now()+interval '10 days',2,null,'Cupón de la feria',true));
select pg_temp.igual('código guardado en mayúsculas y sin guion', (select codigo from public.cupones where id=(select valor from t where clave='feria')), 'FERIA2026');
select pg_temp.falla('otro cupón con el mismo código', $$select public.guardar_cupon(null,'x','codigo',null,'Feria 2026',5,0,null,null,null,null,null,null,null,true)$$, 'Ya hay otro');
reset role;

-- 2. La tienda recibe el cupón sin el código
select pg_temp.igual('copia en la tienda con 10 % y mínimo 20.000', (select (descuento_pct, minimo_compra, vueltas, descripcion)::text from web.cupones), '(10.0,20000,100000,"Cupón de la feria")');
select pg_temp.igual('la copia no tiene el código en ninguna columna', (select count(*) from web.cupones c where row_to_json(c)::text ilike '%FERIA2026%'), 0::bigint);
select pg_temp.igual('el hash es PBKDF2 del código con la sal', (select hash = web_copia.pbkdf2_hex('FERIA2026', decode(sal,'hex'), 100000) and pista = web_copia.pista_cupon('FERIA2026') from web.cupones), true);
select pg_temp.igual('PBKDF2 igual al vector conocido (RFC 7914, 1 vuelta)', web_copia.pbkdf2_hex('passwd', 'salt'::bytea, 1), '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc');
select pg_temp.igual('excluidos con 10 %: solo la caja (quedaría bajo el costo)', (select string_agg(producto_id::text, ' ') from web.cupones_excluidos where descuento_pct = 10), 'b0000000-0000-0000-0000-000000000003');
select pg_temp.igual('la clave pública lee la copia', has_table_privilege('anon','web.cupones','select') and has_table_privilege('anon','web.cupones_excluidos','select'), true);
select pg_temp.igual('la clave pública no lee las tablas del sistema', has_table_privilege('anon','public.cupones','select') or has_table_privilege('anon','public.cupones_emitidos','select') or has_table_privilege('anon','public.cupones_usos','select'), false);

-- 3. Pedido web con cupón: lámpara y pegante bajan 10 %, la caja no (costo), el cable con precio por cantidad tampoco
select pg_temp.pedido('W-CPA22','300 999 8888','Feria-2026', format('[[%s,1],[%s,2],[%s,1],[%s,10]]', :'lam', :'caj', :'peg', :'cab')::jsonb);
select pg_temp.igual('subtotal con cupón y descuento', (select (subtotal, descuento_cupon, cupon_codigo)::text from public.pedidos_web where codigo='W-CPA22'), '(50600,3400,FERIA2026)');
select pg_temp.igual('líneas con cupón y su precio normal', (select string_agg(concat(i ->> 'codigo', ':', i ->> 'precio', ':', coalesce(i ->> 'precio_sin_cupon', '-')), ' ' order by i ->> 'codigo') from public.pedidos_web, jsonb_array_elements(items) i where codigo='W-CPA22'),
  'CAB-0002:1700.00:- CAJ-0003:1500.00:- LAM-0001:22500:25000.00 PEG-0004:8100:9000.00');
select pg_temp.igual('queda el uso del cupón', (select (telefono, descuento, anulado)::text from public.cupones_usos where pedido_web_id=(select id from public.pedidos_web where codigo='W-CPA22')), '(3009998888,3400,f)');
select pg_temp.falla('el mismo número no lo usa dos veces', format($$select pg_temp.pedido('W-CPB22','3009998888','FERIA2026','[[%s,1]]')$$, :'lam'), 'ya se usó con este número');
select pg_temp.pedido('W-CPC22','3105556666','FERIA2026', format('[[%s,1]]', :'lam')::jsonb);
select pg_temp.igual('segundo cliente: agota el cupón (2 usos) y sale de la tienda', (select count(*) from web.cupones), 0::bigint);
select pg_temp.falla('tercer cliente: agotado', format($$select pg_temp.pedido('W-CPD22','3117778888','FERIA2026','[[%s,1]]')$$, :'lam'), 'ya se agotó');
select pg_temp.falla('código que no existe', format($$select pg_temp.pedido('W-CPE22','3117778888','NOEXISTE1','[[%s,1]]')$$, :'lam'), 'no existe');

-- 4. Cancelar un pedido libera el uso
set local role authenticated;
select public.cambiar_estado_pedido_web((select id from public.pedidos_web where codigo='W-CPC22'), 'cancelado', 'prueba') \g /dev/null
reset role;
select pg_temp.igual('uso anulado y el cupón vuelve a la tienda', (select count(*) from web.cupones), 1::bigint);

-- 5. Mínimo, promociones y cotizaciones
select pg_temp.falla('bajo el mínimo', format($$select pg_temp.pedido('W-CPF22','3117778888','FERIA2026','[[%s,1]]')$$, :'peg'), 'compras desde $20.000');
set local role authenticated;
select public.guardar_promocion(null,'Navidad',5,now()-interval '1 hour',now()+interval '7 days',true,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000001","precio":20000}]') \g /dev/null
reset role;
select pg_temp.falla('lámpara en promoción y caja bajo el costo: no aplica', format($$select pg_temp.pedido('W-CPG22','3117778888','FERIA2026','[[%s,1],[%s,1]]')$$, :'lam', :'caj'), 'no aplica a ningún producto');
select pg_temp.pedido('W-CPH22','3117778888','FERIA2026', format('[[%s,1],[%s,1]]', :'lam', :'peg')::jsonb);
select pg_temp.igual('con promoción: la lámpara a 20.000 sin cupón, el pegante con cupón', (select (subtotal, descuento_cupon)::text from public.pedidos_web where codigo='W-CPH22'), '(28100,900)');
select pg_temp.pedido('W-CPX22','3119990000','FERIA2026', format('[[%s,1],[%s,3]]', :'peg', :'peg')::jsonb - 1, 'cotizacion');
select pg_temp.igual('cotización: el cupón no se usa', (select (subtotal, cupon_codigo is null, descuento_cupon)::text from public.pedidos_web where codigo='W-CPX22'), '(9000,t,0)');
update public.promociones set activa = false where nombre = 'Navidad';

-- 6. Cupón por categoría
set local role authenticated;
insert into t values ('pint', public.guardar_cupon(null,'Pinturas','codigo',null,'PINTA5',5,0,null,null,null,null,null,array['e0000000-0000-0000-0000-000000000002']::uuid[],null,true));
reset role;
select pg_temp.pedido('W-CPJ22','3001112222','PINTA5', format('[[%s,1],[%s,1]]', :'lam', :'peg')::jsonb);
select pg_temp.igual('solo el pegante (pinturas) baja 5 %', (select (subtotal, descuento_cupon)::text from public.pedidos_web where codigo='W-CPJ22'), '(33550,450)');

-- 7. Caja: revisar, vender y dejar el uso
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('sin cliente', (public.validar_cupon_caja('PINTA5', null, '[]') ->> 'mensaje'), 'Elige el cliente (con su celular) para usar el cupón.');
select pg_temp.igual('cliente sin celular', (public.validar_cupon_caja('PINTA5', 'c0000000-0000-0000-0000-00000000000c', '[]') ->> 'ok'), 'false');
insert into r values ('val', public.validar_cupon_caja('pinta 5', 'c0000000-0000-0000-0000-00000000000a',
  '[{"producto_id":"b0000000-0000-0000-0000-000000000004","precio_unitario":9000,"cantidad":2},{"producto_id":"b0000000-0000-0000-0000-000000000001","precio_unitario":25000,"cantidad":1}]'));
select pg_temp.igual('caja: el pegante con 5 % (8.550)', (select (valor ->> 'ok', valor -> 'lineas' -> 0 ->> 'precio_cupon', valor ->> 'descuento', jsonb_array_length(valor -> 'lineas'))::text from r where clave='val'), '(true,8550,900,1)');
insert into t values ('v1', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado',
  jsonb_build_array(jsonb_build_object('producto_id','b0000000-0000-0000-0000-000000000004','cantidad',2,'precio_unitario',9000,'descuento_habilitado',true,'descuento_porcentaje',(select (valor -> 'lineas' -> 0 ->> 'descuento_porcentaje')::numeric from r where clave='val')),
                    jsonb_build_object('producto_id','b0000000-0000-0000-0000-000000000001','cantidad',1,'precio_unitario',25000)), pg_temp.pago(42100)));
select pg_temp.igual('venta: 2 × 8.550 + 25.000', (select total from public.ventas where id=(select valor from t where clave='v1')), 42100::numeric);
select pg_temp.igual('canje en caja', (public.canjear_cupon_venta('PINTA5', (select valor from t where clave='v1')) ->> 'descuento'), '900');
select pg_temp.igual('no se canjea dos veces', (public.canjear_cupon_venta('PINTA5', (select valor from t where clave='v1')) ->> 'ok'), 'false');
select pg_temp.igual('caja: el mismo cliente ya lo usó', (public.validar_cupon_caja('PINTA5', 'c0000000-0000-0000-0000-00000000000a', '[]') ->> 'mensaje'), 'El cupón PINTA5 ya se usó con este número.');
select pg_temp.falla('caja no salta la regla de promoción', format('select public.registrar_venta(''c0000000-0000-0000-0000-00000000000a'',%L,%L,%L)', 'contado',
  '[{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":10,"precio_unitario":1700,"descuento_habilitado":true,"descuento_porcentaje":5}]', pg_temp.pago(16150)), 'no admite descuento');

-- 8. Cupones automáticos: compra mayor y primera compra
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
insert into t values ('mayor', public.guardar_cupon(null,'Compra grande','automatico','compra_mayor',null,5,30000,50000,30,null,null,null,null,'Gracias por tu compra',true));
insert into t values ('primera', public.guardar_cupon(null,'Primera compra','automatico','primera_compra',null,8,0,null,15,null,null,null,null,null,true));
insert into t values ('app', public.guardar_cupon(null,'Por instalar la app','automatico','instalar_app',null,5,0,null,30,null,null,null,null,null,true));
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('v2', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":3,"precio_unitario":25000}]', pg_temp.pago(75000)));
insert into r values ('em', public.emitir_cupones_venta((select valor from t where clave='v2')));
select pg_temp.igual('compra de 75.000 y primera del cliente B: dos cupones para su celular', (select string_agg(concat(c ->> 'nombre', ':', c ->> 'descuento_pct', ':', c ->> 'telefono'), ' ') from r, jsonb_array_elements(valor -> 'cupones') c where clave='em'), 'Compra grande:5.0:3101112222 Primera compra:8.0:3101112222');
select pg_temp.igual('el código se muestra como CA-XXXX-XXXX', (select bool_and(c ->> 'codigo' ~ '^CA-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$') from r, jsonb_array_elements(valor -> 'cupones') c where clave='em'), true);
select pg_temp.igual('llamar otra vez devuelve los mismos', (public.emitir_cupones_venta((select valor from t where clave='v2')) -> 'cupones'), (select valor -> 'cupones' from r where clave='em'));
insert into t values ('v3', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":3,"precio_unitario":25000}]', pg_temp.pago(75000)));
select pg_temp.igual('segunda compra grande: no recibe otro mientras tenga uno sin usar', (public.emitir_cupones_venta((select valor from t where clave='v3')) -> 'cupones'), '[]'::jsonb);
insert into t values ('v4', public.registrar_venta('c0000000-0000-0000-0000-00000000000c','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":3,"precio_unitario":25000}]', pg_temp.pago(75000)));
select pg_temp.igual('cliente sin celular: avisa que falta', (public.emitir_cupones_venta((select valor from t where clave='v4')) ->> 'falta_telefono'), 'true');
insert into t values ('v5', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":9000}]', pg_temp.pago(9000)));
select pg_temp.igual('compra pequeña de quien ya compró: nada', (public.emitir_cupones_venta((select valor from t where clave='v5')) -> 'cupones'), '[]'::jsonb);
reset role;
select pg_temp.igual('instalar la app: queda listo pero nada lo entrega', (select count(*) from public.cupones_emitidos where cupon_id=(select valor from t where clave='app')), 0::bigint);
select pg_temp.igual('la copia de la tienda tiene los dos entregados', (select count(*) from web.cupones where id like 'e-%'), 2::bigint);

-- 9. El código entregado solo sirve con el celular del cliente y una vez
insert into r select 'cod_mayor', to_jsonb(c ->> 'codigo') from r x, jsonb_array_elements(x.valor -> 'cupones') c where x.clave='em' and c ->> 'nombre'='Compra grande';
insert into r select 'cod_primera', to_jsonb(c ->> 'codigo') from r x, jsonb_array_elements(x.valor -> 'cupones') c where x.clave='em' and c ->> 'nombre'='Primera compra';
select pg_temp.falla('otro celular', format($$select pg_temp.pedido('W-CPK22','3001112222',%L,'[[%s,2]]')$$, (select valor #>> '{}' from r where clave='cod_mayor'), :'lam'), 'es de otro cliente');
select pg_temp.falla('mínimo del cupón entregado (30.000)', format($$select pg_temp.pedido('W-CPL22','3101112222',%L,'[[%s,1]]')$$, (select valor #>> '{}' from r where clave='cod_mayor'), :'lam'), 'compras desde $30.000');
select pg_temp.pedido('W-CPM22','310-111-2222', lower((select valor #>> '{}' from r where clave='cod_mayor')), format('[[%s,2]]', :'lam')::jsonb);
select pg_temp.igual('el dueño lo usa: 2 lámparas con 5 % (23.750)', (select (subtotal, descuento_cupon)::text from public.pedidos_web where codigo='W-CPM22'), '(47500,2500)');
select pg_temp.falla('no se usa dos veces', format($$select pg_temp.pedido('W-CPN22','3101112222',%L,'[[%s,2]]')$$, (select valor #>> '{}' from r where clave='cod_mayor'), :'lam'), 'ya se usó');

-- 9b. Ya usado el primero, otra compra grande entrega un segundo código de la misma regla, y ese también se usa
--     (sql/cupones_arreglos.sql, punto 1)
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('v6', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado','[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":3,"precio_unitario":25000}]', pg_temp.pago(75000)));
insert into r values ('em2', public.emitir_cupones_venta((select valor from t where clave='v6')));
reset role;
select pg_temp.igual('otra compra grande: recibe un segundo código de compra grande', (select string_agg(c ->> 'nombre', ' ') from r, jsonb_array_elements(valor -> 'cupones') c where clave='em2'), 'Compra grande');
select pg_temp.pedido('W-CPP22','3101112222', (select valor -> 'cupones' -> 0 ->> 'codigo' from r where clave='em2'), format('[[%s,2]]', :'lam')::jsonb);
select pg_temp.igual('el segundo código también se usa: 2 lámparas con 5 %', (select (subtotal, descuento_cupon)::text from public.pedidos_web where codigo='W-CPP22'), '(47500,2500)');

-- 9c. Pedido con la venta anulada: el uso sigue (se puede aceptar y vender otra vez con el cupón) hasta que se cancela
--     (sql/cupones_arreglos.sql, punto 2)
update public.pedidos_web set estado = 'venta_anulada' where codigo = 'W-CPP22';
select pg_temp.igual('venta anulada: el cupón sigue usado', (select bool_and(not anulado) from public.cupones_usos where pedido_web_id = (select id from public.pedidos_web where codigo='W-CPP22')), true);
select pg_temp.falla('y no sirve en otro pedido', format($$select pg_temp.pedido('W-CPQ22','3101112222',%L,'[[%s,2]]')$$, (select valor -> 'cupones' -> 0 ->> 'codigo' from r where clave='em2'), :'lam'), 'ya se usó');
update public.pedidos_web set estado = 'cancelado' where codigo = 'W-CPP22';
select pg_temp.igual('al cancelar el pedido el cupón vuelve a servir', (select bool_and(anulado) from public.cupones_usos where pedido_web_id = (select id from public.pedidos_web where codigo='W-CPP22')), true);

-- 10. Anular la venta que dio los cupones anula el que no se ha usado
update public.ventas set estado = 'anulada' where id = (select valor from t where clave='v2');
select pg_temp.igual('primera compra: anulado; compra grande: ya usado, se queda', (select string_agg(concat(c.nombre, ':', e.anulado), ' ' order by c.nombre) from public.cupones_emitidos e join public.cupones c on c.id=e.cupon_id where e.venta_origen_id = (select valor from t where clave='v2')), 'Compra grande:f Primera compra:t');
select pg_temp.falla('el anulado ya no sirve', format($$select pg_temp.pedido('W-CPY22','3101112222',%L,'[[%s,1]]')$$, (select valor #>> '{}' from r where clave='cod_primera'), :'lam'), 'ya no es válido');
update public.ventas set estado = 'anulada' where id = (select valor from t where clave='v1');
select pg_temp.igual('anular la venta de caja libera el uso de PINTA5', (select bool_and(anulado) from public.cupones_usos where venta_id=(select valor from t where clave='v1')), true);

-- 11. Cambio de costo: el producto entra o sale de los excluidos
update public.productos set precio_costo_base = 8000 where id = 'b0000000-0000-0000-0000-000000000004';
select pg_temp.igual('solo quedan los porcentajes en uso (FERIA2026 se agotó: sin 10 %)', (select string_agg(distinct descuento_pct::text, ' ') from web.cupones_excluidos where descuento_pct > 0), '5.0');
select pg_temp.igual('pegante con costo 8.000 sale del 5 % (8.550 queda bajo el piso de 9.520)', exists (select 1 from web.cupones_excluidos where descuento_pct = 5 and producto_id = 'b0000000-0000-0000-0000-000000000004'), true);
update public.productos set precio_costo_base = 5000 where id = 'b0000000-0000-0000-0000-000000000004';
select pg_temp.igual('vuelve con costo 5.000', exists (select 1 from web.cupones_excluidos where producto_id = 'b0000000-0000-0000-0000-000000000004' and descuento_pct > 0), false);

-- 12. Permisos
select pg_temp.igual('anon sin funciones nuevas', (select bool_or(has_function_privilege('anon', x, 'execute')) from unnest(array[
  'public.guardar_cupon(uuid, text, text, text, text, numeric, numeric, numeric, integer, timestamptz, timestamptz, integer, uuid[], text, boolean)',
  'public.eliminar_cupon(uuid)','public.anular_cupon_emitido(uuid)','public.validar_cupon_caja(text, uuid, jsonb)',
  'public.canjear_cupon_venta(text, uuid)','public.emitir_cupones_venta(uuid)']) x), false);
select pg_temp.igual('nadie de afuera llama las de web_copia', (select bool_or(has_function_privilege(rol, x, 'execute')) from unnest(array['anon','authenticated']) rol, unnest(array[
  'web_copia.buscar_cupon(text, text)','web_copia.emitir_cupon(uuid, text, uuid, uuid)','web_copia.emitir_cupon_por(text, text)',
  'web_copia.pbkdf2_hex(text, bytea, integer)','web_copia.refrescar_cupon(text, uuid)','web_copia.telefono_cliente(uuid)']) x), false);
select pg_temp.igual('la clave pública solo manda el código escrito', has_column_privilege('anon','web.pedidos','cupon','insert'), true);
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('eliminar un cupón usado', format('select public.eliminar_cupon(%L)', (select valor from t where clave='feria')), 'Desactívalo');
select public.eliminar_cupon((select valor from t where clave='app')) \g /dev/null
select pg_temp.igual('eliminar uno sin usar', (select count(*) from public.cupones where id=(select valor from t where clave='app')), 0::bigint);
reset role;
select pg_temp.igual('sin errores de copia', (select count(*) from web_copia.errores where origen like 'cupones%'), 0::bigint);
rollback;
