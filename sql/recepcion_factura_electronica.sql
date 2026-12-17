-- Factura electrónica del proveedor en Recepción (2026-12-17)
--
-- El administrador sube el XML (o el ZIP con XML y PDF) que manda el proveedor. La app lo lee en el navegador, sin IA
-- y sin costo, y con estas funciones:
-- 1. emparejar_productos_factura: identifica cada renglón con un producto del sistema, primero por la referencia que
--    ese proveedor ya tiene guardada en producto_proveedores (la "memoria" de códigos: aprobar_precios_recepcion la
--    guarda al aprobar), luego por el código del producto y, si no, propone el de nombre más parecido (pg_trgm) para que
--    el administrador lo confirme.
-- 2. importar_factura_recepcion: en una sola transacción abre la recepción (crear_recepcion, costos sin IVA como vienen
--    en el XML), guarda los datos de la factura y crea los renglones con guardar_renglon_recepcion. Los renglones sin
--    producto quedan pendientes ("precreados") con la descripción, la referencia, el costo, la marca y el IVA de la
--    factura, para crear el producto con el formulario ya lleno.
-- recepciones.factura_electronica guarda lo leído (CUFE, NIT, totales y renglones); no se puede importar dos veces la
-- misma factura (mismo CUFE).
--
-- Requiere recepcion_adjuntos_factura.sql (ya aplicada) solo por orden de las migraciones; no depende de ella.

alter table public.recepciones add column if not exists factura_electronica jsonb;
alter table public.recepciones drop constraint if exists recepciones_factura_electronica_check;
alter table public.recepciones add constraint recepciones_factura_electronica_check
  check (factura_electronica is null
         or (jsonb_typeof(factura_electronica) = 'object' and pg_column_size(factura_electronica) <= 262144));
create unique index if not exists recepciones_cufe_key on public.recepciones ((factura_electronica ->> 'cufe'))
  where factura_electronica ->> 'cufe' is not null;
comment on column public.recepciones.factura_electronica is
  'Factura electrónica importada (XML de la DIAN o, a futuro, leída con IA): {origen, cufe, numero, nit, subtotal, iva, '
  'cargos, descuentos, total, renglones:[{linea, descripcion, referencia, codigo_estandar, marca, cantidad, unidad, '
  'costo, iva}]}. Solo la escribe importar_factura_recepcion.';

-- Texto para comparar nombres: minúsculas, sin tildes y con espacios simples
create or replace function public.texto_comparable(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_texto, '')), 'áéíóúàèìòùäëïöüâêîôûñç', 'aeiouaeiouaeiouaeiounc'),
    '\s+', ' ', 'g'))
$$;

-- Referencia para comparar: mayúsculas y sin espacios, puntos, guiones ni barras (igual que normalizarReferencia)
create or replace function public.referencia_comparable(p_ref text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_ref, ''), '[\s.\-_/\\]', '', 'g'))
$$;

-- 1. Emparejar renglones con productos (solo administrador). p_renglones = [{linea, referencia, codigo, descripcion}]
create or replace function public.emparejar_productos_factura(p_proveedor_id uuid, p_renglones jsonb)
returns table (linea integer, producto_id uuid, nombre text, como text, parecido numeric)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede importar facturas' using errcode = '42501';
  end if;
  if jsonb_typeof(p_renglones) is distinct from 'array' or jsonb_array_length(p_renglones) > 500 then
    raise exception 'Renglones no válidos';
  end if;
  return query
  with entrada as (
    select (r ->> 'linea')::integer as linea,
           nullif(public.referencia_comparable(r ->> 'referencia'), '') as referencia,
           nullif(public.referencia_comparable(r ->> 'codigo'), '') as codigo,
           left(public.texto_comparable(r ->> 'descripcion'), 200) as descripcion
    from jsonb_array_elements(p_renglones) r
    where (r ->> 'linea') ~ '^\d{1,6}$'
  )
  select e.linea, m.id, m.nombre, m.como, m.parecido
  from entrada e
  cross join lateral (
    select x.id, x.nombre, x.como, x.parecido
    from (
      -- La referencia que este proveedor ya tiene para el producto
      (select p.id, trim(p.nombre || ' ' || coalesce(p.unidad_medida, ''))::text as nombre, 'referencia'::text as como,
              1::numeric as parecido, 1 as orden
       from public.producto_proveedores pp join public.productos p on p.id = pp.producto_id
       where pp.proveedor_id = p_proveedor_id and e.referencia is not null
         and public.referencia_comparable(pp.referencia_proveedor) in (e.referencia, coalesce(e.codigo, e.referencia))
       order by p.activo desc, pp.es_proveedor_principal desc
       limit 1)
      union all
      -- El código del producto en el sistema
      (select p.id, trim(p.nombre || ' ' || coalesce(p.unidad_medida, ''))::text, 'codigo', 1, 2
       from public.productos p
       where (e.referencia is not null or e.codigo is not null)
         and public.referencia_comparable(p.codigo) in (coalesce(e.referencia, ''), coalesce(e.codigo, ''))
       order by p.activo desc
       limit 1)
      union all
      -- El nombre más parecido entre los productos activos (solo una sugerencia)
      (select p.id, trim(p.nombre || ' ' || coalesce(p.unidad_medida, ''))::text, 'nombre',
              round(public.similarity(public.texto_comparable(p.nombre || ' ' || coalesce(p.unidad_medida, '') || ' ' ||
                                                              coalesce(p.marca, '')), e.descripcion)::numeric, 2), 3
       from public.productos p
       where p.activo and length(e.descripcion) >= 3
         and public.texto_comparable(p.nombre || ' ' || coalesce(p.unidad_medida, '') || ' ' || coalesce(p.marca, ''))
             operator(public.%) e.descripcion
       order by 4 desc
       limit 1)
    ) x
    where x.como <> 'nombre' or x.parecido >= 0.35
    order by x.orden
    limit 1
  ) m;
