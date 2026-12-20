-- Correo de las facturas y asistente de WhatsApp con inteligencia artificial (20-dic-2026).
--
-- 1. Correo saliente del sistema (SMTP; por ejemplo Gmail con una contraseña de aplicación): servidor, puerto, usuario,
--    nombre del remitente y si las facturas electrónicas salen solas por correo. La contraseña va cifrada en Vault y
--    nunca se vuelve a mostrar; cambiar el correo pide la verificación en dos pasos. Cada factura anota a qué correo se
--    envió, cuándo y, si falló, por qué.
-- 2. Asistente de WhatsApp con Claude Haiku 5.5 (apagado): interruptor y presupuesto mensual en dólares en
--    asistente_config (cambiarlos pide la verificación en dos pasos), la llave de la API de Anthropic en Vault junto a
--    las de WhatsApp, y el registro de cada uso (tokens y costo; sin teléfono ni texto del cliente) para cortar al llegar
--    al presupuesto.
--
-- Requiere factura_electronica_emision, bandeja_whatsapp e integraciones_configurables.
--
-- Aplicada en la base real el 20-dic-2026 con el sí de Luis (migración correo_y_asistente_ia).
--
-- Deshacer: ver el final.

begin;

-- 1. Correo saliente
create table if not exists public.correo_config (
  id boolean primary key default true check (id),
  activo boolean not null default false,
  servidor text not null default 'smtp.gmail.com'
    check (length(servidor) <= 120 and servidor ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  puerto integer not null default 465 check (puerto in (465, 587)),
  usuario text check (usuario is null or (length(usuario) <= 200 and usuario ~ '^[^@\s<>"(),;:]+@[^@\s<>"(),;:]+\.[a-z]{2,}$')),
  remitente_nombre text check (remitente_nombre is null or (length(remitente_nombre) between 2 and 80 and remitente_nombre !~ '[<>"\r\n]')),
  responder_a text check (responder_a is null or (length(responder_a) <= 200 and responder_a ~ '^[^@\s<>"(),;:]+@[^@\s<>"(),;:]+\.[a-z]{2,}$')),
  enviar_facturas boolean not null default true,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.profiles(id) on delete set null
);
create index if not exists idx_correo_config_actualizado_por on public.correo_config (actualizado_por);
insert into public.correo_config (id) values (true) on conflict (id) do nothing;
alter table public.correo_config enable row level security;
drop policy if exists correo_config_leer on public.correo_config;
drop policy if exists correo_config_editar on public.correo_config;
create policy correo_config_leer on public.correo_config for select to authenticated
  using ((select public.is_admin()));
create policy correo_config_editar on public.correo_config for update to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');
revoke all on public.correo_config from anon;
revoke insert, delete, truncate on public.correo_config from authenticated;

create or replace function public.trg_correo_config_autor()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.id := true;
  new.servidor := lower(btrim(new.servidor));
  new.usuario := nullif(lower(btrim(coalesce(new.usuario, ''))), '');
  new.responder_a := nullif(lower(btrim(coalesce(new.responder_a, ''))), '');
  new.remitente_nombre := nullif(btrim(coalesce(new.remitente_nombre, '')), '');
  new.actualizado_en := now();
  new.actualizado_por := (select auth.uid());
  return new;
end;
$$;
drop trigger if exists trg_correo_config_autor on public.correo_config;
create trigger trg_correo_config_autor before update on public.correo_config
  for each row execute function public.trg_correo_config_autor();

-- La contraseña del correo (la de aplicación de Gmail viene en grupos con espacios: se guardan sin ellos)
create or replace function public.guardar_secreto_correo(p_valor text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
  v_valor text := regexp_replace(coalesce(p_valor, ''), '\s', '', 'g');
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador cambia el correo del sistema';
  end if;
  if coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Confirma tu identidad con la verificación en dos pasos (Mi perfil) para cambiar el correo del sistema';
  end if;
  if v_valor <> '' and (length(v_valor) < 8 or length(v_valor) > 200) then
    raise exception 'Esa contraseña no parece válida: revisa que esté completa';
  end if;
  select id into v_id from vault.secrets where name = 'correo_clave';
  if v_valor = '' then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(v_valor, 'correo_clave', 'Contraseña del correo saliente del sistema');
  else
    perform vault.update_secret(v_id, v_valor);
  end if;
end;
$$;

-- Solo el servidor: el valor
create or replace function public.secretos_correo()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
    from vault.decrypted_secrets
   where name = 'correo_clave';
$$;

-- El administrador ve si está guardada y cuándo, nunca el valor
create or replace function public.secretos_correo_guardados()
returns table (nombre text, actualizado timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador';
  end if;
  return query select s.name::text, s.updated_at from vault.secrets s where s.name = 'correo_clave';
end;
$$;

-- A qué correo salió cada factura (lo anota el servidor con la clave de servicio)
alter table public.facturas_electronicas
  add column if not exists correo_enviado_a text check (correo_enviado_a is null or length(correo_enviado_a) <= 200),
  add column if not exists correo_enviado_en timestamptz,
  add column if not exists correo_error text check (correo_error is null or length(correo_error) <= 500);

-- 2. Asistente con inteligencia artificial (apagado)
alter table public.asistente_config
  add column if not exists ia_activa boolean not null default false,
  add column if not exists ia_presupuesto_usd numeric(8, 2) not null default 5 check (ia_presupuesto_usd between 0 and 500);

create or replace function public.trg_asistente_ia_dos_pasos()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if (new.ia_activa is distinct from old.ia_activa or new.ia_presupuesto_usd is distinct from old.ia_presupuesto_usd)
     and (select auth.uid()) is not null
     and coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Confirma tu identidad con la verificación en dos pasos (Mi perfil) para cambiar la inteligencia artificial del asistente';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_asistente_ia_dos_pasos on public.asistente_config;
create trigger trg_asistente_ia_dos_pasos before update on public.asistente_config
  for each row execute function public.trg_asistente_ia_dos_pasos();

-- La llave de la API de Anthropic va con los secretos de WhatsApp (misma función, mismos permisos)
create or replace function public.guardar_secreto_whatsapp(p_nombre text, p_valor text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
  v_valor text := btrim(coalesce(p_valor, ''));
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador cambia la conexión con WhatsApp';
  end if;
  if coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Confirma tu identidad con la verificación en dos pasos (Mi perfil) para cambiar la conexión con WhatsApp';
  end if;
  if p_nombre not in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion', 'anthropic_api_key') then
    raise exception 'Dato no válido: %', p_nombre;
  end if;
  if v_valor <> '' and (length(v_valor) < 16 or length(v_valor) > 1000 or v_valor ~ '\s') then
    raise exception 'Ese valor no parece válido: revisa que esté completo y sin espacios';
  end if;
  if v_valor <> '' and p_nombre = 'anthropic_api_key' and v_valor !~ '^sk-ant-[A-Za-z0-9_-]{20,}$' then
    raise exception 'Esa no parece una llave de la API de Anthropic: empieza por sk-ant-';
  end if;
  select id into v_id from vault.secrets where name = p_nombre;
  if v_valor = '' then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(v_valor, p_nombre,
      case when p_nombre = 'anthropic_api_key' then 'Asistente de WhatsApp con IA (Anthropic)' else 'Conexión con WhatsApp (Meta)' end);
  else
    perform vault.update_secret(v_id, v_valor);
  end if;
end;
$$;

create or replace function public.secretos_whatsapp()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
    from vault.decrypted_secrets
   where name in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion', 'anthropic_api_key');
$$;

create or replace function public.secretos_whatsapp_guardados()
returns table (nombre text, actualizado timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador';
  end if;
  return query
    select s.name::text, s.updated_at from vault.secrets s
     where s.name in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion', 'anthropic_api_key');
end;
$$;

-- Uso de la IA: tokens y costo de cada respuesta. Sin teléfono, sin nombre y sin el texto del cliente.
create table if not exists public.asistente_ia_uso (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  origen text not null check (origen in ('whatsapp', 'simulador')),
  modelo text not null check (length(modelo) <= 60),
  llamadas smallint not null default 1 check (llamadas between 1 and 10),
  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_cache_lectura integer not null default 0 check (tokens_cache_lectura >= 0),
  tokens_cache_escritura integer not null default 0 check (tokens_cache_escritura >= 0),
  tokens_salida integer not null default 0 check (tokens_salida >= 0),
  costo_usd numeric(12, 6) not null default 0 check (costo_usd >= 0),
  resultado text not null check (resultado in ('respondio', 'asesor', 'sin_respuesta', 'rechazo', 'error'))
);
create index if not exists idx_asistente_ia_uso_creado_en on public.asistente_ia_uso (creado_en);
alter table public.asistente_ia_uso enable row level security;
drop policy if exists asistente_ia_uso_leer on public.asistente_ia_uso;
create policy asistente_ia_uso_leer on public.asistente_ia_uso for select to authenticated
  using ((select public.is_admin()));
revoke all on public.asistente_ia_uso from anon;
revoke insert, update, delete, truncate on public.asistente_ia_uso from authenticated;

-- Gasto del mes en curso (hora de Bogotá). Con la sesión del administrador o con la clave de servicio.
create or replace function public.gasto_asistente_ia_mes()
returns numeric
language sql
stable
set search_path to ''
as $$
  select coalesce(sum(u.costo_usd), 0)::numeric
    from public.asistente_ia_uso u
   where u.creado_en >= (date_trunc('month', now() at time zone 'America/Bogota') at time zone 'America/Bogota');
$$;

revoke all on function public.trg_correo_config_autor() from public, anon, authenticated;
revoke all on function public.trg_asistente_ia_dos_pasos() from public, anon, authenticated;
revoke all on function public.guardar_secreto_correo(text) from public, anon;
revoke all on function public.secretos_correo() from public, anon, authenticated;
revoke all on function public.secretos_correo_guardados() from public, anon;
revoke all on function public.gasto_asistente_ia_mes() from public, anon;
grant execute on function public.guardar_secreto_correo(text) to authenticated, service_role;
grant execute on function public.secretos_correo() to service_role;
grant execute on function public.secretos_correo_guardados() to authenticated, service_role;
grant execute on function public.gasto_asistente_ia_mes() to authenticated, service_role;
-- guardar_secreto_whatsapp, secretos_whatsapp y secretos_whatsapp_guardados conservan los permisos de
-- integraciones_configurables (create or replace no los cambia)

commit;

-- Deshacer:
-- begin;
-- drop function if exists public.gasto_asistente_ia_mes();
-- drop table if exists public.asistente_ia_uso;
-- (volver a crear guardar_secreto_whatsapp, secretos_whatsapp y secretos_whatsapp_guardados como en
--  integraciones_configurables, sin anthropic_api_key, y borrar ese secreto de Vault si se guardó)
-- drop trigger if exists trg_asistente_ia_dos_pasos on public.asistente_config;
-- drop function if exists public.trg_asistente_ia_dos_pasos();
-- alter table public.asistente_config drop column if exists ia_activa, drop column if exists ia_presupuesto_usd;
-- alter table public.facturas_electronicas drop column if exists correo_enviado_a,
--   drop column if exists correo_enviado_en, drop column if exists correo_error;
-- drop function if exists public.secretos_correo_guardados();
-- drop function if exists public.secretos_correo();
-- drop function if exists public.guardar_secreto_correo(text);
-- drop table if exists public.correo_config;
-- drop function if exists public.trg_correo_config_autor();
-- delete from vault.secrets where name = 'correo_clave';
-- commit;
