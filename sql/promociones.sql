-- Promociones con fecha: un precio especial por producto entre dos momentos, que se cobra igual en caja
-- (registrar_venta, registrar_venta_credito, cambiar_productos) y en la tienda web (web.catalogo y recibir_pedido).
--
-- Reglas (las mismas de src/lib/promociones.ts en el sistema y src/lib/precios.ts en la tienda):
-- - Una promoción tiene un porcentaje de descuento general y/o un precio fijo por producto. El precio fijo manda; el
--   porcentaje se redondea hacia abajo a múltiplos de $50.
-- - Vale desde "desde" (incluido) hasta "hasta" (excluido), si está activa. Si un producto está en varias, gana la más
--   barata. Solo cuenta si queda más barata que el precio normal.
-- - Aplica a la venta por unidades, no a la venta por fracción.
-- - El precio de promoción pasa a ser la base: un precio por cantidad aplica solo si es más barato que la promoción.
-- - Una línea en promoción no admite descuento de línea, y la venta no admite descuento global ni total editado
--   (la misma regla de los precios por cantidad).
-- - Solo un administrador crea, cambia o elimina promociones (guardar_promocion, eliminar_promocion).
-- - Nunca bajo el costo con IVA: guardar_promocion lo rechaza, y si después sube el costo, precio_promocion y la copia
--   a la tienda dejan de aplicar esa promoción a ese producto (se cobra el precio normal).
--
-- Deshacer: ver el final del archivo.

begin;

-- 1. Tablas
create table if not exists public.promociones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  descuento_pct numeric(5,2) check (descuento_pct > 0 and descuento_pct <= 90),
  desde timestamptz not null,
  hasta timestamptz not null,
  activa boolean not null default true,
  creado_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promociones_fechas check (hasta > desde)
);
comment on table public.promociones is
  'Promociones con fecha. Se escriben solo con guardar_promocion y eliminar_promocion (administrador).';

create table if not exists public.promocion_productos (
  promocion_id uuid not null references public.promociones (id) on delete cascade,
  producto_id uuid not null references public.productos (id) on delete cascade,
  precio numeric(14,2) check (precio > 0),
  primary key (promocion_id, producto_id)
);
comment on column public.promocion_productos.precio is
  'Precio fijo en la promoción; null usa el porcentaje de la promoción sobre el precio normal.';
create index if not exists promocion_productos_producto_idx on public.promocion_productos (producto_id);

alter table public.promociones enable row level security;
alter table public.promocion_productos enable row level security;
drop policy if exists promociones_lectura on public.promociones;
create policy promociones_lectura on public.promociones
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists promocion_productos_lectura on public.promocion_productos;
create policy promocion_productos_lectura on public.promocion_productos
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on public.promociones from anon, authenticated;
revoke all on public.promocion_productos from anon, authenticated;
grant select on public.promociones to authenticated;
grant select on public.promocion_productos to authenticated;

alter table public.venta_items
  add column if not exists promocion_id uuid references public.promociones (id) on delete set null;
comment on column public.venta_items.promocion_id is 'Promoción con la que se cobró la línea (null: sin promoción).';

alter table web.catalogo add column if not exists promociones jsonb not null default '[]'::jsonb;
comment on column web.catalogo.promociones is
  'Promociones que no han terminado: [{nombre, precio, desde, hasta}]. La tienda usa la vigente en el momento.';

-- 2. Precio de un producto en promoción
create or replace function public.precio_promocion(p_producto_id uuid, p_momento timestamptz default now())
returns table (promocion_id uuid, nombre text, precio numeric, hasta timestamptz)
language sql
stable
set search_path to ''
as $$
  select pr.id, pr.nombre, x.precio, pr.hasta
  from public.promocion_productos pp
  join public.promociones pr on pr.id = pp.promocion_id
  join public.productos p on p.id = pp.producto_id
  cross join lateral (
    select coalesce(pp.precio, floor(p.precio_venta * (1 - pr.descuento_pct / 100) / 50) * 50) as precio
  ) x
  where pp.producto_id = p_producto_id
    and pr.activa and pr.desde <= p_momento and p_momento < pr.hasta
    and x.precio > 0 and x.precio < p.precio_venta
    -- Nunca bajo el costo (con IVA, igual que guardar_promocion): si el costo sube, la promoción deja de aplicar
    and x.precio >= (case when p.tiene_iva and p.iva_incluido
                                then coalesce(p.precio_costo_base, 0) / (1 + p.porcentaje_iva / 100)
                                else coalesce(p.precio_costo_base, 0) end) * (1 + p.porcentaje_iva / 100)
  order by x.precio, pr.hasta
  limit 1
$$;
comment on function public.precio_promocion(uuid, timestamptz) is
  'La promoción vigente más barata de un producto en un momento, o ninguna fila.';
revoke all on function public.precio_promocion(uuid, timestamptz) from public, anon;
grant execute on function public.precio_promocion(uuid, timestamptz) to authenticated, service_role;

-- Promociones que no han terminado de un producto, para web.catalogo
create or replace function web_copia.promociones_producto(p_producto_id uuid, p_precio_venta numeric)
returns jsonb
language sql
stable
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('nombre', pr.nombre, 'precio', x.precio,
                                               'desde', pr.desde, 'hasta', pr.hasta)
                            order by pr.desde, x.precio), '[]'::jsonb)
  from public.promocion_productos pp
  join public.promociones pr on pr.id = pp.promocion_id
  join public.productos p on p.id = pp.producto_id
  cross join lateral (
    select coalesce(pp.precio, floor(p_precio_venta * (1 - pr.descuento_pct / 100) / 50) * 50) as precio
  ) x
  where pp.producto_id = p_producto_id
    and pr.activa and pr.hasta > now()
    and x.precio > 0 and x.precio < p_precio_venta
    -- El mismo piso que precio_promocion, para que la tienda muestre lo mismo que cobra caja
    and x.precio >= (case when p.tiene_iva and p.iva_incluido
                                then coalesce(p.precio_costo_base, 0) / (1 + p.porcentaje_iva / 100)
                                else coalesce(p.precio_costo_base, 0) end) * (1 + p.porcentaje_iva / 100)
$$;
revoke all on function web_copia.promociones_producto(uuid, numeric) from public, anon, authenticated;

-- Promoción vigente de varios productos, para las pantallas que cargan productos sin buscar_productos (pedido web
-- convertido en venta, cotización guardada)
create or replace function public.promociones_vigentes(p_productos uuid[])
returns table (producto_id uuid, promocion jsonb)
language sql
stable
set search_path to ''
as $$
  select u.id, jsonb_build_object('id', pr.promocion_id, 'nombre', pr.nombre, 'precio', pr.precio, 'hasta', pr.hasta)
  from unnest(p_productos) u(id)
  cross join lateral public.precio_promocion(u.id) pr
$$;
revoke all on function public.promociones_vigentes(uuid[]) from public, anon;
grant execute on function public.promociones_vigentes(uuid[]) to authenticated, service_role;

