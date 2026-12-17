-- Aviso de pedido nuevo de la página web al celular (mejoras 17-dic).
--
-- 1. suscripciones_push: los celulares o computadores donde una persona activó los avisos (Web Push, gratis). Cada
--    persona ve y borra solo las suyas; se guardan con guardar_suscripcion_push (el mismo celular puede pasar de una
--    cuenta a otra). Los avisos de pedidos nuevos solo les llegan a los administradores activos.
-- 2. pg_net (extensión de Supabase, gratis) y el trigger trg_avisar_pedido_web: cuando entra un pedido o una cotización,
--    la base le pide al sistema (ruta /api/avisos/pedido-web) que mande el aviso. La dirección y la clave compartida
--    salen de Supabase Vault (secretos avisos_url y avisos_clave). Mientras no estén, el trigger no hace nada.
--    Si el aviso falla, el pedido se guarda igual.
--
-- 3. Claves solo en la base (Vault), sin copiarlas a mano ni ponerlas en Vercel: avisos_clave_valida, claves_vapid y
--    guardar_claves_vapid (solo service_role). Las claves VAPID las genera el sistema la primera vez.
--
-- Después de aplicar, una vez (hecho en la base real el 17-dic):
--   select vault.create_secret('https://<sistema>/api/avisos/pedido-web', 'avisos_url');
--   select vault.create_secret(encode(extensions.gen_random_bytes(36), 'hex'), 'avisos_clave');  -- nadie la ve
-- En Vercel no hace falta nada nuevo: el sistema usa SUPABASE_SECRET_KEY, que ya existe.
-- Nota: pg_net deja sus funciones (net.http_post, etc.) ejecutables por PUBLIC con permiso de supabase_admin, que
-- postgres no puede quitar. El esquema net no está expuesto en la API, así que la clave pública no llega a ellas.
--
-- Deshacer: ver el bloque comentado al final.

begin;

create extension if not exists pg_net;

-- 1. Suscripciones
create table if not exists public.suscripciones_push (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  dispositivo text,
  creado_en timestamptz not null default now(),
  ultimo_aviso timestamptz
);
create index if not exists suscripciones_push_usuario on public.suscripciones_push (usuario_id);
comment on table public.suscripciones_push is
  'Celulares o computadores con avisos activados (Web Push). Se escriben con guardar_suscripcion_push y quitar_suscripcion_push.';

alter table public.suscripciones_push enable row level security;
create policy suscripciones_push_propias on public.suscripciones_push
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy suscripciones_push_borrar_propias on public.suscripciones_push
  for delete to authenticated using (usuario_id = (select auth.uid()));
revoke all on public.suscripciones_push from anon;
grant select, delete on public.suscripciones_push to authenticated;

create or replace function public.guardar_suscripcion_push(p_endpoint text, p_p256dh text, p_auth text, p_dispositivo text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  if p_endpoint is null or p_endpoint not like 'https://%' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'La suscripción del navegador no es válida';
  end if;
  insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth, dispositivo)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(nullif(btrim(p_dispositivo), ''), 120))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth,
        dispositivo = excluded.dispositivo, creado_en = now();
end;
$$;

create or replace function public.quitar_suscripcion_push(p_endpoint text)
returns void
language sql
security definer
set search_path to ''
as $$
  delete from public.suscripciones_push where endpoint = p_endpoint and usuario_id = (select auth.uid());
$$;

revoke all on function public.guardar_suscripcion_push(text, text, text, text) from public, anon;
revoke all on function public.quitar_suscripcion_push(text) from public, anon;
grant execute on function public.guardar_suscripcion_push(text, text, text, text) to authenticated, service_role;
grant execute on function public.quitar_suscripcion_push(text) to authenticated, service_role;

