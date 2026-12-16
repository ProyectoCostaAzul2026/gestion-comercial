-- Prueba local de la migración web (2026-12-16): cambios típicos del sistema y lo que debe quedar en web.catalogo.
-- Correr después de la migración, en la base de prueba.
\set ON_ERROR_STOP 0
\echo '--- 1. venta: baja stock de COD-0001 a 1 (debe pasar a pocas)'
update public.productos set stock_almacen = 0, stock_bodega = 1 where codigo = 'COD-0001';
select codigo, disponibilidad from web.catalogo where codigo = 'COD-0001';
\echo '--- 2. cambio de precio de COD-0005 y precio por cantidad nuevo'
update public.productos set precio_venta = 120 where codigo = 'COD-0005';
insert into public.precios_cantidad (producto_id, cantidad_minima, precio_unitario) values ('33333333-0000-0000-0000-000000000005', 50, 90);
select codigo, precio, precios_cantidad from web.catalogo where codigo = 'COD-0005';
delete from public.precios_cantidad where cantidad_minima = 1000;
update public.precios_cantidad set precio_unitario = 85 where cantidad_minima = 50;
select codigo, precios_cantidad from web.catalogo where codigo = 'COD-0005';
\echo '--- 3. renombrar familia Martillo y categoria'
update public.producto_familias set nombre_base = 'Martillo carpintero' where nombre_base = 'Martillo';
update public.categorias_producto set nombre = 'Herramientas manuales' where nombre = 'Herramientas';
select codigo, familia, familia_slug, categoria, grupo_slug from web.catalogo order by codigo;
\echo '--- 4. mover COD-0003 a otra marca (grupo nuevo) y dejar de publicar COD-0004'
update public.productos set marca = 'Truper' where codigo = 'COD-0003';
update public.productos set web_publicar = false where codigo = 'COD-0004';
select codigo, grupo_slug, medida_slug from web.catalogo order by codigo;
\echo '--- 5. medida repetida dentro del grupo: COD-0003 vuelve a Stanley con 20oz'
update public.productos set marca = 'Stanley', unidad_medida = '20oz' where codigo = 'COD-0003';
select codigo, grupo_slug, medida_slug from web.catalogo order by codigo;
\echo '--- 6. producto nuevo y borrado'
insert into public.productos (id, nombre, codigo, categoria_id, familia_id, caracteristica, marca, unidad_medida, precio_venta, stock_bodega)
values ('33333333-0000-0000-0000-000000000009','Cable THHN 10','COD-0009','11111111-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000002','THHN','Generica','10',180000,3);
select codigo, medida_slug from web.catalogo where grupo_slug = 'cable-thhn';
delete from public.productos where codigo = 'COD-0009';
select count(*) as cable_thhn_publicados from web.catalogo where grupo_slug = 'cable-thhn';
\echo '--- 7. configuracion del negocio'
update public.configuracion_negocio set horario_atencion = 'L-S 7am a 6pm', redes_sociales = '{"facebook":"https://facebook.com/x"}';
select nombre, horario_atencion, redes_sociales from web.negocio;
\echo '--- 8. un error en la copia no frena la venta'
alter table web.catalogo add constraint romper check (precio < 0) not valid;
update public.productos set stock_bodega = 7 where codigo = 'COD-0002';
select codigo, stock_actual from public.productos where codigo = 'COD-0002';
select origen, mensaje from web_copia.errores;
alter table web.catalogo drop constraint romper;
\echo '--- 9. reconstruccion nocturna repara lo que falto'
select web_copia.reconstruir_catalogo();
select codigo, disponibilidad from web.catalogo where codigo = 'COD-0002';
select web_copia.reconstruir_catalogo() as segunda_vez_sin_cambios;
\echo '--- 10. solo admin publica o destaca'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-0000-0000-0000-000000000002', true);
update public.productos set web_destacado = true where codigo = 'COD-0001';
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-0000-0000-0000-000000000001', true);
update public.productos set web_destacado = true, web_nombre = 'Martillo de uña 16 oz' where codigo = 'COD-0001';
commit;
select codigo, nombre, destacado from web.catalogo where codigo = 'COD-0001';
\echo '--- 11. un empleado sí puede cambiar el resto (precio de venta no se prueba aquí)'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-0000-0000-0000-000000000002', true);
update public.productos set imagen_url = 'https://ejemplo.com/nueva.png' where codigo = 'COD-0001';
commit;
select codigo, imagen_url from web.catalogo where codigo = 'COD-0001';
