-- Migración web_etapa4_configuracion (pendiente de aplicar: espera la aprobación del dueño)
--
-- Etapa 4 del plan de la página web: la tienda toma su configuración del sistema.
--
-- Qué hace:
--   1. Tres columnas nuevas en configuracion_negocio, que se editan en Sistema > Página web:
--      - web_horario: horario de atención por días, para que la tienda diga si el local está abierto o cerrado.
--        Forma: {"lunes_sabado": {"abre": "08:00", "cierra": "19:00"},
--                "domingo_festivo": {"abre": "09:00", "cierra": "17:00"}}
--        Un día sin horario (null) es un día cerrado. horario_atencion (texto) se sigue llenando desde el sistema.
--      - web_domicilios: zonas de domicilio, de la más cercana a la más lejana.
--        Forma: [{"hasta_km": 2, "costo": 4000, "minimo": 50000}, ...]. Lista vacía = la tienda no ofrece domicilio.
--      - web_url: dirección de la tienda, para el botón "Abrir la tienda" del sistema. No se publica.
--   2. web.negocio recibe horario y domicilios (no la dirección de la tienda) y la copia los pasa.
--
-- Qué NO cambia: precios, catálogo, permisos. anon sigue leyendo solo el esquema web; las columnas nuevas de
-- web.negocio quedan cubiertas por el permiso de lectura que ya tenía la tabla.
--
-- Para deshacer:
--   alter table web.negocio drop column horario, drop column domicilios;
--   volver a crear web_copia.refrescar_negocio como en sql/web_etapa1_esquema_web.sql;
--   alter table public.configuracion_negocio drop column web_horario, drop column web_domicilios, drop column web_url;

-- 1. Configuración en el sistema --------------------------------------------------------------------------------------

alter table public.configuracion_negocio
  add column if not exists web_horario jsonb,
  add column if not exists web_domicilios jsonb not null default '[]'::jsonb,
  add column if not exists web_url text;

alter table public.configuracion_negocio
  drop constraint if exists configuracion_web_domicilios_lista,
  add constraint configuracion_web_domicilios_lista check (jsonb_typeof(web_domicilios) = 'array'),
  drop constraint if exists configuracion_web_horario_objeto,
  add constraint configuracion_web_horario_objeto check (web_horario is null or jsonb_typeof(web_horario) = 'object'),
  drop constraint if exists configuracion_web_url_https,
  add constraint configuracion_web_url_https check (web_url is null or web_url ~ '^https://[^\s]+$');

comment on column public.configuracion_negocio.web_horario is
  'Horario de la tienda web por días: {"lunes_sabado": {"abre","cierra"}, "domingo_festivo": {...} o null si cierra}.';
comment on column public.configuracion_negocio.web_domicilios is
  'Zonas de domicilio de la tienda web: [{"hasta_km","costo","minimo"}]. Vacía = sin domicilio.';
comment on column public.configuracion_negocio.web_url is
  'Dirección de la tienda web, para el botón del sistema. No se copia a la web.';

-- 2. Lo que ve la tienda ----------------------------------------------------------------------------------------------

alter table web.negocio
  add column if not exists horario jsonb,
  add column if not exists domicilios jsonb not null default '[]'::jsonb;

comment on column web.negocio.horario is 'Horario por días (copia de configuracion_negocio.web_horario).';
comment on column web.negocio.domicilios is 'Zonas de domicilio (copia de configuracion_negocio.web_domicilios).';

create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path = ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, horario, domicilios, actualizado_en)
  select 1, c.nombre, c.direccion, c.ciudad, c.telefono, c.whatsapp_negocio, c.horario_atencion,
         coalesce(c.redes_sociales, '{}'::jsonb), c.logo_url, c.web_horario, coalesce(c.web_domicilios, '[]'::jsonb),
         now()
  from public.configuracion_negocio c
  order by c.updated_at desc
  limit 1
  on conflict (id) do update set
    nombre = excluded.nombre, direccion = excluded.direccion, ciudad = excluded.ciudad, telefono = excluded.telefono,
    whatsapp = excluded.whatsapp, horario_atencion = excluded.horario_atencion,
    redes_sociales = excluded.redes_sociales, logo_url = excluded.logo_url, horario = excluded.horario,
    domicilios = excluded.domicilios, actualizado_en = now()
$$;

revoke execute on function web_copia.refrescar_negocio() from public, anon, authenticated, service_role;

select web_copia.refrescar_negocio();
