-- Listas de precios para contratistas y clientes frecuentes (mejoras 17-dic). Se cobran en caja (registrar_venta,
-- registrar_venta_credito y cambiar_productos) cuando la venta es de un cliente con lista. La tienda web no las usa:
-- no tiene cuentas de clientes, así que un pedido web llega con el precio público y, si se vende en caja a un cliente
-- con lista, la venta lo cobra con su lista.
--
-- Reglas (las mismas de src/lib/listas-precios.ts):
-- - Una lista tiene un porcentaje de descuento general y/o un precio fijo por producto. El precio fijo manda; el
--   porcentaje se redondea hacia abajo a múltiplos de $50. Sin porcentaje, la lista solo cubre sus productos.
-- - Un cliente tiene como mucho una lista (cliente_listas). El cliente general no puede tener lista.
-- - Solo cuenta si queda más barata que el precio normal y nunca bajo el costo con IVA: guardar_lista_precios lo
--   rechaza, y si después sube el costo, precio_lista deja de aplicarla a ese producto (se cobra el precio normal).
-- - Si el producto también está en una promoción vigente, se cobra la más barata de las dos; nunca se suman.
-- - Igual que una promoción: aplica a la venta por unidades, un precio por cantidad aplica solo si es más barato, la
--   línea no admite descuento y la venta no admite descuento global ni total editado.
-- - Solo un administrador crea, cambia o elimina listas y se las asigna a un cliente. Las vendedoras no pueden
--   cambiar la lista de un cliente ni editar las tablas: solo leerlas.
--
-- Requiere sql/promociones.sql aplicado. Deshacer: ver el final del archivo.

begin;

-- 1. Tablas
create table if not exists public.listas_precios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  descuento_pct numeric(5,2) check (descuento_pct > 0 and descuento_pct <= 50),
  activa boolean not null default true,
  notas text check (notas is null or length(notas) <= 500),
  creado_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.listas_precios is
  'Listas de precios para clientes. Se escriben solo con guardar_lista_precios y eliminar_lista_precios (administrador).';

create table if not exists public.lista_precio_productos (
  lista_id uuid not null references public.listas_precios (id) on delete cascade,
  producto_id uuid not null references public.productos (id) on delete cascade,
  precio numeric(14,2) not null check (precio > 0),
  primary key (lista_id, producto_id)
);
comment on table public.lista_precio_productos is 'Precio fijo de un producto en una lista (manda sobre el porcentaje).';
create index if not exists lista_precio_productos_producto_idx on public.lista_precio_productos (producto_id);

create table if not exists public.cliente_listas (
  cliente_id uuid primary key references public.clientes (id) on delete cascade,
  lista_id uuid not null references public.listas_precios (id) on delete cascade,
  asignado_por uuid references public.profiles (id) on delete set null,
  asignado_en timestamptz not null default now()
);
comment on table public.cliente_listas is
  'Lista de precios de cada cliente (como mucho una). Se escribe solo con asignar_lista_cliente (administrador).';
create index if not exists cliente_listas_lista_idx on public.cliente_listas (lista_id);

alter table public.listas_precios enable row level security;
alter table public.lista_precio_productos enable row level security;
alter table public.cliente_listas enable row level security;
drop policy if exists listas_precios_lectura on public.listas_precios;
create policy listas_precios_lectura on public.listas_precios
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists lista_precio_productos_lectura on public.lista_precio_productos;
create policy lista_precio_productos_lectura on public.lista_precio_productos
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists cliente_listas_lectura on public.cliente_listas;
create policy cliente_listas_lectura on public.cliente_listas
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on public.listas_precios, public.lista_precio_productos, public.cliente_listas from anon, authenticated;
grant select on public.listas_precios, public.lista_precio_productos, public.cliente_listas to authenticated;

alter table public.venta_items
  add column if not exists lista_precio_id uuid references public.listas_precios (id) on delete set null;
comment on column public.venta_items.lista_precio_id is 'Lista de precios con la que se cobró la línea (null: sin lista).';

