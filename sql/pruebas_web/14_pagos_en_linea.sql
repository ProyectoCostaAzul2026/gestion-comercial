-- Prueba local de sql/pagos_en_linea.sql. Corre en una transacción que termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
insert into public.pedidos_web(codigo, tipo, entrega, nombre, telefono, subtotal, total, items, autoriza_datos, texto_autorizacion, estado) values
 ('W-AAAAA','pedido','recoger','Ana','3001112233',49500,49500,'[]',true,'x','recibido'),
 ('W-BBBBB','pedido','recoger','Beto','3004445566',12000,12000,'[]',true,'x','aceptado'),
 ('W-CCCCC','cotizacion','recoger','Caro','3007778899',5000,5000,'[]',true,'x','cotizada');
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
create function pg_temp.pago(c text) returns text language sql security definer as $$ select pago_estado || '|' || coalesce(pago_monto::text, '') from public.pedidos_web where codigo = c $$;
create temp table r(clave text primary key, valor jsonb);
grant all on r to service_role;
grant execute on function pg_temp.pago(text) to service_role, authenticated;

select pg_temp.igual('la firma de los enlaces se creó en Vault', (select count(*) from vault.secrets where name = 'pagos_enlaces' and length(secret) = 64), 1::bigint);

-- 1. Permisos
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.falla('la app no prepara pagos', $$select public.preparar_pago_pedido('W-BBBBB','pruebas')$$, 'permission denied');
select pg_temp.falla('la app no anota eventos', $$select public.registrar_evento_pago('{}',true,'pruebas','x','t','aprobado',1,'CARD')$$, 'permission denied');
select pg_temp.falla('la app no lee los secretos', $$select public.secretos_pagos()$$, 'permission denied');
select pg_temp.falla('el empleado no guarda secretos', $$select public.guardar_secreto_pagos('wompi_eventos','test_events_abc')$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.falla('sin verificación en dos pasos', $$select public.guardar_secreto_pagos('wompi_eventos','test_events_abc123')$$, 'verificación en dos pasos');
-- Desde la migración cobros_mostrador, los pagos se configuran con la verificación en dos pasos
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.falla('secreto con otra forma', $$select public.guardar_secreto_pagos('wompi_eventos','hola')$$, 'no parece un secreto');
select public.guardar_secreto_pagos('wompi_eventos', 'test_events_abc123');
select public.guardar_secreto_pagos('wompi_integridad', 'test_integrity_xyz789');
select pg_temp.igual('el administrador ve qué secretos hay', (select string_agg(nombre, ',' order by nombre) from public.secretos_pagos_guardados()), 'pagos_enlaces,wompi_eventos,wompi_integridad');
select pg_temp.falla('llave pública con otra forma', $$update public.pagos_config set llave_publica = 'prv_test_x'$$, 'check constraint');
update public.pagos_config set llave_publica = 'pub_test_abc', activo = true;
reset role;

-- 2. Preparar el pago (servidor)
set local role service_role;
select pg_temp.igual('el servidor lee los secretos', public.secretos_pagos() ->> 'wompi_integridad', 'test_integrity_xyz789');
select pg_temp.igual('pedido sin aceptar no se paga', (public.preparar_pago_pedido('W-AAAAA','pruebas') ->> 'ok'), 'false');
select pg_temp.igual('una cotización no se paga', (public.preparar_pago_pedido('W-CCCCC','pruebas') ->> 'ok'), 'false');
select pg_temp.igual('pedido inexistente', (public.preparar_pago_pedido('W-ZZZZZ','pruebas') ->> 'mensaje'), 'No encontramos ese pedido.');
insert into r values ('p1', public.preparar_pago_pedido('W-BBBBB','pruebas'));
select pg_temp.igual('pedido aceptado: monto en centavos de la base', ((select valor from r where clave = 'p1') ->> 'monto_centavos'), '1200000');
select pg_temp.igual('referencia con el código', ((select valor from r where clave = 'p1') ->> 'referencia') like 'W-BBBBB-%', true);

-- 3. Eventos
select pg_temp.igual('firma no válida no cambia nada', public.registrar_evento_pago('{}', false, 'pruebas', (select valor ->> 'referencia' from r where clave = 'p1'), 't1', 'aprobado', 1200000, 'CARD'), 'firma no válida');
select pg_temp.igual('sigue sin pago', pg_temp.pago('W-BBBBB'), 'sin_pago|');
select pg_temp.igual('monto distinto', public.registrar_evento_pago('{}', true, 'pruebas', (select valor ->> 'referencia' from r where clave = 'p1'), 't1', 'aprobado', 100, 'CARD'), 'monto distinto al del pedido');
select pg_temp.igual('queda con error', pg_temp.pago('W-BBBBB'), 'error|');
select pg_temp.igual('referencia desconocida', public.registrar_evento_pago('{}', true, 'pruebas', 'W-BBBBB-000000', 't1', 'aprobado', 1200000, 'CARD'), 'referencia desconocida');
select pg_temp.igual('aprobado', public.registrar_evento_pago('{}', true, 'pruebas', (select valor ->> 'referencia' from r where clave = 'p1'), 't1', 'aprobado', 1200000, 'CARD'), 'ok');
select pg_temp.igual('pagado con su monto', pg_temp.pago('W-BBBBB'), 'aprobado|12000.00');
select pg_temp.igual('un rechazo tardío no tumba el aprobado', public.registrar_evento_pago('{}', true, 'pruebas', (select valor ->> 'referencia' from r where clave = 'p1'), 't2', 'rechazado', 1200000, 'CARD'), 'ya estaba aprobado');
select pg_temp.igual('ya pagado no se vuelve a cobrar', (public.preparar_pago_pedido('W-BBBBB','pruebas') ->> 'pagado'), 'true');
select pg_temp.igual('se anotan todos los eventos', (select count(*) from public.pagos_eventos), 5::bigint);
reset role;

-- 4. Lectura
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado no ve los eventos', (select count(*) from public.pagos_eventos), 0::bigint);
reset role;
set local role anon;
select pg_temp.falla('anon no lee la configuración', $$select * from public.pagos_config$$, 'permission denied');
reset role;
rollback;
