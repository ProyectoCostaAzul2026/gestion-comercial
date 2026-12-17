-- Descuento de kit completo (mejoras 17-dic, pedido de Luis): el administrador le pone a un kit un descuento de 0 a
-- 10 % sobre el precio normal de sus productos, que se cobra solo si se lleva el kit completo.
--
-- Reglas:
-- - El descuento lo pone un administrador al crear o cambiar el kit (guardar_kit). Máximo 10 %, con hasta un decimal.
--   Si con ese porcentaje algún producto queda por debajo de su costo con IVA, el kit no se guarda y el mensaje dice el
--   porcentaje máximo posible para ese producto.
-- - Precio de kit de un producto (precio_kit): precio normal menos el porcentaje, redondeado hacia arriba a $50, para
--   que el descuento nunca pase del porcentaje. Si el costo cambia después y ese precio queda bajo el costo con IVA,
--   ese producto se cobra a su precio normal (nunca bajo el costo).
-- - Solo con el kit completo: todos sus productos, por unidad, en la misma cantidad de kits (por ejemplo 2 kits = el
--   doble de cada producto). Si falta uno o se cambia una cantidad, esas líneas se cobran con las reglas de siempre.
-- - No se combina: cada línea del kit se cobra al MENOR entre su precio de kit y el que tendría sin el kit
--   (promoción, lista del cliente o precio por cantidad), nunca los dos. Las líneas del kit no admiten descuento por
--   línea y una venta con kit no admite descuento global ni total editado.
-- - Igual en caja (registrar_venta, registrar_venta_credito) y en la tienda (recibir_pedido): la línea lleva kit_id.
-- - Banner: un kit puede salir como banner en la portada de la tienda (columna banner), con sus productos y su ahorro.
-- - Lo que no va marcado como kit no cambia: precio normal, promociones, listas y precios por cantidad siguen igual.
--
-- Requiere sql/kits.sql aplicado. Deshacer: ver el final.

begin;

-- 1. Columnas nuevas
alter table public.kits add column if not exists descuento_pct numeric(4, 1) not null default 0;
alter table public.kits add column if not exists banner boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'kits_descuento_pct_rango') then
    alter table public.kits add constraint kits_descuento_pct_rango check (descuento_pct between 0 and 10);
  end if;
end $$;
comment on column public.kits.descuento_pct is 'Descuento por llevar el kit completo, 0 a 10 %. Se cobra con precio_kit.';
comment on column public.kits.banner is 'Si el kit sale como banner en la portada de la tienda.';

alter table public.venta_items add column if not exists kit_id uuid references public.kits (id) on delete set null;
comment on column public.venta_items.kit_id is 'Kit completo con el que se vendió la línea (precio de kit), si aplica.';
create index if not exists venta_items_kit_idx on public.venta_items (kit_id) where kit_id is not null;

alter table web.kits add column if not exists descuento_pct numeric(4, 1) not null default 0;
alter table web.kits add column if not exists banner boolean not null default false;

-- 2. Precio de kit de un producto
create or replace function public.precio_kit(p_producto_id uuid, p_pct numeric)
returns numeric
language sql
stable
security definer
set search_path to ''
as $$
  select case
           when coalesce(p_pct, 0) <= 0 or coalesce(p.precio_venta, 0) <= 0 then p.precio_venta
           when x.precio >= p.precio_venta or x.precio < x.piso then p.precio_venta
           else x.precio
         end
  from public.productos p
  cross join lateral (
    select ceil(p.precio_venta * (1 - least(p_pct, 10) / 100) / 50) * 50 as precio,
           (case when p.tiene_iva and p.iva_incluido
                 then coalesce(p.precio_costo_base, 0) / (1 + coalesce(p.porcentaje_iva, 0) / 100)
                 else coalesce(p.precio_costo_base, 0) end) * (1 + coalesce(p.porcentaje_iva, 0) / 100) as piso
  ) x
  where p.id = p_producto_id;
$$;
comment on function public.precio_kit(uuid, numeric) is
  'Precio por unidad de un producto dentro de un kit completo con ese descuento. Nunca bajo el costo con IVA.';