-- 2. Precio de un producto para un cliente
create or replace function public.precio_lista(p_cliente_id uuid, p_producto_id uuid)
returns table (lista_id uuid, nombre text, precio numeric)
language sql
stable
set search_path to ''
as $$
  select l.id, l.nombre, x.precio
  from public.cliente_listas cl
  join public.listas_precios l on l.id = cl.lista_id and l.activa
  join public.productos p on p.id = p_producto_id
  left join public.lista_precio_productos lp on lp.lista_id = l.id and lp.producto_id = p.id
  cross join lateral (
    select coalesce(lp.precio,
                    case when l.descuento_pct is not null
                         then floor(p.precio_venta * (1 - l.descuento_pct / 100) / 50) * 50 end) as precio
  ) x
  where cl.cliente_id = p_cliente_id
    and x.precio > 0 and x.precio < p.precio_venta
    -- Nunca bajo el costo (con IVA, igual que precio_promocion): si el costo sube, la lista deja de aplicar
    and x.precio >= (case when p.tiene_iva and p.iva_incluido
                                then coalesce(p.precio_costo_base, 0) / (1 + p.porcentaje_iva / 100)
                                else coalesce(p.precio_costo_base, 0) end) * (1 + p.porcentaje_iva / 100)
$$;
comment on function public.precio_lista(uuid, uuid) is
  'Precio de un producto en la lista de precios de un cliente, o ninguna fila.';

-- La más barata entre la promoción vigente y la lista del cliente (en empate, la promoción). Nunca se suman.
create or replace function public.precio_especial(p_cliente_id uuid, p_producto_id uuid)
returns table (promocion_id uuid, lista_id uuid, nombre text, precio numeric, hasta timestamptz)
language sql
stable
set search_path to ''
as $$
  select * from (
    select pr.promocion_id, null::uuid, pr.nombre, pr.precio, pr.hasta from public.precio_promocion(p_producto_id) pr
    union all
    select null::uuid, li.lista_id, li.nombre, li.precio, null::timestamptz from public.precio_lista(p_cliente_id, p_producto_id) li
  ) e
  order by e.precio, (e.promocion_id is null)
  limit 1
$$;
comment on function public.precio_especial(uuid, uuid) is
  'Precio especial de un producto para un cliente: la promoción vigente o su lista, la más barata. Ninguna fila: precio normal.';

-- Para la pantalla de venta: el precio especial de varios productos para un cliente
create or replace function public.precios_especiales(p_cliente_id uuid, p_productos uuid[])
returns table (producto_id uuid, especial jsonb)
language sql
stable
set search_path to ''
as $$
  select u.id, jsonb_build_object('tipo', case when pe.lista_id is not null then 'lista' else 'promocion' end,
                                  'id', coalesce(pe.lista_id, pe.promocion_id), 'nombre', pe.nombre,
                                  'precio', pe.precio, 'hasta', pe.hasta)
  from unnest(p_productos) u(id)
  cross join lateral public.precio_especial(p_cliente_id, u.id) pe
$$;

revoke all on function public.precio_lista(uuid, uuid) from public, anon;
revoke all on function public.precio_especial(uuid, uuid) from public, anon;
revoke all on function public.precios_especiales(uuid, uuid[]) from public, anon;
grant execute on function public.precio_lista(uuid, uuid) to authenticated, service_role;
grant execute on function public.precio_especial(uuid, uuid) to authenticated, service_role;
grant execute on function public.precios_especiales(uuid, uuid[]) to authenticated, service_role;