-- 3. Guardar y eliminar (administrador)
create or replace function public.guardar_promocion(
  p_id uuid, p_nombre text, p_descuento_pct numeric, p_desde timestamptz, p_hasta timestamptz,
  p_activa boolean, p_productos jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_id uuid := p_id;
  v_elem jsonb;
  v_producto record;
  v_precio numeric;
  v_costo_neto numeric;
  v_ids uuid[] := '{}';
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario_id and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar las promociones';
  end if;
  if p_nombre is null or length(trim(p_nombre)) = 0 or length(trim(p_nombre)) > 80 then
    raise exception 'Escribe el nombre de la promoción (máximo 80 letras)';
  end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde then
    raise exception 'La promoción debe terminar después de empezar';
  end if;
  if p_descuento_pct is not null and (p_descuento_pct <= 0 or p_descuento_pct > 90) then
    raise exception 'El descuento debe estar entre 1 y 90 %%';
  end if;
  if p_productos is null or jsonb_typeof(p_productos) <> 'array' or jsonb_array_length(p_productos) = 0 then
    raise exception 'Agrega al menos un producto a la promoción';
  end if;
  if jsonb_array_length(p_productos) > 500 then
    raise exception 'Una promoción puede tener máximo 500 productos';
  end if;

  if v_id is null then
    insert into public.promociones (nombre, descuento_pct, desde, hasta, activa, creado_por)
    values (trim(p_nombre), p_descuento_pct, p_desde, p_hasta, coalesce(p_activa, true), v_usuario_id)
    returning id into v_id;
  else
    update public.promociones
       set nombre = trim(p_nombre), descuento_pct = p_descuento_pct, desde = p_desde, hasta = p_hasta,
           activa = coalesce(p_activa, true), updated_at = now()
     where id = v_id;
    if not found then
      raise exception 'La promoción ya no existe';
    end if;
  end if;

  for v_elem in select * from jsonb_array_elements(p_productos) loop
    select * into v_producto from public.productos where id = (v_elem->>'producto_id')::uuid;
    if not found then
      raise exception 'Producto no encontrado: %', v_elem->>'producto_id';
    end if;
    if v_producto.id = any (v_ids) then
      raise exception '"%" aparece dos veces en la promoción', v_producto.nombre;
    end if;
    v_ids := v_ids || v_producto.id;
    v_precio := round(nullif(v_elem->>'precio', '')::numeric, 2);
    if v_precio is null and p_descuento_pct is null then
      raise exception 'Escribe el precio de "%" o un porcentaje de descuento para toda la promoción', v_producto.nombre;
    end if;
    if v_precio is not null and v_precio <= 0 then
      raise exception 'El precio de "%" en la promoción no es válido', v_producto.nombre;
    end if;
    -- El precio que queda (fijo o con el porcentaje) tiene que ser menor que el normal y no quedar bajo el costo,
    -- como los precios por cantidad (guardar_precios_cantidad)
    v_precio := coalesce(v_precio, floor(v_producto.precio_venta * (1 - p_descuento_pct / 100) / 50) * 50);
    if v_precio <= 0 or v_precio >= v_producto.precio_venta then
      raise exception 'En "%" el precio de promoción ($%) debe ser menor que el precio normal ($%)',
        v_producto.nombre, v_precio, v_producto.precio_venta;
    end if;
    v_costo_neto := case when v_producto.tiene_iva and v_producto.iva_incluido
                         then coalesce(v_producto.precio_costo_base, 0) / (1 + v_producto.porcentaje_iva / 100)
                         else coalesce(v_producto.precio_costo_base, 0) end;
    if v_costo_neto > 0 and v_precio < v_costo_neto * (1 + v_producto.porcentaje_iva / 100) then
      raise exception 'En "%" el precio de promoción ($%) queda bajo el costo', v_producto.nombre, v_precio;
    end if;
  end loop;

  delete from public.promocion_productos where promocion_id = v_id and not (producto_id = any (v_ids));
  insert into public.promocion_productos (promocion_id, producto_id, precio)
  select v_id, (e->>'producto_id')::uuid, round(nullif(e->>'precio', '')::numeric, 2)
  from jsonb_array_elements(p_productos) e
  on conflict (promocion_id, producto_id) do update set precio = excluded.precio
  where public.promocion_productos.precio is distinct from excluded.precio;

  return v_id;
end;
$$;

-- Elimina una promoción; si ya se cobró en alguna venta, la desactiva para no perder ese dato
create or replace function public.eliminar_promocion(p_id uuid)
returns text
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar las promociones';
  end if;
  if exists (select 1 from public.venta_items where promocion_id = p_id) then
    update public.promociones set activa = false, updated_at = now() where id = p_id;
    return 'desactivada';
  end if;
  delete from public.promociones where id = p_id;
  return 'eliminada';
end;
$$;

revoke all on function public.guardar_promocion(uuid, text, numeric, timestamptz, timestamptz, boolean, jsonb) from public, anon;
revoke all on function public.eliminar_promocion(uuid) from public, anon;
grant execute on function public.guardar_promocion(uuid, text, numeric, timestamptz, timestamptz, boolean, jsonb) to authenticated, service_role;
grant execute on function public.eliminar_promocion(uuid) to authenticated, service_role;

-- 4. Copia a la tienda: filas_catalogo lleva la columna nueva y refrescar_grupos la compara
CREATE OR REPLACE FUNCTION web_copia.filas_catalogo(p_claves text[])
 RETURNS SETOF web.catalogo
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with base as (
    select p.*, web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) as clave
    from public.productos p
    where p.activo
      and p.web_publicar
      and not p.por_completar
      and p.precio_venta > 0
      and p.categoria_id is not null
      and p.familia_id is not null
      and coalesce(p.marca, '') not ilike '%prueba sistema%'
      and p.nombre not ilike '%prueba sistema%'
      and p.familia_id = any (web_copia.familias_de(p_claves))
      and web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) = any (p_claves)
  ),
  medidas as (
    select b.*,
           web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica')) as medida_base,
           row_number() over (partition by b.clave, web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica'))
                              order by b.created_at, b.id) as turno
    from base b
  )
  select
    m.id,
    m.codigo,
    m.categoria_id,
    c.nombre,
    web_copia.slug(c.nombre),
    c.imagen_url,
    m.familia_id,
    coalesce(web_copia.nombre_publico(f.nombre_base, null), f.nombre_base),
    web_copia.slug(f.nombre_base),
    f.imagen_url,
    g.slug,
    coalesce(nullif(trim(m.web_nombre), ''), web_copia.nombre_publico(f.nombre_base, m.caracteristica), m.nombre),
    m.caracteristica,
    m.marca,
    m.unidad_medida,
    case when m.turno > 1 then m.medida_base || '-' || web_copia.slug(coalesce(m.codigo, m.id::text))
         else m.medida_base end,
    m.orden_medida,
    m.descripcion,
    m.imagen_url,
    m.imagen_subida is not null,
    m.precio_venta,
    m.vender_por_fraccion,
    m.medida_venta,
    m.precio_por_unidad_medida,
    m.cantidad_minima_venta,
    case
      when m.stock_actual <= 0 and not (m.vender_por_fraccion and m.remanente_fraccion > 0) then 'agotado'
      when m.stock_actual <= greatest(m.stock_minimo, 2) then 'pocas'
      else 'disponible'
    end,
    m.web_destacado,
    coalesce((select jsonb_agg(jsonb_build_object('desde', pc.cantidad_minima, 'precio', pc.precio_unitario)
                               order by pc.cantidad_minima)
              from public.precios_cantidad pc where pc.producto_id = m.id), '[]'::jsonb),
    m.created_at,
    now(),
    -- Promociones que no han terminado (la tienda elige la vigente con la hora del momento)
    web_copia.promociones_producto(m.id, m.precio_venta)
  from medidas m
  join public.categorias_producto c on c.id = m.categoria_id
  join public.producto_familias f on f.id = m.familia_id
  join web_copia.grupos g on g.clave = m.clave
$function$;

