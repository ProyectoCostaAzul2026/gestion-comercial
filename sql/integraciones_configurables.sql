-- Integraciones configurables desde el sistema (19-dic): lo que antes solo se podía poner en Vercel y obligaba a volver a
-- desplegar pasa a Configuración, con los secretos cifrados en Vault y la verificación en dos pasos para cambiarlos.
--
-- 1. Conexión con WhatsApp (Meta): identificador del número, interruptores de la conexión y de los avisos de pedidos, y
--    los secretos (token de acceso, clave secreta de la app y token de verificación del webhook). El token de prueba de
--    Meta vence cada 24 horas: ahora se cambia en el sistema sin tocar Vercel.
-- 2. Factura electrónica: encender el envío real a la DIAN o a Siigo (antes variables FACTURACION_*_ACTIVA en Vercel).
-- 3. Cuentas de clientes de la tienda: dirección y clave publicable del proyecto de cuentas, Google y la clave de sitio
--    de Turnstile. Son valores públicos por diseño; web_copia los copia a web.negocio.cuentas para la tienda.
-- 4. Perfiles: la configuración del asistente y los cobros del mostrador ajenos quedan solo para el administrador.
--
-- Las variables de Vercel siguen sirviendo de respaldo mientras existan. Requiere bandeja_whatsapp, cobros_mostrador y
-- legal_tienda_y_sistema.
--
-- Aplicada en la base real el 19-dic con el sí de Luis (migración integraciones_configurables).
--
-- Deshacer: ver el final.

begin;

-- 1. WhatsApp
create table if not exists public.whatsapp_conexion (
  id boolean primary key default true check (id),
  conectado boolean not null default false,
  avisos_activo boolean not null default false,
  telefono_id text check (telefono_id ~ '^[0-9]{6,30}$'),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.profiles(id) on delete set null
);
create index if not exists idx_whatsapp_conexion_actualizado_por on public.whatsapp_conexion (actualizado_por);
insert into public.whatsapp_conexion (id) values (true) on conflict (id) do nothing;
alter table public.whatsapp_conexion enable row level security;
drop policy if exists whatsapp_conexion_leer on public.whatsapp_conexion;
drop policy if exists whatsapp_conexion_editar on public.whatsapp_conexion;
create policy whatsapp_conexion_leer on public.whatsapp_conexion for select to authenticated
  using ((select public.is_admin()));
create policy whatsapp_conexion_editar on public.whatsapp_conexion for update to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');
revoke all on public.whatsapp_conexion from anon;
revoke insert, delete, truncate on public.whatsapp_conexion from authenticated;

create or replace function public.trg_whatsapp_conexion_autor()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.id := true;
  new.actualizado_en := now();
  new.actualizado_por := (select auth.uid());
  return new;
end;
$$;
drop trigger if exists trg_whatsapp_conexion_autor on public.whatsapp_conexion;
create trigger trg_whatsapp_conexion_autor before update on public.whatsapp_conexion
  for each row execute function public.trg_whatsapp_conexion_autor();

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
  if p_nombre not in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion') then
    raise exception 'Dato no válido: %', p_nombre;
  end if;
  if v_valor <> '' and (length(v_valor) < 16 or length(v_valor) > 1000 or v_valor ~ '\s') then
    raise exception 'Ese valor no parece válido: revisa que esté completo y sin espacios';
  end if;
  select id into v_id from vault.secrets where name = p_nombre;
  if v_valor = '' then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(v_valor, p_nombre, 'Conexión con WhatsApp (Meta)');
  else
    perform vault.update_secret(v_id, v_valor);
  end if;
end;
$$;

-- Solo el servidor (webhook y respuestas): los valores
create or replace function public.secretos_whatsapp()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
    from vault.decrypted_secrets
   where name in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion');
$$;

-- El administrador ve qué está guardado y cuándo, nunca el valor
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
     where s.name in ('whatsapp_token', 'whatsapp_secreto_app', 'whatsapp_token_verificacion');
end;
$$;

-- 2. Factura electrónica: encender el envío real exige la verificación en dos pasos
alter table public.facturacion_config
  add column if not exists dian_activa boolean not null default false,
  add column if not exists siigo_activa boolean not null default false;

create or replace function public.trg_facturacion_envio_real()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if (new.dian_activa is distinct from old.dian_activa or new.siigo_activa is distinct from old.siigo_activa)
     and (select auth.uid()) is not null
     and coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Confirma tu identidad con la verificación en dos pasos (Mi perfil) para encender o apagar el envío real';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_facturacion_envio_real on public.facturacion_config;
create trigger trg_facturacion_envio_real before update on public.facturacion_config
  for each row execute function public.trg_facturacion_envio_real();

-- 3. Cuentas de clientes de la tienda (valores públicos)
create or replace function public.cuentas_clientes_validas(p jsonb)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select jsonb_typeof(p) = 'object'
    and not exists (select 1 from jsonb_object_keys(p) k where k not in ('url', 'clave_publicable', 'google', 'turnstile_sitio'))
    and (p ->> 'url' is null or p ->> 'url' ~ '^https://[a-z0-9-]+\.supabase\.co$')
    and (p ->> 'clave_publicable' is null or p ->> 'clave_publicable' ~ '^sb_publishable_[A-Za-z0-9_-]{10,200}$')
    and (p -> 'google' is null or jsonb_typeof(p -> 'google') = 'boolean')
    and (p ->> 'turnstile_sitio' is null or p ->> 'turnstile_sitio' ~ '^[A-Za-z0-9_-]{10,100}$')
