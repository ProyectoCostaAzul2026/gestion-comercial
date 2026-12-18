-- Clave del cliente para sus pedidos web: pagar al enviar y ver el estado en "Mis pedidos".
--
-- La tienda crea para cada pedido una clave aleatoria de 256 bits que solo conoce el cliente (queda en su navegador o en
-- su cuenta, que vive en otro proyecto de Supabase). Al buzón llega solo su huella SHA-256 (`clave_hash`); con la clave,
-- el servidor de la tienda pide aquí el estado del pedido (sin datos personales) o el enlace de pago firmado. Sin la
-- clave no se puede consultar ni pagar desde la tienda, aunque se conozca el código.
--
-- Pago al enviar: un pedido recién recibido se puede pagar sin esperar a que la tienda lo acepte solo si todo está
-- claro: es un pedido (no cotización), llegó con clave hace menos de 2 horas, no tiene productos por fracción, cada
-- producto está activo y con existencias suficientes, y si es a domicilio ya tiene su costo de zona. Si no, se paga
-- después de que la tienda lo acepta, con el enlace por WhatsApp, como hasta hoy.
--
-- La función del buzón (web_copia.recibir_pedido, 15 KB) no se toca: un disparador anterior guarda la huella en una
-- variable de la transacción y otro la pone en pedidos_web al crearse la fila. Funciona con la versión que esté.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración pedidos_clave_cliente). Requiere pagos_en_linea.
--
-- Deshacer: ver el final.

begin;

alter table web.pedidos add column if not exists clave_hash text check (clave_hash ~ '^[0-9a-f]{64}$');
grant insert (clave_hash) on web.pedidos to anon;

alter table public.pedidos_web add column if not exists clave_hash text check (clave_hash ~ '^[0-9a-f]{64}$');
-- La huella no sirve sin la clave (SHA-256 de 256 bits al azar): verla no permite consultar ni pagar

-- 1. Antes de que el buzón pase el pedido: guarda la huella para esta fila y la quita del buzón
create or replace function web_copia.guardar_clave_pedido()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  perform set_config('costa.clave_pedido', coalesce(new.clave_hash, ''), true);
  new.clave_hash := null;
  return new;
end;
$$;
-- El nombre va antes que trg_recibir_pedido: los disparadores de una fila corren en orden alfabético
drop trigger if exists trg_a_clave_pedido on web.pedidos;
create trigger trg_a_clave_pedido before insert on web.pedidos
  for each row execute function web_copia.guardar_clave_pedido();

-- 2. Al crearse el pedido: toma la huella de esta transacción (si hay) y la borra
create or replace function public.trg_pedidos_web_clave()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
  v_huella text := nullif(current_setting('costa.clave_pedido', true), '');
begin
  if v_huella is not null then
    new.clave_hash := v_huella;
    perform set_config('costa.clave_pedido', '', true);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_pedidos_web_clave on public.pedidos_web;
create trigger trg_pedidos_web_clave before insert on public.pedidos_web
  for each row execute function public.trg_pedidos_web_clave();

-- ¿Se puede pagar ya? (pedido recién recibido con todo claro, o aceptado como antes)
create or replace function public.pedido_pagable(p public.pedidos_web)
returns text
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if p.pago_estado = 'aprobado' then return 'pagado'; end if;
  if p.tipo <> 'pedido' or p.estado in ('cancelado', 'entregado') then return 'cerrado'; end if;
  if coalesce(p.total, 0) <= 0 then return 'sin_total'; end if;
  if p.estado in ('aceptado', 'alistamiento', 'listo') then return 'si'; end if;
  if p.estado <> 'recibido' or p.clave_hash is null or p.creado_en < now() - interval '2 hours' then return 'esperar'; end if;
  if p.entrega = 'domicilio' and p.costo_domicilio is null then return 'esperar'; end if;
  if exists (
    select 1
      from jsonb_array_elements(p.items) i
      left join public.productos pr on pr.id = (i ->> 'producto_id')::uuid
     where i ->> 'modo' <> 'unidad'
        or pr.id is null or not pr.activo
        or coalesce(pr.stock_actual, 0) < (i ->> 'cantidad')::numeric
  ) then
    return 'esperar';
  end if;
  return 'si';
end;
$$;

