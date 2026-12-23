-- Borrar una recepción de mercancía (23-dic-2026; reglas del dueño del mismo día).
--
-- Solo un administrador, en una sola transacción:
--   - Terminada (cerrada o con reclamación): se borra solo la recepción. El stock, los movimientos, los costos, los precios y
--     la factura quedan como están, y las fotos o PDF adjuntos pasan a la factura (facturas_proveedor.adjuntos).
--   - Incompleta (abierta): no se guarda ningún cambio. Sale del inventario lo que ya se había marcado (si alguna unidad ya
--     se vendió no se borra nada y dice cuál), los productos vuelven al precio, el costo y el estado que tenían antes de
--     aprobar los precios, y se borra la factura que se abrió con ella, salvo que ya tenga pagos.
-- Para poder devolver precios y costos, aprobar_precios_recepcion guarda en recepcion_items.antes cómo estaba cada producto.
-- En las recepciones aprobadas antes de esta migración, el precio sale de historial_precios y el costo queda como está.
-- Lo que alguien haya cambiado después de aprobar no se toca. El borrado queda en la bitácora.
--
-- Estado: aplicada en la base real el 2026-12-23. Deshacer: ver el final.

begin;

alter table public.recepcion_items add column if not exists antes jsonb;
comment on column public.recepcion_items.antes is
  'Cómo estaba el producto antes de aprobar los precios de esta recepción (precio, margen, activo, costo del proveedor); lo usa eliminar_recepcion.';
alter table public.facturas_proveedor add column if not exists adjuntos jsonb not null default '[]'::jsonb;
comment on column public.facturas_proveedor.adjuntos is
  'Fotos o PDF que tenía la recepción de esta factura cuando se borró, con la misma forma de recepciones.adjuntos.';

