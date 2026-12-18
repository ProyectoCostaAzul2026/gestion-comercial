-- Prueba local de sql/factura_electronica_emision.sql (con lo anterior ya aplicado y el Vault de mentiras de
-- 00_base_supabase.sql). Corre en una transacción que termina en rollback: no deja nada. Cada caso avisa "ok ..." y
-- cualquier resultado inesperado corta con "FALLA ...". La base local no tiene devolver_productos ni anular_venta: la
-- devolución y la anulación se simulan escribiendo directo como dueño de la base.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Eléctricos');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Lámpara'),('f0000000-0000-0000-0000-000000000002','Cable');
insert into public.productos(id, nombre, codigo, unidad_medida, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id, tiene_iva, porcentaje_iva) values
 ('b0000000-0000-0000-0000-000000000001','Lámpara LED','LAM-0001','Unidad',25000,15000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001', true, 19),
 ('b0000000-0000-0000-0000-000000000002','Cable 12','CAB-0002','Metro',2000,1200,500,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002', false, 0);
insert into public.clientes(id, nombre, telefono, nit_cc, es_cliente_generico) values
 ('c0000000-0000-0000-0000-00000000000a','Cliente Con Documento','3009998888','1.020.304.050',false),
 ('c0000000-0000-0000-0000-00000000000b','Cliente Sin Documento','3101112222',null,false),
 ('c0000000-0000-0000-0000-00000000000c','Cliente General',null,'222222222222',true);

create temp table t(clave text primary key, valor uuid);
grant all on t to authenticated, service_role;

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
-- Lecturas como dueño de la base
create function pg_temp.fe(clave text) returns public.facturas_electronicas language sql security definer as $$
  select f.* from public.facturas_electronicas f join t on t.valor = f.id where t.clave = $1 $$;
create function pg_temp.siguiente(tipo text) returns bigint language sql security definer as $$
  select siguiente from public.facturacion_resoluciones where ambiente = 'pruebas' and tipo = $1 and activa $$;
grant execute on function pg_temp.fe(text), pg_temp.siguiente(text) to authenticated, service_role;
\set dos_lamparas_cable '[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":2,"precio_unitario":25000},{"producto_id":"b0000000-0000-0000-0000-000000000002","cantidad":3,"precio_unitario":2000}]'

-- 1. Secretos
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('empleado no guarda secretos', $$select public.guardar_secreto_facturacion('fe_software_pin','12345')$$, 'Solo un administrador');
select pg_temp.igual('empleado no ve qué secretos hay', (select count(*) from public.secretos_facturacion_guardados()), 0::bigint);
select pg_temp.falla('la app no lee los secretos', $$select public.secretos_facturacion()$$, 'permission denied');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select public.guardar_secreto_facturacion('fe_software_pin', '12345');
select public.guardar_secreto_facturacion('fe_software_pin', '54321');
select public.guardar_secreto_facturacion('siigo_usuario', 'usuario@prueba');
select pg_temp.falla('nombre de secreto no permitido', $$select public.guardar_secreto_facturacion('otra_cosa','x')$$, 'Dato no válido');
select pg_temp.igual('admin ve los nombres guardados', (select string_agg(nombre, ',' order by nombre) from public.secretos_facturacion_guardados()), 'fe_software_pin,siigo_usuario');
select public.guardar_secreto_facturacion('siigo_usuario', '');
reset role;
set local role service_role;
select pg_temp.igual('el servidor lee el secreto actualizado', public.secretos_facturacion() ->> 'fe_software_pin', '54321');
select pg_temp.igual('vaciar un secreto lo borra', public.secretos_facturacion() ? 'siigo_usuario', false);
reset role;

-- 2. Configuración y numeración
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('empleado lee la configuración', (select conector from public.facturacion_config), 'simulado');
update public.facturacion_config set conector = 'dian';
select pg_temp.igual('empleado no cambia la configuración', (select conector from public.facturacion_config), 'simulado');
select pg_temp.falla('empleado no crea numeraciones', $$insert into public.facturacion_resoluciones(ambiente, tipo, prefijo, resolucion, vigente_desde, vigente_hasta, desde, hasta, siguiente) values ('pruebas','factura','PRUE','1','2026-01-01','2030-12-31',1,1000,1)$$, 'row-level security');
insert into t values ('v1', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
select pg_temp.falla('sin numeración no factura', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'v1')), 'Falta la numeración de facturas de pruebas');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('prefijo de más de 4 letras', $$insert into public.facturacion_resoluciones(ambiente, tipo, prefijo, resolucion, vigente_desde, vigente_hasta, desde, hasta, siguiente) values ('pruebas','factura','PRUEB','1','2026-01-01','2030-12-31',1,1000,1)$$, 'check constraint');
select pg_temp.falla('resolución sin vigencia', $$insert into public.facturacion_resoluciones(ambiente, tipo, prefijo, desde, hasta, siguiente) values ('pruebas','factura','PRUE',1,1000,1)$$, 'check constraint');
insert into public.facturacion_resoluciones(ambiente, tipo, prefijo, resolucion, fecha_resolucion, vigente_desde, vigente_hasta, desde, hasta, siguiente)
values ('pruebas','factura','PRUE','18760000001','2026-01-01','2026-01-01','2030-12-31',1,3,1),
       ('pruebas','nota_credito','NC',null,null,null,null,1,100000,1);
select pg_temp.falla('dos numeraciones activas del mismo tipo', $$insert into public.facturacion_resoluciones(ambiente, tipo, prefijo, desde, hasta, siguiente) values ('pruebas','nota_credito','NCB',1,10,1)$$, 'duplicate key');
update public.facturacion_config set emisor = '{"razon_social":"Prueba"}', software_id = 'abc';
select pg_temp.igual('admin cambia la configuración', (select software_id from public.facturacion_config), 'abc');

-- 3. Preparar factura (vendedor)
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('vg', public.registrar_venta('c0000000-0000-0000-0000-00000000000c','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
insert into t values ('vs', public.registrar_venta('c0000000-0000-0000-0000-00000000000b','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
select pg_temp.falla('cliente general no factura', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'vg')), 'cliente general');
select pg_temp.falla('cliente sin documento no factura', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'vs')), 'número de documento');
insert into t values ('f1', public.preparar_factura_electronica((select valor from t where clave = 'v1')));
select pg_temp.igual('primer número', ((pg_temp.fe('f1')).numero_completo), 'PRUE1');
select pg_temp.igual('estado pendiente', ((pg_temp.fe('f1')).estado), 'pendiente');
select pg_temp.igual('total de la venta', ((pg_temp.fe('f1')).total), 56000.00::numeric);
select pg_temp.igual('foto: dos líneas', jsonb_array_length((pg_temp.fe('f1')).documento -> 'items'), 2);
select pg_temp.igual('foto: IVA de la lámpara', ((pg_temp.fe('f1')).documento -> 'items' -> 0 ->> 'iva_porcentaje')::numeric + ((pg_temp.fe('f1')).documento -> 'items' -> 1 ->> 'iva_porcentaje')::numeric, 19::numeric);
select pg_temp.igual('foto: documento del cliente', (pg_temp.fe('f1')).documento -> 'cliente' ->> 'nit_cc', '1.020.304.050');
select pg_temp.igual('el consecutivo avanza', pg_temp.siguiente('factura'), 2::bigint);
select pg_temp.igual('otra vez la misma venta: mismo número', public.preparar_factura_electronica((select valor from t where clave = 'v1')), (select valor from t where clave = 'f1'));
select pg_temp.igual('no gasta otro número', pg_temp.siguiente('factura'), 2::bigint);
select pg_temp.igual('la venta queda marcada', (select factura_electronica from public.ventas where id = (select valor from t where clave = 'v1')), true);
update public.facturas_electronicas set estado = 'aceptada';
select pg_temp.igual('nadie cambia una factura directo', ((pg_temp.fe('f1')).estado), 'pendiente');
select pg_temp.falla('la app no anota resultados', format($$select public.registrar_resultado_factura(%L,'aceptada','x','<x/>',now(),null,null)$$, (select valor from t where clave = 'f1')), 'permission denied');
reset role;

-- 4. Resultado (servidor)
set local role service_role;
select public.registrar_resultado_factura((select valor from t where clave = 'f1'), 'rechazada', null, '<Invoice/>', now(), '{"x":1}', '["Regla FAD06"]');
select pg_temp.igual('rechazada con mensaje', ((pg_temp.fe('f1')).mensajes ->> 0), 'Regla FAD06');
select public.registrar_resultado_factura((select valor from t where clave = 'f1'), 'aceptada', repeat('a', 96), '<Invoice/>', now(), null, '[]');
select pg_temp.igual('aceptada con CUFE y dos intentos', ((pg_temp.fe('f1')).estado, (pg_temp.fe('f1')).intentos, length((pg_temp.fe('f1')).cufe))::text, '(aceptada,2,96)');
select pg_temp.falla('una aceptada ya no cambia', format($$select public.registrar_resultado_factura(%L,'rechazada',null,null,null,null,null)$$, (select valor from t where clave = 'f1')), 'ya fue aceptada');
reset role;

-- 5. Numeración agotada y vencida
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('v2', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
insert into t values ('v3', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
insert into t values ('v4', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'dos_lamparas_cable', pg_temp.pago(56000)));
insert into t values ('f2', public.preparar_factura_electronica((select valor from t where clave = 'v2')));
insert into t values ('f3', public.preparar_factura_electronica((select valor from t where clave = 'v3')));
select pg_temp.falla('numeración agotada', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'v4')), 'Se acabó la numeración');
reset role;
set local role service_role;
select pg_temp.falla('estado inventado', format($$select public.registrar_resultado_factura(%L,'pagada',null,null,null,null,null)$$, (select valor from t where clave = 'f2')), 'check constraint');
reset role;
update public.facturacion_resoluciones set hasta = 10, vigente_hasta = '2026-01-31' where tipo = 'factura';
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('resolución vencida', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'v4')), 'no está vigente');
reset role;
update public.facturacion_resoluciones set vigente_hasta = '2030-12-31' where tipo = 'factura';

