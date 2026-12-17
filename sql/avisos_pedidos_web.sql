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
-- Después de aplicar (con el sí de Luis), una vez:
--   select vault.create_secret('https://<sistema>/api/avisos/pedido-web', 'avisos_url');
--   select vault.create_secret('<clave larga al azar>', 'avisos_clave');   -- la misma que AVISOS_CLAVE en Vercel
-- y en Vercel (sistema): VAPID_PUBLIC_KEY / NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_CORREO y AVISOS_CLAVE.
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

commit;

-- Deshacer:
-- begin;
-- drop trigger if exists trg_avisar_pedido_web on public.pedidos_web;
-- drop function if exists public.avisar_pedido_web();
-- drop function if exists public.guardar_suscripcion_push(text, text, text, text);
-- drop function if exists public.quitar_suscripcion_push(text);
-- drop table if exists public.suscripciones_push;
-- delete from vault.secrets where name in ('avisos_url', 'avisos_clave');
-- commit;
-- (pg_net puede quedarse instalada; para quitarla: drop extension pg_net;)
