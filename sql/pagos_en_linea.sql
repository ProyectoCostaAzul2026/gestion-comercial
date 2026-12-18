-- Pago en línea con Wompi (Web Checkout) para los pedidos de la tienda: estado del pago en el pedido, registro de los
-- eventos de Wompi, configuración y secretos. El cliente paga después de que la tienda acepta el pedido, con un enlace
-- firmado que le llega por WhatsApp; el monto sale siempre de la base. Solo el servidor (clave de servicio) prepara el
-- pago y anota los eventos. No cambia las funciones de venta ni de caja.
--
-- Secretos: `wompi_integridad` y `wompi_eventos` los pega el administrador desde el panel de Wompi; `pagos_enlaces` (la
-- firma de los enlaces) se genera aquí dentro y nadie la ve.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración pagos_en_linea).
--
-- Deshacer: ver el final.

begin;

alter table public.pedidos_web
  add column if not exists pago_estado text not null default 'sin_pago'
    check (pago_estado in ('sin_pago', 'pendiente', 'aprobado', 'rechazado', 'anulado', 'error')),
  add column if not exists pago_referencia text,
  add column if not exists pago_transaccion text,
  add column if not exists pago_monto numeric(14, 2),
  add column if not exists pago_metodo text,
  add column if not exists pago_ambiente text check (pago_ambiente in ('pruebas', 'produccion')),
  add column if not exists pago_actualizado_en timestamptz;
create unique index if not exists pedidos_web_pago_referencia on public.pedidos_web (pago_referencia) where pago_referencia is not null;

create table if not exists public.pagos_config (
  id boolean primary key default true check (id),
  proveedor text not null default 'wompi' check (proveedor = 'wompi'),
  llave_publica text check (llave_publica ~ '^pub_(test|prod)_[A-Za-z0-9]+$'),
  activo boolean not null default false,
  actualizado_en timestamptz not null default now()
);
insert into public.pagos_config (id) values (true) on conflict (id) do nothing;
alter table public.pagos_config enable row level security;
create policy pagos_config_leer on public.pagos_config for select to authenticated using (true);
create policy pagos_config_editar on public.pagos_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create table if not exists public.pagos_eventos (
  id bigint generated always as identity primary key,
  proveedor text not null default 'wompi',
  ambiente text,
  referencia text,
  transaccion text,
  estado text,
  monto_centavos bigint,
  metodo text,
  valido boolean not null,
  resultado text,
  evento jsonb not null,
  recibido_en timestamptz not null default now()
);
create index if not exists idx_pagos_eventos_referencia on public.pagos_eventos (referencia, recibido_en desc);
alter table public.pagos_eventos enable row level security;
create policy pagos_eventos_admin on public.pagos_eventos for select to authenticated using ((select public.is_admin()));
revoke all on public.pagos_config, public.pagos_eventos from anon;

-- Firma de los enlaces de pago: se genera dentro de la base
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'pagos_enlaces') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'pagos_enlaces', 'Firma de los enlaces de pago en línea');
  end if;
end $$;