CREATE OR REPLACE FUNCTION web_copia.refrescar_grupos(p_claves text[], p_productos uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_filas web.catalogo[];
begin
  if coalesce(cardinality(p_claves), 0) = 0 and coalesce(cardinality(p_productos), 0) = 0 then
    return;
  end if;

  perform web_copia.asignar_slugs_grupos(p_claves);

  select coalesce(array_agg(f), '{}') into v_filas from web_copia.filas_catalogo(coalesce(p_claves, '{}')) f;

  delete from web.catalogo c
  where (c.producto_id = any (coalesce(p_productos, '{}'))
         or (c.familia_id = any (web_copia.familias_de(coalesce(p_claves, '{}')))
             and web_copia.clave_grupo(c.familia_id, c.caracteristica, c.marca) = any (coalesce(p_claves, '{}'))))
    and not exists (select 1 from unnest(v_filas) n where n.producto_id = c.producto_id);

  delete from web.catalogo c
  using unnest(v_filas) n
  where c.grupo_slug = n.grupo_slug and c.medida_slug = n.medida_slug and c.producto_id <> n.producto_id;

  insert into web.catalogo
  select * from unnest(v_filas)
  on conflict (producto_id) do update set
    codigo = excluded.codigo, categoria_id = excluded.categoria_id, categoria = excluded.categoria,
    categoria_slug = excluded.categoria_slug, categoria_imagen_url = excluded.categoria_imagen_url,
    familia_id = excluded.familia_id, familia = excluded.familia, familia_slug = excluded.familia_slug,
    familia_imagen_url = excluded.familia_imagen_url, grupo_slug = excluded.grupo_slug, nombre = excluded.nombre,
    caracteristica = excluded.caracteristica, marca = excluded.marca, medida = excluded.medida,
    medida_slug = excluded.medida_slug, orden_medida = excluded.orden_medida, descripcion = excluded.descripcion,
    imagen_url = excluded.imagen_url, foto_propia = excluded.foto_propia, precio = excluded.precio,
    vender_por_fraccion = excluded.vender_por_fraccion, medida_venta = excluded.medida_venta,
    precio_por_unidad_medida = excluded.precio_por_unidad_medida,
    cantidad_minima_venta = excluded.cantidad_minima_venta, disponibilidad = excluded.disponibilidad,
    destacado = excluded.destacado, precios_cantidad = excluded.precios_cantidad, creado_en = excluded.creado_en,
    promociones = excluded.promociones,
    actualizado_en = now()
  where row(web.catalogo.codigo, web.catalogo.categoria, web.catalogo.categoria_slug,
            web.catalogo.categoria_imagen_url, web.catalogo.familia, web.catalogo.familia_slug,
            web.catalogo.familia_imagen_url, web.catalogo.grupo_slug, web.catalogo.nombre,
            web.catalogo.caracteristica, web.catalogo.marca, web.catalogo.medida, web.catalogo.medida_slug,
            web.catalogo.orden_medida, web.catalogo.descripcion, web.catalogo.imagen_url, web.catalogo.foto_propia,
            web.catalogo.precio, web.catalogo.vender_por_fraccion, web.catalogo.medida_venta,
            web.catalogo.precio_por_unidad_medida, web.catalogo.cantidad_minima_venta,
            web.catalogo.disponibilidad, web.catalogo.destacado, web.catalogo.precios_cantidad,
            web.catalogo.categoria_id, web.catalogo.familia_id, web.catalogo.promociones)
        is distinct from
        row(excluded.codigo, excluded.categoria, excluded.categoria_slug, excluded.categoria_imagen_url,
            excluded.familia, excluded.familia_slug, excluded.familia_imagen_url, excluded.grupo_slug,
            excluded.nombre, excluded.caracteristica, excluded.marca, excluded.medida, excluded.medida_slug,
            excluded.orden_medida, excluded.descripcion, excluded.imagen_url, excluded.foto_propia,
            excluded.precio, excluded.vender_por_fraccion, excluded.medida_venta,
            excluded.precio_por_unidad_medida, excluded.cantidad_minima_venta, excluded.disponibilidad,
            excluded.destacado, excluded.precios_cantidad, excluded.categoria_id, excluded.familia_id, excluded.promociones);
end;
$function$;

-- 5. Al cambiar una promoción o sus productos, se refrescan los grupos de la tienda de esos productos
create or replace function web_copia.tg_promocion_productos()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_productos uuid[] := '{}';
  v_claves text[];
begin
  begin
    if tg_op in ('INSERT', 'UPDATE') then
      v_productos := v_productos || array(select producto_id from nuevas);
    end if;
    if tg_op in ('UPDATE', 'DELETE') then
      v_productos := v_productos || array(select producto_id from viejas);
    end if;
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca)) into v_claves
    from public.productos p where p.familia_id is not null and p.id = any (v_productos);
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error('promocion_productos ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

create or replace function web_copia.tg_promociones()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_claves text[];
begin
  begin
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca)) into v_claves
    from public.productos p
    join public.promocion_productos pp on pp.producto_id = p.id
    where p.familia_id is not null and pp.promocion_id in (select id from nuevas);
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error('promociones ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

revoke all on function web_copia.tg_promocion_productos() from public, anon, authenticated;
revoke all on function web_copia.tg_promociones() from public, anon, authenticated;

drop trigger if exists trg_web_promocion_productos_insert on public.promocion_productos;
drop trigger if exists trg_web_promocion_productos_update on public.promocion_productos;
drop trigger if exists trg_web_promocion_productos_delete on public.promocion_productos;
drop trigger if exists trg_web_promociones_update on public.promociones;
create trigger trg_web_promocion_productos_insert after insert on public.promocion_productos
  referencing new table as nuevas for each statement execute function web_copia.tg_promocion_productos();
create trigger trg_web_promocion_productos_update after update on public.promocion_productos
  referencing old table as viejas new table as nuevas for each statement execute function web_copia.tg_promocion_productos();
create trigger trg_web_promocion_productos_delete after delete on public.promocion_productos
  referencing old table as viejas for each statement execute function web_copia.tg_promocion_productos();
create trigger trg_web_promociones_update after update on public.promociones
  referencing new table as nuevas for each statement execute function web_copia.tg_promociones();

-- La copia de productos también mira el costo y el IVA: si un costo sube por encima de una promoción, la promoción deja
-- de aplicar en caja (precio_promocion) y la tienda tiene que dejar de mostrarla en el mismo momento.
create or replace function web_copia.tg_productos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_claves text[];
  v_ids uuid[];
begin
  begin
    if tg_op = 'INSERT' then
      select array_agg(distinct web_copia.clave_grupo(n.familia_id, n.caracteristica, n.marca)) filter (where n.familia_id is not null),
             array_agg(n.id)
        into v_claves, v_ids
      from nuevas n;
    elsif tg_op = 'DELETE' then
      select array_agg(distinct web_copia.clave_grupo(o.familia_id, o.caracteristica, o.marca)) filter (where o.familia_id is not null),
             array_agg(o.id)
        into v_claves, v_ids
      from viejas o;
    else
      with cambios as (
        select n.*, o.familia_id as o_familia, o.caracteristica as o_caracteristica, o.marca as o_marca
        from nuevas n join viejas o on o.id = n.id
        where row(n.nombre, n.descripcion, n.codigo, n.categoria_id, n.familia_id, n.caracteristica, n.marca,
                  n.unidad_medida, n.orden_medida, n.imagen_url, n.imagen_subida, n.precio_venta, n.activo,
                  n.por_completar, n.vender_por_fraccion, n.medida_venta, n.precio_por_unidad_medida,
                  n.cantidad_minima_venta, n.web_publicar, n.web_nombre, n.web_destacado,
                  n.stock_actual > 0, n.stock_actual <= greatest(n.stock_minimo, 2), n.remanente_fraccion > 0,
                  -- costo e IVA: deciden si una promoción queda bajo el costo (precio_promocion)
                  n.precio_costo_base, n.tiene_iva, n.iva_incluido, n.porcentaje_iva)
              is distinct from
              row(o.nombre, o.descripcion, o.codigo, o.categoria_id, o.familia_id, o.caracteristica, o.marca,
                  o.unidad_medida, o.orden_medida, o.imagen_url, o.imagen_subida, o.precio_venta, o.activo,
                  o.por_completar, o.vender_por_fraccion, o.medida_venta, o.precio_por_unidad_medida,
                  o.cantidad_minima_venta, o.web_publicar, o.web_nombre, o.web_destacado,
                  o.stock_actual > 0, o.stock_actual <= greatest(o.stock_minimo, 2), o.remanente_fraccion > 0,
                  -- costo e IVA: deciden si una promoción queda bajo el costo (precio_promocion)
                  o.precio_costo_base, o.tiene_iva, o.iva_incluido, o.porcentaje_iva)
      )
      select array_agg(distinct x.clave) filter (where x.clave is not null), array_agg(distinct x.id)
        into v_claves, v_ids
      from (
        select id, case when familia_id is not null
                        then web_copia.clave_grupo(familia_id, caracteristica, marca) end as clave from cambios
        union all
        select id, case when o_familia is not null
                        then web_copia.clave_grupo(o_familia, o_caracteristica, o_marca) end from cambios
      ) x;
    end if;

    perform web_copia.refrescar_grupos(v_claves, v_ids);
  exception when others then
    perform web_copia.registrar_error('productos ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$function$;

-- 6. Precio en caja: la promoción vigente es la base de la línea
CREATE OR REPLACE FUNCTION public.registrar_venta(p_cliente_id uuid, p_tipo_pago text, p_items jsonb, p_pagos jsonb, p_descuento_habilitado boolean DEFAULT false, p_descuento_tipo text DEFAULT NULL::text, p_descuento_total_porcentaje numeric DEFAULT 0, p_factura_electronica boolean DEFAULT false, p_observaciones text DEFAULT NULL::text, p_servicios jsonb DEFAULT NULL::jsonb, p_total_manual numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total_calculado numeric;
  v_valor_bruto numeric;
  v_max_descuento numeric;
  v_empleado_id uuid := auth.uid();
  v_venta_id uuid;
  v_numero_ticket int4;
  v_item jsonb;
  v_servicio jsonb;
  v_pago jsonb;
  v_producto record;
  v_subtotal_productos numeric := 0;
  v_subtotal_servicios numeric := 0;
  v_total_iva numeric := 0;
  v_total_descuentos numeric := 0;
  v_subtotal_linea numeric;
  v_descuento_linea numeric;
  v_iva_linea numeric;
  v_total_bruto numeric;
  v_total_redondeado numeric;
  v_stock_anterior int4;
  v_stock_nuevo int4;
  v_remanente_actual numeric;
  v_cantidad_fraccion numeric;
  v_unidades_a_descontar int4;
  v_costo_unitario numeric;
  v_medio text;
  -- Precio por cantidad
  v_precio numeric;
  v_precio_tramo numeric;
  v_tramo_desde int4;
  v_cantidad_producto int4;
  v_precio_esperado numeric;
  v_hay_tramos boolean := false;
  -- Promociones
  v_promocion_id uuid;
  v_precio_promo numeric;
  v_hay_promos boolean := false;
begin
  if v_empleado_id is null then raise exception 'No autenticado'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'La venta debe tener al menos un producto'; end if;
  if p_pagos is null or jsonb_array_length(p_pagos) = 0 then raise exception 'Debes registrar al menos un método de pago'; end if;
  if p_descuento_total_porcentaje > 10 then raise exception 'El descuento total no puede superar el 10%%'; end if;

  select coalesce(max(numero_ticket), 0) + 1 into v_numero_ticket
  from ventas where fecha = (now() at time zone 'America/Bogota')::date;

  insert into ventas (
    numero_ticket, fecha, hora, empleado_id, cliente_id, tipo_pago,
    subtotal, descuento_global, descuento_habilitado, descuento_tipo,
    descuento_total_porcentaje, total_descuentos, total_iva, total,
    factura_electronica, observaciones, estado
  ) values (
    v_numero_ticket,
    (now() at time zone 'America/Bogota')::date,
    (now() at time zone 'America/Bogota')::time,
    v_empleado_id, p_cliente_id, p_tipo_pago,
    0, 0, coalesce(p_descuento_habilitado, false), p_descuento_tipo,
    coalesce(p_descuento_total_porcentaje, 0), 0, 0, 0,
    coalesce(p_factura_electronica, false), p_observaciones, 'completada'
  ) returning id into v_venta_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_producto from productos where id = (v_item->>'producto_id')::uuid for update;
    if not found then raise exception 'Producto % no encontrado', v_item->>'producto_id'; end if;
    if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 10 then
      raise exception 'El descuento del producto "%" no puede superar el 10%%', v_producto.nombre;
    end if;

    v_costo_unitario := coalesce(v_producto.precio_costo_base, 0);

    if coalesce((v_item->>'es_fraccionado')::boolean, false) then
      v_cantidad_fraccion := (v_item->>'cantidad_fraccion')::numeric;
      if v_cantidad_fraccion is null or v_cantidad_fraccion <= 0 then
        raise exception 'Cantidad fraccionada inválida para %', v_producto.nombre;
      end if;
      if mod(v_cantidad_fraccion, v_producto.cantidad_minima_venta) <> 0 then
        raise exception 'La cantidad % no es múltiplo del mínimo % para %',
          v_cantidad_fraccion, v_producto.cantidad_minima_venta, v_producto.nombre;
      end if;
      v_remanente_actual := v_producto.remanente_fraccion;
      if v_remanente_actual >= v_cantidad_fraccion then
        update productos set remanente_fraccion = remanente_fraccion - v_cantidad_fraccion where id = v_producto.id;
      else
        v_unidades_a_descontar := ceil((v_cantidad_fraccion - v_remanente_actual) / v_producto.cantidad_total_unidad);
        if v_producto.stock_almacen < v_unidades_a_descontar then
          raise exception 'Stock insuficiente para % (fraccionado)', v_producto.nombre;
        end if;
        v_stock_anterior := v_producto.stock_actual;
        update productos set
          stock_almacen = stock_almacen - v_unidades_a_descontar,
          remanente_fraccion = remanente_fraccion + (v_unidades_a_descontar * v_producto.cantidad_total_unidad) - v_cantidad_fraccion
        where id = v_producto.id;
        select stock_actual into v_stock_nuevo from productos where id = v_producto.id;
        insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id, notas)
        values (v_producto.id, 'venta', v_unidades_a_descontar, v_stock_anterior, v_stock_nuevo, v_venta_id, 'venta', v_empleado_id,
          'Venta fraccionada: ' || v_cantidad_fraccion || ' ' || v_producto.medida_venta);
      end if;
      v_subtotal_linea := v_producto.precio_por_unidad_medida * v_cantidad_fraccion;
      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, cantidad_fraccion, descuento_habilitado, descuento_porcentaje, costo_unitario)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_producto.precio_por_unidad_medida, (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end), 1, 0, v_subtotal_linea, true, v_cantidad_fraccion, false, 0, v_costo_unitario);
      -- IVA informativo de la línea por fracción: el contenido en el precio de cada metro o kilo vendido
      v_total_iva := v_total_iva + (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end) * v_cantidad_fraccion;
      v_subtotal_productos := v_subtotal_productos + v_subtotal_linea;
    else
      if v_producto.stock_almacen < (v_item->>'cantidad')::int4 then
        raise exception 'Stock insuficiente en almacén para %: disponible %, solicitado %',
          v_producto.nombre, v_producto.stock_almacen, (v_item->>'cantidad')::int4;
      end if;
      -- Precio por cantidad: el tramo de mayor cantidad mínima que alcance lo que se lleva de este producto en toda la
      -- venta y que sea más barato que el precio normal (igual que tramoAplicable en src/lib/precios-cantidad.ts)
      -- Promoción vigente (precio_promocion): su precio reemplaza al normal como base
      v_promocion_id := null;
      v_precio_promo := null;
      select pp.promocion_id, pp.precio into v_promocion_id, v_precio_promo from public.precio_promocion(v_producto.id) pp;
      v_precio := coalesce(v_precio_promo, v_producto.precio_venta);
      v_tramo_desde := null;
      v_precio_tramo := null;
      select coalesce(sum((e->>'cantidad')::int4), 0) into v_cantidad_producto
      from jsonb_array_elements(p_items) e
      where (e->>'producto_id')::uuid = v_producto.id and not coalesce((e->>'es_fraccionado')::boolean, false);
      select t.cantidad_minima, t.precio_unitario into v_tramo_desde, v_precio_tramo
      from precios_cantidad t
      where t.producto_id = v_producto.id and t.cantidad_minima <= v_cantidad_producto
        and t.precio_unitario < v_precio
      order by t.cantidad_minima desc
      limit 1;
      if v_tramo_desde is not null then
        v_precio := v_precio_tramo;
        v_promocion_id := null;
        v_hay_tramos := true;
        -- Una línea con precio por cantidad no admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" lleva precio por cantidad (desde % unidades) y no admite descuento',
            v_producto.nombre, v_tramo_desde;
        end if;
      elsif v_promocion_id is not null then
        v_hay_promos := true;
        -- Una línea en promoción tampoco admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" está en promoción y no admite descuento', v_producto.nombre;
        end if;
      end if;
      -- El precio que mostró la pantalla tiene que ser el que cobra la base: si cambió, se avisa en vez de cobrar otro
      v_precio_esperado := (v_item->>'precio_unitario')::numeric;
      if v_precio_esperado is not null and abs(v_precio_esperado - v_precio) > 0.005 then
        raise exception 'El precio de "%" cambió (en pantalla $%, ahora $%). Quítalo y vuelve a agregarlo.',
          v_producto.nombre, v_precio_esperado, v_precio;
      end if;
      -- IVA informativo: el contenido en el precio cobrado, que ya trae el IVA
      -- (iva_incluido se refiere al costo, no al precio).
      if v_producto.tiene_iva then
        v_iva_linea := v_precio - (v_precio / (1 + v_producto.porcentaje_iva / 100));
      else
        v_iva_linea := 0;
      end if;
      v_descuento_linea := v_precio * (v_item->>'cantidad')::int4 * coalesce((v_item->>'descuento_porcentaje')::numeric, 0) / 100;
      v_subtotal_linea := (v_precio * (v_item->>'cantidad')::int4) - v_descuento_linea;
      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id);
      v_stock_anterior := v_producto.stock_actual;
      update productos set stock_almacen = stock_almacen - (v_item->>'cantidad')::int4 where id = v_producto.id;
      select stock_actual into v_stock_nuevo from productos where id = v_producto.id;
      insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id)
      values (v_producto.id, 'venta', (v_item->>'cantidad')::int4, v_stock_anterior, v_stock_nuevo, v_venta_id, 'venta', v_empleado_id);
      v_subtotal_productos := v_subtotal_productos + (v_precio * (v_item->>'cantidad')::int4);
      v_total_descuentos := v_total_descuentos + v_descuento_linea;
      v_total_iva := v_total_iva + (v_iva_linea * (v_item->>'cantidad')::int4);
    end if;
  end loop;

  if p_servicios is not null and jsonb_array_length(p_servicios) > 0 then
    for v_servicio in select * from jsonb_array_elements(p_servicios) loop
      insert into venta_servicios (venta_id, servicio_id, nombre_servicio, precio_aplicado)
      values (v_venta_id, (v_servicio->>'servicio_id')::uuid, v_servicio->>'nombre_servicio', (v_servicio->>'precio_aplicado')::numeric);
      v_subtotal_servicios := v_subtotal_servicios + (v_servicio->>'precio_aplicado')::numeric;
    end loop;
  end if;

  -- Una venta con precio por cantidad no admite descuento global ni total editado (los demás productos sí admiten
  -- descuento por línea)
  if (v_hay_tramos or v_hay_promos) and (p_total_manual is not null
                       or (p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0)) then
    raise exception 'Esta venta tiene productos con precio por cantidad o en promoción: no admite descuento global ni total editado';
  end if;

  v_total_bruto := (v_subtotal_productos - v_total_descuentos) + v_subtotal_servicios;

  -- Descuento global: el total editado a mano (p_total_manual) o un porcentaje sobre el total.
  v_total_calculado := v_total_bruto;
  if p_total_manual is not null then
    if p_total_manual <= 0 then
      raise exception 'El total de la venta debe ser mayor que cero';
    end if;
    if p_total_manual > ceil(v_total_calculado / 100) * 100 then
      raise exception 'El total editado ($%) no puede ser mayor que el total de la venta ($%)',
        p_total_manual, ceil(v_total_calculado / 100) * 100;
    end if;
    v_total_descuentos := v_total_descuentos + greatest(v_total_calculado - p_total_manual, 0);
    v_total_bruto := p_total_manual;
  elsif p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0 then
    declare v_descuento_global numeric;
    begin
      v_descuento_global := v_total_bruto * p_descuento_total_porcentaje / 100;
      v_total_descuentos := v_total_descuentos + v_descuento_global;
      v_total_bruto := v_total_bruto - v_descuento_global;
    end;
  end if;

  -- Descuento acumulado (productos + global) sobre el valor bruto: el mismo límite que aplica el formulario.
  select coalesce(max(max_descuento_porcentaje), 0.10) into v_max_descuento from configuracion_negocio;
  v_valor_bruto := v_subtotal_productos + v_subtotal_servicios;
  if v_valor_bruto > 0 and (v_valor_bruto - v_total_bruto) / v_valor_bruto > v_max_descuento + 0.001 then
    raise exception 'El descuento acumulado (% %%) supera el máximo permitido (% %%)',
      round((v_valor_bruto - v_total_bruto) / v_valor_bruto * 100, 1), round(v_max_descuento * 100);
  end if;

  if mod(v_total_bruto, 100) = 0 then
    v_total_redondeado := v_total_bruto;
  else
    v_total_redondeado := ceil(v_total_bruto / 100) * 100;
  end if;

  update ventas set
    subtotal = v_subtotal_productos + v_subtotal_servicios,
    total_descuentos = v_total_descuentos,
    total_iva = v_total_iva,
    total = v_total_redondeado,
    total_redondeado = v_total_redondeado
  where id = v_venta_id;

  -- Los pagos deben sumar exactamente el total de la venta (la pantalla también lo valida)
  declare v_suma_pagos numeric;
  begin
    if exists (select 1 from jsonb_array_elements(p_pagos) p where coalesce((p->>'monto')::numeric, 0) < 0) then
      raise exception 'Un pago no puede ser negativo';
    end if;
    select coalesce(sum((p->>'monto')::numeric), 0) into v_suma_pagos from jsonb_array_elements(p_pagos) p;
    if abs(v_suma_pagos - v_total_redondeado) > 1 then
      raise exception 'Los pagos ($%) no suman el total de la venta ($%). Revisa los montos e intenta de nuevo.', round(v_suma_pagos)::bigint, round(v_total_redondeado)::bigint;
    end if;
  end;

  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    insert into venta_pagos (venta_id, metodo, monto, monto_recibido, vueltas)
    values (v_venta_id, v_pago->>'metodo', (v_pago->>'monto')::numeric, (v_pago->>'monto_recibido')::numeric, (v_pago->>'vueltas')::numeric);

    insert into movimientos_caja (fecha, hora, tipo_movimiento, origen_destino, monto, referencia_id, referencia_tipo, empleado_id)
    values ((now() at time zone 'America/Bogota')::date, (now() at time zone 'America/Bogota')::time,
      'ingreso', v_pago->>'metodo', (v_pago->>'monto')::numeric, v_venta_id, 'venta', v_empleado_id);

    -- ✅ FIX: actualizar saldos para TODOS los medios incluido efectivo
    v_medio := case when v_pago->>'metodo' in ('efectivo', 'caja_menor') then 'efectivo' else v_pago->>'metodo' end;
    insert into saldos_medios_pago (medio, saldo_acumulado)
    values (v_medio, (v_pago->>'monto')::numeric)
    on conflict (medio) do update
    set saldo_acumulado = saldos_medios_pago.saldo_acumulado + excluded.saldo_acumulado,
        updated_at = now();
  end loop;

  return v_venta_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.registrar_venta_credito(p_cliente_id uuid, p_items jsonb, p_servicios jsonb DEFAULT NULL::jsonb, p_descuento_habilitado boolean DEFAULT false, p_descuento_tipo text DEFAULT NULL::text, p_descuento_total_porcentaje numeric DEFAULT 0, p_fecha_pago_programada date DEFAULT NULL::date, p_observaciones text DEFAULT NULL::text, p_factura_electronica boolean DEFAULT false, p_total_manual numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total_calculado numeric;
  v_valor_bruto numeric;
  v_max_descuento numeric;
  v_empleado_id uuid := auth.uid();
  v_venta_id uuid;
  v_item jsonb;
  v_servicio jsonb;
  v_producto record;
  v_subtotal_productos numeric := 0;
  v_subtotal_servicios numeric := 0;
  v_total_descuentos numeric := 0;
  v_total_iva numeric := 0;
  v_subtotal_linea numeric;
  v_descuento_linea numeric;
  v_iva_linea numeric;
  v_total_bruto numeric;
  v_total_redondeado numeric;
  v_stock_anterior int4;
  v_stock_nuevo int4;
  v_remanente_actual numeric;
  v_cantidad_fraccion numeric;
  v_unidades_a_descontar int4;
  v_costo_unitario numeric;
  v_numero_ticket int4;
  -- Precio por cantidad
  v_precio numeric;
  v_precio_tramo numeric;
  v_tramo_desde int4;
  v_cantidad_producto int4;
  v_precio_esperado numeric;
  v_hay_tramos boolean := false;
  -- Promociones
  v_promocion_id uuid;
  v_precio_promo numeric;
  v_hay_promos boolean := false;
begin
  if p_cliente_id is null then
    raise exception 'Las ventas a crédito requieren un cliente';
  end if;

  -- Verificar que no es cliente genérico
  if exists (select 1 from clientes where id = p_cliente_id and es_cliente_generico = true) then
    raise exception 'Las ventas a crédito no pueden registrarse al Cliente General';
  end if;
  if p_descuento_total_porcentaje > 10 then
    raise exception 'El descuento total no puede superar el 10%%';
  end if;

  select coalesce(max(numero_ticket), 0) + 1 into v_numero_ticket
  from ventas where fecha = current_date;

  insert into ventas (
    numero_ticket, fecha, hora, empleado_id, cliente_id, tipo_pago,
    subtotal, descuento_global, descuento_habilitado, descuento_tipo,
    descuento_total_porcentaje, total_descuentos, total_iva, total,
    factura_electronica, observaciones, estado
  ) values (
    v_numero_ticket, current_date, current_time,
    v_empleado_id, p_cliente_id, 'credito',
    0, 0, coalesce(p_descuento_habilitado, false), p_descuento_tipo,
    coalesce(p_descuento_total_porcentaje, 0), 0, 0, 0,
    coalesce(p_factura_electronica, false), p_observaciones, 'credito'
  )
  returning id into v_venta_id;

  -- Procesar items (misma lógica que registrar_venta)
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_producto from productos
    where id = (v_item->>'producto_id')::uuid for update;

    if not found then
      raise exception 'Producto no encontrado';
    end if;
    if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 10 then
      raise exception 'El descuento del producto "%" no puede superar el 10%%', v_producto.nombre;
    end if;

    v_costo_unitario := coalesce(v_producto.precio_costo_base, 0);

    if coalesce((v_item->>'es_fraccionado')::boolean, false) then
      v_cantidad_fraccion := (v_item->>'cantidad_fraccion')::numeric;
      if v_cantidad_fraccion is null or v_cantidad_fraccion <= 0 then
        raise exception 'Cantidad fraccionada inválida para %', v_producto.nombre;
      end if;
      if mod(v_cantidad_fraccion, v_producto.cantidad_minima_venta) <> 0 then
        raise exception 'La cantidad % no es múltiplo del mínimo % para %',
          v_cantidad_fraccion, v_producto.cantidad_minima_venta, v_producto.nombre;
      end if;
      v_remanente_actual := v_producto.remanente_fraccion;

      if v_remanente_actual >= v_cantidad_fraccion then
        update productos set remanente_fraccion = remanente_fraccion - v_cantidad_fraccion where id = v_producto.id;
      else
        v_unidades_a_descontar := ceil((v_cantidad_fraccion - v_remanente_actual) / v_producto.cantidad_total_unidad);
        if v_producto.stock_almacen < v_unidades_a_descontar then
          raise exception 'Stock insuficiente para % (fraccionado)', v_producto.nombre;
        end if;
        v_stock_anterior := v_producto.stock_actual;
        update productos
        set stock_almacen = stock_almacen - v_unidades_a_descontar,
            remanente_fraccion = remanente_fraccion + (v_unidades_a_descontar * v_producto.cantidad_total_unidad) - v_cantidad_fraccion
        where id = v_producto.id;
        select stock_actual into v_stock_nuevo from productos where id = v_producto.id;
        insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id)
        values (v_producto.id, 'venta', v_unidades_a_descontar, v_stock_anterior, v_stock_nuevo, v_venta_id, 'venta', v_empleado_id);
      end if;

      v_subtotal_linea := v_producto.precio_por_unidad_medida * v_cantidad_fraccion;
      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, cantidad_fraccion, descuento_habilitado, descuento_porcentaje, costo_unitario)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_producto.precio_por_unidad_medida, (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end), 1, 0, v_subtotal_linea, true, v_cantidad_fraccion, false, 0, v_costo_unitario);
      -- IVA informativo de la línea por fracción: el contenido en el precio de cada metro o kilo vendido
      v_total_iva := v_total_iva + (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end) * v_cantidad_fraccion;
      v_subtotal_productos := v_subtotal_productos + v_subtotal_linea;

    else
      if v_producto.stock_almacen < (v_item->>'cantidad')::int4 then
        raise exception 'Stock insuficiente para %', v_producto.nombre;
      end if;

      -- Precio por cantidad: el tramo de mayor cantidad mínima que alcance lo que se lleva de este producto en toda la
      -- venta y que sea más barato que el precio normal (igual que tramoAplicable en src/lib/precios-cantidad.ts)
      -- Promoción vigente (precio_promocion): su precio reemplaza al normal como base
      v_promocion_id := null;
      v_precio_promo := null;
      select pp.promocion_id, pp.precio into v_promocion_id, v_precio_promo from public.precio_promocion(v_producto.id) pp;
      v_precio := coalesce(v_precio_promo, v_producto.precio_venta);
      v_tramo_desde := null;
      v_precio_tramo := null;
      select coalesce(sum((e->>'cantidad')::int4), 0) into v_cantidad_producto
      from jsonb_array_elements(p_items) e
      where (e->>'producto_id')::uuid = v_producto.id and not coalesce((e->>'es_fraccionado')::boolean, false);
      select t.cantidad_minima, t.precio_unitario into v_tramo_desde, v_precio_tramo
      from precios_cantidad t
      where t.producto_id = v_producto.id and t.cantidad_minima <= v_cantidad_producto
        and t.precio_unitario < v_precio
      order by t.cantidad_minima desc
      limit 1;
      if v_tramo_desde is not null then
        v_precio := v_precio_tramo;
        v_promocion_id := null;
        v_hay_tramos := true;
        -- Una línea con precio por cantidad no admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" lleva precio por cantidad (desde % unidades) y no admite descuento',
            v_producto.nombre, v_tramo_desde;
        end if;
      elsif v_promocion_id is not null then
        v_hay_promos := true;
        -- Una línea en promoción tampoco admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" está en promoción y no admite descuento', v_producto.nombre;
        end if;
      end if;
      -- El precio que mostró la pantalla tiene que ser el que cobra la base: si cambió, se avisa en vez de cobrar otro
      v_precio_esperado := (v_item->>'precio_unitario')::numeric;
      if v_precio_esperado is not null and abs(v_precio_esperado - v_precio) > 0.005 then
        raise exception 'El precio de "%" cambió (en pantalla $%, ahora $%). Quítalo y vuelve a agregarlo.',
          v_producto.nombre, v_precio_esperado, v_precio;
      end if;
      -- IVA informativo: el contenido en el precio cobrado, que ya trae el IVA
      -- (iva_incluido se refiere al costo, no al precio).
      if v_producto.tiene_iva then
        v_iva_linea := v_precio - (v_precio / (1 + v_producto.porcentaje_iva / 100));
      else
        v_iva_linea := 0;
      end if;

      v_descuento_linea := v_precio * (v_item->>'cantidad')::int4 * coalesce((v_item->>'descuento_porcentaje')::numeric, 0) / 100;
      v_subtotal_linea := (v_precio * (v_item->>'cantidad')::int4) - v_descuento_linea;

      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id);

      v_stock_anterior := v_producto.stock_actual;
      update productos set stock_almacen = stock_almacen - (v_item->>'cantidad')::int4 where id = v_producto.id;
      select stock_actual into v_stock_nuevo from productos where id = v_producto.id;
      insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id)
      values (v_producto.id, 'venta', (v_item->>'cantidad')::int4, v_stock_anterior, v_stock_nuevo, v_venta_id, 'venta', v_empleado_id);

      v_subtotal_productos := v_subtotal_productos + (v_precio * (v_item->>'cantidad')::int4);
      v_total_descuentos := v_total_descuentos + v_descuento_linea;
      v_total_iva := v_total_iva + (v_iva_linea * (v_item->>'cantidad')::int4);
    end if;
  end loop;

  if p_servicios is not null and jsonb_array_length(p_servicios) > 0 then
    for v_servicio in select * from jsonb_array_elements(p_servicios)
    loop
      insert into venta_servicios (venta_id, servicio_id, nombre_servicio, precio_aplicado)
      values (v_venta_id, (v_servicio->>'servicio_id')::uuid, v_servicio->>'nombre_servicio', (v_servicio->>'precio_aplicado')::numeric);
      v_subtotal_servicios := v_subtotal_servicios + (v_servicio->>'precio_aplicado')::numeric;
    end loop;
  end if;

  -- Una venta con precio por cantidad no admite descuento global ni total editado (los demás productos sí admiten
  -- descuento por línea)
  if (v_hay_tramos or v_hay_promos) and (p_total_manual is not null
                       or (p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0)) then
    raise exception 'Esta venta tiene productos con precio por cantidad o en promoción: no admite descuento global ni total editado';
  end if;

  v_total_bruto := (v_subtotal_productos - v_total_descuentos) + v_subtotal_servicios;

  -- Descuento global: el total editado a mano (p_total_manual) o un porcentaje sobre el total.
  v_total_calculado := v_total_bruto;
  if p_total_manual is not null then
    if p_total_manual <= 0 then
      raise exception 'El total de la venta debe ser mayor que cero';
    end if;
    if p_total_manual > ceil(v_total_calculado / 100) * 100 then
      raise exception 'El total editado ($%) no puede ser mayor que el total de la venta ($%)',
        p_total_manual, ceil(v_total_calculado / 100) * 100;
    end if;
    v_total_descuentos := v_total_descuentos + greatest(v_total_calculado - p_total_manual, 0);
    v_total_bruto := p_total_manual;
  elsif p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0 then
    declare v_descuento_global numeric;
    begin
      v_descuento_global := v_total_bruto * p_descuento_total_porcentaje / 100;
      v_total_descuentos := v_total_descuentos + v_descuento_global;
      v_total_bruto := v_total_bruto - v_descuento_global;
    end;
  end if;

  -- Descuento acumulado (productos + global) sobre el valor bruto: el mismo límite que aplica el formulario.
  select coalesce(max(max_descuento_porcentaje), 0.10) into v_max_descuento from configuracion_negocio;
  v_valor_bruto := v_subtotal_productos + v_subtotal_servicios;
  if v_valor_bruto > 0 and (v_valor_bruto - v_total_bruto) / v_valor_bruto > v_max_descuento + 0.001 then
    raise exception 'El descuento acumulado (% %%) supera el máximo permitido (% %%)',
      round((v_valor_bruto - v_total_bruto) / v_valor_bruto * 100, 1), round(v_max_descuento * 100);
  end if;

  if mod(v_total_bruto, 100) = 0 then v_total_redondeado := v_total_bruto;
  else v_total_redondeado := ceil(v_total_bruto / 100) * 100;
  end if;

  update ventas set
    subtotal = v_subtotal_productos + v_subtotal_servicios,
    total_descuentos = v_total_descuentos,
    total_iva = v_total_iva,
    total = v_total_redondeado,
    total_redondeado = v_total_redondeado
  where id = v_venta_id;

  -- Registrar en ventas_credito
  insert into ventas_credito (venta_id, cliente_id, saldo_pendiente, monto_original, fecha_pago_programada)
  values (v_venta_id, p_cliente_id, v_total_redondeado, v_total_redondeado, p_fecha_pago_programada);

  -- Aumentar saldo de crédito en saldos_medios_pago
  update saldos_medios_pago
  set saldo_acumulado = saldo_acumulado + v_total_redondeado,
      updated_at = now()
  where medio = 'credito';

  -- Registrar movimiento de caja
  insert into movimientos_caja (fecha, hora, tipo_movimiento, origen_destino, monto, referencia_id, referencia_tipo, empleado_id, observaciones)
  values (current_date, current_time, 'ingreso', 'credito', v_total_redondeado, v_venta_id, 'venta_credito', v_empleado_id, 'Venta a crédito');

  return v_venta_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.cambiar_productos(p_venta_id uuid, p_items_retirar jsonb, p_items_agregar jsonb, p_observacion text, p_medio_pago text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_usuario_id uuid := auth.uid();
  v_rol text;
  v_venta record;
  v_item_ret jsonb;
  v_item_agr jsonb;
  v_venta_item record;
  v_producto record;
  v_cantidad int4;
  v_ya_devuelto int4;
  v_restante int4;
  v_stock_anterior int4;
  v_stock_nuevo int4;
  v_iva_linea numeric;
  v_pct_global numeric;
  v_subtotal_servicios numeric;
  v_base_antes numeric;
  v_descuentos_linea_antes numeric;
  v_descuento_global_antes numeric;
  v_calculado_antes numeric;
  v_subtotal_productos numeric;
  v_descuentos_linea numeric;
  v_total_iva numeric;
  v_total_bruto numeric;
  v_descuento_global numeric;
  v_calculado_nuevo numeric;
  v_total_nuevo numeric;
  v_diferencia numeric;
  v_devolucion_id uuid;
  v_medio_destino text;
  v_credito record;
  v_tiene_credito boolean;
  v_ajuste_credito numeric := 0;
  v_saldo_nuevo numeric;
  v_caja numeric;
  -- Precio por cantidad
  v_precio numeric;
  v_precio_tramo numeric;
  v_tramo_desde int4;
  v_cantidad_producto int4;
  v_precio_esperado numeric;
  v_con_descuento_global boolean;
  v_promocion_id uuid;
  v_precio_promo numeric;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select rol into v_rol from profiles where id = v_usuario_id;
  if v_rol is distinct from 'administrador' then
    raise exception 'Solo un administrador puede registrar cambios';
  end if;

  if p_observacion is null or trim(p_observacion) = '' then
    raise exception 'La observación es obligatoria para registrar un cambio';
  end if;

  select * into v_venta from ventas where id = p_venta_id for update;
  if not found then raise exception 'Venta no encontrada'; end if;
  if v_venta.estado = 'anulada' then raise exception 'No se puede modificar una venta anulada'; end if;

  -- Medio por el que se cobra o devuelve la diferencia: el elegido; si no, el de la venta cuando se pagó
  -- con uno solo; si no, efectivo
  v_medio_destino := lower(coalesce(
    nullif(trim(p_medio_pago), ''),
    case when v_venta.tipo_pago in ('efectivo', 'nequi', 'daviplata', 'tarjeta') then v_venta.tipo_pago end,
    'efectivo'
  ));
  if v_medio_destino = 'caja_menor' then v_medio_destino := 'efectivo'; end if;
  if v_medio_destino not in ('efectivo', 'nequi', 'daviplata', 'tarjeta') then
    raise exception 'Medio de pago no válido: %', p_medio_pago;
  end if;

  -- Valor calculado de la venta antes del cambio, como registrar_venta: líneas (subtotal_linea ya trae su
  -- descuento) y servicios, menos el descuento global, redondeado a la centena
  v_pct_global := case when v_venta.descuento_habilitado then coalesce(v_venta.descuento_total_porcentaje, 0) else 0 end;
  select coalesce(sum(subtotal_linea), 0), coalesce(sum(descuento_linea), 0)
  into v_base_antes, v_descuentos_linea_antes
  from venta_items where venta_id = p_venta_id;
  select coalesce(sum(precio_aplicado), 0) into v_subtotal_servicios
  from venta_servicios where venta_id = p_venta_id;
  v_base_antes := v_base_antes + v_subtotal_servicios;
  v_descuento_global_antes := v_base_antes * v_pct_global / 100;
  v_calculado_antes := v_base_antes - v_descuento_global_antes;
  if mod(v_calculado_antes, 100) <> 0 then
    v_calculado_antes := ceil(v_calculado_antes / 100) * 100;
  end if;

  -- Retirar: las unidades vuelven al almacén y la línea se reduce (se borra solo si sale completa)
  for v_item_ret in select * from jsonb_array_elements(coalesce(p_items_retirar, '[]'::jsonb))
  loop
    select * into v_venta_item
    from venta_items
    where id = (v_item_ret->>'venta_item_id')::uuid
      and venta_id = p_venta_id
      and es_fraccionado = false
    for update;

    if not found then
      raise exception 'Ítem no encontrado o es fraccionado (no elegible para cambio)';
    end if;

    v_cantidad := (v_item_ret->>'cantidad')::int4;
    select coalesce(sum(cantidad), 0) into v_ya_devuelto
    from devolucion_items where venta_item_id = v_venta_item.id;

    if v_cantidad is null or v_cantidad <= 0 or v_cantidad > v_venta_item.cantidad - v_ya_devuelto then
      raise exception 'Cantidad a retirar no válida para %: quedan % unidades',
        v_venta_item.nombre_producto, v_venta_item.cantidad - v_ya_devuelto;
    end if;

    select stock_actual into v_stock_anterior from productos where id = v_venta_item.producto_id for update;

    update productos
    set stock_almacen = stock_almacen + v_cantidad
    where id = v_venta_item.producto_id;

    select stock_actual into v_stock_nuevo from productos where id = v_venta_item.producto_id;

    insert into movimientos_inventario (
      producto_id, tipo, cantidad, stock_anterior, stock_nuevo,
      referencia_id, referencia_tipo, empleado_id, notas
    ) values (
      v_venta_item.producto_id, 'devolucion', v_cantidad,
      v_stock_anterior, v_stock_nuevo,
      p_venta_id, 'cambio', v_usuario_id,
      'Retiro en cambio: ' || p_observacion
    );

    v_restante := v_venta_item.cantidad - v_cantidad;
    if v_restante = 0 then
      delete from venta_items where id = v_venta_item.id;
    else
      -- El descuento de la línea se reparte por unidad: queda el de las unidades que siguen vendidas
      update venta_items set
        cantidad = v_restante,
        descuento_linea = round(descuento_linea * v_restante / cantidad, 2),
        subtotal_linea = precio_unitario * v_restante - round(descuento_linea * v_restante / cantidad, 2)
      where id = v_venta_item.id;
    end if;
  end loop;

  -- Agregar los productos nuevos, sin descuento de línea: a precio de venta o, si lo que se agrega de un producto
  -- alcanza un tramo, a precio por cantidad. Si la venta tiene descuento global (porcentaje o total editado), van a
  -- precio normal, porque una venta no puede tener las dos cosas.
  v_con_descuento_global := v_pct_global > 0 or coalesce(v_venta.descuento_tipo, '') = 'manual';
  for v_item_agr in select * from jsonb_array_elements(coalesce(p_items_agregar, '[]'::jsonb))
  loop
    v_cantidad := (v_item_agr->>'cantidad')::int4;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad no válida para el producto %', v_item_agr->>'producto_id';
    end if;

    select * into v_producto
    from productos
    where id = (v_item_agr->>'producto_id')::uuid
    for update;

    if not found then
      raise exception 'Producto % no encontrado', v_item_agr->>'producto_id';
    end if;

    if v_producto.stock_almacen < v_cantidad then
      raise exception 'Stock insuficiente en almacén para %', v_producto.nombre;
    end if;

    -- Precio por cantidad: el tramo que alcance lo que se agrega de este producto en el cambio (igual que en la venta)
    -- Promoción vigente (precio_promocion): si la venta no tiene descuento global, su precio es la base
    v_precio := v_producto.precio_venta;
    v_promocion_id := null;
    v_tramo_desde := null;
    v_precio_tramo := null;
    if not v_con_descuento_global then
      v_precio_promo := null;
      select pp.promocion_id, pp.precio into v_promocion_id, v_precio_promo from public.precio_promocion(v_producto.id) pp;
      v_precio := coalesce(v_precio_promo, v_producto.precio_venta);
      select coalesce(sum((e->>'cantidad')::int4), 0) into v_cantidad_producto
      from jsonb_array_elements(p_items_agregar) e
      where (e->>'producto_id')::uuid = v_producto.id;
      select t.cantidad_minima, t.precio_unitario into v_tramo_desde, v_precio_tramo
      from precios_cantidad t
      where t.producto_id = v_producto.id and t.cantidad_minima <= v_cantidad_producto
        and t.precio_unitario < v_precio
      order by t.cantidad_minima desc
      limit 1;
      if v_tramo_desde is not null then
        v_precio := v_precio_tramo;
        v_promocion_id := null;
      end if;
    end if;
    -- El precio que mostró la pantalla tiene que ser el que cobra la base: si cambió, se avisa en vez de cobrar otro
    v_precio_esperado := (v_item_agr->>'precio_unitario')::numeric;
    if v_precio_esperado is not null and abs(v_precio_esperado - v_precio) > 0.005 then
      raise exception 'El precio de "%" cambió (en pantalla $%, ahora $%). Quítalo y vuelve a agregarlo.',
        v_producto.nombre, v_precio_esperado, v_precio;
    end if;

    -- IVA informativo: el contenido en el precio cobrado, que ya trae el IVA
    -- (iva_incluido se refiere al costo, no al precio).
    if v_producto.tiene_iva then
      v_iva_linea := v_precio - (v_precio / (1 + v_producto.porcentaje_iva / 100));
    else
      v_iva_linea := 0;
    end if;

    insert into venta_items (
      venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario,
      cantidad, descuento_linea, subtotal_linea, es_fraccionado, costo_unitario, precio_cantidad_desde, promocion_id
    ) values (
      p_venta_id, v_producto.id, v_producto.nombre,
      v_precio, v_iva_linea,
      v_cantidad, 0, v_precio * v_cantidad, false,
      coalesce(v_producto.precio_costo_base, 0), v_tramo_desde, v_promocion_id
    );

    v_stock_anterior := v_producto.stock_actual;

    update productos
    set stock_almacen = stock_almacen - v_cantidad
    where id = v_producto.id;

    select stock_actual into v_stock_nuevo from productos where id = v_producto.id;

    insert into movimientos_inventario (
      producto_id, tipo, cantidad, stock_anterior, stock_nuevo,
      referencia_id, referencia_tipo, empleado_id, notas
    ) values (
      v_producto.id, 'venta', v_cantidad,
      v_stock_anterior, v_stock_nuevo,
      p_venta_id, 'cambio', v_usuario_id,
      'Entrada en cambio: ' || p_observacion
    );
  end loop;

  -- Valor calculado después del cambio, igual que antes
  select
    coalesce(sum(subtotal_linea + descuento_linea), 0),
    coalesce(sum(descuento_linea), 0),
    coalesce(sum(iva_unitario * cantidad) filter (where not es_fraccionado), 0)
  into v_subtotal_productos, v_descuentos_linea, v_total_iva
  from venta_items where venta_id = p_venta_id;

  v_total_bruto := v_subtotal_productos - v_descuentos_linea + v_subtotal_servicios;
  v_descuento_global := v_total_bruto * v_pct_global / 100;
  v_calculado_nuevo := v_total_bruto - v_descuento_global;
  if mod(v_calculado_nuevo, 100) <> 0 then
    v_calculado_nuevo := ceil(v_calculado_nuevo / 100) * 100;
  end if;

  -- Se cobra o devuelve lo que cambia el valor calculado. El total pagado se ajusta en esa cantidad, así que un
  -- total editado a mano (descuento manual) y el redondeo que ya pagó el cliente se conservan tal cual.
  v_total_nuevo := round(greatest(v_venta.total + (v_calculado_nuevo - v_calculado_antes), 0), 2);
  v_diferencia := v_total_nuevo - v_venta.total;

  -- Venta a crédito: una diferencia a favor del cliente baja primero la deuda y solo lo que pase de ella se
  -- devuelve en dinero; una diferencia a cobrar se suma a la deuda si el crédito sigue abierto (si ya está pagado,
  -- se cobra en caja como en una venta de contado). v_caja es lo que entra (+) o sale (-) por el medio elegido.
  select * into v_credito from ventas_credito where venta_id = p_venta_id for update;
  v_tiene_credito := found;
  if v_tiene_credito then
    if v_diferencia > 0 and v_credito.saldo_pendiente > 0 then
      v_ajuste_credito := v_diferencia;
    elsif v_diferencia < 0 then
      v_ajuste_credito := -least(-v_diferencia, v_credito.saldo_pendiente);
    end if;
    v_saldo_nuevo := v_credito.saldo_pendiente + v_ajuste_credito;
  end if;
  v_caja := v_diferencia - v_ajuste_credito;

  -- monto_devuelto y monto_cobrado son el dinero que sale o entra; lo que cambia la deuda va en ajuste_credito
  insert into devoluciones (
    venta_id, tipo, observacion,
    monto_devuelto, monto_cobrado, ajuste_credito, registrado_por
  ) values (
    p_venta_id, 'cambio', p_observacion,
    case when v_caja < 0 then abs(v_caja) else 0 end,
    case when v_caja > 0 then v_caja else 0 end,
    v_ajuste_credito,
    v_usuario_id
  )
  returning id into v_devolucion_id;

  if v_caja <> 0 then
    insert into movimientos_caja (
      fecha, hora, tipo_movimiento, origen_destino, monto,
      referencia_id, referencia_tipo, empleado_id, observaciones
    ) values (
      current_date, current_time,
      case when v_caja > 0 then 'ingreso' else 'egreso' end,
      v_medio_destino,
      abs(v_caja),
      p_venta_id, 'cambio', v_usuario_id,
      'Cambio de producto: ' || p_observacion
    );

    update saldos_medios_pago
    set saldo_acumulado = saldo_acumulado + v_caja,
        updated_at = now()
    where medio = v_medio_destino;
  end if;

  if v_ajuste_credito <> 0 then
    insert into movimientos_caja (
      fecha, hora, tipo_movimiento, origen_destino, monto,
      referencia_id, referencia_tipo, empleado_id, observaciones
    ) values (
      current_date, current_time,
      case when v_ajuste_credito > 0 then 'ingreso' else 'egreso' end,
      'credito',
      abs(v_ajuste_credito),
      p_venta_id, 'cambio', v_usuario_id,
      case when v_ajuste_credito > 0 then 'Cambio de producto sumado a la deuda: '
           else 'Cambio de producto descontado de la deuda: ' end || p_observacion
    );

    update saldos_medios_pago
    set saldo_acumulado = saldo_acumulado + v_ajuste_credito,
        updated_at = now()
    where medio = 'credito';

    update ventas_credito set
      saldo_pendiente = v_saldo_nuevo,
      estado = case when v_saldo_nuevo <= 0 then 'pagado' else estado end,
      updated_at = now()
    where id = v_credito.id;
  end if;

  -- total_descuentos cambia lo que cambian los descuentos de línea y global (el manual, si lo hay, se queda)
  update ventas set
    subtotal = v_subtotal_productos + v_subtotal_servicios,
    total_descuentos = greatest(total_descuentos
      + (v_descuentos_linea - v_descuentos_linea_antes)
      + (v_descuento_global - v_descuento_global_antes), 0),
    total_iva = v_total_iva,
    total = v_total_nuevo,
    total_redondeado = v_total_nuevo,
    -- Si el cambio salda la deuda, la venta deja de estar a crédito, como al pagarla con abonos
    estado = case when estado = 'credito' and v_ajuste_credito < 0 and v_saldo_nuevo <= 0 then 'completada'
                  else estado end
  where id = p_venta_id;

  -- cobrar_al_cliente y devolver_al_cliente son dinero por el medio elegido; ajuste_credito, lo que cambió la deuda
  return jsonb_build_object(
    'devolucion_id', v_devolucion_id,
    'diferencia', v_diferencia,
    'cobrar_al_cliente', case when v_caja > 0 then v_caja else 0 end,
    'devolver_al_cliente', case when v_caja < 0 then abs(v_caja) else 0 end,
    'ajuste_credito', v_ajuste_credito,
    'saldo_credito', case when v_tiene_credito then v_saldo_nuevo end,
    'total_nuevo', v_total_nuevo,
    'medio', v_medio_destino
  );
end;
$function$;

-- 7. Pedido web: la promoción vigente es la base
CREATE OR REPLACE FUNCTION web_copia.recibir_pedido()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tel text := regexp_replace(coalesce(new.telefono, ''), '[^0-9]', '', 'g');
  v_nombre text := nullif(btrim(regexp_replace(coalesce(new.nombre, ''), '\s+', ' ', 'g')), '');
  v_empresa text := nullif(btrim(new.empresa), '');
  v_correo text := lower(nullif(btrim(new.correo), ''));
  v_direccion text := nullif(btrim(new.direccion), '');
  v_barrio text := nullif(btrim(new.barrio), '');
  v_notas text := nullif(btrim(new.notas), '');
  v_item jsonb;
  v_prod web.catalogo%rowtype;
  v_modo text;
  v_cant numeric;
  v_precio numeric;
  v_base numeric;
  v_unidad text;
  v_minimo numeric;
  v_items jsonb := '[]'::jsonb;
  v_vistos text[] := '{}';
  v_subtotal numeric := 0;
  v_zona jsonb;
  v_costo numeric := 0;
  v_quien text;
  v_lat numeric := round(new.cliente_lat, 6);
  v_lng numeric := round(new.cliente_lng, 6);
  v_local jsonb;
  v_dist numeric;
  v_zona_por text;
  v_max numeric;
begin
  if length(v_tel) = 12 and left(v_tel, 2) = '57' then v_tel := substr(v_tel, 3); end if;
  if v_tel !~ '^[36][0-9]{9}$' then
    raise exception 'Escribe un celular o teléfono de 10 dígitos para que te podamos confirmar el pedido.';
  end if;
  if v_nombre is null or length(v_nombre) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if length(v_nombre) > 80 or length(coalesce(v_empresa, '')) > 120 or length(coalesce(v_correo, '')) > 120
     or length(coalesce(v_direccion, '')) > 200 or length(coalesce(v_barrio, '')) > 80
     or length(coalesce(v_notas, '')) > 500 or length(coalesce(new.texto_autorizacion, '')) > 800 then
    raise exception 'Alguno de los datos es demasiado largo. Revisa el formulario.';
  end if;
  if v_correo is not null and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no parece correcto. Revísalo o déjalo en blanco.';
  end if;
  if not coalesce(new.autoriza_datos, false) or nullif(btrim(new.texto_autorizacion), '') is null then
    raise exception 'Para enviar el pedido necesitamos tu autorización para usar tus datos.';
  end if;
  if new.tipo not in ('pedido', 'cotizacion') or new.entrega not in ('recoger', 'domicilio') then
    raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
  end if;
  if new.codigo !~ '^W-[2-9A-HJ-NP-Z]{5}$' then
    raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
  end if;

  if (select count(*) from public.pedidos_web where telefono = v_tel and creado_en > now() - interval '1 hour') >= 5 then
    raise exception 'Ya recibimos varios pedidos de este número en la última hora. Escríbenos por WhatsApp y te ayudamos.';
  end if;
  if (select count(*) from public.pedidos_web where creado_en > now() - interval '10 minutes') >= 40 then
    raise exception 'En este momento estamos recibiendo muchos pedidos. Inténtalo en unos minutos o escríbenos por WhatsApp.';
  end if;

  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'Tu lista está vacía.';
  end if;
  if jsonb_array_length(new.items) > 80 then
    raise exception 'La lista tiene demasiados productos para un pedido web. Escríbenos por WhatsApp y te ayudamos.';
  end if;

  for v_item in select value from jsonb_array_elements(new.items) loop
    v_quien := coalesce(nullif(left(btrim(v_item ->> 'nombre'), 80), ''), 'Un producto de tu lista');
    v_modo := v_item ->> 'modo';
    if jsonb_typeof(v_item -> 'cantidad') <> 'number' or v_modo not in ('u', 'f')
       or coalesce(v_item ->> 'producto_id', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    v_cant := (v_item ->> 'cantidad')::numeric;
    if (v_item ->> 'producto_id') || v_modo = any (v_vistos) then
      raise exception '% aparece dos veces en la lista.', v_quien;
    end if;
    v_vistos := v_vistos || ((v_item ->> 'producto_id') || v_modo);

    select * into v_prod from web.catalogo where producto_id = (v_item ->> 'producto_id')::uuid;
    if not found then
      raise exception '% ya no está en la tienda. Quítalo de la lista para enviar el pedido.', v_quien;
    end if;
    if new.tipo = 'pedido' and v_prod.disponibilidad = 'agotado' then
      raise exception '% está agotado. Quítalo de la lista o pide una cotización.', v_prod.nombre;
    end if;
    if v_cant <= 0 or v_cant > 9999 or v_cant <> round(v_cant, 2) then
      raise exception 'La cantidad de % no es válida.', v_prod.nombre;
    end if;

    if v_modo = 'f' then
      if not v_prod.vender_por_fraccion or v_prod.precio_por_unidad_medida is null or v_prod.precio_por_unidad_medida <= 0 then
        raise exception '% ya no se vende por fracción. Quítalo de la lista y agrégalo de nuevo.', v_prod.nombre;
      end if;
      v_minimo := nullif(v_prod.cantidad_minima_venta, 0);
      if v_minimo is not null and (v_cant < v_minimo or abs(round(v_cant / v_minimo) * v_minimo - v_cant) > 0.000001) then
        raise exception '% se vende en múltiplos de %. Cambia la cantidad en la lista.', v_prod.nombre,
          case when v_minimo = trunc(v_minimo) then trunc(v_minimo)::bigint::text
               else replace(rtrim(v_minimo::text, '0'), '.', ',') end;
      end if;
      v_precio := v_prod.precio_por_unidad_medida;
      v_unidad := coalesce(v_prod.medida_venta, 'unidad');
    else
      if v_cant <> trunc(v_cant) then
        raise exception 'La cantidad de % debe ser un número entero.', v_prod.nombre;
      end if;
      -- Base: la promoción vigente más barata o el precio normal; un tramo aplica solo si es más barato que la base
      -- (igual que precioUnitario en src/lib/precios.ts de la tienda)
      select least(v_prod.precio, coalesce(min((t ->> 'precio')::numeric), v_prod.precio)) into v_base
        from jsonb_array_elements(v_prod.promociones) t
       where (t ->> 'desde')::timestamptz <= now() and now() < (t ->> 'hasta')::timestamptz
         and (t ->> 'precio')::numeric > 0;
      select coalesce((select (t ->> 'precio')::numeric
                         from jsonb_array_elements(v_prod.precios_cantidad) t
                        where (t ->> 'desde')::numeric <= v_cant and (t ->> 'precio')::numeric > 0
                          and (t ->> 'precio')::numeric < v_base
                        order by (t ->> 'desde')::numeric desc
                        limit 1), v_base)
        into v_precio;
      v_unidad := 'unidad';
    end if;

    v_items := v_items || jsonb_build_object(
      'producto_id', v_prod.producto_id, 'codigo', v_prod.codigo, 'nombre', v_prod.nombre, 'medida', v_prod.medida,
      'modo', case v_modo when 'f' then 'fraccion' else 'unidad' end, 'unidad', v_unidad,
      'cantidad', v_cant, 'precio', v_precio, 'total', round(v_precio * v_cant));
    v_subtotal := v_subtotal + round(v_precio * v_cant);
  end loop;

  if (v_lat is null) <> (v_lng is null) or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
    raise exception 'La ubicación llegó incompleta. Vuelve a tocar "Usar mi ubicación" o elige la zona a mano.';
  end if;
  if new.tipo = 'cotizacion' then
    new.entrega := 'recoger';
  elsif new.entrega = 'domicilio' then
    if v_direccion is null or v_barrio is null then
      raise exception 'Para el domicilio escribe la dirección y el barrio.';
    end if;
    select n.ubicacion_local into v_local from web.negocio n where n.id = 1;
    if v_lat is not null and v_local is not null then
      v_dist := round((2 * 6371 * asin(sqrt(
                  power(sin(radians(v_lat - (v_local ->> 'lat')::numeric) / 2), 2)
                  + cos(radians((v_local ->> 'lat')::numeric)) * cos(radians(v_lat))
                    * power(sin(radians(v_lng - (v_local ->> 'lng')::numeric) / 2), 2))))::numeric, 2);
      select z into v_zona
        from web.negocio n, jsonb_array_elements(n.domicilios) z
       where n.id = 1 and (z ->> 'hasta_km')::numeric >= v_dist
       order by (z ->> 'hasta_km')::numeric
       limit 1;
      if v_zona is null then
        select max((z ->> 'hasta_km')::numeric) into v_max
          from web.negocio n, jsonb_array_elements(n.domicilios) z where n.id = 1;
        raise exception 'Tu ubicación está a % km del local y el domicilio llega hasta % km. Puedes recogerlo en el local.',
          replace(to_char(v_dist, 'FM990.0'), '.', ','), replace(rtrim(rtrim(coalesce(v_max, 0)::text, '0'), '.'), '.', ',');
      end if;
      v_zona_por := 'ubicacion';
    else
      select z into v_zona
        from web.negocio n, jsonb_array_elements(n.domicilios) z
       where n.id = 1 and (z ->> 'hasta_km')::numeric = new.zona_hasta_km
       limit 1;
      if v_zona is null then
        raise exception 'La zona de domicilio que elegiste ya no está disponible. Recarga la página y elige otra.';
      end if;
      v_zona_por := 'manual';
    end if;
    new.zona_hasta_km := (v_zona ->> 'hasta_km')::numeric;
    if v_subtotal < coalesce((v_zona ->> 'minimo')::numeric, 0) then
      raise exception 'Para domicilio en esa zona el pedido mínimo es de $%. Agrega productos o elige recoger en el local.',
        replace(to_char((v_zona ->> 'minimo')::numeric, 'FM999,999,999'), ',', '.');
    end if;
    v_costo := coalesce((v_zona ->> 'costo')::numeric, 0);
  end if;

  insert into public.pedidos_web (codigo, tipo, entrega, nombre, telefono, empresa, correo, direccion, barrio, notas,
                                  zona_hasta_km, costo_domicilio, subtotal, total, total_cliente, items,
                                  autoriza_datos, texto_autorizacion, historial, cliente_lat, cliente_lng,
                                  distancia_km, zona_por)
  values (new.codigo, new.tipo, new.entrega, v_nombre, v_tel, v_empresa, v_correo,
          case when new.entrega = 'domicilio' then v_direccion end,
          case when new.entrega = 'domicilio' then v_barrio end, v_notas,
          case when new.entrega = 'domicilio' then new.zona_hasta_km end, v_costo, v_subtotal, v_subtotal + v_costo,
          new.total_cliente, v_items, true, btrim(new.texto_autorizacion),
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'por', null, 'en', now(), 'motivo', null)),
          case when new.entrega = 'domicilio' then v_lat end, case when new.entrega = 'domicilio' then v_lng end,
          case when new.entrega = 'domicilio' then v_dist end, case when new.entrega = 'domicilio' then v_zona_por end);

  return null;
