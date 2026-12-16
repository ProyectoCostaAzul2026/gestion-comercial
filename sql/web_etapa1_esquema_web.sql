-- Migración web_etapa1_esquema_web (preparada el 2026-12-16; se aplica solo con la aprobación del dueño)
--
-- Etapa 1 del plan de la página web: datos aislados para la web.
--
-- Idea: la web nunca lee el esquema public. Lee solo el esquema `web`, que tiene tablas reales (no vistas) con lo que
-- se puede publicar. Las llena una copia en un solo sentido (triggers del sistema y una reconstrucción nocturna) que
-- vive en el esquema privado `web_copia`, no expuesto por la API. El rol anónimo (la clave pública) pierde todo permiso
-- sobre el esquema public y solo conserva lectura del esquema web. La prueba de fuga (sql/web_prueba_fuga.sql y
-- scripts/prueba-fuga-web.mjs) comprueba que nada más se puede leer.
--
-- Qué cambia en el sistema en uso:
--   - productos: tres columnas nuevas (web_publicar, web_nombre, web_destacado) con valores por defecto; nada cambia
--     para la app.
--   - configuracion_negocio: dos columnas nuevas (horario_atencion, redes_sociales).
--   - Triggers AFTER nuevos en productos, precios_cantidad, categorias_producto, producto_familias y
--     configuracion_negocio. Si la copia falla, el error se guarda en web_copia.errores y la operación del sistema
--     (una venta, un cambio de precio) sigue normal: nunca se bloquea una venta por la web.
--   - anon (clave pública) pierde SELECT, INSERT, UPDATE y DELETE sobre las tablas de public. Hoy no los usa: todas las
--     políticas RLS son `to authenticated`, así que anon ya no veía filas; esto quita la segunda puerta.
--   - Tarea pg_cron `web-reconstruir-catalogo`, diaria a las 8:30 UTC (3:30 a. m. en Bogotá).
--
-- Antes de aplicar en producción: agregar `web` a los esquemas expuestos de la API (Supabase > Project Settings >
-- Data API > Exposed schemas). `web_copia` NO se expone. Para deshacer, ver el final del archivo.

-- 1. Columnas nuevas en el sistema ------------------------------------------------------------------------------------

alter table public.productos
  add column if not exists web_publicar  boolean not null default true,
  add column if not exists web_nombre    text,
  add column if not exists web_destacado boolean not null default false;

alter table public.productos
  add constraint productos_web_nombre_check
  check (web_nombre is null or length(trim(web_nombre)) between 1 and 200);

comment on column public.productos.web_publicar is
  'Se muestra en la página web. Por defecto sí (decisión del 2026-12-16: todo el catálogo activo). Solo lo cambia un administrador.';
comment on column public.productos.web_nombre is
  'Nombre para el público, con tildes (ej. "Espátula"). Si es null, la web usa productos.nombre.';
comment on column public.productos.web_destacado is
  'Destacado en el inicio de la web. Solo lo cambia un administrador.';

alter table public.configuracion_negocio
  add column if not exists horario_atencion text,
  add column if not exists redes_sociales   jsonb not null default '{}'::jsonb;

comment on column public.configuracion_negocio.horario_atencion is 'Horario de atención que muestra la web (texto libre).';
comment on column public.configuracion_negocio.redes_sociales is
  'Enlaces a redes que muestra la web, ej. {"facebook": "https://...", "instagram": "https://..."}.';

-- Solo un administrador publica o destaca (los empleados mantienen fotos y datos). Mismo criterio que
-- fn_proteger_precios_productos: aplica a las peticiones de la app; las funciones SECURITY DEFINER validan por su cuenta.
create or replace function public.fn_proteger_campos_web()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.web_destacado or not new.web_publicar then
        raise exception 'Solo un administrador puede destacar un producto o sacarlo de la página web'
          using errcode = '42501';
      end if;
    elsif new.web_publicar is distinct from old.web_publicar
       or new.web_destacado is distinct from old.web_destacado then
      raise exception 'Solo un administrador puede publicar un producto en la página web o destacarlo'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.fn_proteger_campos_web() from public, anon;

create trigger trg_proteger_campos_web
  before insert or update of web_publicar, web_destacado on public.productos
  for each row execute function public.fn_proteger_campos_web();

