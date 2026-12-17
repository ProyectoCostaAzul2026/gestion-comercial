-- Prueba local de sql/promociones.sql: la promoción nunca se cobra bajo el costo, y sin promoción todo sigue igual.
-- Se corre en la base de prueba de este folder (ver README.md), después de cargar sql/promociones.sql. Todo va dentro
-- de una transacción que termina en rollback, así que no deja datos.
--   A. Con costos bajos, caja (precio_promocion) y web (web.catalogo) muestran el mismo precio de promoción.
--   B. Si el costo sube por encima del precio de promoción, la promoción deja de aplicar en caja y en la web: la caja
--      rechaza cobrar el precio viejo, cobra el normal sin marcar promoción y el pedido web también cobra el normal.
--   C. Si el costo vuelve a bajar, la promoción vuelve en los dos lados.
--   D. Un producto sin promoción cobra exactamente lo de antes, con descuento de línea y con descuento global.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true);
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Plomería');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Tubo PVC'),('f0000000-0000-0000-0000-000000000002','Codo PVC'),('f0000000-0000-0000-0000-000000000003','Pegante PVC');
insert into public.productos(id, nombre, codigo, unidad_medida, marca, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('a0000000-0000-0000-0000-000000000001','Tubo PVC','TUB-0001','1/2 Pulgada','Pavco',1000,600,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001'),
 ('a0000000-0000-0000-0000-000000000002','Codo PVC','COD-0002','1/2 Pulgada','Pavco',500,300,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002'),
 ('a0000000-0000-0000-0000-000000000004','Pegante PVC','PEG-0004','1/4 Galón','Pavco',9000,5000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000003');
insert into public.clientes(id, nombre) values ('c0000000-0000-0000-0000-000000000001','Cliente Prueba');
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select public.guardar_promocion(null,'Navidad',20,now()-interval '1 hour',now()+interval '7 days',true,
  '[{"producto_id":"a0000000-0000-0000-0000-000000000001","precio":850},{"producto_id":"a0000000-0000-0000-0000-000000000002"}]') is not null as creada;
reset role;
\echo '-- A. con costos bajos: caja y web iguales (tubo 850, codo 400)'
select p.codigo, x.precio caja, (select promociones->0->>'precio' from web.catalogo w where w.producto_id=p.id) web from public.productos p left join lateral public.precio_promocion(p.id) x on true order by 1;
\echo '-- B. sube el costo del tubo a 900 y del codo a 450 (con IVA incluido en el costo)'
update public.productos set precio_costo_base = 900 where codigo='TUB-0001';
update public.productos set precio_costo_base = 450, iva_incluido = true where codigo='COD-0002';
select p.codigo, x.precio caja, (select promociones from web.catalogo w where w.producto_id=p.id) web from public.productos p left join lateral public.precio_promocion(p.id) x on true order by 1;
set local role authenticated;
do $$ begin perform public.registrar_venta('c0000000-0000-0000-0000-000000000001','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":850}]','[{"metodo":"efectivo","monto":850}]'); raise exception 'FALLA cobra promo bajo costo'; exception when others then if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok no cobra 850: %', sqlerrm; end $$;
select public.registrar_venta('c0000000-0000-0000-0000-000000000001','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000001","cantidad":1,"precio_unitario":1000},{"producto_id":"a0000000-0000-0000-0000-000000000002","cantidad":1,"precio_unitario":500}]','[{"metodo":"efectivo","monto":1500}]') as v1 \gset
select nombre_producto, precio_unitario, promocion_id is null sin_promo from public.venta_items where venta_id = :'v1' order by 1;
reset role;
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion) values
 ('W-PRBCA','Cliente','3001234567','[{"producto_id":"a0000000-0000-0000-0000-000000000001","modo":"u","cantidad":1},{"producto_id":"a0000000-0000-0000-0000-000000000002","modo":"u","cantidad":1}]',true,'x');
select codigo, subtotal, jsonb_path_query_array(items, '$[*].precio') precios from public.pedidos_web where codigo='W-PRBCA';
\echo '-- C. baja otra vez el costo: vuelve en caja y web'
update public.productos set precio_costo_base = 600 where codigo='TUB-0001';
select p.codigo, x.precio caja, (select promociones->0->>'precio' from web.catalogo w where w.producto_id=p.id) web from public.productos p left join lateral public.precio_promocion(p.id) x on true where p.codigo='TUB-0001';
\echo '-- D. sin promoción todo igual: pegante con descuento de línea 5% y venta con descuento global 5%'
set local role authenticated;
select public.registrar_venta('c0000000-0000-0000-0000-000000000001','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":9000,"descuento_habilitado":true,"descuento_porcentaje":5}]','[{"metodo":"efectivo","monto":8600}]') as v2 \gset
select total from public.ventas where id=:'v2';
select public.registrar_venta('c0000000-0000-0000-0000-000000000001','contado','[{"producto_id":"a0000000-0000-0000-0000-000000000004","cantidad":1,"precio_unitario":9000}]','[{"metodo":"efectivo","monto":8600}]',true,'porcentaje',5) as v3 \gset
select total from public.ventas where id=:'v3';
reset role;
select count(*) errores_copia from web_copia.errores;
rollback;
