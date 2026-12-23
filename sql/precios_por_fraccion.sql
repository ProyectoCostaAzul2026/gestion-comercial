-- Precios por cantidad también en la venta por fracción (23-dic-2026).
--
-- Un rollo de alambre de 100 metros se vende completo ($100.000) o por metros ($1.400 el metro). Desde ahora, el mismo
-- producto puede tener además:
--   - precios por cantidad de la fracción (tabla nueva precios_fraccion): desde 50 metros, el metro a $1.200;
--   - precios por cantidad de la unidad completa (precios_cantidad, que ya existía): desde 3 rollos, a $95.000 cada uno.
-- Antes, un producto vendido por fracción no admitía ningún precio por cantidad.
--
-- Reglas (las mismas de src/lib/precios-cantidad.ts): el tramo de mayor cantidad mínima que alcance todo lo que se lleva
-- por fracción de ese producto en la venta, y solo si es más barato que el precio normal de la fracción. La venta que lo
-- use no admite descuento global ni total editado, igual que con los precios por cantidad de siempre.
--
-- Las funciones de venta son largas y solo cambian unas líneas: se parchan sobre la versión que hay en la base. Si el
-- texto que se va a cambiar no aparece exactamente una vez, la migración falla completa y no queda nada a medias.
--
-- Estado: aplicada en la base real el 2026-12-23. Deshacer: ver el final.

begin;

create function pg_temp.parchar(p_codigo text, p_antes text, p_despues text) returns text language plpgsql as $$
begin
  if (length(p_codigo) - length(replace(p_codigo, p_antes, ''))) <> length(p_antes) then
    raise exception 'El texto a cambiar no está exactamente una vez: %', left(p_antes, 120);
  end if;
  return replace(p_codigo, p_antes, p_despues);
end $$;

-- 1. Tabla: la leen quienes tienen sesión y solo la escribe guardar_precios_cantidad
create table public.precios_fraccion (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos(id) on delete cascade,
  -- Desde cuántos metros (kilos, litros...) aplica
  cantidad_minima integer not null check (cantidad_minima >= 1),
  -- Lo que vale cada metro desde esa cantidad
  precio_unitario numeric(12,2) not null check (precio_unitario > 0),
  created_at timestamptz not null default now(),
  constraint precios_fraccion_producto_cantidad_key unique (producto_id, cantidad_minima)
);
alter table public.precios_fraccion enable row level security;
revoke all on public.precios_fraccion from public, anon, authenticated;
grant select on public.precios_fraccion to authenticated;
grant all on public.precios_fraccion to service_role;
create policy precios_fraccion_select on public.precios_fraccion for select to authenticated
  using ((select auth.uid()) is not null);

-- 2. El historial de precios guarda también estos cambios
alter table public.historial_precios drop constraint if exists historial_precios_campo_check;
alter table public.historial_precios add constraint historial_precios_campo_check
  check (campo in ('precio_venta', 'precio_por_unidad_medida', 'precio_cantidad', 'precio_fraccion'));

