-- Parte legal de la tienda y del sistema (18-dic, con el sí de Luis para publicar el NIT):
--
-- 1. Identificación del vendedor en la tienda (Ley 1480 de 2011, artículo 50: nombre o razón social, NIT, dirección,
--    teléfono y correo). Se guardan en configuracion_negocio y web_copia.refrescar_negocio los copia a web.negocio.legal.
--    Es una excepción deliberada a "sin NIT ni correo en la web": la exige la ley (docs/acta-decisiones-web.md).
-- 2. Autorización de datos del cliente de mostrador (Ley 1581 de 2012): fecha, canal y quién la tomó. La fecha y el
--    autor los pone la base, no la pantalla. Quitar la fecha es revocarla.
-- 3. Aceptación de las políticas del sistema por cada persona del equipo (tratamiento de sus datos, uso del sistema y
--    confidencialidad), con la versión aceptada.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración legal_tienda_y_sistema).
--
-- Deshacer: ver el final.

begin;

-- 1. Datos legales del vendedor
alter table public.configuracion_negocio
  add column if not exists razon_social text,
  add column if not exists matricula_mercantil text,
  add column if not exists correo_pqr text check (correo_pqr is null or correo_pqr ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

alter table web.negocio add column if not exists legal jsonb not null default '{}'::jsonb;
grant select (legal) on web.negocio to anon, authenticated;

create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path to ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, horario, domicilios, ubicacion_local, aviso, banners, dias_especiales,
                                categorias, legal, actualizado_en)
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
    legal = excluded.legal, actualizado_en = now()
$$;
select web_copia.refrescar_negocio();

-- 2. Autorización de datos del cliente de mostrador
alter table public.clientes
  add column if not exists autoriza_datos_en timestamptz,
  add column if not exists autoriza_datos_por uuid references public.profiles(id) on delete set null,
  add column if not exists autoriza_datos_canal text check (autoriza_datos_canal in ('mostrador', 'telefono', 'whatsapp', 'web'));
create index if not exists idx_clientes_autoriza_datos_por on public.clientes (autoriza_datos_por);

create or replace function public.tg_autorizacion_datos_cliente()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.autoriza_datos_en is null then
    -- Sin autorización (o revocada): no queda ni autor ni canal
    new.autoriza_datos_por := null;
    new.autoriza_datos_canal := null;
  elsif tg_op = 'INSERT' or old.autoriza_datos_en is null then
    -- Recién autorizada: la hora y quién la tomó los pone la base
    new.autoriza_datos_en := now();
    new.autoriza_datos_por := (select auth.uid());
    new.autoriza_datos_canal := coalesce(new.autoriza_datos_canal, 'mostrador');
  else
    -- Ya estaba autorizada: no se reescribe la fecha ni el autor
    new.autoriza_datos_en := old.autoriza_datos_en;
    new.autoriza_datos_por := old.autoriza_datos_por;
    new.autoriza_datos_canal := old.autoriza_datos_canal;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_autorizacion_datos_cliente on public.clientes;
create trigger trg_autorizacion_datos_cliente before insert or update of autoriza_datos_en, autoriza_datos_por, autoriza_datos_canal
  on public.clientes for each row execute function public.tg_autorizacion_datos_cliente();

-- 3. Políticas aceptadas por el equipo
alter table public.profiles
  add column if not exists politicas_aceptadas_en timestamptz,
  add column if not exists politicas_version text;

create or replace function public.aceptar_politicas_sistema(p_version text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if coalesce(p_version, '') !~ '^[a-z0-9-]{4,40}$' then
    raise exception 'Versión no válida';
  end if;
  update public.profiles set politicas_aceptadas_en = now(), politicas_version = p_version
   where id = (select auth.uid()) and activo;
  if not found then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
end;
$$;
revoke all on function public.aceptar_politicas_sistema(text) from public, anon;
grant execute on function public.aceptar_politicas_sistema(text) to authenticated, service_role;
revoke all on function public.tg_autorizacion_datos_cliente() from public, anon;

commit;

-- Deshacer:
-- begin;
-- drop function if exists public.aceptar_politicas_sistema(text);
-- alter table public.profiles drop column if exists politicas_aceptadas_en, drop column if exists politicas_version;
-- drop trigger if exists trg_autorizacion_datos_cliente on public.clientes;
-- drop function if exists public.tg_autorizacion_datos_cliente();
-- alter table public.clientes drop column if exists autoriza_datos_en, drop column if exists autoriza_datos_por,
--   drop column if exists autoriza_datos_canal;
-- (volver a crear web_copia.refrescar_negocio sin la columna legal, como en sql/web_portada_avisos.sql)
-- alter table web.negocio drop column if exists legal;
-- alter table public.configuracion_negocio drop column if exists razon_social, drop column if exists matricula_mercantil,
--   drop column if exists correo_pqr;
-- commit;