create or replace function public.guardar_secreto_pagos(p_nombre text, p_valor text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador cambia los datos del pago en línea';
  end if;
  if p_nombre not in ('wompi_integridad', 'wompi_eventos') then
    raise exception 'Dato no válido: %', p_nombre;
  end if;
  if coalesce(p_valor, '') <> '' and p_valor !~ '^(test|prod)_(integrity|events)_[A-Za-z0-9]+$' then
    raise exception 'Ese no parece un secreto de Wompi (empieza por test_ o prod_)';
  end if;
  select id into v_id from vault.secrets where name = p_nombre;
  if coalesce(p_valor, '') = '' then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(p_valor, p_nombre, 'Pago en línea (Wompi)');
  else
    perform vault.update_secret(v_id, p_valor);
  end if;
end;
$$;

create or replace function public.secretos_pagos_guardados()
returns table (nombre text, actualizado timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  select s.name::text, s.updated_at from vault.secrets s
   where public.is_admin() and s.name in ('wompi_integridad', 'wompi_eventos', 'pagos_enlaces');
$$;

create or replace function public.secretos_pagos()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(s.name, s.decrypted_secret), '{}'::jsonb) from vault.decrypted_secrets s
   where s.name in ('wompi_integridad', 'wompi_eventos', 'pagos_enlaces');
$$;

-- El cliente abre el enlace de pago: valida el pedido y le pone una referencia nueva (una por intento)
create or replace function public.preparar_pago_pedido(p_codigo text, p_ambiente text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_p public.pedidos_web;
  v_ref text;
begin
  select * into v_p from public.pedidos_web where codigo = p_codigo for update;
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'No encontramos ese pedido.');
  end if;
  if v_p.pago_estado = 'aprobado' then
    return jsonb_build_object('ok', false, 'pagado', true, 'mensaje', 'Este pedido ya está pagado. ¡Gracias!');
  end if;
  if v_p.tipo <> 'pedido' or v_p.estado not in ('aceptado', 'alistamiento', 'listo') then
    return jsonb_build_object('ok', false, 'mensaje', case
      when v_p.estado in ('cancelado', 'entregado') then 'Este pedido ya está cerrado.'
      else 'La tienda todavía no ha confirmado este pedido. Te avisamos por WhatsApp cuando puedas pagarlo.' end);
  end if;
  if coalesce(v_p.total, 0) <= 0 then
    return jsonb_build_object('ok', false, 'mensaje', 'El pedido no tiene un total para pagar.');
  end if;
  v_ref := v_p.codigo || '-' || to_char(now() at time zone 'America/Bogota', 'YYMMDDHH24MISS');
  update public.pedidos_web set pago_referencia = v_ref, pago_ambiente = p_ambiente where id = v_p.id;
  return jsonb_build_object(
    'ok', true, 'referencia', v_ref, 'monto_centavos', round(v_p.total * 100)::bigint, 'codigo', v_p.codigo,
    'total', v_p.total, 'subtotal', v_p.subtotal, 'costo_domicilio', v_p.costo_domicilio, 'entrega', v_p.entrega,
    'nombre', v_p.nombre, 'telefono', v_p.telefono, 'correo', v_p.correo, 'items', v_p.items, 'pago_estado', v_p.pago_estado);
end;
$$;

-- Llega un evento de Wompi (o una consulta de la transacción): lo anota y, si es válido y cuadra, cambia el pago
create or replace function public.registrar_evento_pago(
  p_evento jsonb, p_valido boolean, p_ambiente text, p_referencia text, p_transaccion text, p_estado text,
  p_monto_centavos bigint, p_metodo text
)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_p public.pedidos_web;
  v_resultado text;
begin
  if not p_valido then
    v_resultado := 'firma no válida';
  elsif p_estado not in ('pendiente', 'aprobado', 'rechazado', 'anulado', 'error') then
    v_resultado := 'estado desconocido';
  else
    select * into v_p from public.pedidos_web where pago_referencia = p_referencia for update;
    if not found then
      v_resultado := 'referencia desconocida';
    elsif p_monto_centavos <> round(v_p.total * 100) then
      update public.pedidos_web set pago_estado = 'error', pago_transaccion = p_transaccion, pago_actualizado_en = now()
       where id = v_p.id and pago_estado <> 'aprobado';
      v_resultado := 'monto distinto al del pedido';
    elsif v_p.pago_estado = 'aprobado' and p_estado <> 'anulado' then
      v_resultado := 'ya estaba aprobado';
    else
      update public.pedidos_web
         set pago_estado = p_estado, pago_transaccion = p_transaccion, pago_metodo = left(p_metodo, 40),
             pago_monto = p_monto_centavos / 100.0, pago_ambiente = coalesce(p_ambiente, pago_ambiente),
             pago_actualizado_en = now()
       where id = v_p.id;
      v_resultado := 'ok';
    end if;
  end if;
  insert into public.pagos_eventos (ambiente, referencia, transaccion, estado, monto_centavos, metodo, valido, resultado, evento)
  values (p_ambiente, p_referencia, p_transaccion, p_estado, p_monto_centavos, left(p_metodo, 40), p_valido, v_resultado, coalesce(p_evento, '{}'::jsonb));
  return v_resultado;
end;
$$;

revoke all on function public.guardar_secreto_pagos(text, text) from public, anon;
revoke all on function public.secretos_pagos_guardados() from public, anon;
revoke all on function public.secretos_pagos() from public, anon, authenticated;
revoke all on function public.preparar_pago_pedido(text, text) from public, anon, authenticated;
revoke all on function public.registrar_evento_pago(jsonb, boolean, text, text, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.guardar_secreto_pagos(text, text) to authenticated, service_role;
grant execute on function public.secretos_pagos_guardados() to authenticated, service_role;
grant execute on function public.secretos_pagos() to service_role;
grant execute on function public.preparar_pago_pedido(text, text) to service_role;
grant execute on function public.registrar_evento_pago(jsonb, boolean, text, text, text, text, bigint, text) to service_role;

commit;

-- Deshacer:
-- begin;
-- drop function if exists public.registrar_evento_pago(jsonb, boolean, text, text, text, text, bigint, text);
-- drop function if exists public.preparar_pago_pedido(text, text);
-- drop function if exists public.secretos_pagos();
-- drop function if exists public.secretos_pagos_guardados();
-- drop function if exists public.guardar_secreto_pagos(text, text);
-- drop table if exists public.pagos_eventos;
-- drop table if exists public.pagos_config;
-- drop index if exists public.pedidos_web_pago_referencia;
-- alter table public.pedidos_web drop column if exists pago_estado, drop column if exists pago_referencia,
--   drop column if exists pago_transaccion, drop column if exists pago_monto, drop column if exists pago_metodo,
--   drop column if exists pago_ambiente, drop column if exists pago_actualizado_en;
-- delete from vault.secrets where name in ('wompi_integridad', 'wompi_eventos', 'pagos_enlaces');
-- commit;