-- 3. Guardar, eliminar y asignar (administrador)
create or replace function public.guardar_lista_precios(
  p_id uuid, p_nombre text, p_descuento_pct numeric, p_activa boolean, p_notas text, p_productos jsonb)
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
  v_productos jsonb := coalesce(p_productos, '[]'::jsonb);
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario_id and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar las listas de precios';
  end if;
  if p_nombre is null or length(trim(p_nombre)) = 0 or length(trim(p_nombre)) > 80 then
    raise exception 'Escribe el nombre de la lista (máximo 80 letras)';
  end if;
  if p_descuento_pct is not null and (p_descuento_pct <= 0 or p_descuento_pct > 50) then
    raise exception 'El descuento de la lista debe estar entre 1 y 50 %%';
  end if;
  if jsonb_typeof(v_productos) <> 'array' then
    raise exception 'Los productos de la lista no son válidos';
  end if;
  if p_descuento_pct is null and jsonb_array_length(v_productos) = 0 then
    raise exception 'Pon un porcentaje para toda la lista o agrega productos con su precio';
  end if;
  if jsonb_array_length(v_productos) > 2000 then
    raise exception 'Una lista puede tener máximo 2000 productos con precio propio';
  end if;
  if p_notas is not null and length(p_notas) > 500 then
    raise exception 'Las notas pueden tener máximo 500 letras';
  end if;

  if v_id is null then
    insert into public.listas_precios (nombre, descuento_pct, activa, notas, creado_por)
    values (trim(p_nombre), p_descuento_pct, coalesce(p_activa, true), nullif(trim(p_notas), ''), v_usuario_id)
    returning id into v_id;
  else
    update public.listas_precios
       set nombre = trim(p_nombre), descuento_pct = p_descuento_pct, activa = coalesce(p_activa, true),
           notas = nullif(trim(p_notas), ''), updated_at = now()
     where id = v_id;
    if not found then
      raise exception 'La lista ya no existe';
    end if;
  end if;

  for v_elem in select * from jsonb_array_elements(v_productos) loop
    select * into v_producto from public.productos where id = (v_elem->>'producto_id')::uuid;
    if not found then
      raise exception 'Producto no encontrado: %', v_elem->>'producto_id';
    end if;
    if v_producto.id = any (v_ids) then
      raise exception '"%" aparece dos veces en la lista', v_producto.nombre;
    end if;
    v_ids := v_ids || v_producto.id;
    v_precio := round(nullif(v_elem->>'precio', '')::numeric, 2);
    if v_precio is null or v_precio <= 0 then
      raise exception 'Escribe el precio de "%" en la lista', v_producto.nombre;
    end if;
    if v_precio >= v_producto.precio_venta then
      raise exception 'En "%" el precio de lista ($%) debe ser menor que el precio normal ($%)',
        v_producto.nombre, v_precio, v_producto.precio_venta;
    end if;
    v_costo_neto := case when v_producto.tiene_iva and v_producto.iva_incluido
                         then coalesce(v_producto.precio_costo_base, 0) / (1 + v_producto.porcentaje_iva / 100)
                         else coalesce(v_producto.precio_costo_base, 0) end;
    if v_costo_neto > 0 and v_precio < v_costo_neto * (1 + v_producto.porcentaje_iva / 100) then
      raise exception 'En "%" el precio de lista ($%) queda bajo el costo', v_producto.nombre, v_precio;
    end if;
  end loop;

  delete from public.lista_precio_productos where lista_id = v_id and not (producto_id = any (v_ids));
  insert into public.lista_precio_productos (lista_id, producto_id, precio)
  select v_id, (e->>'producto_id')::uuid, round((e->>'precio')::numeric, 2)
  from jsonb_array_elements(v_productos) e
  on conflict (lista_id, producto_id) do update set precio = excluded.precio
  where public.lista_precio_productos.precio is distinct from excluded.precio;

  return v_id;
end;
$$;

-- Elimina una lista; si ya se cobró en alguna venta, la desactiva para no perder ese dato. Sus clientes quedan sin lista.
create or replace function public.eliminar_lista_precios(p_id uuid)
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
    raise exception 'Solo un administrador puede cambiar las listas de precios';
  end if;
  if exists (select 1 from public.venta_items where lista_precio_id = p_id) then
    update public.listas_precios set activa = false, updated_at = now() where id = p_id;
    delete from public.cliente_listas where lista_id = p_id;
    return 'desactivada';
  end if;
  delete from public.listas_precios where id = p_id;
  return 'eliminada';
end;
$$;

