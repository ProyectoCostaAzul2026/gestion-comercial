-- Migración web_portada_avisos (aplicada el 17 dic 2026 en la base real, con el sí del dueño)
--
-- Etapa 2 del plan "Configuración de la tienda desde el sistema": la portada de la tienda se maneja desde
-- Sistema > Página web.
--
-- Qué hace:
--   1. Cuatro columnas nuevas en configuracion_negocio, que se editan en Página web (solo el administrador puede
--      cambiar configuracion_negocio, por la política que ya existe):
--      - web_aviso: la franja de aviso de arriba de la tienda.
--        Forma: {"mensaje": "Envío gratis desde $150.000", "enlace": "/como-pedir" o null, "tono": "info" | "oferta" |
--                "alerta", "desde": "2026-12-20" o null, "hasta": "2026-12-31" o null, "activo": true}
--      - web_banners: los banners del carrusel de la portada, en el orden en que salen (hasta 6).
--        Forma: [{"id", "titulo", "texto", "imagen_url", "enlace", "desde", "hasta", "activo"}]
--      - web_dias_especiales: días con otro horario o cerrados (24 y 31 de diciembre, inventario, etc.), hasta 60.
--        Forma: [{"fecha": "2026-12-25", "abre": null, "cierra": null, "nota": "Navidad"}]; sin horas = cerrado.
--      - web_categorias: orden de las categorías en la tienda y cuáles salen en la portada.
--        Forma: [{"id": "<uuid de categorias_producto>", "portada": true}], en orden. Las que no estén van al final.
--   2. web.negocio recibe las cuatro (aviso, banners, dias_especiales, categorias) y la copia las pasa.
--
-- Qué NO cambia: precios, catálogo, pedidos ni permisos. No hay tablas nuevas. anon sigue leyendo solo el esquema
-- web; las columnas nuevas de web.negocio quedan cubiertas por el permiso de lectura que ya tenía la tabla. La tienda
-- revisa cada valor antes de mostrarlo (largo del texto, enlaces solo internos o https, fechas).
--
-- Para deshacer:
--   alter table web.negocio drop column aviso, drop column banners, drop column dias_especiales, drop column categorias;
--   volver a crear web_copia.refrescar_negocio como en sql/web_etapa5_ubicacion.sql;
--   alter table public.configuracion_negocio drop column web_aviso, drop column web_banners,
--     drop column web_dias_especiales, drop column web_categorias;

-- 1. Configuración en el sistema --------------------------------------------------------------------------------------

alter table public.configuracion_negocio
  add column if not exists web_aviso jsonb,
  add column if not exists web_banners jsonb not null default '[]'::jsonb,
  add column if not exists web_dias_especiales jsonb not null default '[]'::jsonb,
  add column if not exists web_categorias jsonb not null default '[]'::jsonb;

alter table public.configuracion_negocio
  drop constraint if exists configuracion_web_aviso_objeto,
  add constraint configuracion_web_aviso_objeto check (
    web_aviso is null or (
      jsonb_typeof(web_aviso) = 'object'
      and jsonb_typeof(web_aviso -> 'mensaje') = 'string'
      and char_length(web_aviso ->> 'mensaje') between 1 and 160)),
  drop constraint if exists configuracion_web_banners_lista,
  add constraint configuracion_web_banners_lista check (
    jsonb_typeof(web_banners) = 'array' and jsonb_array_length(web_banners) <= 6),
  drop constraint if exists configuracion_web_dias_especiales_lista,
  add constraint configuracion_web_dias_especiales_lista check (
    jsonb_typeof(web_dias_especiales) = 'array' and jsonb_array_length(web_dias_especiales) <= 60),
  drop constraint if exists configuracion_web_categorias_lista,
  add constraint configuracion_web_categorias_lista check (
    jsonb_typeof(web_categorias) = 'array' and jsonb_array_length(web_categorias) <= 200);

comment on column public.configuracion_negocio.web_aviso is
  'Franja de aviso de la tienda web: {"mensaje","enlace","tono","desde","hasta","activo"}. null = sin franja.';
comment on column public.configuracion_negocio.web_banners is
  'Banners de la portada de la tienda web, en orden: [{"id","titulo","texto","imagen_url","enlace","desde","hasta","activo"}].';
comment on column public.configuracion_negocio.web_dias_especiales is
  'Días con otro horario en la tienda web: [{"fecha","abre","cierra","nota"}]; sin horas = cerrado ese día.';
comment on column public.configuracion_negocio.web_categorias is
  'Orden de las categorías en la tienda web y si salen en la portada: [{"id","portada"}].';

-- 2. Lo que ve la tienda ----------------------------------------------------------------------------------------------

alter table web.negocio
  add column if not exists aviso jsonb,
  add column if not exists banners jsonb not null default '[]'::jsonb,
  add column if not exists dias_especiales jsonb not null default '[]'::jsonb,
  add column if not exists categorias jsonb not null default '[]'::jsonb;

comment on column web.negocio.aviso is 'Franja de aviso (copia de configuracion_negocio.web_aviso).';
comment on column web.negocio.banners is 'Banners de la portada (copia de configuracion_negocio.web_banners).';
comment on column web.negocio.dias_especiales is 'Días con otro horario (copia de configuracion_negocio.web_dias_especiales).';
comment on column web.negocio.categorias is 'Orden y portada de las categorías (copia de configuracion_negocio.web_categorias).';

create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path = ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, horario, domicilios, ubicacion_local, aviso, banners, dias_especiales,
                                categorias, actualizado_en)
  select 1, c.nombre, c.direccion, c.ciudad, c.telefono, c.whatsapp_negocio, c.horario_atencion,
         coalesce(c.redes_sociales, '{}'::jsonb), c.logo_url, c.web_horario, coalesce(c.web_domicilios, '[]'::jsonb),
         c.web_ubicacion, c.web_aviso, coalesce(c.web_banners, '[]'::jsonb),
         coalesce(c.web_dias_especiales, '[]'::jsonb), coalesce(c.web_categorias, '[]'::jsonb), now()
  from public.configuracion_negocio c
  order by c.updated_at desc
  limit 1
  on conflict (id) do update set
    nombre = excluded.nombre, direccion = excluded.direccion, ciudad = excluded.ciudad, telefono = excluded.telefono,
    whatsapp = excluded.whatsapp, horario_atencion = excluded.horario_atencion,
    redes_sociales = excluded.redes_sociales, logo_url = excluded.logo_url, horario = excluded.horario,
    domicilios = excluded.domicilios, ubicacion_local = excluded.ubicacion_local, aviso = excluded.aviso,
    banners = excluded.banners, dias_especiales = excluded.dias_especiales, categorias = excluded.categorias,
    actualizado_en = now()
$$;

revoke execute on function web_copia.refrescar_negocio() from public, anon, authenticated, service_role;

select web_copia.refrescar_negocio();