-- 3. Guardar: tramos (unidad completa) y, si viene la clave, tramos_fraccion
create or replace function public.guardar_precios_cantidad(p_productos jsonb, p_origen text default 'producto')
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  v_usuario_id uuid := auth.uid();
  v_elem jsonb;
  v_producto record;
  v_clave text;
  v_fraccion boolean;
  v_tramos jsonb;
  v_tramo jsonb;
  v_cantidad numeric;
  v_precio numeric;
  v_cantidad_anterior numeric;
  v_precio_anterior numeric;
  v_costo_neto numeric;
  v_precio_normal numeric;
  v_minimo integer;
  v_unidad text;
  v_previos jsonb;
  v_nuevos jsonb;
  v_n integer := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  if not exists (select 1 from profiles where id = v_usuario_id and rol = 'administrador' and activo) then
    raise exception 'Solo un administrador puede cambiar los precios por cantidad';
  end if;

  if p_origen is null or p_origen not in ('producto', 'grupo') then
    raise exception 'Origen no válido: %', p_origen;
  end if;

  if p_productos is null or jsonb_typeof(p_productos) <> 'array' or jsonb_array_length(p_productos) = 0 then
    raise exception 'No hay precios por cantidad para guardar';
  end if;

  for v_elem in select * from jsonb_array_elements(p_productos) loop
    select * into v_producto from productos where id = (v_elem->>'producto_id')::uuid for update;
    if not found then
      raise exception 'Producto no encontrado: %', v_elem->>'producto_id';
    end if;

    foreach v_clave in array array['tramos', 'tramos_fraccion'] loop
      v_fraccion := v_clave = 'tramos_fraccion';
      -- Sin la clave tramos_fraccion, los precios de la fracción no se tocan
      continue when v_fraccion and not (v_elem ? v_clave);

      v_tramos := coalesce(v_elem->v_clave, '[]'::jsonb);
      if jsonb_typeof(v_tramos) <> 'array' then
        raise exception 'Los precios por cantidad de "%" no son válidos', v_producto.nombre;
      end if;
      if jsonb_array_length(v_tramos) > 5 then
        raise exception '"%" puede tener máximo 5 precios por cantidad', v_producto.nombre;
      end if;
      if v_fraccion and jsonb_array_length(v_tramos) > 0
         and (not v_producto.vender_por_fraccion or coalesce(v_producto.cantidad_total_unidad, 0) <= 0
              or coalesce(v_producto.precio_por_unidad_medida, 0) <= 0) then
        raise exception '"%" no se vende por fracción: actívalo con su precio antes de poner precios por cantidad de la fracción',
          v_producto.nombre;
      end if;

      -- Costo neto por unidad, como calcularMargenCalculado (precio-utils.ts): ningún tramo puede quedar bajo el costo.
      -- El de la fracción es el del rollo completo repartido entre lo que trae.
      v_costo_neto := case when v_producto.tiene_iva and v_producto.iva_incluido
                           then coalesce(v_producto.precio_costo_base, 0) / (1 + v_producto.porcentaje_iva / 100)
                           else coalesce(v_producto.precio_costo_base, 0) end;
      if v_fraccion then
        v_costo_neto := v_costo_neto / greatest(coalesce(v_producto.cantidad_total_unidad, 1), 0.000001);
        v_precio_normal := v_producto.precio_por_unidad_medida;
        v_minimo := 1;
        v_unidad := coalesce(nullif(trim(v_producto.medida_venta), ''), 'fracción');
      else
        v_precio_normal := v_producto.precio_venta;
        v_minimo := 2;
        v_unidad := 'unidades';
      end if;

      -- De menor a mayor cantidad: cada precio, menor que el precio normal y que el del tramo anterior
      v_cantidad_anterior := null;
      v_precio_anterior := null;
      for v_tramo in
        select value from jsonb_array_elements(v_tramos) order by (value->>'cantidad_minima')::numeric
      loop
        v_cantidad := (v_tramo->>'cantidad_minima')::numeric;
        v_precio := round((v_tramo->>'precio_unitario')::numeric, 2);
        if v_cantidad is null or v_cantidad < v_minimo or v_cantidad <> trunc(v_cantidad) then
          raise exception 'En "%" la cantidad de cada precio por cantidad debe ser un número entero desde %',
            v_producto.nombre, v_minimo;
        end if;
        if v_cantidad = v_cantidad_anterior then
          raise exception 'En "%" hay dos precios por cantidad desde % (%)', v_producto.nombre, v_cantidad, v_unidad;
        end if;
        if v_precio is null or v_precio <= 0 then
          raise exception 'En "%" el precio desde % (%) no es válido', v_producto.nombre, v_cantidad, v_unidad;
        end if;
        if v_precio >= v_precio_normal then
          raise exception 'En "%" el precio desde % (%) ($%) debe ser menor que el precio normal ($%)',
            v_producto.nombre, v_cantidad, v_unidad, v_precio, v_precio_normal;
        end if;
        if v_precio_anterior is not null and v_precio >= v_precio_anterior then
          raise exception 'En "%" el precio desde % (%) ($%) debe ser menor que el de % ($%)',
            v_producto.nombre, v_cantidad, v_unidad, v_precio, v_cantidad_anterior, v_precio_anterior;
        end if;
        if v_costo_neto > 0 and v_precio < round(v_costo_neto * (1 + v_producto.porcentaje_iva / 100), 6) then
          raise exception 'En "%" el precio desde % (%) ($%) queda bajo el costo',
            v_producto.nombre, v_cantidad, v_unidad, v_precio;
        end if;
        v_cantidad_anterior := v_cantidad;
        v_precio_anterior := v_precio;
      end loop;

      -- Se reemplazan los tramos y cada cambio (nuevo, distinto o quitado) queda en el historial de precios
      select coalesce(jsonb_object_agg(((value->>'cantidad_minima')::numeric)::integer::text,
                                       round((value->>'precio_unitario')::numeric, 2)), '{}'::jsonb)
      into v_nuevos
      from jsonb_array_elements(v_tramos);

      if v_fraccion then
        select coalesce(jsonb_object_agg(cantidad_minima::text, precio_unitario), '{}'::jsonb) into v_previos
        from precios_fraccion where producto_id = v_producto.id;
        if v_previos is distinct from v_nuevos then
          delete from precios_fraccion where producto_id = v_producto.id;
          insert into precios_fraccion (producto_id, cantidad_minima, precio_unitario)
          select v_producto.id, k::integer, (v_nuevos->>k)::numeric from jsonb_object_keys(v_nuevos) k;
        end if;
      else
        select coalesce(jsonb_object_agg(cantidad_minima::text, precio_unitario), '{}'::jsonb) into v_previos
        from precios_cantidad where producto_id = v_producto.id;
        if v_previos is distinct from v_nuevos then
          delete from precios_cantidad where producto_id = v_producto.id;
          insert into precios_cantidad (producto_id, cantidad_minima, precio_unitario)
          select v_producto.id, k::integer, (v_nuevos->>k)::numeric from jsonb_object_keys(v_nuevos) k;
        end if;
      end if;

      insert into historial_precios (producto_id, campo, precio_anterior, precio_nuevo, origen, usuario_id, cantidad_minima)
      select v_producto.id, case when v_fraccion then 'precio_fraccion' else 'precio_cantidad' end,
             (v_previos->>c.k)::numeric, (v_nuevos->>c.k)::numeric, p_origen, v_usuario_id, c.k::integer
      from (select jsonb_object_keys(v_previos) as k union select jsonb_object_keys(v_nuevos)) c
      where (v_previos->>c.k)::numeric is distinct from (v_nuevos->>c.k)::numeric
      order by c.k::integer;
    end loop;

    v_n := v_n + 1;
  end loop;

  return v_n;
