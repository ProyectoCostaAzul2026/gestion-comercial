-- Prueba local de sql/buscador_prioriza_medida.sql. Termina en rollback: no deja nada.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.primero(etiqueta text, consulta text, codigo_esperado text) returns void language plpgsql as $$
declare v text;
begin
  select codigo into v from public.buscar_productos(consulta) limit 1;
  if v is distinct from codigo_esperado then raise exception 'FALLA %: salió % y se esperaba %', etiqueta, v, codigo_esperado; end if;
  raise notice 'ok %', etiqueta;
end $$;
insert into public.productos (nombre, codigo, marca, unidad_medida, descripcion, precio_venta, activo) values
  ('Foquito Zeta - Luz Blanca', 'ZZA-0001', 'Marcazeta', '15 W', 'Foquito zeta de rosca', 9400, true),
  ('Foquito Zeta - Luz Blanca', 'ZZA-0002', 'Marcazeta', '7 W', 'Foquito zeta de rosca', 4600, true),
  ('Foquito Zeta - Luz Blanca', 'ZZA-0003', 'Marcazeta', '9 W', 'Foquito zeta de rosca', 5400, true),
  ('Niplezeta - Galvanizado', 'ZZB-0001', 'Generica', '3/4x10 Pulgada', 'Niplezeta', 3000, true),
  ('Niplezeta - Galvanizado', 'ZZB-0002', 'Generica', '1/2 Pulgada', 'Niplezeta', 1500, true),
  ('Niplezeta - Galvanizado', 'ZZB-0003', 'Generica', '3/4 Pulgada', 'Niplezeta', 2000, true);
select pg_temp.primero('nombre y número', 'foquito zeta 9', 'ZZA-0003');
select pg_temp.primero('número con la unidad pegada', 'foquito 9w', 'ZZA-0003');
select pg_temp.primero('número y unidad separados', 'foquito 9 w', 'ZZA-0003');
select pg_temp.primero('mayúsculas y espacios', '  FOQUITO   15 ', 'ZZA-0001');
select pg_temp.primero('con un error de escritura', 'foqito zeta 9', 'ZZA-0003');
select pg_temp.primero('la medida exacta antes que la que empieza igual', 'niplezeta 3/4', 'ZZB-0003');
select pg_temp.primero('fracción', 'niplezeta 1/2', 'ZZB-0002');
select pg_temp.primero('una parte de la medida', 'niplezeta 10', 'ZZB-0001');
select pg_temp.primero('por código', 'zza-0002', 'ZZA-0002');
select pg_temp.primero('solo el nombre: en orden de código', 'foquito zeta', 'ZZA-0001');
select pg_temp.primero('por marca', 'marcazeta 7', 'ZZA-0002');
rollback;
