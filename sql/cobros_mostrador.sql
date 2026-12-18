-- Cobros en el mostrador con QR (18-dic). Dos formas, para probarlas y quedarse con la que convenga:
--
-- * Wompi: el sistema crea un cobro por el total exacto de la venta y muestra en el celular de quien atiende el QR del
--   pago de Wompi. Se confirma SOLO con el evento firmado de Wompi (registrar_evento_pago, referencias "M-..."), nunca
--   desde la pantalla. Vence a los 10 minutos.
-- * QR fijo de Nequi Negocios o DaviPlata (gratis): el cliente paga al QR del negocio; nadie lo confirma
--   automáticamente. Quien atiende lo ve en la app del negocio y toca "Recibido": queda como confirmación manual con su
--   nombre y hora, distinta de una confirmación del banco.
--
-- Seguridad: los cobros solo se crean, cancelan y confirman por funciones; la tabla no se cambia directo. La
-- configuración y los secretos de pagos exigen la verificación en dos pasos (aal2) del administrador.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migraciones cobros_mostrador y, para la política de
-- pagos_config, cobros_mostrador_politica_aal2).
--
-- Deshacer: ver el final.

begin;

create table if not exists public.cobros_mostrador (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('wompi', 'qr_fijo')),
  medio text check (medio in ('nequi', 'daviplata')),
  monto numeric(14, 2) not null check (monto > 0 and monto <= 20000000),
  referencia text not null unique,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aprobado', 'rechazado', 'anulado', 'error', 'vencido', 'cancelado', 'confirmado_manual')),
  ambiente text check (ambiente in ('pruebas', 'produccion')),
  transaccion text,
  metodo text,
  venta_id uuid references public.ventas(id) on delete set null,
  creado_por uuid not null default auth.uid() references public.profiles(id),
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null,
  confirmado_por uuid references public.profiles(id),
  confirmado_en timestamptz,
  nota text,
  check ((tipo = 'qr_fijo') = (medio is not null))
);
create index if not exists idx_cobros_mostrador_creado on public.cobros_mostrador (creado_en desc);
create index if not exists idx_cobros_mostrador_venta on public.cobros_mostrador (venta_id);
create index if not exists idx_cobros_mostrador_creado_por on public.cobros_mostrador (creado_por);
create index if not exists idx_cobros_mostrador_confirmado_por on public.cobros_mostrador (confirmado_por);
alter table public.cobros_mostrador enable row level security;
drop policy if exists cobros_mostrador_leer on public.cobros_mostrador;
create policy cobros_mostrador_leer on public.cobros_mostrador for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));
revoke all on public.cobros_mostrador from anon;
-- Segunda barrera: aunque RLS ya lo impide, el rol con sesión no puede escribir la tabla; solo las funciones
revoke insert, update, delete, truncate on public.cobros_mostrador from authenticated;

-- QR fijos del negocio (imágenes de los QR de Nequi Negocios o DaviPlata que se muestran en el celular)
-- Solo imágenes subidas al almacenamiento propio (bucket imagenes): un enlace de otra web podría cambiar de QR sin que
-- nadie lo note. Máximo uno por medio.
create or replace function public.qr_fijos_validos(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 2
    and not exists (
      select 1 from jsonb_array_elements(p) e
      where jsonb_typeof(e) <> 'object'
         or coalesce(e ->> 'medio', '') not in ('nequi', 'daviplata')
         or coalesce(e ->> 'imagen_url', '') !~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/imagenes/[A-Za-z0-9/_.-]+$'
         or length(coalesce(e ->> 'nombre', '')) > 40
         or (select count(*) from jsonb_object_keys(e) k where k not in ('medio', 'nombre', 'imagen_url')) > 0
    )
    and (select count(distinct e ->> 'medio') from jsonb_array_elements(p) e) = jsonb_array_length(p)
$$;

alter table public.pagos_config add column if not exists qr_fijos jsonb not null default '[]'::jsonb;
alter table public.pagos_config drop constraint if exists pagos_config_qr_fijos_validos;
alter table public.pagos_config add constraint pagos_config_qr_fijos_validos check (public.qr_fijos_validos(qr_fijos));

create or replace function public.personal_activo()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and activo);
$$;