end;
$function$;

-- 4. Ventas de contado y a crédito: la fracción se cobra con su precio por cantidad
do $parche$
declare
  v_funcion regprocedure;
  v_codigo text;
begin
  foreach v_funcion in array array[
    'public.registrar_venta(uuid,text,jsonb,jsonb,boolean,text,numeric,boolean,text,jsonb,numeric)'::regprocedure,
    'public.registrar_venta_credito(uuid,jsonb,jsonb,boolean,text,numeric,date,text,boolean,numeric)'::regprocedure]
  loop
    v_codigo := pg_get_functiondef(v_funcion);
    v_codigo := pg_temp.parchar(v_codigo,
$t$      v_subtotal_linea := v_producto.precio_por_unidad_medida * v_cantidad_fraccion;
$t$,
$t$      -- Precio por cantidad de la fracción (precios_fraccion): cuenta todo lo que se lleva por fracción de este producto
      -- en la venta (igual que tramoAplicable en src/lib/precios-cantidad.ts)
      v_precio := v_producto.precio_por_unidad_medida;
      v_tramo_desde := null;
      v_precio_tramo := null;
      select t.cantidad_minima, t.precio_unitario into v_tramo_desde, v_precio_tramo
      from precios_fraccion t
      where t.producto_id = v_producto.id and t.precio_unitario < v_precio
        and t.cantidad_minima <= (
          select coalesce(sum((e->>'cantidad_fraccion')::numeric), 0) from jsonb_array_elements(p_items) e
          where (e->>'producto_id')::uuid = v_producto.id and coalesce((e->>'es_fraccionado')::boolean, false))
      order by t.cantidad_minima desc
      limit 1;
      if v_tramo_desde is not null then
        v_precio := v_precio_tramo;
        v_hay_tramos := true;
      end if;
      v_precio_esperado := (v_item->>'precio_unitario')::numeric;
      if v_precio_esperado is not null and abs(v_precio_esperado - v_precio) > 0.005 then
        raise exception 'El precio de "%" cambió (en pantalla $%, ahora $%). Quítalo y vuelve a agregarlo.',
          v_producto.nombre, v_precio_esperado, v_precio;
      end if;
      v_iva_linea := case when v_producto.tiene_iva then v_precio - v_precio / (1 + v_producto.porcentaje_iva / 100) else 0 end;
      v_subtotal_linea := v_precio * v_cantidad_fraccion;
$t$);
    v_codigo := pg_temp.parchar(v_codigo,
$t$es_fraccionado, cantidad_fraccion, descuento_habilitado, descuento_porcentaje, costo_unitario)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_producto.precio_por_unidad_medida, (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end), 1, 0, v_subtotal_linea, true, v_cantidad_fraccion, false, 0, v_costo_unitario);$t$,
$t$es_fraccionado, cantidad_fraccion, descuento_habilitado, descuento_porcentaje, costo_unitario, precio_cantidad_desde)
      values (v_venta_id, v_producto.id, v_producto.nombre, v_precio, v_iva_linea, 1, 0, v_subtotal_linea, true, v_cantidad_fraccion, false, 0, v_costo_unitario, v_tramo_desde);$t$);
    v_codigo := pg_temp.parchar(v_codigo,
$t$v_total_iva := v_total_iva + (case when v_producto.tiene_iva then v_producto.precio_por_unidad_medida - v_producto.precio_por_unidad_medida / (1 + v_producto.porcentaje_iva / 100) else 0 end) * v_cantidad_fraccion;$t$,
$t$v_total_iva := v_total_iva + v_iva_linea * v_cantidad_fraccion;$t$);
    execute v_codigo;
  end loop;
