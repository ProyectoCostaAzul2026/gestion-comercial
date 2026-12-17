-- Kits (mejoras 17-dic): un nombre para varios productos que se compran juntos, por ejemplo "Instalación de una
-- lámpara" con la lámpara, el cable, la caja, los tornillos y la cinta. Sirven para vender más en cada pedido.
--
-- Reglas:
-- - Un kit no tiene precio propio ni descuento. Al agregarlo, en caja o en la tienda, cada producto entra como una
--   línea normal con su cantidad, y se cobra con las reglas de siempre (precio normal, promoción, lista del cliente o
--   precio por cantidad). Así un kit nunca cobra de menos ni de más, y las ventas y los pedidos web no cambian.
-- - Solo un administrador crea, cambia o elimina kits (guardar_kit, eliminar_kit). Las vendedoras solo los leen.
-- - Un kit se ve en la tienda solo si está activo, marcado para la tienda y todos sus productos están activos. La
--   tienda además lo esconde si alguno de sus productos no está en su catálogo.
-- - web.kits es la copia pública: nombre, descripción, foto y productos con cantidad. Sin costos ni existencias.
--
-- Requiere el esquema web y sql/catalogo_al_instante.sql (web_copia.marcar_cambio_tienda). Deshacer: ver el final.

begin;

