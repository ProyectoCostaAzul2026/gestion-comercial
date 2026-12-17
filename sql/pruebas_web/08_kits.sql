-- Prueba local de sql/kits.sql (con el esquema web y sql/catalogo_al_instante.sql ya aplicados). Corre en una
-- transacción que termina en rollback: no deja nada. Cada caso avisa "ok ..." y cualquier resultado inesperado corta
-- con "FALLA ...". Datos: Lámpara, Cable y Caja activos, Interruptor desactivado.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.productos(id, nombre, codigo, unidad_medida, precio_venta, precio_costo_base, stock_almacen, activo) values
 ('b0000000-0000-0000-0000-000000000001','Lámpara LED','LAM-0001','Unidad',25000,15000,20,true),
 ('b0000000-0000-0000-0000-000000000002','Cable 12','CAB-0002','Metro',2000,1200,500,true),
 ('b0000000-0000-0000-0000-000000000003','Caja octogonal','CAJ-0003','Unidad',1500,800,100,true),
 ('b0000000-0000-0000-0000-000000000004','Interruptor','INT-0004','Unidad',6000,3500,10,false);

create temp table t(clave text primary key, valor uuid);
grant all on t to authenticated;
set local role authenticated;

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

-- 1. Permisos
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('vendedora no crea kits', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1}]')$$);
select pg_temp.falla('vendedora no escribe la tabla', $$insert into public.kits(nombre, slug) values ('x','x')$$);

