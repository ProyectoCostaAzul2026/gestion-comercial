-- Cupones en caja y devoluciones (auditoría del 17-dic, puntos 4 y 5). Requiere sql/cupones.sql y
-- sql/cupones_arreglos.sql. No cambia registrar_venta ni registrar_venta_credito.
--
-- 1. registrar_venta_con_cupon y registrar_venta_credito_con_cupon: reciben el código del cupón y los mismos datos de
--    la venta, registran la venta con la función de siempre y anotan el uso con canjear_cupon_venta, todo en una sola
--    transacción. Antes caja anotaba el uso en un paso aparte, después de la venta: si ese paso fallaba (se caía la
--    red o el mismo cupón se usaba a la vez en la tienda), la venta quedaba con el descuento y el uso sin anotar. Ahora,
--    si el cupón no sirve o ya se usó, la venta no se registra. Una venta con cupón no admite descuento global ni total
--    editado (antes solo lo impedía la pantalla).
-- 2. emitir_cupones_venta: el cupón de compra grande se entrega según lo que de verdad se vendió (total menos lo
--    devuelto), no según el total original.
-- 3. tg_cupones_venta: además de la anulación, mira el total y lo devuelto. Si una devolución parcial o un cambio de
--    productos deja la venta por debajo del valor de la regla "Compra desde un valor", anula el cupón que esa venta
--    entregó y que no se ha usado. Una devolución completa ya deja la venta anulada, y eso ya anulaba sus cupones.
--
-- Aplicada en la base real el 17-dic con el sí de Luis (migración cupones_caja_y_devoluciones).
--
-- Deshacer: ver el final.

begin;

-- 1. Venta y uso del cupón en una sola transacción
create or replace function public.registrar_venta_con_cupon(
  p_cupon text,
  p_cliente_id uuid,
  p_tipo_pago text,
  p_items jsonb,
  p_pagos jsonb,
  p_descuento_habilitado boolean default false,
  p_descuento_tipo text default null,
  p_descuento_total_porcentaje numeric default 0,
  p_factura_electronica boolean default false,
  p_observaciones text default null,
  p_servicios jsonb default null,
  p_total_manual numeric default null
)
returns uuid
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v_id uuid;
  v_r jsonb;
begin
  if nullif(btrim(coalesce(p_cupon, '')), '') is null then
    raise exception 'Escribe el código del cupón.';
  end if;
  if coalesce(p_descuento_total_porcentaje, 0) > 0 or p_total_manual is not null then
    raise exception 'Una venta con cupón no admite descuento global ni total editado.';
  end if;
  v_id := public.registrar_venta(p_cliente_id, p_tipo_pago, p_items, p_pagos, p_descuento_habilitado, p_descuento_tipo,
                                 p_descuento_total_porcentaje, p_factura_electronica, p_observaciones, p_servicios,
                                 p_total_manual);
  v_r := public.canjear_cupon_venta(p_cupon, v_id);
  if not coalesce((v_r ->> 'ok')::boolean, false) then
    raise exception '%', coalesce(v_r ->> 'mensaje', 'No se pudo usar el cupón.');
  end if;
  return v_id;
end;
$$;
comment on function public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric) is
  'Registra una venta de contado con cupón de caja y anota el uso en la misma transacción. Si el cupón no sirve, no queda nada.';
revoke all on function public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric) from public, anon;
grant execute on function public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric) to authenticated, service_role;

create or replace function public.registrar_venta_credito_con_cupon(
  p_cupon text,
  p_cliente_id uuid,
  p_items jsonb,
  p_servicios jsonb default null,
  p_descuento_habilitado boolean default false,
  p_descuento_tipo text default null,
  p_descuento_total_porcentaje numeric default 0,
  p_fecha_pago_programada date default null,
  p_observaciones text default null,
  p_factura_electronica boolean default false,
  p_total_manual numeric default null
)
returns uuid
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v_id uuid;
  v_r jsonb;
begin
  if nullif(btrim(coalesce(p_cupon, '')), '') is null then
    raise exception 'Escribe el código del cupón.';
  end if;
  if coalesce(p_descuento_total_porcentaje, 0) > 0 or p_total_manual is not null then
    raise exception 'Una venta con cupón no admite descuento global ni total editado.';
  end if;
  v_id := public.registrar_venta_credito(p_cliente_id, p_items, p_servicios, p_descuento_habilitado, p_descuento_tipo,
                                         p_descuento_total_porcentaje, p_fecha_pago_programada, p_observaciones,
                                         p_factura_electronica, p_total_manual);
  v_r := public.canjear_cupon_venta(p_cupon, v_id);
  if not coalesce((v_r ->> 'ok')::boolean, false) then
    raise exception '%', coalesce(v_r ->> 'mensaje', 'No se pudo usar el cupón.');
  end if;
  return v_id;
end;
$$;
comment on function public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric) is
  'Registra una venta a crédito con cupón de caja y anota el uso en la misma transacción. Si el cupón no sirve, no queda nada.';
revoke all on function public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric) from public, anon;
grant execute on function public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric) to authenticated, service_role;