-- 1. Tablas del sistema
create table if not exists public.kits (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  descripcion text check (descripcion is null or length(descripcion) <= 1000),
  imagen_url text check (imagen_url is null or (imagen_url like 'https://%' and length(imagen_url) <= 500)),
  activo boolean not null default true,
  publicado_web boolean not null default false,
  orden integer not null default 0,
  creado_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.kits is
  'Kits: varios productos que se agregan juntos. Sin precio propio. Se escriben solo con guardar_kit y eliminar_kit.';

create table if not exists public.kit_productos (
  kit_id uuid not null references public.kits (id) on delete cascade,
  producto_id uuid not null references public.productos (id) on delete cascade,
  cantidad integer not null check (cantidad between 1 and 999),
  orden integer not null default 0,
  primary key (kit_id, producto_id)
);
comment on table public.kit_productos is 'Productos de un kit, con la cantidad que se agrega de cada uno.';
create index if not exists kit_productos_producto_idx on public.kit_productos (producto_id);

alter table public.kits enable row level security;
alter table public.kit_productos enable row level security;
drop policy if exists kits_lectura on public.kits;
create policy kits_lectura on public.kits for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists kit_productos_lectura on public.kit_productos;
create policy kit_productos_lectura on public.kit_productos
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on public.kits, public.kit_productos from anon, authenticated;
grant select on public.kits, public.kit_productos to authenticated;

-- 2. Guardar y eliminar (administrador)
create or replace function public.guardar_kit(
  p_id uuid, p_nombre text, p_descripcion text, p_imagen_url text, p_activo boolean, p_publicado_web boolean,
  p_orden integer, p_productos jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_id uuid := p_id;
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_nombre_antes text;
  v_slug text;
  v_base text;
  v_n integer := 1;
  v_elem jsonb;
  v_producto record;
  v_cantidad integer;
  v_ids uuid[] := '{}';
  v_productos jsonb := coalesce(p_productos, '[]'::jsonb);
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario_id and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los kits';
  end if;
  if length(v_nombre) = 0 or length(v_nombre) > 80 then
    raise exception 'Escribe el nombre del kit (máximo 80 letras)';
  end if;
  if p_descripcion is not null and length(p_descripcion) > 1000 then
    raise exception 'La descripción puede tener máximo 1000 letras';
  end if;
  if nullif(trim(p_imagen_url), '') is not null
     and (trim(p_imagen_url) not like 'https://%' or length(trim(p_imagen_url)) > 500) then
    raise exception 'La foto debe ser un enlace que empiece por https://';
  end if;
  if jsonb_typeof(v_productos) <> 'array' or jsonb_array_length(v_productos) = 0 then
    raise exception 'Agrega al menos un producto al kit';
  end if;
  if jsonb_array_length(v_productos) > 30 then
    raise exception 'Un kit puede tener máximo 30 productos';
  end if;

  -- Revisa todos los productos antes de escribir
  for v_elem in select * from jsonb_array_elements(v_productos) loop
    select id, nombre, activo into v_producto from public.productos where id = (v_elem->>'producto_id')::uuid;
    if not found then
      raise exception 'Producto no encontrado: %', v_elem->>'producto_id';
    end if;
    -- Un kit pausado puede guardar productos desactivados (así se puede pausar); uno activo, no
    if not v_producto.activo and coalesce(p_activo, true) then
      raise exception '"%" está desactivado: quítalo del kit o pausa el kit', v_producto.nombre;
    end if;
    if v_producto.id = any (v_ids) then
      raise exception '"%" aparece dos veces en el kit', v_producto.nombre;
    end if;
    v_ids := v_ids || v_producto.id;
    v_cantidad := case when (v_elem->>'cantidad') ~ '^[0-9]{1,3}$' then (v_elem->>'cantidad')::integer end;
    if v_cantidad is null or v_cantidad < 1 then
      raise exception 'La cantidad de "%" debe ser un número entero entre 1 y 999', v_producto.nombre;
    end if;
  end loop;

  -- La dirección en la tienda sale del nombre; si otro kit ya la usa, se le agrega un número
  if v_id is not null then
    select nombre, slug into v_nombre_antes, v_slug from public.kits where id = v_id;
    if not found then
      raise exception 'El kit ya no existe';
    end if;
  end if;
  if v_id is null or v_nombre_antes is distinct from v_nombre then
    v_base := left(web_copia.slug(v_nombre), 70);
    v_slug := v_base;
    while exists (select 1 from public.kits where slug = v_slug and id is distinct from v_id) loop
      v_n := v_n + 1;
      v_slug := v_base || '-' || v_n;
    end loop;
  end if;

  if v_id is null then
    insert into public.kits (nombre, slug, descripcion, imagen_url, activo, publicado_web, orden, creado_por)
    values (v_nombre, v_slug, nullif(trim(p_descripcion), ''), nullif(trim(p_imagen_url), ''), coalesce(p_activo, true),
            coalesce(p_publicado_web, false), coalesce(p_orden, 0), v_usuario_id)
    returning id into v_id;
  else
    update public.kits
       set nombre = v_nombre, slug = v_slug, descripcion = nullif(trim(p_descripcion), ''),
           imagen_url = nullif(trim(p_imagen_url), ''), activo = coalesce(p_activo, true),
           publicado_web = coalesce(p_publicado_web, false), orden = coalesce(p_orden, 0), updated_at = now()
     where id = v_id;
  end if;

  delete from public.kit_productos where kit_id = v_id and not (producto_id = any (v_ids));
  insert into public.kit_productos (kit_id, producto_id, cantidad, orden)
  select v_id, (e.valor->>'producto_id')::uuid, (e.valor->>'cantidad')::integer, e.n::integer
  from jsonb_array_elements(v_productos) with ordinality as e(valor, n)
  on conflict (kit_id, producto_id) do update set cantidad = excluded.cantidad, orden = excluded.orden
  where (public.kit_productos.cantidad, public.kit_productos.orden) is distinct from (excluded.cantidad, excluded.orden);

  return v_id;
end;
$$;

create or replace function public.eliminar_kit(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los kits';
  end if;
  delete from public.kits where id = p_id;
end;
$$;

revoke all on function public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb) from public, anon;
revoke all on function public.eliminar_kit(uuid) from public, anon;
grant execute on function public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb) to authenticated, service_role;
grant execute on function public.eliminar_kit(uuid) to authenticated, service_role;

-- 3. Copia pública para la tienda
create table if not exists web.kits (
  kit_id uuid primary key,
  slug text not null unique,
  nombre text not null,
  descripcion text,
  imagen_url text,
  componentes jsonb not null,
  orden integer not null default 0,
  actualizado_en timestamptz not null default now()
);
comment on table web.kits is
  'Kits que la tienda muestra: productos y cantidades (componentes: [{producto_id, cantidad}]). La copia la escribe la base.';
alter table web.kits enable row level security;
drop policy if exists kits_lectura_publica on web.kits;
create policy kits_lectura_publica on web.kits for select to anon, authenticated using (true);
revoke all on web.kits from anon, authenticated;
grant select on web.kits to anon, authenticated;

create or replace function web_copia.refrescar_kit(p_kit_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  delete from web.kits where kit_id = p_kit_id;
  insert into web.kits (kit_id, slug, nombre, descripcion, imagen_url, componentes, orden, actualizado_en)
  select k.id, k.slug, k.nombre, k.descripcion, k.imagen_url, c.componentes, k.orden, now()
  from public.kits k
  cross join lateral (
    select jsonb_agg(jsonb_build_object('producto_id', kp.producto_id, 'cantidad', kp.cantidad)
                     order by kp.orden, kp.producto_id) as componentes,
           bool_and(p.activo) as todos_activos
    from public.kit_productos kp
    join public.productos p on p.id = kp.producto_id
    where kp.kit_id = k.id
  ) c
  where k.id = p_kit_id and k.activo and k.publicado_web and c.componentes is not null and c.todos_activos;
end;
$$;

create or replace function web_copia.tg_kits()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    if tg_table_name = 'kits' then
      perform web_copia.refrescar_kit(coalesce(new.id, old.id));
    else
      perform web_copia.refrescar_kit(coalesce(new.kit_id, old.kit_id));
      if tg_op = 'UPDATE' and new.kit_id <> old.kit_id then
        perform web_copia.refrescar_kit(old.kit_id);
      end if;
    end if;
  exception when others then
    perform web_copia.registrar_error('kits ' || tg_op, sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

-- Si se desactiva un producto, sus kits salen de la tienda (y vuelven si se activa)
create or replace function web_copia.tg_kits_producto()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_kit uuid;
begin
  begin
    for v_kit in select kit_id from public.kit_productos where producto_id = new.id loop
      perform web_copia.refrescar_kit(v_kit);
    end loop;
  exception when others then
    perform web_copia.registrar_error('kits producto', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;

revoke all on function web_copia.refrescar_kit(uuid) from public, anon, authenticated;
revoke all on function web_copia.tg_kits() from public, anon, authenticated;
revoke all on function web_copia.tg_kits_producto() from public, anon, authenticated;

drop trigger if exists trg_web_kits on public.kits;
create trigger trg_web_kits after insert or update or delete on public.kits
  for each row execute function web_copia.tg_kits();
drop trigger if exists trg_web_kit_productos on public.kit_productos;
create trigger trg_web_kit_productos after insert or update or delete on public.kit_productos
  for each row execute function web_copia.tg_kits();
drop trigger if exists trg_web_kits_producto on public.productos;
create trigger trg_web_kits_producto after update of activo on public.productos
  for each row when (old.activo is distinct from new.activo) execute function web_copia.tg_kits_producto();

-- 4. Catálogo al instante: un cambio en web.kits también avisa a la tienda, con la etiqueta 'catalogo'
--    (solo cambia la primera línea de la función: se agrega 'kits')
create or replace function web_copia.marcar_cambio_tienda()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_etiqueta text := case tg_table_name when 'catalogo' then 'catalogo' when 'kits' then 'catalogo' when 'negocio' then 'negocio' end;
  v_url text;
begin
  if v_etiqueta is null or not exists (select 1 from cambiadas) then
    return null;
  end if;

  insert into web.cambios_catalogo as c (etiqueta, cambiado_en) values (v_etiqueta, now())
  on conflict (etiqueta) do update set cambiado_en = excluded.cambiado_en;

  -- Un solo aviso por transacción y etiqueta (la copia hace varias sentencias seguidas)
  if current_setting('web_copia.aviso_' || v_etiqueta, true) = '1' then
    return null;
  end if;
  perform set_config('web_copia.aviso_' || v_etiqueta, '1', true);

  begin
    if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then
      return null;
    end if;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'tienda_aviso_url' limit 1$q$
      into v_url;
    if v_url is null or v_url not like 'https://%' then
      return null;
    end if;
    -- pg_net manda la petición después de confirmar la transacción, cuando la tienda ya puede leer la hora nueva
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
      using v_url, '{}'::jsonb, jsonb_build_object('Content-Type', 'application/json');
  exception when others then
    raise warning 'No se pudo avisar a la tienda del cambio de %: %', v_etiqueta, sqlerrm;
  end;
  return null;
end;
$function$;

drop trigger if exists trg_tienda_kits_ins on web.kits;
create trigger trg_tienda_kits_ins after insert on web.kits
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
drop trigger if exists trg_tienda_kits_upd on web.kits;
create trigger trg_tienda_kits_upd after update on web.kits
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
drop trigger if exists trg_tienda_kits_del on web.kits;
create trigger trg_tienda_kits_del after delete on web.kits
  referencing old table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();

commit;

-- Deshacer (en este orden):
-- begin;
-- drop trigger if exists trg_web_kits_producto on public.productos;
-- drop table if exists web.kits;
-- drop function if exists web_copia.tg_kits_producto();
-- drop function if exists web_copia.tg_kits();
-- drop function if exists web_copia.refrescar_kit(uuid);
-- drop function if exists public.guardar_kit(uuid, text, text, text, boolean, boolean, integer, jsonb);
-- drop function if exists public.eliminar_kit(uuid);
-- drop table if exists public.kit_productos;
-- drop table if exists public.kits;
-- -- y en web_copia.marcar_cambio_tienda, quitar "when 'kits' then 'catalogo'" de la primera línea
-- commit;
