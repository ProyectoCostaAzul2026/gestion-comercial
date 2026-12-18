-- Prueba local de sql/pedidos_clave_cliente.sql (con pagos_en_linea). Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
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
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Plomería');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Tubo PVC');
insert into public.productos(id, nombre, codigo, unidad_medida, marca, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('a0000000-0000-0000-0000-000000000001','Tubo PVC','TUB-0001','1/2 Pulgada','Pavco',1000,600,5,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001');
-- Claves de prueba (en la tienda son 32 bytes al azar en base64url)
\set clave1 'clave-de-prueba-uno-0123456789abcdefghijklmn'
\set clave2 'clave-de-prueba-dos-0123456789abcdefghijklmn'
select encode(extensions.digest(:'clave1', 'sha256'), 'hex') as h1, encode(extensions.digest(:'clave2', 'sha256'), 'hex') as h2 \gset

-- 1. El buzón lleva la huella hasta pedidos_web y no queda en el buzón
set local role anon;
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion, clave_hash) values
 ('W-QQQQ2','Ana','3001112233','[{"producto_id":"a0000000-0000-0000-0000-000000000001","modo":"u","cantidad":3}]',true,'x', :'h1');
insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion, clave_hash) values
 ('W-QQQQ3','Beto','3004445566','[{"producto_id":"a0000000-0000-0000-0000-000000000001","modo":"u","cantidad":9}]',true,'x', :'h2'),
 ('W-QQQQ4','Caro','3007778899','[{"producto_id":"a0000000-0000-0000-0000-000000000001","modo":"u","cantidad":1}]',true,'x', null);
select pg_temp.falla('huella con otra forma', $$insert into web.pedidos(codigo, nombre, telefono, items, autoriza_datos, texto_autorizacion, clave_hash) values ('W-QQQQ5','Xavier','3001112233','[{"producto_id":"a0000000-0000-0000-0000-000000000001","modo":"u","cantidad":1}]',true,'x','abc')$$, 'check');
select pg_temp.falla('anon no lee la huella', $$select clave_hash from public.pedidos_web$$, 'permission denied');
reset role;
select pg_temp.igual('la huella llegó al pedido', (select clave_hash from public.pedidos_web where codigo = 'W-QQQQ2'), :'h1');
select pg_temp.igual('en una inserción de varias filas cada una lleva la suya', (select (select clave_hash from public.pedidos_web where codigo = 'W-QQQQ3') = :'h2' and (select clave_hash from public.pedidos_web where codigo = 'W-QQQQ4') is null), true);
select pg_temp.igual('el buzón queda vacío', (select count(*) from web.pedidos), 0::bigint);
select pg_temp.igual('la variable de la transacción queda limpia', coalesce(current_setting('costa.clave_pedido', true), ''), '');

-- 2. La app y el público no consultan con clave; el servidor sí
set local role authenticated;
select pg_temp.falla('la app no consulta con clave', format('select public.estado_pedidos_cliente(%L)', jsonb_build_array(jsonb_build_object('codigo','W-QQQQ2','clave',:'clave1'))), 'permission denied');
reset role;
set local role anon;
select pg_temp.falla('anon no paga con clave', $$select public.verificar_pago_cliente('W-QQQQ2','x')$$, 'permission denied');
reset role;
set local role service_role;
select pg_temp.igual('con la clave ve su pedido, sin datos personales',
  (select (e ->> 'codigo', e ->> 'estado', e ? 'nombre', e ? 'telefono', (e ->> 'pagable')::boolean)::text from jsonb_array_elements(public.estado_pedidos_cliente(jsonb_build_array(jsonb_build_object('codigo','W-QQQQ2','clave',:'clave1'))) ) e),
  '(W-QQQQ2,recibido,f,f,t)');
select pg_temp.igual('con otra clave no ve nada', jsonb_array_length(public.estado_pedidos_cliente(jsonb_build_array(jsonb_build_object('codigo','W-QQQQ2','clave',:'clave2')))), 0);
select pg_temp.igual('sin clave guardada no se consulta', jsonb_array_length(public.estado_pedidos_cliente(jsonb_build_array(jsonb_build_object('codigo','W-QQQQ4','clave','')))), 0);
select pg_temp.falla('lista muy larga', format('select public.estado_pedidos_cliente(%L)', (select jsonb_agg(jsonb_build_object('codigo','W-X','clave','x')) from generate_series(1,51))), 'no válida');

-- 3. Pagar al enviar
select pg_temp.igual('pedido recogido con existencias: se paga ya', public.verificar_pago_cliente('W-QQQQ2', :'clave1') ->> 'ok', 'true');
select pg_temp.igual('clave equivocada', public.verificar_pago_cliente('W-QQQQ2', :'clave2') ->> 'ok', 'false');
select pg_temp.igual('sin existencias suficientes: espera la revisión', public.verificar_pago_cliente('W-QQQQ3', :'clave2') ->> 'estado', 'esperar');
select pg_temp.igual('preparar_pago acepta el recién recibido pagable', public.preparar_pago_pedido('W-QQQQ2','pruebas') ->> 'ok', 'true');
select pg_temp.igual('y rechaza el que espera revisión', public.preparar_pago_pedido('W-QQQQ3','pruebas') ->> 'ok', 'false');
select pg_temp.igual('sin clave no hay pago inmediato', public.preparar_pago_pedido('W-QQQQ4','pruebas') ->> 'ok', 'false');
reset role;
update public.pedidos_web set creado_en = now() - interval '3 hours' where codigo = 'W-QQQQ2';
set local role service_role;
select pg_temp.igual('después de 2 horas espera la revisión', public.verificar_pago_cliente('W-QQQQ2', :'clave1') ->> 'estado', 'esperar');
reset role;
update public.pedidos_web set estado = 'aceptado' where codigo in ('W-QQQQ2', 'W-QQQQ4');
set local role service_role;
select pg_temp.igual('aceptado: se paga como siempre', public.verificar_pago_cliente('W-QQQQ2', :'clave1') ->> 'ok', 'true');
select pg_temp.igual('aceptado sin clave: el enlace por WhatsApp sigue sirviendo', public.preparar_pago_pedido('W-QQQQ4','pruebas') ->> 'ok', 'true');
reset role;
update public.productos set activo = false where id = 'a0000000-0000-0000-0000-000000000001';
update public.pedidos_web set estado = 'recibido', creado_en = now() where codigo = 'W-QQQQ2';
set local role service_role;
select pg_temp.igual('producto desactivado: espera la revisión', public.verificar_pago_cliente('W-QQQQ2', :'clave1') ->> 'estado', 'esperar');
reset role;
update public.pedidos_web set pago_estado = 'aprobado' where codigo = 'W-QQQQ2';
set local role service_role;
select pg_temp.igual('ya pagado', public.verificar_pago_cliente('W-QQQQ2', :'clave1') ->> 'estado', 'pagado');
reset role;
rollback;