-- 2. Validaciones
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('kit sin productos', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[]')$$);
select pg_temp.falla('producto desactivado', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000004","cantidad":1}]')$$);
select pg_temp.falla('producto repetido', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1},{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":2}]')$$);
select pg_temp.falla('cantidad cero', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":0}]')$$);
select pg_temp.falla('cantidad decimal', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1.5}]')$$);
select pg_temp.falla('cantidad de más', $$select public.guardar_kit(null,'x',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1000}]')$$);
select pg_temp.falla('foto sin https', $$select public.guardar_kit(null,'x',null,'http://x.co/a.jpg',true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1}]')$$);
select pg_temp.falla('nombre vacío', $$select public.guardar_kit(null,'  ',null,null,true,false,0,'[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1}]')$$);

insert into t values ('pausado', public.guardar_kit(null,'Pausado',null,null,false,true,9,'[{"producto_id":"b0000000-0000-0000-0000-000000000004","cantidad":1}]'));
select pg_temp.igual('kit pausado sí guarda un producto desactivado', (select count(*) from public.kit_productos where kit_id = (select valor from t where clave='pausado')), 1::bigint);
reset role;
select pg_temp.igual('kit pausado no está en la tienda', (select count(*) from web.kits), 0::bigint);
delete from public.kits where nombre = 'Pausado';
set local role authenticated;

-- 3. Kit sin publicar: existe en el sistema, no en la tienda
insert into t values ('kit', public.guardar_kit(null,'Instalación de lámpara','Todo para instalar una lámpara',null,true,false,1,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1},{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":5},{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":1}]'));
select pg_temp.igual('dirección del kit', (select slug from public.kits where id = (select valor from t where clave='kit')), 'instalacion-de-lampara'::text);
select pg_temp.igual('productos guardados en orden', (select string_agg(cantidad::text, ',' order by orden) from public.kit_productos where kit_id = (select valor from t where clave='kit')), '1,5,1'::text);
reset role;
select pg_temp.igual('sin publicar no está en la tienda', (select count(*) from web.kits), 0::bigint);
delete from web.cambios_catalogo;
set local role authenticated;

-- 4. Publicado: aparece en web.kits y marca el catálogo
select public.guardar_kit((select valor from t where clave='kit'),'Instalación de lámpara','Todo para instalar una lámpara','https://ejemplo.co/lampara.jpg',true,true,1,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1},{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":5},{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":1}]') \g /dev/null
reset role;
select pg_temp.igual('publicado está en la tienda', (select componentes from web.kits where slug='instalacion-de-lampara'),
  '[{"cantidad":1,"producto_id":"b0000000-0000-0000-0000-000000000001"},{"cantidad":5,"producto_id":"b0000000-0000-0000-0000-000000000002"},{"cantidad":1,"producto_id":"b0000000-0000-0000-0000-000000000003"}]'::jsonb);
select pg_temp.igual('marca el catálogo para la tienda', (select count(*) from web.cambios_catalogo where etiqueta='catalogo'), 1::bigint);
select pg_temp.igual('la copia no lleva precios ni costos', (select count(*) from information_schema.columns where table_schema='web' and table_name='kits' and column_name ~ 'precio|costo|stock'), 0::bigint);
set local role authenticated;

-- 5. Otro kit con el mismo nombre recibe otra dirección
insert into t values ('kit2', public.guardar_kit(null,'Instalación de lámpara',null,null,true,false,2,'[{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":2}]'));
select pg_temp.igual('dirección con número', (select slug from public.kits where id = (select valor from t where clave='kit2')), 'instalacion-de-lampara-2'::text);

-- 6. Un producto desactivado saca el kit de la tienda; al activarlo vuelve
reset role;
update public.productos set activo = false where id = 'b0000000-0000-0000-0000-000000000002';
select pg_temp.igual('producto desactivado saca el kit', (select count(*) from web.kits), 0::bigint);
update public.productos set activo = true where id = 'b0000000-0000-0000-0000-000000000002';
select pg_temp.igual('producto activado lo devuelve', (select count(*) from web.kits), 1::bigint);
set local role authenticated;

-- 7. Quitar un producto y cambiar el nombre actualiza la copia
select public.guardar_kit((select valor from t where clave='kit'),'Kit lámpara',null,null,true,true,1,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":2},{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":1}]') \g /dev/null
reset role;
select pg_temp.igual('copia con los productos nuevos', (select componentes from web.kits),
  '[{"cantidad":2,"producto_id":"b0000000-0000-0000-0000-000000000003"},{"cantidad":1,"producto_id":"b0000000-0000-0000-0000-000000000001"}]'::jsonb);
select pg_temp.igual('dirección nueva por el nombre', (select slug from web.kits), 'kit-lampara'::text);
select pg_temp.igual('quedan 2 productos', (select count(*) from public.kit_productos where kit_id = (select valor from t where clave='kit')), 2::bigint);
set local role authenticated;

-- 8. Pausar lo saca; eliminar lo borra
select public.guardar_kit((select valor from t where clave='kit'),'Kit lámpara',null,null,false,true,1,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":2}]') \g /dev/null
reset role;
select pg_temp.igual('pausado no está en la tienda', (select count(*) from web.kits), 0::bigint);
set local role authenticated;
select public.guardar_kit((select valor from t where clave='kit'),'Kit lámpara',null,null,true,true,1,
  '[{"producto_id":"b0000000-0000-0000-0000-000000000003","cantidad":2}]') \g /dev/null
select public.eliminar_kit((select valor from t where clave='kit'));
reset role;
select pg_temp.igual('eliminado sale de la tienda', (select count(*) from web.kits), 0::bigint);
select pg_temp.igual('eliminado sin productos', (select count(*) from public.kit_productos where kit_id = (select valor from t where clave='kit')), 0::bigint);
select pg_temp.igual('sin errores de copia', (select count(*) from web_copia.errores where origen like 'kits%'), 0::bigint);

-- 9. La clave pública lee la copia y nada más
select pg_temp.igual('anon lee web.kits', has_table_privilege('anon','web.kits','select'), true);
select pg_temp.igual('anon no escribe web.kits', has_table_privilege('anon','web.kits','insert,update,delete'), false);
select pg_temp.igual('anon no lee public.kits', has_table_privilege('anon','public.kits','select'), false);
select pg_temp.igual('anon no guarda kits', has_function_privilege('anon','public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb)','execute'), false);
select pg_temp.igual('anon no refresca la copia', has_function_privilege('anon','web_copia.refrescar_kit(uuid)','execute'), false);
rollback;