end;
$function$;

-- 8. Búsqueda de productos en caja: trae la promoción vigente
drop function if exists public.buscar_productos(text);
CREATE FUNCTION public.buscar_productos(p_query text)
 RETURNS TABLE(id uuid, nombre text, codigo text, descripcion text, marca text, unidad_medida text, precio_venta numeric, stock_almacen integer, stock_bodega integer, ubicacion text, vender_por_fraccion boolean, medida_venta text, cantidad_total_unidad numeric, cantidad_minima_venta numeric, precio_por_unidad_medida numeric, remanente_fraccion numeric, tiene_iva boolean, iva_incluido boolean, porcentaje_iva numeric, imagen_url text, peso_unitario_g numeric, precios_cantidad jsonb, promocion jsonb, similitud real)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with palabras as (
    select unnest(string_to_array(trim(p_query), ' ')) as palabra
  ),
  scores as (
    select
      p.id,
      p.nombre,
      p.codigo,
      p.descripcion,
      p.marca,
      p.unidad_medida,
      p.precio_venta,
      p.stock_almacen,
      p.stock_bodega,
      p.ubicacion,
      p.vender_por_fraccion,
      p.medida_venta,
      p.cantidad_total_unidad,
      p.cantidad_minima_venta,
      p.precio_por_unidad_medida,
      p.remanente_fraccion,
      p.tiene_iva,
      p.iva_incluido,
      p.porcentaje_iva,
      p.imagen_url,
      p.peso_unitario_g,
      -- Precios por cantidad del producto, de menor a mayor cantidad mínima
      (select coalesce(jsonb_agg(jsonb_build_object('cantidad_minima', t.cantidad_minima,
                                                    'precio_unitario', t.precio_unitario)
                                 order by t.cantidad_minima), '[]'::jsonb)
       from precios_cantidad t where t.producto_id = p.id) as precios_cantidad,
      -- Promoción vigente: {id, nombre, precio, hasta} o null
      (select jsonb_build_object('id', pr.promocion_id, 'nombre', pr.nombre, 'precio', pr.precio, 'hasta', pr.hasta)
       from precio_promocion(p.id) pr) as promocion,
      -- Similitud combinada: exacta tiene más peso
      greatest(
        similarity(p.nombre, p_query),
        similarity(coalesce(p.marca, ''), p_query),
        similarity(coalesce(p.descripcion, ''), p_query),
        word_similarity(p_query, p.nombre),
        word_similarity(p_query, coalesce(p.marca, '')),
        case when p.nombre ilike '%' || p_query || '%' then 1.0 else 0 end,
        case when coalesce(p.marca, '') ilike '%' || p_query || '%' then 0.9 else 0 end,
        case when coalesce(p.codigo, '') ilike '%' || p_query || '%' then 0.9 else 0 end
      ) as similitud
    from productos p
    where p.activo = true
      and (
        -- Coincidencia exacta parcial en cualquier campo
        p.nombre ilike '%' || p_query || '%'
        or coalesce(p.codigo, '') ilike '%' || p_query || '%'
        or coalesce(p.marca, '') ilike '%' || p_query || '%'
        or coalesce(p.descripcion, '') ilike '%' || p_query || '%'
        or coalesce(p.unidad_medida, '') ilike '%' || p_query || '%'
        -- Búsqueda por palabras individuales
        or exists (
          select 1 from palabras
          where p.nombre ilike '%' || palabra || '%'
             or coalesce(p.marca, '') ilike '%' || palabra || '%'
             or coalesce(p.descripcion, '') ilike '%' || palabra || '%'
        )
        -- Búsqueda difusa (tolera typos)
        or similarity(p.nombre, p_query) > 0.2
        or similarity(coalesce(p.marca, ''), p_query) > 0.2
        or word_similarity(p_query, p.nombre) > 0.3
      )
  )
  select * from scores
  order by similitud desc
  limit 10;
