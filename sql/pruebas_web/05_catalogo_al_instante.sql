-- Prueba local de sql/catalogo_al_instante.sql (la migración sin la línea de pg_net, que no hay en una base local).
-- Crea copias de prueba de net.http_post (guarda la petición en net.cola) y de vault.decrypted_secrets, un producto
-- de prueba, y al final lo borra. Resultado esperado: 1 marca catalogo sin aviso; 2 marca y 1 aviso a la dirección; 3 y 5
-- en 0 (sin cambios no hay marca ni aviso); 6 marca aunque el aviso falle, sin error en la copia; 7 anon lee 2 filas
-- y no puede escribir (dos 'permission denied').

create schema if not exists net; create table if not exists net.cola (url text, body jsonb, headers jsonb, en timestamptz default clock_timestamp());
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.cola(url,body,headers) values (url,body,headers) returning 1::bigint $$;
create schema if not exists vault; create table if not exists vault.decrypted_secrets (name text, decrypted_secret text);
delete from vault.decrypted_secrets;

insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Plomería');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Tubo PVC'),('f0000000-0000-0000-0000-000000000002','Codo PVC');
insert into public.productos(id, nombre, codigo, unidad_medida, marca, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('a0000000-0000-0000-0000-000000000001','Tubo PVC','TUB-0001','1/2 Pulgada','Pavco',1000,600,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001'),
 ('a0000000-0000-0000-0000-000000000002','Codo PVC','COD-0002','1/2 Pulgada','Pavco',500,300,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002');


-- preparar
update web.cambios_catalogo set cambiado_en = '2000-01-01';
delete from net.cola; delete from vault.decrypted_secrets;
select 'ini', count(*) from web.cambios_catalogo where cambiado_en > '2001-01-01';
-- 1. sin dirección: cambia precio de un producto publicado -> marca sin aviso
begin;
update public.productos set precio_venta = precio_venta + 100 where id = (select producto_id from web.catalogo order by producto_id limit 1);
commit;
select '1 marca', etiqueta from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '1 avisos', count(*) from net.cola;
-- 2. con dirección: dos cambios en una transacción -> un solo aviso
insert into vault.decrypted_secrets values ('tienda_aviso_url', 'https://tienda.ejemplo/api/catalogo-cambio');
update web.cambios_catalogo set cambiado_en = '2000-01-01';
begin;
update public.productos set precio_venta = precio_venta - 100 where id = (select producto_id from web.catalogo order by producto_id limit 1);
update public.productos set precio_venta = precio_venta + 50 where id = (select producto_id from web.catalogo order by producto_id limit 1 offset 1);
commit;
select '2 marca', etiqueta from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '2 avisos', count(*), min(url), min(body::text) from net.cola;
-- 3. cambio que no toca la web (cambio sin efecto) -> nada
delete from net.cola; update web.cambios_catalogo set cambiado_en = '2000-01-01';
begin;
update public.productos set precio_venta = precio_venta where id = (select producto_id from web.catalogo order by producto_id limit 1);
update web.catalogo set precio = precio where false;
delete from web.catalogo where false;
commit;
select '3 marca', count(*) from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '3 avisos', count(*) from net.cola;
-- 4. negocio
begin;
update public.configuracion_negocio set telefono = coalesce(telefono,'') || '1' where true;
commit;
select '4 marca', etiqueta from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '4 avisos', count(*) from net.cola;
-- 5. reconstrucción diaria sin cambios -> nada
delete from net.cola; update web.cambios_catalogo set cambiado_en = '2000-01-01';
select web_copia.reconstruir_catalogo() is not null;
select '5 marca', count(*) from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '5 avisos', count(*) from net.cola;
-- 6. si el aviso falla, la escritura sigue
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language plpgsql as $$ begin raise exception 'red caida'; end $$;
update public.productos set precio_venta = precio_venta + 100 where id = (select producto_id from web.catalogo order by producto_id limit 1 offset 1);
select '6 marca', etiqueta from web.cambios_catalogo where cambiado_en > '2001-01-01';
select '6 errores copia', count(*) from web_copia.errores where ocurrido_en > now() - interval '5 minutes';
-- 7. permisos
set role anon; select '7 anon lee', count(*) from web.cambios_catalogo; reset role;
set role anon; \set ON_ERROR_STOP 0
insert into web.cambios_catalogo values ('catalogo', now());
update web.cambios_catalogo set cambiado_en = now();
reset role;

-- limpieza
delete from public.productos where id in ('a0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002');
delete from public.producto_familias where id in ('f0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002');
delete from public.categorias_producto where id = 'e0000000-0000-0000-0000-000000000001';
drop schema net cascade; drop schema vault cascade;