-- 3. Kits completos de una lista de líneas (venta o pedido web). Cada línea marcada lleva kit_id; el grupo vale si
--    tiene todos los productos del kit, por unidad, sin descuento por línea y en la misma cantidad de kits.
create or replace function public.kits_completos(p_items jsonb, p_tienda boolean default false)
returns uuid[]
language sql
stable
security definer
set search_path to ''
as $$
  with lineas as (
    select (e ->> 'kit_id')::uuid as kit_id, (e ->> 'producto_id')::uuid as producto_id,
           (e ->> 'cantidad')::numeric as cantidad,
           coalesce(e ->> 'modo', 'u') = 'u'
             and coalesce(e ->> 'es_fraccionado', 'false') = 'false'
             and coalesce(nullif(e ->> 'descuento_porcentaje', ''), '0') ~ '^0+(\.0+)?$' as valida
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) e
    where coalesce(e ->> 'kit_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and coalesce(e ->> 'producto_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and jsonb_typeof(e -> 'cantidad') = 'number'
  ),
  grupos as (
    select l.kit_id, count(*) as n_lineas, count(distinct l.producto_id) as n_productos,
           bool_and(l.valida) as validas, bool_and(kp.producto_id is not null) as todas_del_kit,
           bool_and(kp.cantidad is not null and l.cantidad > 0 and mod(l.cantidad, kp.cantidad) = 0) as multiplos,
           min(l.cantidad / kp.cantidad) as kits_min, max(l.cantidad / kp.cantidad) as kits_max
    from lineas l
    left join public.kit_productos kp on kp.kit_id = l.kit_id and kp.producto_id = l.producto_id
    group by l.kit_id
  )
  select coalesce(array_agg(g.kit_id), '{}')
  from grupos g
  join public.kits k on k.id = g.kit_id
  where k.activo and k.descuento_pct > 0
    and (not p_tienda or exists (select 1 from web.kits w where w.kit_id = k.id))
    and g.validas and g.todas_del_kit and g.multiplos and g.n_lineas = g.n_productos
    and g.n_productos = (select count(*) from public.kit_productos kp where kp.kit_id = g.kit_id)
    and g.kits_min = g.kits_max and g.kits_min >= 1;
$$;

-- En caja una línea marcada con un kit incompleto es un error de la pantalla: se avisa en vez de cobrar otro precio
create or replace function public.validar_kits_venta(p_items jsonb)
returns void
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_ok uuid[] := public.kits_completos(p_items, false);
  v_kit text;
  v_nombre text;
begin
  for v_kit in
    select distinct e ->> 'kit_id' from jsonb_array_elements(p_items) e where nullif(e ->> 'kit_id', '') is not null
  loop
    if v_kit !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not (v_kit::uuid = any (v_ok)) then
      select nombre into v_nombre from public.kits
       where v_kit ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and id = v_kit::uuid;
      raise exception 'El kit "%" no está completo o ya no tiene descuento. Vuelve a agregarlo o quita sus productos.',
        coalesce(v_nombre, 'sin nombre');
    end if;
  end loop;
end;
$$;

-- Kits para la pantalla de venta: los activos, con su descuento y el precio de kit de cada producto
create or replace function public.kits_venta()
returns table (id uuid, nombre text, descuento_pct numeric, componentes jsonb)
language sql
stable
security definer
set search_path to ''
as $$
  select k.id, k.nombre, k.descuento_pct,
         coalesce((select jsonb_agg(jsonb_build_object('producto_id', kp.producto_id, 'cantidad', kp.cantidad,
                                                       'precio_kit', public.precio_kit(kp.producto_id, k.descuento_pct))
                                    order by kp.orden, kp.producto_id)
                   from public.kit_productos kp where kp.kit_id = k.id), '[]'::jsonb)
  from public.kits k
  where k.activo and auth.uid() is not null
  order by k.orden, k.nombre;
$$;

