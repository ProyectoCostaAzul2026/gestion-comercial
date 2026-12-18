-- Prueba local de sql/cobros_mostrador.sql (con pagos_en_linea ya aplicada). Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local'),('44444444-4444-4444-4444-444444444444','inactivo@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true),('44444444-4444-4444-4444-444444444444','Inactivo','empleado',false);
insert into public.categorias_producto(id, nombre) values ('e0000000-0000-0000-0000-000000000001','Eléctricos');
insert into public.producto_familias(id, nombre_base) values ('f0000000-0000-0000-0000-000000000001','Lámpara');
insert into public.productos(id, nombre, codigo, unidad_medida, precio_venta, precio_costo_base, stock_almacen, categoria_id, familia_id) values
 ('b0000000-0000-0000-0000-000000000001','Lámpara LED','LAM-0001','Unidad',25000,15000,50,'e0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001');
insert into public.clientes(id, nombre, es_cliente_generico) values ('c0000000-0000-0000-0000-00000000000a','Cliente A',false);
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
create function pg_temp.cobro(c text) returns public.cobros_mostrador language sql security definer as $$
  select m.* from public.cobros_mostrador m join t on t.valor = m.id where t.clave = c $$;
grant execute on function pg_temp.cobro(text) to authenticated, service_role;
\set dos_lamparas '[{"producto_id":"b0000000-0000-0000-0000-000000000001","cantidad":2,"precio_unitario":25000}]'