create or replace function public.crear_cobro_mostrador(p_tipo text, p_monto numeric, p_medio text default null)
returns public.cobros_mostrador
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_c public.cobros_mostrador;
  v_conf public.pagos_config;
  v_ref text;
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  if p_tipo not in ('wompi', 'qr_fijo') then
    raise exception 'Tipo de cobro no válido';
  end if;
  if coalesce(p_monto, 0) <= 0 or p_monto > 20000000 or p_monto <> round(p_monto, 2) then
    raise exception 'Monto no válido';
  end if;
  select * into v_conf from public.pagos_config where id;
  if p_tipo = 'wompi' then
    if not coalesce(v_conf.activo, false) or v_conf.llave_publica is null then
      raise exception 'El cobro con Wompi no está disponible: configúralo en Configuración > Pago en línea';
    end if;
    if p_medio is not null then
      raise exception 'El cobro con Wompi no lleva medio';
    end if;
  elsif coalesce(p_medio, '') not in ('nequi', 'daviplata') then
    raise exception 'Elige el QR de Nequi o de DaviPlata';
  elsif not exists (select 1 from jsonb_array_elements(coalesce(v_conf.qr_fijos, '[]')) e where e ->> 'medio' = p_medio) then
    raise exception 'No hay QR fijo de % cargado: súbelo en Configuración > Pago en línea', p_medio;
  end if;
  -- Límite de cobros abiertos por persona, contra abusos
  if (select count(*) from public.cobros_mostrador
       where creado_por = (select auth.uid()) and estado = 'pendiente' and vence_en > now()) >= 5 then
    raise exception 'Tienes 5 cobros abiertos: termina o cancela alguno';
  end if;
  v_ref := 'M-' || upper(encode(extensions.gen_random_bytes(6), 'hex'));
  insert into public.cobros_mostrador (tipo, medio, monto, referencia, ambiente, vence_en)
  values (p_tipo, p_medio, p_monto, v_ref,
          case when p_tipo = 'wompi' then case when v_conf.llave_publica like 'pub_test_%' then 'pruebas' else 'produccion' end end,
          now() + case when p_tipo = 'wompi' then interval '10 minutes' else interval '30 minutes' end)
  returning * into v_c;
  return v_c;
end;
$$;