-- Igual que antes, salvo que guarda recepcion_items.antes
create or replace function public.aprobar_precios_recepcion(p_recepcion_id uuid, p_precios jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_usuario_id uuid := auth.uid();
  v_rol text;
  v_recepcion record;
  v_item record;
  v_producto record;
  v_precio numeric;
  v_costo numeric;
  v_factor numeric;
  v_n integer := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  select rol into v_rol from profiles where id = v_usuario_id and activo;
  if v_rol is distinct from 'administrador' then
    raise exception 'Solo un administrador puede aprobar precios';
  end if;

  select * into v_recepcion from recepciones where id = p_recepcion_id for update;
  if not found then
    raise exception 'Recepción no encontrada';
  end if;
  if v_recepcion.estado <> 'abierta' then
    raise exception 'La recepción ya está cerrada';
  end if;
  if p_precios is null or jsonb_typeof(p_precios) <> 'array' then
    raise exception 'No hay precios para aprobar';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_precios) e
    where not exists (select 1 from recepcion_items i
                      where i.id = (e->>'renglon_id')::uuid and i.recepcion_id = p_recepcion_id and i.producto_id is not null)
  ) then
    raise exception 'Los renglones de la recepción cambiaron: recarga la página y vuelve a aprobar';
  end if;
  if not exists (select 1 from recepcion_items where recepcion_id = p_recepcion_id and producto_id is not null) then
    raise exception 'La recepción no tiene renglones con producto';
  end if;

  perform set_config('app.origen_precio', 'recepcion', true);

  for v_item in
    select * from recepcion_items where recepcion_id = p_recepcion_id and producto_id is not null order by created_at, id for update
  loop
    select * into v_producto from productos where id = v_item.producto_id for update;
    select (e->>'precio_venta')::numeric into v_precio
    from jsonb_array_elements(p_precios) e where (e->>'renglon_id')::uuid = v_item.id limit 1;
    if v_precio is null then
      raise exception 'Falta el precio de "%": recarga la página y vuelve a aprobar', v_producto.nombre;
    end if;
    v_precio := round(v_precio, 2);
    if v_precio <= 0 then
      raise exception 'El precio de "%" debe ser mayor que cero', v_producto.nombre;
    end if;

    -- Cómo estaba el producto antes de esta recepción (la primera vez): con eso eliminar_recepcion lo devuelve
    if v_item.antes is null or v_item.antes->>'producto_id' is distinct from v_producto.id::text then
      update recepcion_items set antes = jsonb_build_object(
        'producto_id', v_producto.id, 'en', clock_timestamp(), 'precio_venta', v_producto.precio_venta,
        'margen_calculado', v_producto.margen_calculado, 'activo', v_producto.activo,
        'proveedor', (select jsonb_build_object('precio_costo', pp.precio_costo, 'referencia', pp.referencia_proveedor)
                      from producto_proveedores pp where pp.producto_id = v_producto.id and pp.proveedor_id = v_recepcion.proveedor_id),
        'costo_fijo_de', (select jsonb_agg(pp.proveedor_id) from producto_proveedores pp where pp.producto_id = v_producto.id and pp.es_costo_base_manual))
      where id = v_item.id;
    end if;

    -- Costo del renglón en la forma del producto: el costo de un producto con iva_incluido trae el IVA
    v_factor := 1 + v_producto.porcentaje_iva / 100;
    v_costo := v_item.costo_unitario;
    if v_producto.tiene_iva and v_recepcion.costos_con_iva and not v_producto.iva_incluido then
      v_costo := v_costo / v_factor;
    elsif v_producto.tiene_iva and not v_recepcion.costos_con_iva and v_producto.iva_incluido then
      v_costo := v_costo * v_factor;
    end if;
    v_costo := round(v_costo, 2);

    if v_costo > 0 then
      update producto_proveedores set
        precio_costo = v_costo,
        referencia_proveedor = coalesce(v_item.referencia, referencia_proveedor)
      where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      if not found then
        insert into producto_proveedores (producto_id, proveedor_id, precio_costo, referencia_proveedor)
        values (v_producto.id, v_recepcion.proveedor_id, v_costo, v_item.referencia);
      end if;
      if exists (select 1 from producto_proveedores
                 where producto_id = v_producto.id and proveedor_id <> v_recepcion.proveedor_id and precio_costo = 0) then
        update producto_proveedores set es_costo_base_manual = false
        where producto_id = v_producto.id and proveedor_id <> v_recepcion.proveedor_id and es_costo_base_manual;
        update producto_proveedores set es_costo_base_manual = true
        where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      end if;
    elsif v_item.referencia is not null then
      update producto_proveedores set referencia_proveedor = v_item.referencia
      where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
    end if;

    begin
      update productos p set
        precio_venta = v_precio,
        -- Mismo cálculo que calcularMargenCalculado (precio-utils.ts), con el costo base ya actualizado
        margen_calculado = case
          when coalesce(p.precio_costo_base, 0) > 0 then
            greatest(least(round((1 - (case when p.tiene_iva and p.iva_incluido
                                             then p.precio_costo_base / (1 + p.porcentaje_iva / 100)
                                             else p.precio_costo_base end)
                                      / (v_precio / (1 + p.porcentaje_iva / 100))) * 100, 2), 999.99), -999.99)
          else p.margen_calculado
        end,
        activo = true
      where p.id = v_producto.id;
    exception when unique_violation then
      raise exception 'No se puede activar "% %": ya hay un producto activo con el mismo nombre, marca y medida',
        v_producto.nombre, coalesce(v_producto.unidad_medida, '');
    end;

    update recepcion_items set precio_aprobado = v_precio, antes = antes || jsonb_build_object('costo_puesto', v_costo) where id = v_item.id;
    v_n := v_n + 1;
  end loop;

  perform set_config('app.origen_precio', '', true);
  update recepciones set precios_aprobados_at = now() where id = p_recepcion_id;
  return v_n;
end;
$function$;