-- preparar_pago_pedido usa la misma regla (antes solo aceptado, alistamiento o listo)
create or replace function public.preparar_pago_pedido(p_codigo text, p_ambiente text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_p public.pedidos_web;
  v_ref text;
  v_pagable text;
begin
  select * into v_p from public.pedidos_web where codigo = p_codigo for update;
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'No encontramos ese pedido.');
  end if;
  v_pagable := public.pedido_pagable(v_p);
  if v_pagable = 'pagado' then
    return jsonb_build_object('ok', false, 'pagado', true, 'mensaje', 'Este pedido ya está pagado. ¡Gracias!');
  end if;
  if v_pagable <> 'si' then
    return jsonb_build_object('ok', false, 'mensaje', case v_pagable
      when 'cerrado' then 'Este pedido ya está cerrado.'
      when 'sin_total' then 'El pedido no tiene un total para pagar.'
      else 'La tienda todavía no ha confirmado este pedido. Te avisamos por WhatsApp cuando puedas pagarlo.' end);
  end if;
  v_ref := v_p.codigo || '-' || to_char(now() at time zone 'America/Bogota', 'YYMMDDHH24MISS');
  update public.pedidos_web set pago_referencia = v_ref, pago_ambiente = p_ambiente where id = v_p.id;
  return jsonb_build_object(
    'ok', true, 'referencia', v_ref, 'monto_centavos', round(v_p.total * 100)::bigint, 'codigo', v_p.codigo,
    'total', v_p.total, 'subtotal', v_p.subtotal, 'costo_domicilio', v_p.costo_domicilio, 'entrega', v_p.entrega,
    'nombre', v_p.nombre, 'telefono', v_p.telefono, 'correo', v_p.correo, 'items', v_p.items, 'pago_estado', v_p.pago_estado);
end;
$$;

-- Estado de los pedidos de un cliente, por código y clave (sin datos personales). Solo el servidor.
create or replace function public.estado_pedidos_cliente(p_pedidos jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if jsonb_typeof(p_pedidos) <> 'array' or jsonb_array_length(p_pedidos) > 50 then
    raise exception 'Lista no válida';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'codigo', w.codigo, 'tipo', w.tipo, 'estado', w.estado, 'entrega', w.entrega, 'total', w.total,
      'pago_estado', w.pago_estado, 'creado_en', w.creado_en, 'actualizado_en', w.actualizado_en,
      'pagable', public.pedido_pagable(w) = 'si') order by w.creado_en desc)
      from jsonb_array_elements(p_pedidos) e
      join public.pedidos_web w
        on w.codigo = e ->> 'codigo'
       and w.clave_hash is not null
       and w.clave_hash = encode(extensions.digest(coalesce(e ->> 'clave', ''), 'sha256'), 'hex')
  ), '[]'::jsonb);
end;
$$;

-- Antes de firmar el enlace de pago para la tienda: la clave es la del pedido y se puede pagar ya. Solo el servidor.
create or replace function public.verificar_pago_cliente(p_codigo text, p_clave text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_p public.pedidos_web;
  v_pagable text;
begin
  select * into v_p from public.pedidos_web
   where codigo = p_codigo and clave_hash is not null
     and clave_hash = encode(extensions.digest(coalesce(p_clave, ''), 'sha256'), 'hex');
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'No encontramos ese pedido.');
  end if;
  v_pagable := public.pedido_pagable(v_p);
  return jsonb_build_object('ok', v_pagable = 'si', 'estado', v_pagable, 'mensaje', case v_pagable
    when 'si' then null
    when 'pagado' then 'Este pedido ya está pagado. ¡Gracias!'
    when 'cerrado' then 'Este pedido ya está cerrado.'
    else 'Este pedido lo revisamos primero (existencias o domicilio). Te mandamos el enlace de pago por WhatsApp apenas lo confirmemos.' end);
end;
$$;

revoke all on function web_copia.guardar_clave_pedido() from public, anon, authenticated;
revoke all on function public.trg_pedidos_web_clave() from public, anon, authenticated;
revoke all on function public.pedido_pagable(public.pedidos_web) from public, anon, authenticated;
revoke all on function public.preparar_pago_pedido(text, text) from public, anon, authenticated;
revoke all on function public.estado_pedidos_cliente(jsonb) from public, anon, authenticated;
revoke all on function public.verificar_pago_cliente(text, text) from public, anon, authenticated;
grant execute on function public.pedido_pagable(public.pedidos_web) to service_role;
grant execute on function public.preparar_pago_pedido(text, text) to service_role;
grant execute on function public.estado_pedidos_cliente(jsonb) to service_role;
grant execute on function public.verificar_pago_cliente(text, text) to service_role;

commit;

-- Deshacer:
-- begin;
-- drop function if exists public.verificar_pago_cliente(text, text);
-- drop function if exists public.estado_pedidos_cliente(jsonb);
-- (volver a crear preparar_pago_pedido como en sql/pagos_en_linea.sql)
-- drop function if exists public.pedido_pagable(public.pedidos_web);
-- drop trigger if exists trg_pedidos_web_clave on public.pedidos_web;
-- drop function if exists public.trg_pedidos_web_clave();
-- drop trigger if exists trg_a_clave_pedido on web.pedidos;
-- drop function if exists web_copia.guardar_clave_pedido();
-- alter table public.pedidos_web drop column if exists clave_hash;
-- alter table web.pedidos drop column if exists clave_hash;
-- commit;