-- 2. Esquemas ---------------------------------------------------------------------------------------------------------

create schema if not exists web;
comment on schema web is
  'Lo único que lee la página web: copias de lo publicable. No depende de tablas ni funciones de public, para poder '
  'moverlo a una base propia sin tocar la web.';

create schema if not exists web_copia;
comment on schema web_copia is
  'Privado (no expuesto en la API). Funciones y registros de la copia del sistema hacia el esquema web.';

revoke all on schema web from public;
revoke all on schema web_copia from public;

-- 3. Tablas del esquema web -------------------------------------------------------------------------------------------

-- Una fila por medida publicable. Solo columnas que se pueden mostrar: nada de costos, márgenes, proveedores, stock
-- exacto, bodega ni ubicación.
create table web.catalogo (
  producto_id              uuid primary key,
  codigo                   text,             -- código interno: solo para la lista de pedido y WhatsApp, no en fichas
  categoria_id             uuid not null,
  categoria                text not null,
  categoria_slug           text not null,
  categoria_imagen_url     text,
  familia_id               uuid not null,
  familia                  text not null,
  familia_slug             text not null,
  familia_imagen_url       text,
  grupo_slug               text not null,    -- identificador estable del grupo de medidas para la dirección
  nombre                   text not null,    -- nombre para el público (web_nombre o, si falta, nombre)
  caracteristica           text,
  marca                    text,
  medida                   text,
  medida_slug              text not null,    -- único dentro del grupo
  orden_medida             integer,
  descripcion              text,
  imagen_url               text,
  foto_propia              boolean not null default false,  -- la foto está subida a Storage (no es un enlace)
  precio                   numeric(14, 2) not null check (precio > 0),  -- precio final, ya trae el IVA
  vender_por_fraccion      boolean not null default false,
  medida_venta             text,
  precio_por_unidad_medida numeric(14, 2),
  cantidad_minima_venta    numeric,
  disponibilidad           text not null check (disponibilidad in ('disponible', 'pocas', 'agotado')),
  destacado                boolean not null default false,
  precios_cantidad         jsonb not null default '[]'::jsonb,  -- [{"desde": 12, "precio": 900}, ...]
  creado_en                timestamptz not null,
  actualizado_en           timestamptz not null default now(),
  constraint catalogo_medida_en_grupo unique (grupo_slug, medida_slug)
);

create index catalogo_categoria_familia_idx on web.catalogo (categoria_slug, familia_slug);
create index catalogo_grupo_idx on web.catalogo (grupo_slug);
create index catalogo_familia_idx on web.catalogo (familia_id);
create index catalogo_destacado_idx on web.catalogo (destacado) where destacado;

comment on table web.catalogo is
  'Catálogo público: una fila por medida publicable. Lo llena web_copia; la web solo lo lee.';

-- Datos del negocio que se pueden publicar (sin NIT, régimen ni montos de caja).
create table web.negocio (
  id               smallint primary key default 1 check (id = 1),
  nombre           text not null,
  direccion        text,
  ciudad           text,
  telefono         text,
  whatsapp         text,
  horario_atencion text,
  redes_sociales   jsonb not null default '{}'::jsonb,
  logo_url         text,
  actualizado_en   timestamptz not null default now()
);

comment on table web.negocio is 'Datos públicos del negocio (registro único). Lo llena web_copia.';

-- 4. Tablas privadas de la copia --------------------------------------------------------------------------------------

-- Identificador estable de cada grupo de medidas (familia + característica + marca). Una vez asignado no cambia,
-- aunque se renombre la familia, para que una dirección publicada siga sirviendo.
create table web_copia.grupos (
  clave     text primary key,   -- familia_id|caracteristica|marca (en minúsculas)
  slug      text not null unique,
  creado_en timestamptz not null default now()
);

create table web_copia.errores (
  id         bigint generated always as identity primary key,
  ocurrido_en timestamptz not null default now(),
  origen     text not null,
  mensaje    text not null,
  detalle    text
);

create table web_copia.revisiones (
  id          bigint generated always as identity primary key,
  ocurrida_en timestamptz not null default now(),
  filas       integer not null,
  agregadas   integer not null,
  cambiadas   integer not null,
  quitadas    integer not null
);

-- 5. Funciones de la copia --------------------------------------------------------------------------------------------