-- 2. El cupón de compra grande se entrega según lo que de verdad se vendió
create or replace function public.emitir_cupones_venta(p_venta_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_v record;
  v_tel text;
  v_r public.cupones%rowtype;
  v_falta_tel boolean := false;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  select id, cliente_id, estado, total - coalesce(monto_devolucion, 0) as neto, created_at into v_v
    from public.ventas where id = p_venta_id;
  if not found or v_v.estado = 'anulada' or v_v.created_at < now() - interval '1 day' then
    return jsonb_build_object('cupones', '[]'::jsonb, 'falta_telefono', false);
  end if;
  v_tel := web_copia.telefono_cliente(v_v.cliente_id);

  for v_r in select * from public.cupones c
              where c.tipo = 'automatico' and c.activo and c.disparador in ('compra_mayor', 'primera_compra')
                and (c.desde is null or c.desde <= v_v.created_at) and (c.hasta is null or c.hasta > now())
              order by c.creado_en loop
    continue when exists (select 1 from public.cupones_emitidos e
                           where e.cupon_id = v_r.id and e.venta_origen_id = p_venta_id);
    if v_r.disparador = 'compra_mayor' then
      continue when v_v.neto < v_r.monto_disparo;
      if v_tel is null then
        v_falta_tel := true;
        continue;
      end if;
      -- Uno a la vez: si tiene uno sin usar de esta regla, no se le entrega otro
      continue when exists (select 1 from public.cupones_emitidos e
                             where e.cupon_id = v_r.id and e.telefono = v_tel and not e.anulado and e.vence > now()
                               and not exists (select 1 from public.cupones_usos u
                                                where u.emitido_id = e.id and not u.anulado));
    else -- primera_compra
      if v_tel is null then
        v_falta_tel := true;
        continue;
      end if;
      continue when exists (select 1 from public.cupones_emitidos e where e.cupon_id = v_r.id and e.telefono = v_tel);
      continue when exists (select 1 from public.ventas x
                             where x.id <> p_venta_id and x.estado <> 'anulada' and x.created_at <= v_v.created_at
                               and web_copia.telefono_cliente(x.cliente_id) = v_tel);
    end if;
    perform web_copia.emitir_cupon(v_r.id, v_tel, v_v.cliente_id, p_venta_id);
  end loop;

  return jsonb_build_object(
    'falta_telefono', v_falta_tel,
    'cupones', coalesce((select jsonb_agg(jsonb_build_object(
                          'codigo', 'CA-' || substr(e.codigo, 3, 4) || '-' || substr(e.codigo, 7, 4),
                          'nombre', c.nombre, 'descripcion', c.descripcion, 'descuento_pct', e.descuento_pct,
                          'minimo_compra', e.minimo_compra, 'vence', e.vence, 'telefono', e.telefono)
                          order by e.creado_en)
                          from public.cupones_emitidos e join public.cupones c on c.id = e.cupon_id
                         where e.venta_origen_id = p_venta_id and not e.anulado), '[]'::jsonb));
end;
$$;
revoke all on function public.emitir_cupones_venta(uuid) from public, anon;
grant execute on function public.emitir_cupones_venta(uuid) to authenticated, service_role;

-- 3. Una devolución o un cambio que baja la venta del valor de la regla anula el cupón que no se ha usado
create or replace function web_copia.tg_cupones_venta()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_neto numeric;
begin
  begin
    if new.estado = 'anulada' and old.estado is distinct from 'anulada' then
      update public.cupones_usos set anulado = true where venta_id = new.id and pedido_web_id is null and not anulado;
      update public.cupones_emitidos e set anulado = true
       where e.venta_origen_id = new.id and not e.anulado
         and not exists (select 1 from public.cupones_usos u where u.emitido_id = e.id and not u.anulado);
    elsif new.estado <> 'anulada'
          and (new.total is distinct from old.total or new.monto_devolucion is distinct from old.monto_devolucion) then
      v_neto := coalesce(new.total, 0) - coalesce(new.monto_devolucion, 0);
      update public.cupones_emitidos e set anulado = true
        from public.cupones c
       where e.venta_origen_id = new.id and not e.anulado and c.id = e.cupon_id
         and c.disparador = 'compra_mayor' and v_neto < c.monto_disparo
         and not exists (select 1 from public.cupones_usos u where u.emitido_id = e.id and not u.anulado);
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones venta', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones_venta() from public, anon, authenticated;
drop trigger if exists trg_cupones_venta on public.ventas;
create trigger trg_cupones_venta after update of estado, total, monto_devolucion on public.ventas
  for each row execute function web_copia.tg_cupones_venta();

commit;

-- Deshacer (antes, volver a la versión de la caja que llama canjear_cupon_venta después de la venta):
-- begin;
-- drop function public.registrar_venta_con_cupon(text, uuid, text, jsonb, jsonb, boolean, text, numeric, boolean, text, jsonb, numeric);
-- drop function public.registrar_venta_credito_con_cupon(text, uuid, jsonb, jsonb, boolean, text, numeric, date, text, boolean, numeric);
-- -- Volver a crear public.emitir_cupones_venta y web_copia.tg_cupones_venta desde sql/cupones.sql (secciones 7 y 8) y:
-- drop trigger if exists trg_cupones_venta on public.ventas;
-- create trigger trg_cupones_venta after update of estado on public.ventas
--   for each row execute function web_copia.tg_cupones_venta();
-- commit;