-- 6. Notas crédito
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('empleado no hace notas', format('select public.preparar_nota_credito(%L)', (select valor from t where clave = 'f1')), 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('factura sin aceptar', format('select public.preparar_nota_credito(%L)', (select valor from t where clave = 'f2')), 'no está aceptada');
select pg_temp.falla('anulación de una venta vigente', format('select public.preparar_nota_credito(%L)', (select valor from t where clave = 'f1')), 'no está anulada');
reset role;
-- Devolución de una lámpara (simulada)
insert into public.devoluciones(id, venta_id, tipo, observacion, monto_devuelto) values ('d0000000-0000-0000-0000-000000000001', (select valor from t where clave = 'v1'), 'parcial', 'prueba', 25000);
insert into public.devolucion_items(devolucion_id, venta_item_id, producto_id, nombre_producto, cantidad, precio_unitario, subtotal_devuelto)
select 'd0000000-0000-0000-0000-000000000001', i.id, i.producto_id, i.nombre_producto, 1, 25000, 25000 from public.venta_items i
 where i.venta_id = (select valor from t where clave = 'v1') and i.producto_id = 'b0000000-0000-0000-0000-000000000001';
insert into public.devoluciones(id, venta_id, tipo, observacion, monto_devuelto) values ('d0000000-0000-0000-0000-000000000002', (select valor from t where clave = 'v2'), 'parcial', 'otra venta', 2000);
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('devolución de otra venta', format($$select public.preparar_nota_credito(%L, 'd0000000-0000-0000-0000-000000000002')$$, (select valor from t where clave = 'f1')), 'no es de esta venta');
insert into t values ('n1', public.preparar_nota_credito((select valor from t where clave = 'f1'), 'd0000000-0000-0000-0000-000000000001'));
select pg_temp.igual('nota por la devolución', ((pg_temp.fe('n1')).numero_completo, (pg_temp.fe('n1')).total, (pg_temp.fe('n1')).motivo_codigo)::text, '(NC1,25000.00,1)');
select pg_temp.igual('la nota apunta a la factura', (pg_temp.fe('n1')).documento -> 'referencia' ->> 'numero', 'PRUE1');
select pg_temp.igual('la misma devolución: la misma nota', public.preparar_nota_credito((select valor from t where clave = 'f1'), 'd0000000-0000-0000-0000-000000000001'), (select valor from t where clave = 'n1'));
reset role;
update public.ventas set estado = 'anulada' where id = (select valor from t where clave = 'v1');
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
insert into t values ('n2', public.preparar_nota_credito((select valor from t where clave = 'f1')));
select pg_temp.igual('anulación por lo que queda', ((pg_temp.fe('n2')).total, (pg_temp.fe('n2')).motivo_codigo, (pg_temp.fe('n2')).numero_completo)::text, '(31000.00,2,NC2)');
select pg_temp.falla('factura inexistente', $$select public.preparar_nota_credito(gen_random_uuid())$$, 'no existe');
select pg_temp.igual('la anulación no se repite', public.preparar_nota_credito((select valor from t where clave = 'f1')), (select valor from t where clave = 'n2'));
select pg_temp.falla('venta anulada no factura', format('select public.preparar_factura_electronica(%L)', (select valor from t where clave = 'v1')), 'anulada');

-- 7. Borrar las facturas simuladas
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('empleado no borra', $$select public.borrar_facturas_simuladas()$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('borra las tres facturas simuladas', public.borrar_facturas_simuladas(), 3);
select pg_temp.igual('no quedan facturas', (select count(*) from public.facturas_electronicas), 0::bigint);
select pg_temp.igual('la numeración de pruebas vuelve al inicio', (pg_temp.siguiente('factura'), pg_temp.siguiente('nota_credito'))::text, '(1,1)');
reset role;

-- 8. La clave pública no ve nada de esto
set local role anon;
select pg_temp.falla('anon no lee la configuración', $$select * from public.facturacion_config$$, 'permission denied');
select pg_temp.falla('anon no lee facturas', $$select * from public.facturas_electronicas$$, 'permission denied');
select pg_temp.falla('anon no prepara facturas', $$select public.preparar_factura_electronica(gen_random_uuid())$$, 'permission denied');
reset role;

rollback;