-- Texto a identificador para direcciones: minúsculas, sin tildes, palabras separadas por guion.
create or replace function web_copia.slug(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(
    lower(translate(coalesce(p_texto, ''), 'ÁÉÍÓÚÜÑáéíóúüñÀÈÌÒÙàèìòù', 'AEIOUUNaeiouunAEIOUaeiou')),
    '[^a-z0-9]+', '-', 'g')), ''), 'sin-nombre')
$$;

create or replace function web_copia.clave_grupo(p_familia uuid, p_caracteristica text, p_marca text)
returns text
language sql
immutable
set search_path = ''
as $$
  select p_familia::text || '|' || lower(trim(coalesce(p_caracteristica, ''))) || '|' || lower(trim(coalesce(p_marca, '')))
$$;

-- Familias de una lista de claves de grupo, para que las búsquedas usen el índice de productos.familia_id.
create or replace function web_copia.familias_de(p_claves text[])
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct split_part(c, '|', 1)::uuid), '{}') from unnest(p_claves) c
$$;

-- Asigna (una sola vez) el identificador de los grupos que aún no lo tienen. Si el nombre ya lo usa otro grupo, agrega
-- -2, -3...
create or replace function web_copia.asignar_slugs_grupos(p_claves text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  g record;
  v_base text;
  v_slug text;
  n integer;
begin
  for g in
    select distinct on (web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca))
      web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) as clave,
      f.nombre_base, p.caracteristica, p.marca
    from public.productos p
    join public.producto_familias f on f.id = p.familia_id
    where p.familia_id = any (web_copia.familias_de(p_claves))
      and web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) = any (p_claves)
      and not exists (select 1 from web_copia.grupos x
                      where x.clave = web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca))
    order by web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca), p.created_at
  loop
    v_base := web_copia.slug(concat_ws(' ', g.nombre_base, g.caracteristica,
                                       case when lower(coalesce(g.marca, 'generica')) in ('generica', 'genérica', '')
                                            then null else g.marca end));
    v_slug := v_base;
    n := 1;
    while exists (select 1 from web_copia.grupos where slug = v_slug) loop
      n := n + 1;
      v_slug := v_base || '-' || n;
    end loop;
    insert into web_copia.grupos (clave, slug) values (g.clave, v_slug);
  end loop;
end;
$$;

-- Las filas que deberían estar en web.catalogo para los grupos dados. Aquí está la regla de qué se
-- publica y cómo se calcula la disponibilidad.
create or replace function web_copia.filas_catalogo(p_claves text[])
returns setof web.catalogo
language sql
stable
set search_path = ''
as $$
  with base as (
    select p.*, web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) as clave
    from public.productos p
    where p.activo
      and p.web_publicar
      and not p.por_completar
      and p.precio_venta > 0
      and p.categoria_id is not null
      and p.familia_id is not null
      and coalesce(p.marca, '') not ilike '%prueba sistema%'
      and p.nombre not ilike '%prueba sistema%'
      and p.familia_id = any (web_copia.familias_de(p_claves))
      and web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) = any (p_claves)
  ),
  medidas as (
    select b.*,
           web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica')) as medida_base,
           row_number() over (partition by b.clave, web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica'))
                              order by b.created_at, b.id) as turno
    from base b
  )
  select
    m.id,
    m.codigo,
    m.categoria_id,
    c.nombre,
    web_copia.slug(c.nombre),
    c.imagen_url,
    m.familia_id,
    f.nombre_base,
    web_copia.slug(f.nombre_base),
    f.imagen_url,
    g.slug,
    coalesce(nullif(trim(m.web_nombre), ''), m.nombre),
    m.caracteristica,
    m.marca,
    m.unidad_medida,
    -- Si dos medidas del grupo dan el mismo identificador, la más antigua lo conserva y las demás le suman su código.
    case when m.turno > 1 then m.medida_base || '-' || web_copia.slug(coalesce(m.codigo, m.id::text))
         else m.medida_base end,
    m.orden_medida,
    m.descripcion,
    m.imagen_url,
    m.imagen_subida is not null,
    m.precio_venta,
    m.vender_por_fraccion,
    m.medida_venta,
    m.precio_por_unidad_medida,
    m.cantidad_minima_venta,
    case
      when m.stock_actual <= 0 and not (m.vender_por_fraccion and m.remanente_fraccion > 0) then 'agotado'
      when m.stock_actual <= greatest(m.stock_minimo, 2) then 'pocas'
      else 'disponible'
    end,
    m.web_destacado,
    coalesce((select jsonb_agg(jsonb_build_object('desde', pc.cantidad_minima, 'precio', pc.precio_unitario)
                               order by pc.cantidad_minima)
              from public.precios_cantidad pc where pc.producto_id = m.id), '[]'::jsonb),
    m.created_at,
    now()
  from medidas m
  join public.categorias_producto c on c.id = m.categoria_id
  join public.producto_familias f on f.id = m.familia_id
  join web_copia.grupos g on g.clave = m.clave
