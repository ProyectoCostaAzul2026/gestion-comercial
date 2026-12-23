-- Prueba local de sql/garantia_llaves.sql. Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.local'),('33333333-3333-3333-3333-333333333333','vende@prueba.local'),('44444444-4444-4444-4444-444444444444','retirado@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('11111111-1111-1111-1111-111111111111','Admin Prueba','administrador',true),('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true),('44444444-4444-4444-4444-444444444444','Retirado Prueba','empleado',false);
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
create temp table t(k text primary key, v uuid);
grant all on t to authenticated;
insert into public.clientes (id, nombre, telefono) values ('c0000000-0000-0000-0000-00000000000a', 'Doña Prueba', '3001234567');
insert into public.producto_familias (id, nombre_base, es_llave) values ('22222222-0000-0000-0000-0000000000aa', 'Llave Virgen', true);
insert into public.productos (id, nombre, codigo, categoria_id, familia_id, caracteristica, marca, unidad_medida, precio_venta, precio_costo_base, stock_almacen, stock_bodega) values
 ('b0000000-0000-0000-0000-0000000000a1', 'Llave Virgen - Estandar', 'LLA-9001', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000aa', 'Estandar', 'Generica', '1000 Ref', 3000, 700, 10, 5),
 ('b0000000-0000-0000-0000-0000000000a2', 'Llave Virgen - Estandar', 'LLA-9002', '11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000aa', 'Estandar', 'Generica', '1001 Ref', 3000, 800, 1, 1);
create function pg_temp.llave(extra jsonb) returns uuid language sql as $$ select (public.registrar_duplicados_llave(jsonb_build_array(jsonb_build_object('producto_id','b0000000-0000-0000-0000-0000000000a1') || extra)))[1] $$;
create function pg_temp.saldo() returns numeric language sql security definer as $$ select saldo_acumulado from public.saldos_medios_pago where medio = 'efectivo' $$;
insert into public.saldos_medios_pago (medio, saldo_acumulado) values ('efectivo', 0) on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null

-- 1. Registrar
insert into t values ('venta', public.registrar_venta('c0000000-0000-0000-0000-00000000000a', 'contado', '[{"producto_id":"b0000000-0000-0000-0000-0000000000a1","cantidad":3,"precio_unitario":3000}]', pg_temp.pago(9000)));
insert into t values ('d1', pg_temp.llave(jsonb_build_object('venta_id', (select v from t where k = 'venta'), 'cantidad', 3, 'hecha_por', '11111111-1111-1111-1111-111111111111')));
select pg_temp.igual('queda con el cliente de la venta y quién la hizo', (select (nombre_modelo, cantidad, cliente_nombre, cliente_telefono, hecha_por, estado)::text from public.duplicados_llaves where id = (select v from t where k = 'd1')), '("Llave Virgen - Estandar 1000 Ref",3,"Doña Prueba",3001234567,11111111-1111-1111-1111-111111111111,entregada)');
select pg_temp.falla('no se registran más de las vendidas', $$select pg_temp.llave(jsonb_build_object('venta_id', (select v from t where k = 'venta')))$$, 'ya hay 3 registradas');
select pg_temp.falla('un martillo no es una llave', $$select public.registrar_duplicados_llave('[{"producto_id":"33333333-0000-0000-0000-000000000001"}]')$$, 'no es un modelo');
insert into t values ('d2', pg_temp.llave('{"cliente_nombre":" Don Suelto ","cliente_telefono":"3110000000"}'));
select pg_temp.igual('suelta y con cliente rápido', (select (cliente_id is null, cliente_nombre, venta_id is null, hecha_por = registrado_por)::text from public.duplicados_llaves where id = (select v from t where k = 'd2')), '(t,"Don Suelto",t,t)');
select pg_temp.falla('no se escribe directo', $$update public.duplicados_llaves set estado = 'devuelta'$$, 'permission denied');

-- 2. Garantía: repaso, otra llave y el dinero
create function pg_temp.paso(d text, tipo text, cant integer default 1, nota text default null, prod uuid default null, medio text default null, monto numeric default null) returns jsonb language sql as $$
  select public.garantia_duplicado_llave((select v from t where k = d), tipo, cant, null, nota, prod, medio, monto) $$;
select pg_temp.falla('hacer otra sin repasar pide el porqué', $$select pg_temp.paso('d1', 'rehecha')$$, 'Primero se repasa');
select pg_temp.igual('repaso', pg_temp.paso('d1', 'repaso')->>'estado', 'repasada');
select pg_temp.igual('el repaso no gasta', (select stock_actual from public.productos where id = 'b0000000-0000-0000-0000-0000000000a1'), 12);
select pg_temp.igual('otra llave gasta un modelo', pg_temp.paso('d1', 'rehecha')->>'gastadas', '1');
select pg_temp.igual('sale del inventario sin cobro', (select stock_actual from public.productos where id = 'b0000000-0000-0000-0000-0000000000a1'), 11);
select pg_temp.igual('con su movimiento', (select (cantidad, stock_anterior, stock_nuevo)::text from public.movimientos_inventario where referencia_tipo = 'garantia_llave'), '(1,12,11)');
select pg_temp.igual('y con otro modelo, del almacén y luego la bodega', pg_temp.paso('d1', 'rehecha', 2, null, 'b0000000-0000-0000-0000-0000000000a2')->>'estado', 'rehecha');
select pg_temp.igual('quedó en cero', (select (stock_almacen, stock_bodega)::text from public.productos where id = 'b0000000-0000-0000-0000-0000000000a2'), '(0,0)');
select pg_temp.falla('sin modelos no se puede', $$select pg_temp.paso('d1', 'rehecha', 1, null, 'b0000000-0000-0000-0000-0000000000a2')$$, 'No quedan suficientes');
select pg_temp.falla('el dinero lo devuelve un administrador', $$select pg_temp.paso('d1', 'devolucion')$$, 'Solo un administrador');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true) \g /dev/null
insert into t select 'nada', null where false;
select pg_temp.igual('devuelve una de las tres', pg_temp.paso('d1', 'devolucion')->>'monto', '3000.00');
select pg_temp.igual('la venta quedó con la devolución', (select monto_devolucion from public.ventas where id = (select v from t where k = 'venta')), 3000::numeric);
select pg_temp.igual('la caja también (9.000 menos 3.000)', pg_temp.saldo(), 6000::numeric);
select pg_temp.igual('la llave cortada no vuelve al inventario', (select stock_actual from public.productos where id = 'b0000000-0000-0000-0000-0000000000a1'), 11);
select pg_temp.falla('no más de las que quedan', $$select pg_temp.paso('d1', 'devolucion', 3)$$, 'entre 1 y 2');
select pg_temp.igual('las otras dos, y queda cerrada', pg_temp.paso('d1', 'devolucion', 2)->>'estado', 'devuelta');
select pg_temp.falla('cerrada no admite más pasos', $$select pg_temp.paso('d1', 'repaso')$$, 'ya se le devolvió');
select pg_temp.falla('la suelta pide cuánto', $$select pg_temp.paso('d2', 'devolucion', 1, 'no abre')$$, 'cuánto dinero');
select pg_temp.igual('la suelta sale como gasto de caja', pg_temp.paso('d2', 'devolucion', 1, 'no abre', null, 'efectivo', 3000)->>'monto', '3000.00');
select pg_temp.igual('y la caja cuadra', pg_temp.saldo(), -3000::numeric);

-- 3. En una venta a crédito baja la deuda y no sale dinero
insert into t values ('fiada', public.registrar_venta_credito('c0000000-0000-0000-0000-00000000000a', '[{"producto_id":"b0000000-0000-0000-0000-0000000000a1","cantidad":1,"precio_unitario":3000}]'));
insert into t values ('d3', pg_temp.llave(jsonb_build_object('venta_id', (select v from t where k = 'fiada'))));
select pg_temp.igual('a crédito baja la deuda', (select (r->>'monto')::float8 || '/' || (r->>'deuda')::float8 from pg_temp.paso('d3', 'devolucion', 1, 'no abre') r), '0/3000');
select pg_temp.igual('el paso guarda el valor completo', (select monto from public.duplicados_llaves_pasos where duplicado_id = (select v from t where k = 'd3')), 3000::numeric);
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true) \g /dev/null
select pg_temp.igual('un usuario retirado no ve nada', (select count(*) from public.duplicados_llaves), 0::bigint);
reset role;
set local role anon;
select pg_temp.falla('la clave pública tampoco', $$select * from public.duplicados_llaves$$, 'permission denied');
reset role;
rollback;