create or replace function public.cancelar_cobro_mostrador(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  update public.cobros_mostrador set estado = 'cancelado'
   where id = p_id and estado = 'pendiente' and (creado_por = (select auth.uid()) or public.is_admin());
  if not found then
    raise exception 'El cobro no está pendiente o no es tuyo';
  end if;
end;
$$;

-- Solo el QR fijo se confirma a mano; queda quién y cuándo
create or replace function public.confirmar_cobro_manual(p_id uuid, p_nota text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  update public.cobros_mostrador
     set estado = 'confirmado_manual', confirmado_por = (select auth.uid()), confirmado_en = now(), nota = left(p_nota, 300)
   where id = p_id and tipo = 'qr_fijo' and estado = 'pendiente' and vence_en > now();
  if not found then
    raise exception 'Solo se confirma a mano un cobro de QR fijo pendiente y sin vencer';
  end if;
end;
$$;

-- La venta registrada con ese cobro: mismo total y cobro pagado, una sola vez
create or replace function public.vincular_venta_cobro(p_id uuid, p_venta_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_total numeric;
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  select total into v_total from public.ventas where id = p_venta_id;
  update public.cobros_mostrador set venta_id = p_venta_id
   where id = p_id and venta_id is null and estado in ('aprobado', 'confirmado_manual') and monto = v_total;
  if not found then
    raise exception 'El cobro no está pagado, ya tiene venta o el total no coincide';
  end if;
end;
$$;

-- Eventos de Wompi: pedidos de la tienda (W-...) y cobros del mostrador (M-...)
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
  v_c public.cobros_mostrador;
  v_resultado text;
begin
  if not p_valido then
    v_resultado := 'firma no válida';
  elsif p_estado not in ('pendiente', 'aprobado', 'rechazado', 'anulado', 'error') then
    v_resultado := 'estado desconocido';
  elsif p_referencia like 'M-%' then
    select * into v_c from public.cobros_mostrador where referencia = p_referencia and tipo = 'wompi' for update;
    if not found then
      v_resultado := 'referencia desconocida';
    elsif p_monto_centavos <> round(v_c.monto * 100) then
      update public.cobros_mostrador set estado = 'error', transaccion = p_transaccion
       where id = v_c.id and estado <> 'aprobado';
      v_resultado := 'monto distinto al del cobro';
    elsif v_c.estado = 'aprobado' and p_estado <> 'anulado' then
      v_resultado := 'ya estaba aprobado';
    elsif v_c.estado in ('cancelado', 'vencido') and p_estado = 'aprobado' then
      -- Pagó después de cancelar o vencer: queda aprobado para no perder el dinero, con nota
      update public.cobros_mostrador set estado = 'aprobado', transaccion = p_transaccion, metodo = left(p_metodo, 40),
             nota = 'Pagado después de ' || v_c.estado || ': revisar'
       where id = v_c.id;
      v_resultado := 'ok tarde';
    else
      update public.cobros_mostrador set estado = p_estado, transaccion = p_transaccion, metodo = left(p_metodo, 40)
       where id = v_c.id;
      v_resultado := 'ok';
    end if;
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

-- Los cobros pendientes vencidos se marcan solos cada 5 minutos
select cron.unschedule(jobname) from cron.job where jobname = 'vencer-cobros-mostrador';
select cron.schedule('vencer-cobros-mostrador', '*/5 * * * *',
  $$update public.cobros_mostrador set estado = 'vencido' where estado = 'pendiente' and vence_en < now()$$);

-- Verificación en dos pasos (aal2) para la configuración y los secretos de pagos
drop policy if exists pagos_config_editar on public.pagos_config;
create policy pagos_config_editar on public.pagos_config for update to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');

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
  if coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Confirma tu identidad con la verificación en dos pasos (Mi perfil) para cambiar los pagos';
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

revoke all on function public.personal_activo() from public, anon;
revoke all on function public.crear_cobro_mostrador(text, numeric, text) from public, anon;
revoke all on function public.cancelar_cobro_mostrador(uuid) from public, anon;
revoke all on function public.confirmar_cobro_manual(uuid, text) from public, anon;
revoke all on function public.vincular_venta_cobro(uuid, uuid) from public, anon;
grant execute on function public.personal_activo() to authenticated, service_role;
grant execute on function public.crear_cobro_mostrador(text, numeric, text) to authenticated, service_role;
grant execute on function public.cancelar_cobro_mostrador(uuid) to authenticated, service_role;
grant execute on function public.confirmar_cobro_manual(uuid, text) to authenticated, service_role;
grant execute on function public.vincular_venta_cobro(uuid, uuid) to authenticated, service_role;

commit;

-- Deshacer:
-- begin;
-- select cron.unschedule('vencer-cobros-mostrador');
-- drop function if exists public.vincular_venta_cobro(uuid, uuid);
-- drop function if exists public.confirmar_cobro_manual(uuid, text);
-- drop function if exists public.cancelar_cobro_mostrador(uuid);
-- drop function if exists public.crear_cobro_mostrador(text, numeric, text);
-- drop table if exists public.cobros_mostrador;
-- drop function if exists public.personal_activo();
-- alter table public.pagos_config drop column if exists qr_fijos;
-- drop function if exists public.qr_fijos_validos(jsonb);
-- (volver a crear registrar_evento_pago, guardar_secreto_pagos y la política pagos_config_editar como en
--  sql/pagos_en_linea.sql)
-- commit;