$$;

-- Vuelve a armar en web.catalogo los grupos dados y quita los productos dados que ya no se publican. Solo escribe las
-- filas que cambiaron.
create or replace function web_copia.refrescar_grupos(p_claves text[], p_productos uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  -- Las filas nuevas en una variable (no en una tabla temporal: esto corre en cada venta y no debe ensuciar el catálogo
  -- de Postgres con tablas que se crean y se borran).
  v_filas web.catalogo[];
begin
  if coalesce(cardinality(p_claves), 0) = 0 and coalesce(cardinality(p_productos), 0) = 0 then
    return;
  end if;

  perform web_copia.asignar_slugs_grupos(p_claves);

  select coalesce(array_agg(f), '{}') into v_filas from web_copia.filas_catalogo(coalesce(p_claves, '{}')) f;

  -- Quitar lo que ya no está: productos que salieron del grupo o dejaron de publicarse.
  delete from web.catalogo c
  where (c.producto_id = any (coalesce(p_productos, '{}'))
         or (c.familia_id = any (web_copia.familias_de(coalesce(p_claves, '{}')))
             and web_copia.clave_grupo(c.familia_id, c.caracteristica, c.marca) = any (coalesce(p_claves, '{}'))))
    and not exists (select 1 from unnest(v_filas) n where n.producto_id = c.producto_id);

  -- Dejar libres los identificadores de medida que van a cambiar de dueño dentro del grupo.
  delete from web.catalogo c
  using unnest(v_filas) n
  where c.grupo_slug = n.grupo_slug and c.medida_slug = n.medida_slug and c.producto_id <> n.producto_id;

  insert into web.catalogo
  select * from unnest(v_filas)
  on conflict (producto_id) do update set
    codigo = excluded.codigo, categoria_id = excluded.categoria_id, categoria = excluded.categoria,
    categoria_slug = excluded.categoria_slug, categoria_imagen_url = excluded.categoria_imagen_url,
    familia_id = excluded.familia_id, familia = excluded.familia, familia_slug = excluded.familia_slug,
    familia_imagen_url = excluded.familia_imagen_url, grupo_slug = excluded.grupo_slug, nombre = excluded.nombre,
    caracteristica = excluded.caracteristica, marca = excluded.marca, medida = excluded.medida,
    medida_slug = excluded.medida_slug, orden_medida = excluded.orden_medida, descripcion = excluded.descripcion,
    imagen_url = excluded.imagen_url, foto_propia = excluded.foto_propia, precio = excluded.precio,
    vender_por_fraccion = excluded.vender_por_fraccion, medida_venta = excluded.medida_venta,
    precio_por_unidad_medida = excluded.precio_por_unidad_medida,
    cantidad_minima_venta = excluded.cantidad_minima_venta, disponibilidad = excluded.disponibilidad,
    destacado = excluded.destacado, precios_cantidad = excluded.precios_cantidad, creado_en = excluded.creado_en,
    actualizado_en = now()
  where row(web.catalogo.codigo, web.catalogo.categoria, web.catalogo.categoria_slug,
            web.catalogo.categoria_imagen_url, web.catalogo.familia, web.catalogo.familia_slug,
            web.catalogo.familia_imagen_url, web.catalogo.grupo_slug, web.catalogo.nombre,
            web.catalogo.caracteristica, web.catalogo.marca, web.catalogo.medida, web.catalogo.medida_slug,
            web.catalogo.orden_medida, web.catalogo.descripcion, web.catalogo.imagen_url, web.catalogo.foto_propia,
            web.catalogo.precio, web.catalogo.vender_por_fraccion, web.catalogo.medida_venta,
            web.catalogo.precio_por_unidad_medida, web.catalogo.cantidad_minima_venta,
            web.catalogo.disponibilidad, web.catalogo.destacado, web.catalogo.precios_cantidad,
            web.catalogo.categoria_id, web.catalogo.familia_id)
        is distinct from
        row(excluded.codigo, excluded.categoria, excluded.categoria_slug, excluded.categoria_imagen_url,
            excluded.familia, excluded.familia_slug, excluded.familia_imagen_url, excluded.grupo_slug,
            excluded.nombre, excluded.caracteristica, excluded.marca, excluded.medida, excluded.medida_slug,
            excluded.orden_medida, excluded.descripcion, excluded.imagen_url, excluded.foto_propia,
            excluded.precio, excluded.vender_por_fraccion, excluded.medida_venta,
            excluded.precio_por_unidad_medida, excluded.cantidad_minima_venta, excluded.disponibilidad,
            excluded.destacado, excluded.precios_cantidad, excluded.categoria_id, excluded.familia_id);
end;
$$;

create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path = ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, actualizado_en)
  select 1, c.nombre, c.direccion, c.ciudad, c.telefono, c.whatsapp_negocio, c.horario_atencion,
         coalesce(c.redes_sociales, '{}'::jsonb), c.logo_url, now()
  from public.configuracion_negocio c
  order by c.updated_at desc
  limit 1
  on conflict (id) do update set
    nombre = excluded.nombre, direccion = excluded.direccion, ciudad = excluded.ciudad, telefono = excluded.telefono,
    whatsapp = excluded.whatsapp, horario_atencion = excluded.horario_atencion,
    redes_sociales = excluded.redes_sociales, logo_url = excluded.logo_url, actualizado_en = now()
