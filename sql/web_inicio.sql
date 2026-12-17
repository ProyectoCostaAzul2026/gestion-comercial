-- Después de web_portada_avisos.sql y promociones.sql. No cambia promociones anteriores.
alter table public.configuracion_negocio add column if not exists web_inicio jsonb not null default '{}'
  check (jsonb_typeof(web_inicio) = 'object' and octet_length(web_inicio::text) <= 16384);
alter table web.negocio add column if not exists inicio jsonb not null default '{}';

-- La copia habitual de negocio sigue controlando la publicación y revalidación.
create or replace function web_copia.inicio_publico()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.inicio := coalesce((select web_inicio from public.configuracion_negocio order by updated_at desc limit 1), '{}'::jsonb);
  return new;
end;
$$;
revoke all on function web_copia.inicio_publico() from public, anon, authenticated;
drop trigger if exists publicar_inicio on web.negocio;
create trigger publicar_inicio before insert or update on web.negocio
  for each row execute function web_copia.inicio_publico();

-- Si no hay precio manual se usa el porcentaje individual o, en su defecto, el general.
alter table public.promocion_productos
  add column if not exists porcentaje numeric check (porcentaje > 0 and porcentaje <= 90),
  add column if not exists centenar boolean not null default false;

create or replace function public.calcular_precio_oferta(normal numeric, fijo numeric, pct numeric, centenar boolean)
returns numeric language sql immutable parallel safe set search_path = '' as $$
  select coalesce(fijo, case when centenar then round(normal * (100 - pct) / 10000) * 100
    else floor(normal * (100 - pct) / 5000) * 50 end)
$$;
revoke all on function public.calcular_precio_oferta(numeric,numeric,numeric,boolean) from public, anon;
grant execute on function public.calcular_precio_oferta(numeric,numeric,numeric,boolean) to authenticated, service_role;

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
    select public.calcular_precio_oferta(p.precio_venta, pp.precio, coalesce(pp.porcentaje, pr.descuento_pct), pp.centenar) as precio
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
    select public.calcular_precio_oferta(p_precio_venta, pp.precio, coalesce(pp.porcentaje, pr.descuento_pct), pp.centenar) as precio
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
    if (v_elem->>'porcentaje')::numeric not between 0.01 and 90
       or (v_precio is not null and v_elem->>'porcentaje' is not null) then
      raise exception 'Revisa el porcentaje individual de "%"', v_producto.nombre;
    end if;
    if v_precio is null and p_descuento_pct is null and v_elem->>'porcentaje' is null then
      raise exception 'Escribe el precio de "%" o un porcentaje de descuento para toda la promoción', v_producto.nombre;
    end if;
    if v_precio is not null and v_precio <= 0 then
      raise exception 'El precio de "%" en la promoción no es válido', v_producto.nombre;
    end if;
    -- El precio que queda (fijo o con el porcentaje) tiene que ser menor que el normal y no quedar bajo el costo,
    -- como los precios por cantidad (guardar_precios_cantidad)
    v_precio := public.calcular_precio_oferta(v_producto.precio_venta, v_precio,
      coalesce((v_elem->>'porcentaje')::numeric, p_descuento_pct), coalesce((v_elem->>'centenar')::boolean, false));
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
  insert into public.promocion_productos (promocion_id, producto_id, precio, porcentaje, centenar)
  select v_id, (e->>'producto_id')::uuid, round(nullif(e->>'precio', '')::numeric, 2),
    (e->>'porcentaje')::numeric, coalesce((e->>'centenar')::boolean, false)
  from jsonb_array_elements(p_productos) e
  on conflict (promocion_id, producto_id) do update set precio = excluded.precio,
    porcentaje = excluded.porcentaje, centenar = excluded.centenar
  where (promocion_productos.precio, promocion_productos.porcentaje, promocion_productos.centenar)
    is distinct from (excluded.precio, excluded.porcentaje, excluded.centenar);

  return v_id;
end;
$$;