$$;

alter table public.configuracion_negocio add column if not exists cuentas_clientes jsonb not null default '{}'::jsonb;
alter table public.configuracion_negocio drop constraint if exists configuracion_negocio_cuentas_clientes_validas;
alter table public.configuracion_negocio add constraint configuracion_negocio_cuentas_clientes_validas
  check (public.cuentas_clientes_validas(cuentas_clientes));

alter table web.negocio add column if not exists cuentas jsonb not null default '{}'::jsonb;
grant select (cuentas) on web.negocio to anon, authenticated;

-- Misma función de legal_tienda_y_sistema, más la copia de las cuentas
create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path to ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, horario, domicilios, ubicacion_local, aviso, banners, dias_especiales,
                                categorias, legal, cuentas, actualizado_en)
  select 1, c.nombre, c.direccion, c.ciudad, c.telefono, c.whatsapp_negocio, c.horario_atencion,
         coalesce(c.redes_sociales, '{}'::jsonb), c.logo_url, c.web_horario, coalesce(c.web_domicilios, '[]'::jsonb),
         c.web_ubicacion, c.web_aviso, coalesce(c.web_banners, '[]'::jsonb),
         coalesce(c.web_dias_especiales, '[]'::jsonb), coalesce(c.web_categorias, '[]'::jsonb),
         jsonb_strip_nulls(jsonb_build_object(
           'razon_social', coalesce(nullif(trim(c.razon_social), ''), c.nombre),
           'nit', nullif(trim(c.nit), ''),
           'direccion', nullif(trim(c.direccion), ''),
           'ciudad', nullif(trim(c.ciudad), ''),
           'telefono', nullif(trim(c.telefono), ''),
           'correo', coalesce(nullif(trim(c.correo_pqr), ''), nullif(trim(c.email), '')),
           'matricula', nullif(trim(c.matricula_mercantil), ''))),
         coalesce(c.cuentas_clientes, '{}'::jsonb),
         now()
  from public.configuracion_negocio c
  order by c.updated_at desc
  limit 1
  on conflict (id) do update set
    nombre = excluded.nombre, direccion = excluded.direccion, ciudad = excluded.ciudad, telefono = excluded.telefono,
    whatsapp = excluded.whatsapp, horario_atencion = excluded.horario_atencion,
    redes_sociales = excluded.redes_sociales, logo_url = excluded.logo_url, horario = excluded.horario,
    domicilios = excluded.domicilios, ubicacion_local = excluded.ubicacion_local, aviso = excluded.aviso,
    banners = excluded.banners, dias_especiales = excluded.dias_especiales, categorias = excluded.categorias,
    legal = excluded.legal, cuentas = excluded.cuentas, actualizado_en = now()
$$;
select web_copia.refrescar_negocio();

-- 4. Perfiles: el empleado no ve la configuración del asistente ni los cobros de otras personas
drop policy if exists asistente_config_leer on public.asistente_config;
create policy asistente_config_leer on public.asistente_config for select to authenticated
  using ((select public.is_admin()));
drop policy if exists cobros_mostrador_leer on public.cobros_mostrador;
create policy cobros_mostrador_leer on public.cobros_mostrador for select to authenticated
  using ((select public.is_admin())
         or (creado_por = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo)));

revoke all on function public.trg_whatsapp_conexion_autor() from public, anon, authenticated;
revoke all on function public.trg_facturacion_envio_real() from public, anon, authenticated;
revoke all on function public.guardar_secreto_whatsapp(text, text) from public, anon;
revoke all on function public.secretos_whatsapp() from public, anon, authenticated;
revoke all on function public.secretos_whatsapp_guardados() from public, anon;
grant execute on function public.guardar_secreto_whatsapp(text, text) to authenticated, service_role;
grant execute on function public.secretos_whatsapp() to service_role;
grant execute on function public.secretos_whatsapp_guardados() to authenticated, service_role;

commit;

-- Deshacer:
-- begin;
-- (volver a crear las políticas asistente_config_leer con personal_activo() y cobros_mostrador_leer con el perfil
--  activo, como en bandeja_whatsapp y cobros_mostrador; refrescar_negocio como en legal_tienda_y_sistema)
-- alter table web.negocio drop column if exists cuentas;
-- alter table public.configuracion_negocio drop column if exists cuentas_clientes;
-- drop function if exists public.cuentas_clientes_validas(jsonb);
-- drop trigger if exists trg_facturacion_envio_real on public.facturacion_config;
-- drop function if exists public.trg_facturacion_envio_real();
-- alter table public.facturacion_config drop column if exists dian_activa, drop column if exists siigo_activa;
-- drop function if exists public.secretos_whatsapp_guardados();
-- drop function if exists public.secretos_whatsapp();
-- drop function if exists public.guardar_secreto_whatsapp(text, text);
-- drop table if exists public.whatsapp_conexion;
-- drop function if exists public.trg_whatsapp_conexion_autor();
-- (y borrar de Vault whatsapp_token, whatsapp_secreto_app y whatsapp_token_verificacion si se guardaron)
-- commit;