$$;

-- Reconstrucción completa: compara todo el catálogo con lo que debería haber, corrige las diferencias y deja el
-- resumen en web_copia.revisiones. La corre la tarea nocturna y se puede correr a mano.
create or replace function web_copia.reconstruir_catalogo()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claves text[];
  v_antes jsonb;
  v_filas integer;
  v_agregadas integer;
  v_cambiadas integer;
  v_quitadas integer;
begin
  select array_agg(distinct web_copia.clave_grupo(familia_id, caracteristica, marca))
    into v_claves
  from public.productos
  where familia_id is not null;

  perform web_copia.asignar_slugs_grupos(v_claves);

  create temp table _web_antes on commit drop as select * from web.catalogo;
  create temp table _web_esperado on commit drop as select * from web_copia.filas_catalogo(v_claves);

  delete from web.catalogo c where not exists (select 1 from _web_esperado e where e.producto_id = c.producto_id);
  delete from web.catalogo c using _web_esperado e
    where c.grupo_slug = e.grupo_slug and c.medida_slug = e.medida_slug and c.producto_id <> e.producto_id;
  perform web_copia.refrescar_grupos(v_claves, null);
  perform web_copia.refrescar_negocio();

  select count(*) into v_filas from web.catalogo;
  select count(*) into v_agregadas from web.catalogo c
    where not exists (select 1 from _web_antes a where a.producto_id = c.producto_id);
  select count(*) into v_quitadas from _web_antes a
    where not exists (select 1 from web.catalogo c where c.producto_id = a.producto_id);
  select count(*) into v_cambiadas from web.catalogo c join _web_antes a using (producto_id)
    where c.actualizado_en is distinct from a.actualizado_en;

  insert into web_copia.revisiones (filas, agregadas, cambiadas, quitadas)
  values (v_filas, v_agregadas, v_cambiadas, v_quitadas);

  drop table _web_antes;
  drop table _web_esperado;

  return jsonb_build_object('filas', v_filas, 'agregadas', v_agregadas, 'cambiadas', v_cambiadas,
                            'quitadas', v_quitadas);
end;
$$;

-- 6. Triggers del sistema hacia la web --------------------------------------------------------------------------------

-- Cualquier error de la copia se guarda y se deja pasar: la venta, el cambio de precio o el guardado del producto
-- siguen. La reconstrucción nocturna corrige lo que haya quedado mal.
create or replace function web_copia.registrar_error(p_origen text, p_mensaje text, p_detalle text)
returns void
language sql
set search_path = ''
as $$
  insert into web_copia.errores (origen, mensaje, detalle) values (p_origen, p_mensaje, left(p_detalle, 2000))