end;
$$;
revoke all on function public.emparejar_productos_factura(uuid, jsonb) from public, anon;
grant execute on function public.emparejar_productos_factura(uuid, jsonb) to authenticated, service_role;

-- 2. Importar la factura: abre la recepción y crea los renglones, todo o nada (solo administrador)
-- p_datos: lo leído de la factura (ver el comentario de la columna). p_renglones: [{producto_id?, descripcion,
-- referencia?, cantidad_facturada, costo_unitario}] como los recibe guardar_renglon_recepcion.
create or replace function public.importar_factura_recepcion(
  p_proveedor_id uuid,
  p_fecha_emision date,
  p_monto_total numeric,
  p_numero_factura text,
  p_fecha_vencimiento date,
  p_notas text,
  p_datos jsonb,
  p_renglones jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recepcion_id uuid;
  v_renglon jsonb;
  v_cufe text := nullif(btrim(coalesce(p_datos ->> 'cufe', '')), '');
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede importar facturas' using errcode = '42501';
  end if;
  if jsonb_typeof(p_datos) is distinct from 'object' or coalesce(p_datos ->> 'origen', '') not in ('xml', 'ia') then
    raise exception 'Datos de la factura no válidos';
  end if;
  if jsonb_typeof(p_renglones) is distinct from 'array' or jsonb_array_length(p_renglones) = 0
     or jsonb_array_length(p_renglones) > 500 then
    raise exception 'La factura debe traer entre 1 y 500 renglones';
  end if;
  if v_cufe is not null and length(v_cufe) > 200 then
    raise exception 'El CUFE no es válido';
  end if;
  if v_cufe is not null and exists (select 1 from public.recepciones where factura_electronica ->> 'cufe' = v_cufe) then
    raise exception 'Esta factura electrónica ya se importó en otra recepción';
  end if;

  -- Los costos del XML vienen sin IVA
  v_recepcion_id := public.crear_recepcion(p_proveedor_id, p_fecha_emision, p_monto_total, false,
                                           p_numero_factura, p_fecha_vencimiento, p_notas);
  update public.recepciones
  set factura_electronica = jsonb_set(p_datos, '{cufe}', coalesce(to_jsonb(v_cufe), 'null'::jsonb))
  where id = v_recepcion_id;

  for v_renglon in select value from jsonb_array_elements(p_renglones) loop
    perform public.guardar_renglon_recepcion(v_recepcion_id, v_renglon - 'id');
  end loop;
  return v_recepcion_id;
end;
$$;
revoke all on function public.importar_factura_recepcion(uuid, date, numeric, text, date, text, jsonb, jsonb) from public, anon;
grant execute on function public.importar_factura_recepcion(uuid, date, numeric, text, date, text, jsonb, jsonb)
  to authenticated, service_role;

-- Deshacer:
-- begin;
-- drop function if exists public.importar_factura_recepcion(uuid, date, numeric, text, date, text, jsonb, jsonb);
-- drop function if exists public.emparejar_productos_factura(uuid, jsonb);
-- drop function if exists public.referencia_comparable(text);
-- drop function if exists public.texto_comparable(text);
-- drop index if exists public.recepciones_cufe_key;
-- alter table public.recepciones drop constraint if exists recepciones_factura_electronica_check;
-- alter table public.recepciones drop column if exists factura_electronica;
-- commit;
