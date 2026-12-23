-- Prueba local de la migración web (2026-12-16). Réplica mínima de lo que la migración necesita de Supabase: roles,
-- auth.uid(), pg_cron y Storage de mentiras. Solo para una base de prueba; nunca correr en producción.
do $$ begin create role anon nologin noinherit; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin noinherit; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin noinherit bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role authenticator login noinherit; exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to authenticator;
do $$ begin create role supabase_admin superuser; exception when duplicate_object then null; end $$;

create schema auth;
create table auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create or replace function cron.schedule(p_nombre text, p_horario text, p_comando text) returns bigint language plpgsql as $$
declare v bigint; begin
  insert into cron.job(jobname, schedule, command) values (p_nombre, p_horario, p_comando)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid into v;
  return v; end $$;
create or replace function cron.unschedule(p_nombre text) returns boolean language sql as
$$ delete from cron.job where jobname = p_nombre returning true $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated;
create policy imagenes_publicas on storage.objects for select to anon, authenticated using (bucket_id = 'imagenes');
grant select on storage.objects to anon, authenticated;
create schema respaldo;
create table respaldo.productos_20261105 (id uuid, precio_costo_base numeric);

-- Privilegios por defecto como en el proyecto real
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- Vault de mentiras (Supabase Vault guarda los secretos cifrados; aquí van en claro, solo para la base de prueba)
create schema if not exists vault;
create table if not exists vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text,
  description text, updated_at timestamptz not null default now());
create or replace view vault.decrypted_secrets as select id, name, secret as decrypted_secret, description, updated_at from vault.secrets;
create or replace function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
returns uuid language sql as $$ insert into vault.secrets(secret, name, description) values (new_secret, new_name, new_description) returning id $$;
create or replace function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null,
  new_description text default null) returns void language sql as
$$ update vault.secrets set secret = coalesce(new_secret, secret), updated_at = now() where id = secret_id $$;

-- auth.jwt() de mentiras: los reclamos de la sesión (aal para la verificación en dos pasos)
create or replace function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant execute on function auth.jwt() to anon, authenticated, service_role;