create function public.eliminar_recepcion(p_recepcion_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_usuario_id uuid := auth.uid();
  v_recepcion record;
  v_item record;
  v_producto record;
  v_total integer;
  v_de_almacen integer;
  v_de_bodega integer;
  v_faltan text;
  v_unidades integer := 0;
  v_precios integer := 0;
  v_costos_quedan integer := 0;
  v_anterior numeric;
  v_borra_factura boolean;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from profiles where id = v_usuario_id and rol = 'administrador' and activo) then
    raise exception 'Solo un administrador puede borrar una recepción';
  end if;

  select * into v_recepcion from recepciones where id = p_recepcion_id for update;
  if not found then
    raise exception 'La recepción ya no existe';
  end if;

  if v_recepcion.estado <> 'abierta' then
    update facturas_proveedor set adjuntos = adjuntos || coalesce(v_recepcion.adjuntos, '[]'::jsonb)
    where id = v_recepcion.factura_id and jsonb_array_length(coalesce(v_recepcion.adjuntos, '[]'::jsonb)) > 0;
    delete from recepciones where id = p_recepcion_id;
    return jsonb_build_object('terminada', true, 'unidades', 0, 'precios', 0, 'costos_quedan', 0, 'factura_borrada', false, 'adjuntos', '[]'::jsonb);
  end if;

  -- Los productos se bloquean en un orden fijo, para no cruzarse con una venta u otra recepción
  perform 1 from productos p
  where p.id in (select producto_id from recepcion_items where recepcion_id = p_recepcion_id)
  order by p.id for update;

  -- Un producto puede venir en varios renglones: se compara la suma
  select string_agg(format('%s (entraron %s, quedan %s)', p.nombre || coalesce(' ' || p.unidad_medida, ''), i.entro, p.stock_actual), '; ' order by p.nombre)
    into v_faltan
  from (select producto_id, sum(stock_ingresado) entro from recepcion_items where recepcion_id = p_recepcion_id group by producto_id) i
  join productos p on p.id = i.producto_id
  where i.entro > p.stock_actual;
  if v_faltan is not null then
    raise exception 'No se puede borrar: parte de esta mercancía ya se vendió o salió. %', v_faltan;
  end if;

  -- 1. Lo que entró, sale
  for v_item in
    select * from recepcion_items where recepcion_id = p_recepcion_id and producto_id is not null and stock_ingresado > 0 order by producto_id, id
  loop
    select * into v_producto from productos where id = v_item.producto_id;
    v_total := v_item.stock_ingresado;
    -- Sale de donde entró; si allí ya no está (se vendió o se trasladó), del otro lugar
    v_de_almacen := least(v_item.ingresado_almacen, v_producto.stock_almacen);
    v_de_bodega := least(v_total - v_de_almacen, v_producto.stock_bodega);
    v_de_almacen := v_total - v_de_bodega;
    update productos set stock_almacen = stock_almacen - v_de_almacen, stock_bodega = stock_bodega - v_de_bodega
    where id = v_producto.id;
    insert into movimientos_inventario (
      producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id, notas
    ) values (
      v_producto.id, 'ajuste', v_total, v_producto.stock_actual, v_producto.stock_actual - v_total,
      p_recepcion_id, 'recepcion', v_usuario_id, 'Recepción incompleta borrada'
    );
    v_unidades := v_unidades + v_total;
  end loop;

  -- 2. Precios, costos y estado vuelven a como estaban, si nadie los cambió después de aprobar
  perform set_config('app.origen_precio', 'recepcion', true);
  for v_item in
    select distinct on (i.producto_id) i.producto_id, i.antes,
      array_agg(i.precio_aprobado) over por_producto precios, array_agg((i.antes->>'costo_puesto')::numeric) over por_producto costos
    from recepcion_items i
    where i.recepcion_id = p_recepcion_id and i.producto_id is not null and i.precio_aprobado is not null
    window por_producto as (partition by i.producto_id)
    order by i.producto_id, (i.antes->>'en')::timestamptz nulls last
  loop
    select * into v_producto from productos where id = v_item.producto_id;
    if v_item.antes is null then
      -- Aprobada antes de guardar «antes»: el precio está en el historial; el costo anterior no quedó en ninguna parte
      select h.precio_anterior into v_anterior from historial_precios h
      where h.producto_id = v_producto.id and h.campo = 'precio_venta' and h.origen = 'recepcion'
        and h.created_at between v_recepcion.created_at and v_recepcion.precios_aprobados_at
      order by h.created_at limit 1;
      if v_anterior > 0 and v_producto.precio_venta = any (v_item.precios) then
        update productos set precio_venta = v_anterior where id = v_producto.id;
        v_precios := v_precios + 1;
      end if;
      v_costos_quedan := v_costos_quedan + 1;
      continue;
    end if;

    if exists (select 1 from producto_proveedores where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id
               and precio_costo = any (v_item.costos)) then
      if jsonb_typeof(v_item.antes->'proveedor') = 'object' then
        update producto_proveedores set precio_costo = (v_item.antes->'proveedor'->>'precio_costo')::numeric,
          referencia_proveedor = v_item.antes->'proveedor'->>'referencia'
        where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      else
        delete from producto_proveedores where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      end if;
      update producto_proveedores set es_costo_base_manual = coalesce(v_item.antes->'costo_fijo_de', '[]'::jsonb) ? proveedor_id::text
      where producto_id = v_producto.id
        and es_costo_base_manual is distinct from (coalesce(v_item.antes->'costo_fijo_de', '[]'::jsonb) ? proveedor_id::text);
    end if;
    if v_producto.precio_venta = any (v_item.precios) then
      update productos set precio_venta = (v_item.antes->>'precio_venta')::numeric,
        margen_calculado = (v_item.antes->>'margen_calculado')::numeric,
        activo = (v_item.antes->>'activo')::boolean
      where id = v_producto.id;
      v_precios := v_precios + (v_producto.precio_venta is distinct from (v_item.antes->>'precio_venta')::numeric)::integer;
    end if;
  end loop;
  perform set_config('app.origen_precio', '', true);

  -- 3. La recepción y su factura (con pagos, la factura se queda con los adjuntos)
  delete from recepciones where id = p_recepcion_id;
  perform 1 from facturas_proveedor where id = v_recepcion.factura_id for update;
  v_borra_factura := exists (select 1 from facturas_proveedor where id = v_recepcion.factura_id and coalesce(monto_pagado, 0) = 0)
    and not exists (select 1 from pagos_factura_proveedor where factura_id = v_recepcion.factura_id)
    and not exists (select 1 from pagos_programados_proveedor where factura_id = v_recepcion.factura_id);
  if v_borra_factura then
    delete from facturas_proveedor where id = v_recepcion.factura_id;
  else
    update facturas_proveedor set adjuntos = adjuntos || coalesce(v_recepcion.adjuntos, '[]'::jsonb) where id = v_recepcion.factura_id;
  end if;

  return jsonb_build_object('terminada', false, 'unidades', v_unidades, 'precios', v_precios, 'costos_quedan', v_costos_quedan,
    'factura_borrada', v_borra_factura,
    'adjuntos', case when v_borra_factura then coalesce((select jsonb_agg(a->>'ruta') from jsonb_array_elements(v_recepcion.adjuntos) a), '[]'::jsonb) else '[]'::jsonb end);
end;
$function$;

revoke execute on function public.eliminar_recepcion(uuid) from public, anon;
grant execute on function public.eliminar_recepcion(uuid) to authenticated, service_role;

commit;

-- Deshacer. Antes de quitar la columna, volver a crear aprobar_precios_recepcion sin el bloque «Cómo estaba el producto» y sin
-- «antes = ...» en el último update de recepcion_items; lo demás es igual a la versión anterior.
-- drop function public.eliminar_recepcion(uuid);
-- alter table public.recepcion_items drop column antes;
-- alter table public.facturas_proveedor drop column adjuntos;