end $parche$;

-- 5. Buscador de productos: devuelve también los precios de la fracción (cambia lo que devuelve, así que se crea de nuevo)
do $parche$
declare
  v_codigo text := pg_get_functiondef('public.buscar_productos(text)'::regprocedure);
begin
  v_codigo := pg_temp.parchar(v_codigo, 'precios_cantidad jsonb, promocion jsonb', 'precios_cantidad jsonb, precios_fraccion jsonb, promocion jsonb');
  v_codigo := pg_temp.parchar(v_codigo, $t$ from precios_cantidad t where t.producto_id = p.id) as precios_cantidad,
$t$, $t$ from precios_cantidad t where t.producto_id = p.id) as precios_cantidad,
      -- Lo mismo para la venta por fracción (desde tantos metros o kilos)
      (select coalesce(jsonb_agg(jsonb_build_object('cantidad_minima', t.cantidad_minima,
                                                    'precio_unitario', t.precio_unitario)
                                 order by t.cantidad_minima), '[]'::jsonb)
       from precios_fraccion t where t.producto_id = p.id and p.vender_por_fraccion) as precios_fraccion,
$t$);
  drop function public.buscar_productos(text);
  execute v_codigo;
end $parche$;
revoke execute on function public.buscar_productos(text) from public, anon;
grant execute on function public.buscar_productos(text) to authenticated, service_role;

-- 6. Página web: el catálogo muestra los precios de la fracción y el pedido los cobra igual
alter table web.catalogo add column precios_fraccion jsonb not null default '[]'::jsonb;  -- [{"desde": 50, "precio": 1200}, ...]

do $parche$
declare
  v_codigo text;