revoke all on function public.precio_kit(uuid, numeric) from public, anon;
revoke all on function public.kits_completos(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.validar_kits_venta(jsonb) from public, anon, authenticated;
revoke all on function public.kits_venta() from public, anon;
grant execute on function public.precio_kit(uuid, numeric) to authenticated, service_role;
grant execute on function public.kits_completos(jsonb, boolean) to service_role;
grant execute on function public.validar_kits_venta(jsonb) to service_role;
grant execute on function public.kits_venta() to authenticated, service_role;

-- Porcentaje para un mensaje: 8 → "8", 8.7 → "8,7"
create or replace function web_copia.texto_pct(p numeric)
returns text
language sql
immutable
set search_path to ''
as $$ select case when p = trunc(p) then trunc(p)::bigint::text else replace(round(p, 1)::text, '.', ',') end $$;
revoke all on function web_copia.texto_pct(numeric) from public, anon, authenticated;

-- 4. Guardar kit con descuento y banner (reemplaza la versión de sql/kits.sql)
drop function if exists public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb);
create or replace function public.guardar_kit(
  p_id uuid, p_nombre text, p_descripcion text, p_imagen_url text, p_activo boolean, p_publicado_web boolean,
  p_orden integer, p_productos jsonb, p_descuento_pct numeric default 0, p_banner boolean default false)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_id uuid := p_id;
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_nombre_antes text;
  v_slug text;
  v_base text;
  v_n integer := 1;
  v_elem jsonb;
  v_producto record;
  v_cantidad integer;
  v_ids uuid[] := '{}';
  v_productos jsonb := coalesce(p_productos, '[]'::jsonb);
  v_pct numeric := coalesce(p_descuento_pct, 0);
  v_piso numeric;
  v_max numeric;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario_id and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los kits';
  end if;
  if length(v_nombre) = 0 or length(v_nombre) > 80 then
    raise exception 'Escribe el nombre del kit (máximo 80 letras)';
  end if;
  if p_descripcion is not null and length(p_descripcion) > 1000 then
    raise exception 'La descripción puede tener máximo 1000 letras';
  end if;
  if nullif(trim(p_imagen_url), '') is not null
     and (trim(p_imagen_url) not like 'https://%' or length(trim(p_imagen_url)) > 500) then
    raise exception 'La foto debe ser un enlace que empiece por https://';
  end if;
  if v_pct < 0 or v_pct > 10 or v_pct <> round(v_pct, 1) then
    raise exception 'El descuento del kit debe estar entre 0 y 10 %%, con máximo un decimal';
  end if;
  if jsonb_typeof(v_productos) <> 'array' or jsonb_array_length(v_productos) = 0 then
    raise exception 'Agrega al menos un producto al kit';
  end if;
  if jsonb_array_length(v_productos) > 30 then
    raise exception 'Un kit puede tener máximo 30 productos';
  end if;
  if v_pct > 0 and jsonb_array_length(v_productos) < 2 then
    raise exception 'Un kit con descuento debe tener al menos dos productos';
  end if;

  -- Revisa todos los productos antes de escribir
  for v_elem in select * from jsonb_array_elements(v_productos) loop
    select id, nombre, activo, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva
      into v_producto from public.productos where id = (v_elem->>'producto_id')::uuid;
    if not found then
      raise exception 'Producto no encontrado: %', v_elem->>'producto_id';
    end if;
    -- Un kit pausado puede guardar productos desactivados (así se puede pausar); uno activo, no
    if not v_producto.activo and coalesce(p_activo, true) then
      raise exception '"%" está desactivado: quítalo del kit o pausa el kit', v_producto.nombre;
    end if;
    if v_producto.id = any (v_ids) then
      raise exception '"%" aparece dos veces en el kit', v_producto.nombre;
    end if;
    v_ids := v_ids || v_producto.id;
    v_cantidad := case when (v_elem->>'cantidad') ~ '^[0-9]{1,3}$' then (v_elem->>'cantidad')::integer end;
    if v_cantidad is null or v_cantidad < 1 then
      raise exception 'La cantidad de "%" debe ser un número entero entre 1 y 999', v_producto.nombre;
    end if;
    -- Con descuento, ningún producto puede quedar bajo su costo con IVA
    if v_pct > 0 then
      if coalesce(v_producto.precio_venta, 0) <= 0 then
        raise exception '"%" no tiene precio de venta: no puede ir en un kit con descuento', v_producto.nombre;
      end if;
      v_piso := (case when v_producto.tiene_iva and v_producto.iva_incluido
                      then coalesce(v_producto.precio_costo_base, 0) / (1 + coalesce(v_producto.porcentaje_iva, 0) / 100)
                      else coalesce(v_producto.precio_costo_base, 0) end) * (1 + coalesce(v_producto.porcentaje_iva, 0) / 100);
      if ceil(v_producto.precio_venta * (1 - v_pct / 100) / 50) * 50 < v_piso then
        v_max := greatest(floor((1 - v_piso / v_producto.precio_venta) * 1000) / 10, 0);
        raise exception 'Con % %% de descuento "%" queda por debajo de su costo. Para ese producto el máximo es % %%',
          web_copia.texto_pct(v_pct), v_producto.nombre, web_copia.texto_pct(round(least(v_max, 10), 1));
      end if;
    end if;
  end loop;

  -- La dirección en la tienda sale del nombre; si otro kit ya la usa, se le agrega un número
  if v_id is not null then
    select nombre, slug into v_nombre_antes, v_slug from public.kits where id = v_id;
    if not found then
      raise exception 'El kit ya no existe';
    end if;
  end if;
  if v_id is null or v_nombre_antes is distinct from v_nombre then
    v_base := left(web_copia.slug(v_nombre), 70);
    v_slug := v_base;
    while exists (select 1 from public.kits where slug = v_slug and id is distinct from v_id) loop
      v_n := v_n + 1;
      v_slug := v_base || '-' || v_n;
    end loop;
  end if;

  if v_id is null then
    insert into public.kits (nombre, slug, descripcion, imagen_url, activo, publicado_web, orden, creado_por,
                             descuento_pct, banner)
    values (v_nombre, v_slug, nullif(trim(p_descripcion), ''), nullif(trim(p_imagen_url), ''), coalesce(p_activo, true),
            coalesce(p_publicado_web, false), coalesce(p_orden, 0), v_usuario_id, v_pct, coalesce(p_banner, false))
    returning id into v_id;
  else
    update public.kits
       set nombre = v_nombre, slug = v_slug, descripcion = nullif(trim(p_descripcion), ''),
           imagen_url = nullif(trim(p_imagen_url), ''), activo = coalesce(p_activo, true),
           publicado_web = coalesce(p_publicado_web, false), orden = coalesce(p_orden, 0), descuento_pct = v_pct,
           banner = coalesce(p_banner, false), updated_at = now()
     where id = v_id;
  end if;

  delete from public.kit_productos where kit_id = v_id and not (producto_id = any (v_ids));
  insert into public.kit_productos (kit_id, producto_id, cantidad, orden)
  select v_id, (e.valor->>'producto_id')::uuid, (e.valor->>'cantidad')::integer, e.n::integer
  from jsonb_array_elements(v_productos) with ordinality as e(valor, n)
  on conflict (kit_id, producto_id) do update set cantidad = excluded.cantidad, orden = excluded.orden
  where (public.kit_productos.cantidad, public.kit_productos.orden) is distinct from (excluded.cantidad, excluded.orden);

  return v_id;