$function$;
revoke all on function public.buscar_productos(text) from public, anon;
grant execute on function public.buscar_productos(text) to authenticated, service_role;

commit;

-- Deshacer (en este orden): volver a crear registrar_venta, registrar_venta_credito, cambiar_productos,
-- web_copia.recibir_pedido, web_copia.refrescar_grupos, web_copia.filas_catalogo, web_copia.tg_productos (sin las
-- columnas de costo e IVA) y buscar_productos como estaban
-- (main antes de este archivo), y luego:
-- begin;
-- drop trigger if exists trg_web_promociones_update on public.promociones;
-- drop trigger if exists trg_web_promocion_productos_insert on public.promocion_productos;
-- drop trigger if exists trg_web_promocion_productos_update on public.promocion_productos;
-- drop trigger if exists trg_web_promocion_productos_delete on public.promocion_productos;
-- drop function if exists web_copia.tg_promociones(), web_copia.tg_promocion_productos(),
--   public.guardar_promocion(uuid, text, numeric, timestamptz, timestamptz, boolean, jsonb),
--   public.eliminar_promocion(uuid), web_copia.promociones_producto(uuid, numeric), public.promociones_vigentes(uuid[]),
--   public.precio_promocion(uuid, timestamptz);
-- alter table web.catalogo drop column if exists promociones;
-- alter table public.venta_items drop column if exists promocion_id;
-- drop table if exists public.promocion_productos, public.promociones;
-- commit;
