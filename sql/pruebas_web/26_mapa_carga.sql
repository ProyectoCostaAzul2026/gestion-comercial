-- Prueba local de sql/mapa_carga.sql. Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email) values ('33333333-3333-3333-3333-333333333333','vende@prueba.local');
insert into public.profiles(id, nombre_completo, rol, activo) values ('33333333-3333-3333-3333-333333333333','Vende Prueba','empleado',true);
create function pg_temp.igual(etiqueta text, a anyelement, b anyelement) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALLA %: % y se esperaba %', etiqueta, a, b; end if;
  raise notice 'ok %', etiqueta;
end $$;
delete from public.producto_ubicaciones; delete from public.ubicaciones; delete from public.mapa_estructura; delete from public.mapa_plantas;
insert into public.mapa_plantas (id, nombre, nivel, ancho_m, fondo_m, altura_m) values ('P7', 'Piso prueba', 0, 5, 5, 2.5);
insert into public.ubicaciones (id, codigo, nombre, tipo, area, planta_id, padre_id, x, y, ancho, fondo, alto, frente, activo) values
 ('c0000000-0000-0000-0000-000000000001', 'QA', 'Zona', 'zona', 'almacen', 'P7', null, 0, 0, 3, 3, null, null, true),
 ('c0000000-0000-0000-0000-000000000002', 'QA-E01', 'Estante', 'estante', 'almacen', 'P7', 'c0000000-0000-0000-0000-000000000001', 0, 0, 1, 0.4, 2, 'fachada', true),
 ('c0000000-0000-0000-0000-000000000003', 'QA-E02', 'Viejo', 'estante', 'almacen', 'P7', 'c0000000-0000-0000-0000-000000000001', 1, 0, 1, 0.4, 2, 'fachada', false);
insert into public.producto_ubicaciones (producto_id, ubicacion_id, estado) values
 ('33333333-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'confirmada'),
 ('33333333-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'por_confirmar');
set local role anon;
do $$ begin
  begin perform public.mapa_completo(); raise exception 'FALLA anon lo pudo leer';
  exception when insufficient_privilege then raise notice 'ok sin sesión no se lee'; end;
end $$;
reset role; set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true) \g /dev/null
select pg_temp.igual('solo las activas, en orden', (select string_agg(u->>'codigo', ',') from jsonb_array_elements(public.mapa_completo()->'ubicaciones') u), 'QA,QA-E01');
select pg_temp.igual('sin campos vacíos ni por defecto', public.mapa_completo()->'ubicaciones'->1 ?| array['z','rotacion','columnas','orden','es_partida','foto','forma'], false);
select pg_temp.igual('con los que tienen valor', public.mapa_completo()->'ubicaciones'->1->>'frente', 'fachada');
select pg_temp.igual('los conteos', public.mapa_completo()->'conteos', '{"c0000000-0000-0000-0000-000000000002":[2,1]}'::jsonb);
select pg_temp.igual('la planta', public.mapa_completo()->'plantas'->0->>'nombre', 'Piso prueba');
reset role;
rollback;