$$;

create or replace function web_copia.tg_productos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claves text[];
  v_ids uuid[];
begin
  begin
    if tg_op = 'INSERT' then
      select array_agg(distinct web_copia.clave_grupo(n.familia_id, n.caracteristica, n.marca)) filter (where n.familia_id is not null),
             array_agg(n.id)
        into v_claves, v_ids
      from nuevas n;
    elsif tg_op = 'DELETE' then
      select array_agg(distinct web_copia.clave_grupo(o.familia_id, o.caracteristica, o.marca)) filter (where o.familia_id is not null),
             array_agg(o.id)
        into v_claves, v_ids
      from viejas o;
    else
      -- Solo cuenta si cambió algo que la web muestra o que decide si se publica.
      with cambios as (
        select n.*, o.familia_id as o_familia, o.caracteristica as o_caracteristica, o.marca as o_marca
        from nuevas n join viejas o on o.id = n.id
        where row(n.nombre, n.descripcion, n.codigo, n.categoria_id, n.familia_id, n.caracteristica, n.marca,
                  n.unidad_medida, n.orden_medida, n.imagen_url, n.imagen_subida, n.precio_venta, n.activo,
                  n.por_completar, n.vender_por_fraccion, n.medida_venta, n.precio_por_unidad_medida,
                  n.cantidad_minima_venta, n.web_publicar, n.web_nombre, n.web_destacado,
                  n.stock_actual > 0, n.stock_actual <= greatest(n.stock_minimo, 2), n.remanente_fraccion > 0)
              is distinct from
              row(o.nombre, o.descripcion, o.codigo, o.categoria_id, o.familia_id, o.caracteristica, o.marca,
                  o.unidad_medida, o.orden_medida, o.imagen_url, o.imagen_subida, o.precio_venta, o.activo,
                  o.por_completar, o.vender_por_fraccion, o.medida_venta, o.precio_por_unidad_medida,
                  o.cantidad_minima_venta, o.web_publicar, o.web_nombre, o.web_destacado,
                  o.stock_actual > 0, o.stock_actual <= greatest(o.stock_minimo, 2), o.remanente_fraccion > 0)
      )
      select array_agg(distinct x.clave) filter (where x.clave is not null), array_agg(distinct x.id)
        into v_claves, v_ids
      from (
        select id, case when familia_id is not null
                        then web_copia.clave_grupo(familia_id, caracteristica, marca) end as clave from cambios
        union all
        select id, case when o_familia is not null
                        then web_copia.clave_grupo(o_familia, o_caracteristica, o_marca) end from cambios
      ) x;
    end if;

    perform web_copia.refrescar_grupos(v_claves, v_ids);
  exception when others then
    perform web_copia.registrar_error('productos ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

create trigger trg_web_productos_insert
  after insert on public.productos referencing new table as nuevas
  for each statement execute function web_copia.tg_productos();
create trigger trg_web_productos_update
  after update on public.productos referencing old table as viejas new table as nuevas
  for each statement execute function web_copia.tg_productos();
create trigger trg_web_productos_delete
  after delete on public.productos referencing old table as viejas
  for each statement execute function web_copia.tg_productos();

-- Precios por cantidad: refresca los grupos de los productos tocados. Con tablas de transición cada evento necesita
-- su propia función, porque INSERT no tiene `viejas` y DELETE no tiene `nuevas`. Esta es la de UPDATE.
create or replace function web_copia.tg_precios_cantidad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claves text[];
begin
  begin
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca))
      into v_claves
    from public.productos p
    where p.familia_id is not null
      and p.id in (select producto_id from nuevas union select producto_id from viejas);
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error('precios_cantidad ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

create or replace function web_copia.tg_precios_cantidad_ins()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_claves text[];
begin
  begin
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca)) into v_claves
    from public.productos p where p.familia_id is not null and p.id in (select producto_id from nuevas);
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error('precios_cantidad ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end $$;

create or replace function web_copia.tg_precios_cantidad_del()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_claves text[];
begin
  begin
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca)) into v_claves
    from public.productos p where p.familia_id is not null and p.id in (select producto_id from viejas);
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error('precios_cantidad ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end $$;

create trigger trg_web_precios_cantidad_insert
  after insert on public.precios_cantidad referencing new table as nuevas
  for each statement execute function web_copia.tg_precios_cantidad_ins();
create trigger trg_web_precios_cantidad_update
  after update on public.precios_cantidad referencing old table as viejas new table as nuevas
  for each statement execute function web_copia.tg_precios_cantidad();
create trigger trg_web_precios_cantidad_delete
  after delete on public.precios_cantidad referencing old table as viejas
  for each statement execute function web_copia.tg_precios_cantidad_del();

-- Categorías y familias: un cambio de nombre o de imagen se ve en todas sus filas.
create or replace function web_copia.tg_categorias_familias()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claves text[];
begin
  begin
    select array_agg(distinct web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca))
      into v_claves
    from public.productos p
    where p.familia_id is not null
      and ((tg_table_name = 'categorias_producto' and p.categoria_id in (select id from nuevas))
        or (tg_table_name = 'producto_familias' and p.familia_id in (select id from nuevas)));
    perform web_copia.refrescar_grupos(v_claves, null);
  exception when others then
    perform web_copia.registrar_error(tg_table_name || ' ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

create trigger trg_web_categorias
  after update on public.categorias_producto referencing new table as nuevas
  for each statement execute function web_copia.tg_categorias_familias();
create trigger trg_web_familias
  after update on public.producto_familias referencing new table as nuevas
  for each statement execute function web_copia.tg_categorias_familias();

create or replace function web_copia.tg_negocio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform web_copia.refrescar_negocio();
  exception when others then
    perform web_copia.registrar_error('configuracion_negocio ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

create trigger trg_web_negocio
  after insert or update on public.configuracion_negocio
  for each statement execute function web_copia.tg_negocio();

-- 7. Permisos ---------------------------------------------------------------------------------------------------------

-- Nadie fuera del dueño (postgres) ejecuta las funciones de la copia ni lee el esquema privado.
revoke all on all tables in schema web_copia from public, anon, authenticated, service_role;
revoke all on all sequences in schema web_copia from public, anon, authenticated, service_role;
revoke execute on all functions in schema web_copia from public, anon, authenticated, service_role;

-- El esquema web: lectura para la clave pública y para el sistema; nadie escribe salvo la copia.
grant usage on schema web to anon, authenticated, service_role;
revoke all on all tables in schema web from public, anon, authenticated, service_role;
grant select on web.catalogo, web.negocio to anon, authenticated, service_role;

alter table web.catalogo enable row level security;
alter table web.negocio enable row level security;
create policy catalogo_lectura_publica on web.catalogo for select to anon, authenticated using (true);
create policy negocio_lectura_publica on web.negocio for select to anon, authenticated using (true);

-- Que las tablas y funciones nuevas del esquema web no nazcan con permisos para nadie.
alter default privileges in schema web revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema web revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges in schema web_copia revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema web_copia revoke execute on functions from public, anon, authenticated, service_role;

-- El rol anónimo sale del esquema public: ni tablas ni secuencias. Las políticas RLS ya lo dejaban sin filas; esto
-- quita el permiso mismo, para que una política mal escrita en el futuro no baste para filtrar datos.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on function public.fn_proteger_campos_web() from anon;
-- Las tablas y secuencias que se creen después en public tampoco le dan permisos a anon.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

-- 8. Primera carga y tarea nocturna -----------------------------------------------------------------------------------

select web_copia.reconstruir_catalogo();

select cron.schedule('web-reconstruir-catalogo', '30 8 * * *', $$select web_copia.reconstruir_catalogo()$$);

-- Para deshacer (en este orden):
--   select cron.unschedule('web-reconstruir-catalogo');
--   drop trigger trg_web_productos_insert on public.productos; (y los demás trg_web_*, trg_proteger_campos_web)
--   drop schema web cascade; drop schema web_copia cascade;
--   drop function public.fn_proteger_campos_web();
--   alter table public.productos drop column web_publicar, drop column web_nombre, drop column web_destacado;
--   alter table public.configuracion_negocio drop column horario_atencion, drop column redes_sociales;
--   grant select, insert, update, delete on all tables in schema public to anon;  -- solo si de verdad hiciera falta