-- 1. Crear cobros
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('Wompi sin configurar', $$select public.crear_cobro_mostrador('wompi', 50000)$$, 'no está disponible');
reset role;
-- QR fijos: solo imágenes del almacenamiento propio
select pg_temp.falla('QR de otra web', $$update public.pagos_config set qr_fijos = '[{"medio":"nequi","imagen_url":"https://otra.com/qr.png"}]'$$, 'qr_fijos_validos');
select pg_temp.falla('QR repetido', $$update public.pagos_config set qr_fijos = '[{"medio":"nequi","imagen_url":"https://abc.supabase.co/storage/v1/object/public/imagenes/negocio/a.webp"},{"medio":"nequi","imagen_url":"https://abc.supabase.co/storage/v1/object/public/imagenes/negocio/b.webp"}]'$$, 'qr_fijos_validos');
select pg_temp.falla('QR con clave extra', $$update public.pagos_config set qr_fijos = '[{"medio":"nequi","imagen_url":"https://abc.supabase.co/storage/v1/object/public/imagenes/negocio/a.webp","x":"y"}]'$$, 'qr_fijos_validos');
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('QR fijo sin cargar', $$select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi')$$, 'No hay QR fijo de nequi');
reset role;
update public.pagos_config set qr_fijos = '[{"medio":"nequi","nombre":"Nequi Negocios","imagen_url":"https://abc.supabase.co/storage/v1/object/public/imagenes/negocio/qr-nequi.webp"}]';
select pg_temp.igual('QR propio guardado', (select jsonb_array_length(qr_fijos) from public.pagos_config), 1);
update public.pagos_config set llave_publica = 'pub_test_abc', activo = true;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('w1', (public.crear_cobro_mostrador('wompi', 50000)).id);
select pg_temp.igual('cobro Wompi pendiente en pruebas', ((pg_temp.cobro('w1')).estado, (pg_temp.cobro('w1')).ambiente, (pg_temp.cobro('w1')).referencia like 'M-%')::text, '(pendiente,pruebas,t)');
select pg_temp.igual('vence a los 10 minutos', (select (vence_en - creado_en) = interval '10 minutes' from public.cobros_mostrador where id = (select valor from t where clave = 'w1')), true);
insert into t values ('q1', (public.crear_cobro_mostrador('qr_fijo', 50000, 'nequi')).id);
select pg_temp.falla('QR fijo sin medio', $$select public.crear_cobro_mostrador('qr_fijo', 1000)$$, 'Nequi o de DaviPlata');
select pg_temp.falla('monto negativo', $$select public.crear_cobro_mostrador('qr_fijo', -5, 'nequi')$$, 'Monto no válido');
select pg_temp.falla('monto exagerado', $$select public.crear_cobro_mostrador('qr_fijo', 30000000, 'nequi')$$, 'Monto no válido');
select pg_temp.falla('nadie cambia un cobro directo', $$update public.cobros_mostrador set estado = 'aprobado'$$, 'permission denied');
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.falla('un inactivo no cobra', $$select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi')$$, 'usuario activo');
select pg_temp.igual('un inactivo no ve cobros', (select count(*) from public.cobros_mostrador), 0::bigint);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi');
select pg_temp.falla('DaviPlata sin QR cargado', $$select public.crear_cobro_mostrador('qr_fijo', 1000, 'daviplata')$$, 'No hay QR fijo de daviplata');
select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi');
select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi');
select pg_temp.falla('máximo 5 cobros abiertos', $$select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi')$$, '5 cobros abiertos');

-- 2. Confirmar a mano solo el QR fijo
select pg_temp.falla('Wompi no se confirma a mano', format('select public.confirmar_cobro_manual(%L)', (select valor from t where clave = 'w1')), 'Solo se confirma a mano');
select public.confirmar_cobro_manual((select valor from t where clave = 'q1'), 'Visto en Nequi Negocios');
select pg_temp.igual('QR fijo confirmado a nombre de quien atiende', ((pg_temp.cobro('q1')).estado, (pg_temp.cobro('q1')).confirmado_por)::text, '(confirmado_manual,33333333-3333-3333-3333-333333333333)');
select pg_temp.falla('no se confirma dos veces', format('select public.confirmar_cobro_manual(%L)', (select valor from t where clave = 'q1')), 'Solo se confirma a mano');
reset role;

-- 3. Evento firmado de Wompi
set local role service_role;
select pg_temp.igual('firma no válida no confirma', public.registrar_evento_pago('{}', false, 'pruebas', (pg_temp.cobro('w1')).referencia, 'tx1', 'aprobado', 5000000, 'NEQUI'), 'firma no válida');
select pg_temp.igual('monto distinto', public.registrar_evento_pago('{}', true, 'pruebas', (pg_temp.cobro('w1')).referencia, 'tx1', 'aprobado', 100, 'NEQUI'), 'monto distinto al del cobro');
select pg_temp.igual('queda con error', (pg_temp.cobro('w1')).estado, 'error');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('w2', (public.crear_cobro_mostrador('wompi', 50000)).id);
reset role;
set local role service_role;
select pg_temp.igual('aprobado por Wompi', public.registrar_evento_pago('{}', true, 'pruebas', (pg_temp.cobro('w2')).referencia, 'tx2', 'aprobado', 5000000, 'NEQUI'), 'ok');
select pg_temp.igual('con su método', ((pg_temp.cobro('w2')).estado, (pg_temp.cobro('w2')).metodo)::text, '(aprobado,NEQUI)');
select pg_temp.igual('un rechazo tardío no tumba el aprobado', public.registrar_evento_pago('{}', true, 'pruebas', (pg_temp.cobro('w2')).referencia, 'tx3', 'rechazado', 5000000, 'NEQUI'), 'ya estaba aprobado');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('w3', (public.crear_cobro_mostrador('wompi', 1000)).id);
select public.cancelar_cobro_mostrador((select valor from t where clave = 'w3'));
reset role;
set local role service_role;
select pg_temp.igual('pagó después de cancelar: no se pierde', public.registrar_evento_pago('{}', true, 'pruebas', (pg_temp.cobro('w3')).referencia, 'tx4', 'aprobado', 100000, 'CARD'), 'ok tarde');
select pg_temp.igual('queda para revisar', (pg_temp.cobro('w3')).nota like 'Pagado después de cancelado%', true);
select pg_temp.igual('los pedidos web siguen igual', public.registrar_evento_pago('{}', true, 'pruebas', 'W-ZZZZZ-1', 'tx5', 'aprobado', 100, 'CARD'), 'referencia desconocida');
reset role;

-- 4. Venta del cobro
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
insert into t values ('v1', public.registrar_venta('c0000000-0000-0000-0000-00000000000a','contado', :'dos_lamparas', '[{"metodo":"tarjeta","monto":50000}]'));
select public.vincular_venta_cobro((select valor from t where clave = 'w2'), (select valor from t where clave = 'v1'));
select pg_temp.igual('venta vinculada', (pg_temp.cobro('w2')).venta_id, (select valor from t where clave = 'v1'));
select pg_temp.falla('no se vincula dos veces', format('select public.vincular_venta_cobro(%L, %L)', (select valor from t where clave = 'w2'), (select valor from t where clave = 'v1')), 'ya tiene venta');
select pg_temp.falla('total distinto', format('select public.vincular_venta_cobro(%L, %L)', (select valor from t where clave = 'w3'), (select valor from t where clave = 'v1')), 'no coincide');

-- 5. Verificación en dos pasos para la configuración de pagos
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal1"}', true) \g /dev/null
select pg_temp.falla('secreto sin dos pasos', $$select public.guardar_secreto_pagos('wompi_eventos','test_events_abc')$$, 'verificación en dos pasos');
update public.pagos_config set activo = false;
select pg_temp.igual('configuración sin dos pasos: no cambia', (select activo from public.pagos_config), true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select public.guardar_secreto_pagos('wompi_eventos','test_events_abc');
update public.pagos_config set activo = false;
select pg_temp.igual('con dos pasos sí cambia', (select activo from public.pagos_config), false);
reset role;
set local role anon;
select pg_temp.falla('anon no crea cobros', $$select public.crear_cobro_mostrador('qr_fijo', 1000, 'nequi')$$, 'permission denied');
reset role;
select pg_temp.igual('tarea de vencimiento programada', (select count(*) from cron.job where jobname = 'vencer-cobros-mostrador'), 1::bigint);
rollback;
