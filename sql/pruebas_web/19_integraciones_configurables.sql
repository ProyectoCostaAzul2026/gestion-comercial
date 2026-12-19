-- Prueba local de sql/integraciones_configurables.sql. Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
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

-- 1. WhatsApp
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.igual('el empleado no ve la conexión', (select count(*) from public.whatsapp_conexion), 0::bigint);
select pg_temp.falla('el empleado no guarda secretos', $$select public.guardar_secreto_whatsapp('whatsapp_token','EAAGabcdefghijklmnopqrstuvwxyz')$$, 'Solo un administrador');
select pg_temp.falla('la app no lee los secretos', $$select public.secretos_whatsapp()$$, 'permission denied');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal1"}', true) \g /dev/null
select pg_temp.falla('sin dos pasos no guarda secretos', $$select public.guardar_secreto_whatsapp('whatsapp_token','EAAGabcdefghijklmnopqrstuvwxyz')$$, 'verificación en dos pasos');
update public.whatsapp_conexion set conectado = true;
select pg_temp.igual('sin dos pasos no se enciende', (select conectado from public.whatsapp_conexion), false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select pg_temp.falla('nombre no válido', $$select public.guardar_secreto_whatsapp('otro','EAAGabcdefghijklmnopqrstuvwxyz')$$, 'no válido');
select pg_temp.falla('valor corto', $$select public.guardar_secreto_whatsapp('whatsapp_token','corto')$$, 'no parece válido');
select pg_temp.falla('valor con espacios', $$select public.guardar_secreto_whatsapp('whatsapp_token','EAAG abcdefghijklmnopqrstuvwxyz')$$, 'no parece válido');
select public.guardar_secreto_whatsapp('whatsapp_token', '  EAAGabcdefghijklmnopqrstuvwxyz  ');
select public.guardar_secreto_whatsapp('whatsapp_token_verificacion', 'frase-larga-de-verificacion-2026');
select pg_temp.igual('el administrador ve qué guardó, sin valores', (select string_agg(nombre, ',' order by nombre) from public.secretos_whatsapp_guardados()), 'whatsapp_token,whatsapp_token_verificacion');
update public.whatsapp_conexion set conectado = true, telefono_id = '123456789012345';
select pg_temp.igual('con dos pasos se enciende y queda su nombre', (select (conectado, telefono_id, actualizado_por)::text from public.whatsapp_conexion), '(t,123456789012345,11111111-1111-1111-1111-111111111111)');
select pg_temp.falla('identificador raro', $$update public.whatsapp_conexion set telefono_id = 'abc'$$, 'check');
select pg_temp.falla('no se crea otro registro', $$insert into public.whatsapp_conexion (id) values (true)$$, 'permission denied');
reset role;
set local role service_role;
select pg_temp.igual('el servidor lee los secretos sin espacios', (select (s ->> 'whatsapp_token') from public.secretos_whatsapp() s), 'EAAGabcdefghijklmnopqrstuvwxyz');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
select public.guardar_secreto_whatsapp('whatsapp_token', '');
select pg_temp.igual('vacío borra el secreto', (select count(*) from public.secretos_whatsapp_guardados() where nombre = 'whatsapp_token'), 0::bigint);

-- 2. Factura: encender el envío real exige dos pasos
select set_config('request.jwt.claims', '{"aal":"aal1"}', true) \g /dev/null
select pg_temp.falla('sin dos pasos no enciende la DIAN', $$update public.facturacion_config set dian_activa = true$$, 'verificación en dos pasos');
update public.facturacion_config set emitir_al_vender = false;
select pg_temp.igual('lo demás de la factura se cambia sin dos pasos', (select emitir_al_vender from public.facturacion_config), false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true) \g /dev/null
update public.facturacion_config set dian_activa = true;
select pg_temp.igual('con dos pasos se enciende', (select dian_activa from public.facturacion_config), true);

-- 3. Cuentas de clientes: solo valores públicos válidos y llegan a web.negocio
-- (en la base local configuracion_negocio solo tiene la política de lectura: se cambia como dueño)
reset role;
select pg_temp.falla('dirección de otro sitio', $$update public.configuracion_negocio set cuentas_clientes = '{"url":"https://malo.example.com"}'$$, 'cuentas_clientes_validas');
select pg_temp.falla('una clave secreta no entra', $$update public.configuracion_negocio set cuentas_clientes = '{"clave_publicable":"sb_secret_abcdefghijklmnop"}'$$, 'cuentas_clientes_validas');
select pg_temp.falla('campos extra no entran', $$update public.configuracion_negocio set cuentas_clientes = '{"otra":"cosa"}'$$, 'cuentas_clientes_validas');
update public.configuracion_negocio set cuentas_clientes = '{"url":"https://abcdefghij.supabase.co","clave_publicable":"sb_publishable_abcdefghijklmnop","google":true,"turnstile_sitio":"0x4AAAAAAABBBBBBB"}';
select pg_temp.igual('la tienda las recibe en web.negocio', (select cuentas ->> 'url' from web.negocio where id = 1), 'https://abcdefghij.supabase.co');
set local role anon;
select pg_temp.igual('la tienda (anon) las puede leer', (select (cuentas ->> 'google') from web.negocio where id = 1), 'true');
reset role;

-- 4. Perfiles
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado no ve la configuración del asistente', (select count(*) from public.asistente_config), 0::bigint);
reset role;
insert into public.cobros_mostrador (tipo, medio, monto, referencia, vence_en, creado_por) values
  ('qr_fijo','nequi',1000,'M-PRUEBA00001', now() + interval '30 minutes','11111111-1111-1111-1111-111111111111'),
  ('qr_fijo','nequi',2000,'M-PRUEBA00002', now() + interval '30 minutes','33333333-3333-3333-3333-333333333333');
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('el empleado solo ve sus cobros', (select string_agg(referencia, ',') from public.cobros_mostrador), 'M-PRUEBA00002');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
select pg_temp.igual('el administrador ve todos', (select count(*) from public.cobros_mostrador), 2::bigint);
reset role;
set local role anon;
select pg_temp.falla('anon no ve la conexión', $$select * from public.whatsapp_conexion$$, 'permission denied');
select pg_temp.falla('anon no guarda secretos', $$select public.guardar_secreto_whatsapp('whatsapp_token','x')$$, 'permission denied');
reset role;
rollback;