begin
  v_codigo := pg_get_functiondef('web_copia.filas_catalogo(text[])'::regprocedure);
  v_codigo := pg_temp.parchar(v_codigo, $t$    web_copia.promociones_producto(m.id, m.precio_venta)
$t$, $t$    web_copia.promociones_producto(m.id, m.precio_venta),
    coalesce((select jsonb_agg(jsonb_build_object('desde', pf.cantidad_minima, 'precio', pf.precio_unitario)
                               order by pf.cantidad_minima)
              from public.precios_fraccion pf where pf.producto_id = m.id and m.vender_por_fraccion), '[]'::jsonb)
$t$);
  execute v_codigo;

  v_codigo := pg_get_functiondef('web_copia.refrescar_grupos(text[],uuid[])'::regprocedure);
  v_codigo := pg_temp.parchar(v_codigo, 'promociones = excluded.promociones,', 'promociones = excluded.promociones, precios_fraccion = excluded.precios_fraccion,');
  v_codigo := pg_temp.parchar(v_codigo, 'web.catalogo.familia_id, web.catalogo.promociones)', 'web.catalogo.familia_id, web.catalogo.promociones, web.catalogo.precios_fraccion)');
  v_codigo := pg_temp.parchar(v_codigo, 'excluded.familia_id, excluded.promociones)', 'excluded.familia_id, excluded.promociones, excluded.precios_fraccion)');
  execute v_codigo;

  v_codigo := pg_get_functiondef('web_copia.recibir_pedido()'::regprocedure);
  v_codigo := pg_temp.parchar(v_codigo, $t$      v_precio := v_prod.precio_por_unidad_medida;
$t$, $t$      -- Precio por cantidad de la fracción: cuenta todos los metros (o kilos) del producto en la lista, como en caja
      select coalesce(sum((e ->> 'cantidad')::numeric), 0) into v_cant_total
        from jsonb_array_elements(new.items) e
       where e ->> 'producto_id' = v_item ->> 'producto_id' and e ->> 'modo' = 'f'
         and jsonb_typeof(e -> 'cantidad') = 'number';
      select coalesce((select (t ->> 'precio')::numeric
                         from jsonb_array_elements(v_prod.precios_fraccion) t
                        where (t ->> 'desde')::numeric <= v_cant_total and (t ->> 'precio')::numeric > 0
                          and (t ->> 'precio')::numeric < v_prod.precio_por_unidad_medida
                        order by (t ->> 'desde')::numeric desc
                        limit 1), v_prod.precio_por_unidad_medida)
        into v_precio;
$t$);
  execute v_codigo;
end $parche$;

-- Un cambio en estos precios refresca la copia de la web (las mismas funciones de precios_cantidad)
create trigger trg_web_precios_fraccion_insert after insert on public.precios_fraccion
  referencing new table as nuevas for each statement execute function web_copia.tg_precios_cantidad_ins();
create trigger trg_web_precios_fraccion_update after update on public.precios_fraccion
  referencing old table as viejas new table as nuevas for each statement execute function web_copia.tg_precios_cantidad();
create trigger trg_web_precios_fraccion_delete after delete on public.precios_fraccion
  referencing old table as viejas for each statement execute function web_copia.tg_precios_cantidad_del();

commit;

-- Deshacer: primero volver a crear registrar_venta, registrar_venta_credito, buscar_productos, filas_catalogo,
-- refrescar_grupos y recibir_pedido como estaban (sql/kits_descuento.sql, sql/promociones.sql y sql/cupones.sql;
-- buscar_productos con drop function antes) y guardar_precios_cantidad con su versión anterior. Después:
-- begin;
-- delete from public.historial_precios where campo = 'precio_fraccion';
-- alter table public.historial_precios drop constraint historial_precios_campo_check;
-- alter table public.historial_precios add constraint historial_precios_campo_check
--   check (campo in ('precio_venta', 'precio_por_unidad_medida', 'precio_cantidad'));
-- alter table web.catalogo drop column precios_fraccion;
-- drop table public.precios_fraccion;
-- commit;