-- 2. Aviso al entrar un pedido
create or replace function public.avisar_pedido_web()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_url text;
  v_clave text;
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then
    return null;
  end if;
  execute $q$select (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url' limit 1),
                    (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_clave' limit 1)$q$
    into v_url, v_clave;
  if v_url is null or v_clave is null or v_url not like 'https://%' then
    return null;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
    using v_url, jsonb_build_object('id', new.id),
          jsonb_build_object('Content-Type', 'application/json', 'x-avisos-clave', v_clave);
  return null;
exception when others then
  -- Un aviso que falla nunca impide guardar el pedido
  raise warning 'No se pudo pedir el aviso del pedido %: %', new.codigo, sqlerrm;
  return null;
end;
$$;

revoke all on function public.avisar_pedido_web() from public, anon, authenticated;

drop trigger if exists trg_avisar_pedido_web on public.pedidos_web;
create trigger trg_avisar_pedido_web
  after insert on public.pedidos_web
  for each row
  execute function public.avisar_pedido_web();

-- 3. Claves guardadas solo en la base (Supabase Vault). Nadie las copia a mano ni pasan por Vercel:
--    - avisos_clave: la clave compartida entre el trigger y /api/avisos/pedido-web. La crea la base al azar y el
--      sistema la compara con avisos_clave_valida (sin leerla).
--    - vapid_publica / vapid_privada: las claves de Web Push. Las genera el sistema la primera vez que hacen falta y
--      las guarda con guardar_claves_vapid (solo si no existen). Las lee claves_vapid.
--    Las tres funciones solo las puede llamar el servidor con la clave de servicio (service_role).
create or replace function public.avisos_clave_valida(p_clave text)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_clave text;
begin
  if p_clave is null or length(p_clave) < 32 then return false; end if;
  select decrypted_secret into v_clave from vault.decrypted_secrets where name = 'avisos_clave' limit 1;
  return v_clave is not null and v_clave = p_clave;
end;
$$;

create or replace function public.claves_vapid()
returns table (publica text, privada text)
language sql
stable
security definer
set search_path to ''
as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_publica' limit 1),
         (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_privada' limit 1);
$$;

create or replace function public.guardar_claves_vapid(p_publica text, p_privada text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('claves_vapid'));
  if exists (select 1 from vault.secrets where name in ('vapid_publica', 'vapid_privada')) then
    return;  -- ya existen: se usan las primeras (las suscripciones dependen de ellas)
  end if;
  if coalesce(p_publica, '') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_privada, '') !~ '^[A-Za-z0-9_-]{40,50}$' then
    raise exception 'Las claves VAPID no son válidas';
  end if;
  perform vault.create_secret(p_publica, 'vapid_publica', 'Clave pública de Web Push (avisos de pedidos)');
  perform vault.create_secret(p_privada, 'vapid_privada', 'Clave privada de Web Push (avisos de pedidos)');
end;
$$;

revoke all on function public.avisos_clave_valida(text) from public, anon, authenticated;
revoke all on function public.claves_vapid() from public, anon, authenticated;
revoke all on function public.guardar_claves_vapid(text, text) from public, anon, authenticated;
grant execute on function public.avisos_clave_valida(text) to service_role;
grant execute on function public.claves_vapid() to service_role;
grant execute on function public.guardar_claves_vapid(text, text) to service_role;

commit;

-- Deshacer:
-- begin;
-- drop trigger if exists trg_avisar_pedido_web on public.pedidos_web;
-- drop function if exists public.avisar_pedido_web();
-- drop function if exists public.guardar_suscripcion_push(text, text, text, text);
-- drop function if exists public.quitar_suscripcion_push(text);
-- drop function if exists public.avisos_clave_valida(text);
-- drop function if exists public.claves_vapid();
-- drop function if exists public.guardar_claves_vapid(text, text);
-- drop table if exists public.suscripciones_push;
-- delete from vault.secrets where name in ('avisos_url', 'avisos_clave', 'vapid_publica', 'vapid_privada');
-- commit;
-- (pg_net puede quedarse instalada; para quitarla: drop extension pg_net;)