-- Le pone (o le quita, con p_lista_id null) la lista a un cliente
create or replace function public.asignar_lista_cliente(p_cliente_id uuid, p_lista_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_usuario_id uuid := auth.uid();
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario_id and rol = 'administrador') then
    raise exception 'Solo un administrador puede asignar listas de precios';
  end if;
  if not exists (select 1 from public.clientes where id = p_cliente_id) then
    raise exception 'Cliente no encontrado';
  end if;
  if p_lista_id is null then
    delete from public.cliente_listas where cliente_id = p_cliente_id;
    return;
  end if;
  if exists (select 1 from public.clientes where id = p_cliente_id and es_cliente_generico) then
    raise exception 'El cliente general no puede tener lista de precios';
  end if;
  if not exists (select 1 from public.listas_precios where id = p_lista_id and activa) then
    raise exception 'La lista no existe o está desactivada';
  end if;
  insert into public.cliente_listas (cliente_id, lista_id, asignado_por)
  values (p_cliente_id, p_lista_id, v_usuario_id)
  on conflict (cliente_id) do update
    set lista_id = excluded.lista_id, asignado_por = excluded.asignado_por, asignado_en = now();
end;
$$;

revoke all on function public.guardar_lista_precios(uuid, text, numeric, boolean, text, jsonb) from public, anon;
revoke all on function public.eliminar_lista_precios(uuid) from public, anon;
revoke all on function public.asignar_lista_cliente(uuid, uuid) from public, anon;
grant execute on function public.guardar_lista_precios(uuid, text, numeric, boolean, text, jsonb) to authenticated, service_role;
grant execute on function public.eliminar_lista_precios(uuid) to authenticated, service_role;
grant execute on function public.asignar_lista_cliente(uuid, uuid) to authenticated, service_role;

-- 4. Precio en caja: el precio especial (promoción o lista) es la base de la línea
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
      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id, lista_precio_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null and v_lista_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id, v_lista_id);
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
    raise exception 'Esta venta tiene productos con precio por cantidad, en promoción o con precio de lista: no admite descuento global ni total editado';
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

      insert into venta_items (venta_id, producto_id, nombre_producto, precio_unitario, iva_unitario, cantidad, descuento_linea, subtotal_linea, es_fraccionado, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde, promocion_id, lista_precio_id)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, (v_item->>'cantidad')::int4, v_descuento_linea, v_subtotal_linea, false, coalesce((v_item->>'descuento_habilitado')::boolean, false) and v_tramo_desde is null and v_promocion_id is null and v_lista_id is null, coalesce((v_item->>'descuento_porcentaje')::numeric, 0), v_costo_unitario, v_tramo_desde, v_promocion_id, v_lista_id);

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
    raise exception 'Esta venta tiene productos con precio por cantidad, en promoción o con precio de lista: no admite descuento global ni total editado';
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
  v_lista_id uuid;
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
    -- Precio especial (precio_especial, promoción o lista del cliente de la venta): si la venta no tiene descuento
    -- global, su precio es la base
    v_precio := v_producto.precio_venta;
    v_promocion_id := null;
    v_lista_id := null;
    v_tramo_desde := null;
    v_precio_tramo := null;
    if not v_con_descuento_global then
      v_precio_promo := null;
      select pe.promocion_id, pe.lista_id, pe.precio into v_promocion_id, v_lista_id, v_precio_promo
      from public.precio_especial(v_venta.cliente_id, v_producto.id) pe;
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
        v_lista_id := null;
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
      cantidad, descuento_linea, subtotal_linea, es_fraccionado, costo_unitario, precio_cantidad_desde, promocion_id, lista_precio_id
    ) values (
      p_venta_id, v_producto.id, v_producto.nombre,
      v_precio, v_iva_linea,
      v_cantidad, 0, v_precio * v_cantidad, false,
      coalesce(v_producto.precio_costo_base, 0), v_tramo_desde, v_promocion_id, v_lista_id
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

commit;

-- Deshacer (en este orden): volver a crear registrar_venta, registrar_venta_credito y cambiar_productos como están en
-- sql/promociones.sql, y luego:
-- begin;
-- drop function if exists public.asignar_lista_cliente(uuid, uuid), public.eliminar_lista_precios(uuid),
--   public.guardar_lista_precios(uuid, text, numeric, boolean, text, jsonb), public.precios_especiales(uuid, uuid[]),
--   public.precio_especial(uuid, uuid), public.precio_lista(uuid, uuid);
-- alter table public.venta_items drop column if exists lista_precio_id;
-- drop table if exists public.cliente_listas, public.lista_precio_productos, public.listas_precios;
-- commit;