end;
$$;
revoke all on function public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb, numeric, boolean)
  from public, anon;
grant execute on function public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb, numeric, boolean)
  to authenticated, service_role;

-- 5. Copia de la tienda: descuento, banner y precio de kit de cada producto. Solo escribe si algo cambió, para no
--    avisar a la tienda en cada cambio de precio que no toca al kit.
create or replace function web_copia.refrescar_kit(p_kit_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_nueva jsonb;
  v_actual jsonb;
begin
  select jsonb_build_object('slug', k.slug, 'nombre', k.nombre, 'descripcion', k.descripcion,
                            'imagen_url', k.imagen_url, 'componentes', c.componentes, 'orden', k.orden,
                            'descuento_pct', k.descuento_pct, 'banner', k.banner)
    into v_nueva
  from public.kits k
  cross join lateral (
    select jsonb_agg(jsonb_build_object('producto_id', kp.producto_id, 'cantidad', kp.cantidad,
                                        'precio_kit', public.precio_kit(kp.producto_id, k.descuento_pct))
                     order by kp.orden, kp.producto_id) as componentes,
           bool_and(p.activo) as todos_activos
    from public.kit_productos kp
    join public.productos p on p.id = kp.producto_id
    where kp.kit_id = k.id
  ) c
  where k.id = p_kit_id and k.activo and k.publicado_web and c.componentes is not null and c.todos_activos;

  select jsonb_build_object('slug', w.slug, 'nombre', w.nombre, 'descripcion', w.descripcion,
                            'imagen_url', w.imagen_url, 'componentes', w.componentes, 'orden', w.orden,
                            'descuento_pct', w.descuento_pct, 'banner', w.banner)
    into v_actual
  from web.kits w where w.kit_id = p_kit_id;

  if v_nueva is not distinct from v_actual then
    return;
  end if;
  delete from web.kits where kit_id = p_kit_id;
  if v_nueva is not null then
    insert into web.kits (kit_id, slug, nombre, descripcion, imagen_url, componentes, orden, descuento_pct, banner,
                          actualizado_en)
    values (p_kit_id, v_nueva ->> 'slug', v_nueva ->> 'nombre', v_nueva ->> 'descripcion', v_nueva ->> 'imagen_url',
            v_nueva -> 'componentes', (v_nueva ->> 'orden')::integer, (v_nueva ->> 'descuento_pct')::numeric,
            (v_nueva ->> 'banner')::boolean, now());
  end if;
end;
$$;
revoke all on function web_copia.refrescar_kit(uuid) from public, anon, authenticated;

-- Un cambio de precio, costo o IVA de un producto cambia su precio de kit
drop trigger if exists trg_web_kits_producto on public.productos;
create trigger trg_web_kits_producto
  after update of activo, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva on public.productos
  for each row
  when (old.activo is distinct from new.activo or old.precio_venta is distinct from new.precio_venta
        or old.precio_costo_base is distinct from new.precio_costo_base or old.tiene_iva is distinct from new.tiene_iva
        or old.iva_incluido is distinct from new.iva_incluido or old.porcentaje_iva is distinct from new.porcentaje_iva)
  execute function web_copia.tg_kits_producto();

-- Rehace la copia de los kits que ya existen (sin descuento, solo agrega las columnas nuevas)
do $$
declare v uuid;
begin
  for v in select id from public.kits loop
    perform web_copia.refrescar_kit(v);
  end loop;
end $$;

-- 6. Ventas y pedidos web con kit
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
  v_lista_id uuid;
  v_precio_promo numeric;
  v_hay_promos boolean := false;
  -- Kit completo con descuento
  v_kit_id uuid;
  v_precio_kit numeric;
  v_hay_kits boolean := false;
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

  -- Las líneas marcadas con un kit deben formar kits completos (validar_kits_venta)
  perform public.validar_kits_venta(p_items);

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
      -- Precio especial (precio_especial): la promoción vigente o la lista de precios del cliente, la más barata, reemplaza
      -- al normal como base
      v_promocion_id := null;
      v_lista_id := null;
      v_precio_promo := null;
      select pe.promocion_id, pe.lista_id, pe.precio into v_promocion_id, v_lista_id, v_precio_promo
      from public.precio_especial(p_cliente_id, v_producto.id) pe;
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
        v_lista_id := null;
        v_hay_tramos := true;
        -- Una línea con precio por cantidad no admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" lleva precio por cantidad (desde % unidades) y no admite descuento',
            v_producto.nombre, v_tramo_desde;
        end if;
      elsif v_promocion_id is not null or v_lista_id is not null then
        v_hay_promos := true;
        -- Una línea en promoción o con precio de lista tampoco admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" tiene precio %, sin descuento adicional', v_producto.nombre,
            case when v_lista_id is not null then 'de lista' else 'de promoción' end;
        end if;
      end if;
      -- Kit completo: la línea se cobra al menor entre su precio de kit y el que ya tiene, nunca los dos descuentos
      v_kit_id := nullif(v_item->>'kit_id', '')::uuid;
      if v_kit_id is not null then
        v_precio_kit := public.precio_kit(v_producto.id, (select k.descuento_pct from kits k where k.id = v_kit_id));
        if v_precio_kit < v_precio then
          v_precio := v_precio_kit;
          v_promocion_id := null;
          v_lista_id := null;
          v_tramo_desde := null;
        end if;
        v_hay_kits := true;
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
      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id, lista_precio_id, kit_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null and v_lista_id is null and v_kit_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id, v_lista_id, v_kit_id);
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
  if (v_hay_tramos or v_hay_promos or v_hay_kits) and (p_total_manual is not null
                       or (p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0)) then
    raise exception 'Esta venta tiene productos con precio por cantidad, en promoción, con precio de lista o en kit: no admite descuento global ni total editado';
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
  v_lista_id uuid;
  v_precio_promo numeric;
  v_hay_promos boolean := false;
  -- Kit completo con descuento
  v_kit_id uuid;
  v_precio_kit numeric;
  v_hay_kits boolean := false;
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
  -- Las líneas marcadas con un kit deben formar kits completos (validar_kits_venta)
  perform public.validar_kits_venta(p_items);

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
      -- Precio especial (precio_especial): la promoción vigente o la lista de precios del cliente, la más barata, reemplaza
      -- al normal como base
      v_promocion_id := null;
      v_lista_id := null;
      v_precio_promo := null;
      select pe.promocion_id, pe.lista_id, pe.precio into v_promocion_id, v_lista_id, v_precio_promo
      from public.precio_especial(p_cliente_id, v_producto.id) pe;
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
        v_lista_id := null;
        v_hay_tramos := true;
        -- Una línea con precio por cantidad no admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" lleva precio por cantidad (desde % unidades) y no admite descuento',
            v_producto.nombre, v_tramo_desde;
        end if;
      elsif v_promocion_id is not null or v_lista_id is not null then
        v_hay_promos := true;
        -- Una línea en promoción o con precio de lista tampoco admite descuento
        if coalesce((v_item->>'descuento_porcentaje')::numeric, 0) > 0 then
          raise exception 'El producto "%" tiene precio %, sin descuento adicional', v_producto.nombre,
            case when v_lista_id is not null then 'de lista' else 'de promoción' end;
        end if;
      end if;
      -- Kit completo: la línea se cobra al menor entre su precio de kit y el que ya tiene, nunca los dos descuentos
      v_kit_id := nullif(v_item->>'kit_id', '')::uuid;
      if v_kit_id is not null then
        v_precio_kit := public.precio_kit(v_producto.id, (select k.descuento_pct from kits k where k.id = v_kit_id));
        if v_precio_kit < v_precio then
          v_precio := v_precio_kit;
          v_promocion_id := null;
          v_lista_id := null;
          v_tramo_desde := null;
        end if;
        v_hay_kits := true;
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

      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id, lista_precio_id, kit_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null and v_lista_id is null and v_kit_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id, v_lista_id, v_kit_id);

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
  if (v_hay_tramos or v_hay_promos or v_hay_kits) and (p_total_manual is not null
                       or (p_descuento_habilitado and coalesce(p_descuento_total_porcentaje, 0) > 0)) then
    raise exception 'Esta venta tiene productos con precio por cantidad, en promoción, con precio de lista o en kit: no admite descuento global ni total editado';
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
  -- Kit completo con descuento
  v_kits_ok uuid[];
  v_kit_id uuid;
  v_cant_total numeric;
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

  -- Kits completos de la lista (las líneas de un kit incompleto se cobran con las reglas de siempre)
  v_kits_ok := public.kits_completos(new.items, true);

  for v_item in select value from jsonb_array_elements(new.items) loop
    v_quien := coalesce(nullif(left(btrim(v_item ->> 'nombre'), 80), ''), 'Un producto de tu lista');
    v_modo := v_item ->> 'modo';
    if jsonb_typeof(v_item -> 'cantidad') <> 'number' or v_modo not in ('u', 'f')
       or coalesce(v_item ->> 'producto_id', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    if nullif(v_item ->> 'kit_id', '') is not null
       and (v_item ->> 'kit_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    v_kit_id := case when v_modo = 'u' and (nullif(v_item ->> 'kit_id', ''))::uuid = any (v_kits_ok)
                     then (v_item ->> 'kit_id')::uuid end;
    v_cant := (v_item ->> 'cantidad')::numeric;
    if (v_item ->> 'producto_id') || v_modo || coalesce(v_item ->> 'kit_id', '') = any (v_vistos) then
      raise exception '% aparece dos veces en la lista.', v_quien;
    end if;
    v_vistos := v_vistos || ((v_item ->> 'producto_id') || v_modo || coalesce(v_item ->> 'kit_id', ''));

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
      -- El precio por cantidad cuenta todo lo que se lleva del producto (también lo que va en un kit), como en caja
      select coalesce(sum((e ->> 'cantidad')::numeric), 0) into v_cant_total
        from jsonb_array_elements(new.items) e
       where e ->> 'producto_id' = v_item ->> 'producto_id' and e ->> 'modo' = 'u'
         and jsonb_typeof(e -> 'cantidad') = 'number';
      -- Base: la promoción vigente más barata o el precio normal; un tramo aplica solo si es más barato que la base
      -- (igual que precioUnitario en src/lib/precios.ts de la tienda)
      select least(v_prod.precio, coalesce(min((t ->> 'precio')::numeric), v_prod.precio)) into v_base
        from jsonb_array_elements(v_prod.promociones) t
       where (t ->> 'desde')::timestamptz <= now() and now() < (t ->> 'hasta')::timestamptz
         and (t ->> 'precio')::numeric > 0;
      select coalesce((select (t ->> 'precio')::numeric
                         from jsonb_array_elements(v_prod.precios_cantidad) t
                        where (t ->> 'desde')::numeric <= v_cant_total and (t ->> 'precio')::numeric > 0
                          and (t ->> 'precio')::numeric < v_base
                        order by (t ->> 'desde')::numeric desc
                        limit 1), v_base)
        into v_precio;
      v_unidad := 'unidad';
      -- Kit completo: el menor entre el precio de kit y el que ya tiene, nunca los dos descuentos
      if v_kit_id is not null then
        v_precio := least(v_precio, public.precio_kit(v_prod.producto_id,
                                                      (select k.descuento_pct from public.kits k where k.id = v_kit_id)));
      end if;
    end if;

    v_items := v_items || jsonb_build_object(
      'producto_id', v_prod.producto_id, 'codigo', v_prod.codigo, 'nombre', v_prod.nombre, 'medida', v_prod.medida,
      'modo', case v_modo when 'f' then 'fraccion' else 'unidad' end, 'unidad', v_unidad,
      'cantidad', v_cant, 'precio', v_precio, 'total', round(v_precio * v_cant), 'kit_id', v_kit_id,
      'kit', (select w.nombre from web.kits w where w.kit_id = v_kit_id));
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

commit;

-- Deshacer (en este orden):
-- begin;
-- 1) Volver a crear registrar_venta y registrar_venta_credito desde sql/listas_precios.sql y recibir_pedido desde
--    sql/promociones.sql (sus versiones de antes de este archivo).
-- 2) drop function public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb, numeric, boolean);
--    y volver a crear guardar_kit, refrescar_kit y el disparador trg_web_kits_producto desde sql/kits.sql.
-- 3) drop function public.kits_venta(); drop function public.validar_kits_venta(jsonb);
--    drop function public.kits_completos(jsonb, boolean); drop function public.precio_kit(uuid, numeric);
-- 4) alter table web.kits drop column banner, drop column descuento_pct;
--    alter table public.venta_items drop column kit_id;
--    alter table public.kits drop constraint kits_descuento_pct_rango, drop column banner, drop column descuento_pct;
-- commit;
