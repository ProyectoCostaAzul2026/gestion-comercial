-- Mapa del local (21-dic-2026): plantas, estructura y ubicaciones de la ferretería, y dónde está cada producto.
--
-- Coordenadas en metros. x va a lo largo del frente (0 = esquina izquierda vista desde la calle), y hacia el fondo (0 =
-- fachada), z hacia arriba desde el piso de cada planta. El visor 3D (src/components/modulos/mapa-3d.tsx) dibuja la
-- estructura (muros, puertas, escaleras, columnas) y las ubicaciones (zona › mueble › nivel › casilla).
--
-- Códigos: ZONA-SUBZONA-MUEBLE-NIVEL-CASILLA (ALM-A-E01-N3-C2). El nivel 1 es el de abajo y la casilla 1 la primera de la
-- izquierda, parado de frente al mueble. Un nivel o una casilla no guarda posición: sale del mueble, de su frente y del
-- número de casillas, así que al mover un mueble se mueve todo lo que tiene.
--
-- Un producto puede estar en varias ubicaciones (por ejemplo en el almacén y en la bodega): producto_ubicaciones. Las
-- que se asignan por inferencia o desde el video quedan «por confirmar» hasta que una persona revisa el producto. El texto
-- productos.ubicacion (lo que ya muestran Ventas y Conteo) se llena solo con la ruta de esas ubicaciones.
--
-- Estado: preparado; se aplica en la base real con el sí de Luis. Deshacer: ver el final.

begin;

-- 1. Plantas
create table if not exists public.mapa_plantas (
  id text primary key check (id ~ '^P[0-9]$'),
  nombre text not null check (length(trim(nombre)) between 2 and 40),
  nivel smallint not null unique check (nivel between 0 and 9),
  ancho_m numeric(5,2) not null check (ancho_m > 0 and ancho_m <= 100),
  fondo_m numeric(5,2) not null check (fondo_m > 0 and fondo_m <= 100),
  altura_m numeric(4,2) not null default 3 check (altura_m between 2 and 8),
  -- Parte del edificio que tiene piso en esta planta (un mezanine o una bodega solo atrás); null = todo
  piso_x numeric(5,2),
  piso_y numeric(5,2),
  piso_ancho numeric(5,2) check (piso_ancho is null or piso_ancho > 0),
  piso_fondo numeric(5,2) check (piso_fondo is null or piso_fondo > 0),
  constraint mapa_plantas_piso_completo check (
    (piso_x is null and piso_y is null and piso_ancho is null and piso_fondo is null)
    or (piso_x is not null and piso_y is not null and piso_ancho is not null and piso_fondo is not null))
);

-- 2. Estructura: lo que da forma al local y no guarda mercancía
create table if not exists public.mapa_estructura (
  id uuid primary key default gen_random_uuid(),
  planta_id text not null references public.mapa_plantas(id) on delete cascade,
  tipo text not null check (tipo in ('muro', 'puerta', 'escalera', 'columna', 'ventana', 'baranda')),
  nombre text check (nombre is null or length(trim(nombre)) between 1 and 60),
  x numeric(6,2) not null,
  y numeric(6,2) not null,
  ancho numeric(6,2) not null check (ancho > 0),
  fondo numeric(6,2) not null check (fondo > 0),
  alto numeric(5,2) not null default 0.1 check (alto >= 0),
  rotacion numeric(6,2) not null default 0,
  -- Escalera: a qué planta lleva
  destino_planta_id text references public.mapa_plantas(id) on delete set null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_mapa_estructura_planta on public.mapa_estructura (planta_id);
create index if not exists idx_mapa_estructura_destino on public.mapa_estructura (destino_planta_id);

-- 3. Ubicaciones: zona › mueble › nivel › casilla
create table if not exists public.ubicaciones (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$'),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  tipo text not null check (tipo in ('zona', 'estante', 'gondola', 'vitrina', 'mostrador', 'rack', 'cajonera', 'exhibidor',
                                      'pared', 'piso', 'canasta', 'nivel', 'casilla')),
  area text not null check (area in ('almacen', 'bodega')),
  planta_id text not null references public.mapa_plantas(id),
  padre_id uuid references public.ubicaciones(id) on delete cascade,
  -- Posición en el modelo (zonas y muebles). Niveles y casillas la toman del mueble que los contiene.
  x numeric(6,2),
  y numeric(6,2),
  z numeric(5,2) not null default 0 check (z >= 0),
  ancho numeric(6,2) check (ancho is null or ancho > 0),
  fondo numeric(6,2) check (fondo is null or fondo > 0),
  alto numeric(5,2) check (alto is null or alto >= 0),
  rotacion numeric(6,2) not null default 0,
  -- Mueble: hacia dónde mira (define cuál es la casilla 1), cómo está armado y su color, para dibujarlo
  frente text check (frente in ('fachada', 'fondo', 'izquierda', 'derecha')),
  cuerpo text check (cuerpo in ('abierto', 'cerrado', 'vitrina', 'cajonera', 'gondola', 'mesa', 'panel', 'repisa', 'tubos',
                                'carretes', 'canasta', 'colgado', 'piso')),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- Nivel: qué hay sobre el entrepaño y en cuántas casillas se divide
  forma text check (forma in ('entrepano', 'casillas', 'gavetas', 'bandeja', 'cajones', 'vidrio', 'ganchos', 'tubos',
                              'carretes', 'canasta')),
  columnas smallint not null default 1 check (columnas between 1 and 40),
  -- Nivel: su número; casilla: su columna, de izquierda a derecha
  orden integer not null default 0,
  descripcion text check (descripcion is null or length(descripcion) <= 300),
  -- Foto del mueble en el bucket privado «mapa»
  foto text check (foto is null or foto ~ '^[A-Za-z0-9_./-]{3,120}$'),
  -- De aquí sale el recorrido «¿Dónde está?» cuando no se elige otro punto (uno solo en todo el mapa)
  es_partida boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint ubicaciones_xy_juntas check ((x is null) = (y is null)),
  constraint ubicaciones_no_propio_padre check (padre_id is distinct from id)
);
create index if not exists idx_ubicaciones_padre on public.ubicaciones (padre_id);
create index if not exists idx_ubicaciones_planta on public.ubicaciones (planta_id);
create unique index if not exists idx_ubicaciones_partida on public.ubicaciones (es_partida) where es_partida;

-- Al marcar un punto de partida se quita el anterior
create or replace function public.una_sola_partida()
returns trigger language plpgsql set search_path to '' as $$
begin
  update public.ubicaciones set es_partida = false where es_partida and id <> new.id;
  return new;
end;
$$;
drop trigger if exists trg_ubicaciones_partida on public.ubicaciones;
create trigger trg_ubicaciones_partida before insert or update of es_partida on public.ubicaciones
  for each row when (new.es_partida) execute function public.una_sola_partida();

create or replace function public.tocar_actualizado_en()
returns trigger language plpgsql set search_path to '' as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;
drop trigger if exists trg_ubicaciones_actualizado on public.ubicaciones;
create trigger trg_ubicaciones_actualizado before update on public.ubicaciones
  for each row execute function public.tocar_actualizado_en();

-- 4. Dónde está cada producto
create table if not exists public.producto_ubicaciones (
  producto_id uuid not null references public.productos(id) on delete cascade,
  ubicacion_id uuid not null references public.ubicaciones(id) on delete cascade,
  estado text not null default 'confirmada' check (estado in ('por_confirmar', 'confirmada')),
  origen text not null default 'manual' check (origen in ('manual', 'video', 'inferida')),
  asignado_por uuid references public.profiles(id) on delete set null,
  asignado_en timestamptz not null default now(),
  primary key (producto_id, ubicacion_id)
);
create index if not exists idx_producto_ubicaciones_ubicacion on public.producto_ubicaciones (ubicacion_id);
create index if not exists idx_producto_ubicaciones_asignado_por on public.producto_ubicaciones (asignado_por);

-- 5. Ruta legible de una ubicación: «Almacén › Pasillo A › Estante 3 › Nivel 2 › Casilla 4»
create or replace function public.ruta_ubicacion(p_id uuid)
returns text language sql stable set search_path to '' as $$
  with recursive arriba as (
    select u.id, u.padre_id, u.nombre, 0 as profundidad from public.ubicaciones u where u.id = p_id
    union all
    select u.id, u.padre_id, u.nombre, a.profundidad + 1
    from public.ubicaciones u join arriba a on u.id = a.padre_id
    where a.profundidad < 10
  )
  select string_agg(nombre, ' › ' order by profundidad desc) from arriba;
$$;

-- Texto de productos.ubicacion, corto para que quepa en una línea de la venta: «ALM-A-E03-N2-C4 Estante 3, nivel 2, casilla 4»
-- (sin las zonas, que ya van en el código). Primero el almacén; si hay varias, separadas con « / ».
create or replace function public.texto_ubicaciones_producto(p_producto_id uuid)
returns text language sql stable set search_path to '' as $$
  with recursive arriba as (
    select u.id as hoja, u.area, u.codigo, u.padre_id, u.nombre, u.tipo, 0 as profundidad
    from public.producto_ubicaciones pu join public.ubicaciones u on u.id = pu.ubicacion_id
    where pu.producto_id = p_producto_id
    union all
    select a.hoja, a.area, a.codigo, u.padre_id, u.nombre, u.tipo, a.profundidad + 1
    from public.ubicaciones u join arriba a on u.id = a.padre_id
    where a.profundidad < 10
  ), textos as (
    select area, codigo,
           codigo || ' ' || string_agg(case when tipo in ('nivel', 'casilla') then lower(nombre) else nombre end, ', '
                                       order by profundidad desc) as texto
    from arriba where tipo <> 'zona' or profundidad = 0
    group by hoja, area, codigo
  )
  select string_agg(texto, ' / ' order by area, codigo) from textos;
$$;

-- Mantener productos.ubicacion al día (una sola actualización por sentencia, aunque se asignen miles)
create or replace function public.sincronizar_texto_ubicacion()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  -- Cada evento trae solo sus filas: en un INSERT no existe «viejas» y en un DELETE no existe «nuevas»
  if tg_table_name = 'producto_ubicaciones' and tg_op = 'INSERT' then
    update public.productos p set ubicacion = public.texto_ubicaciones_producto(p.id)
    where p.id in (select producto_id from nuevas);
  elsif tg_table_name = 'producto_ubicaciones' and tg_op = 'DELETE' then
    update public.productos p set ubicacion = public.texto_ubicaciones_producto(p.id)
    where p.id in (select producto_id from viejas);
  elsif tg_table_name = 'producto_ubicaciones' then
    update public.productos p set ubicacion = public.texto_ubicaciones_producto(p.id)
    where p.id in (select producto_id from nuevas union select producto_id from viejas);
  else
    -- ubicaciones con otro nombre, código o padre: los productos de ellas y de todo lo que cuelga de ellas. Mover un mueble
    -- en el plano o cambiar su foto no toca los productos.
    update public.productos p set ubicacion = public.texto_ubicaciones_producto(p.id)
    where p.id in (
      with recursive abajo as (
        select n.id from nuevas n join viejas v on v.id = n.id
        where (n.nombre, n.codigo, n.area, n.tipo) is distinct from (v.nombre, v.codigo, v.area, v.tipo)
           or n.padre_id is distinct from v.padre_id
        union
        select u.id from public.ubicaciones u join abajo a on u.padre_id = a.id
      )
      select pu.producto_id from public.producto_ubicaciones pu where pu.ubicacion_id in (select id from abajo)
    );
  end if;
  return null;
end;
$$;
revoke all on function public.sincronizar_texto_ubicacion() from public, anon, authenticated;

drop trigger if exists trg_texto_ubicacion_insert on public.producto_ubicaciones;
drop trigger if exists trg_texto_ubicacion_update on public.producto_ubicaciones;
drop trigger if exists trg_texto_ubicacion_delete on public.producto_ubicaciones;
create trigger trg_texto_ubicacion_insert after insert on public.producto_ubicaciones
  referencing new table as nuevas for each statement execute function public.sincronizar_texto_ubicacion();
create trigger trg_texto_ubicacion_update after update on public.producto_ubicaciones
  referencing new table as nuevas old table as viejas for each statement execute function public.sincronizar_texto_ubicacion();
create trigger trg_texto_ubicacion_delete after delete on public.producto_ubicaciones
  referencing old table as viejas for each statement execute function public.sincronizar_texto_ubicacion();
drop trigger if exists trg_texto_ubicacion_renombrar on public.ubicaciones;
create trigger trg_texto_ubicacion_renombrar after update on public.ubicaciones
  referencing new table as nuevas old table as viejas for each statement execute function public.sincronizar_texto_ubicacion();

-- 6. Asignar las ubicaciones de un producto (reemplaza las que tenía). Lo que elige una persona queda confirmado; con
--    p_confirmar también se confirman las que estaban «por confirmar» (al terminar la revisión del producto).
create or replace function public.asignar_ubicaciones_producto(p_producto_id uuid, p_ubicaciones uuid[], p_confirmar boolean default false)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_ids uuid[] := coalesce(p_ubicaciones, '{}');
begin
  if (select auth.uid()) is null or not public.personal_activo() then
    raise exception 'Solo el personal activo asigna ubicaciones' using errcode = '42501';
  end if;
  if not exists (select 1 from public.productos where id = p_producto_id) then
    raise exception 'Producto no encontrado';
  end if;
  if cardinality(v_ids) > 10 then
    raise exception 'Máximo 10 ubicaciones por producto';
  end if;
  if exists (select 1 from unnest(v_ids) i where not exists (select 1 from public.ubicaciones u where u.id = i and u.activo)) then
    raise exception 'Una de las ubicaciones no existe o está desactivada';
  end if;

  delete from public.producto_ubicaciones where producto_id = p_producto_id and not (ubicacion_id = any (v_ids));
  insert into public.producto_ubicaciones (producto_id, ubicacion_id, estado, origen, asignado_por)
  select p_producto_id, i, 'confirmada', 'manual', (select auth.uid()) from unnest(v_ids) i
  on conflict (producto_id, ubicacion_id) do update
    set estado = case when p_confirmar then 'confirmada' else public.producto_ubicaciones.estado end,
        asignado_por = case when p_confirmar and public.producto_ubicaciones.estado <> 'confirmada'
                            then excluded.asignado_por else public.producto_ubicaciones.asignado_por end,
        asignado_en = case when p_confirmar and public.producto_ubicaciones.estado <> 'confirmada'
                           then now() else public.producto_ubicaciones.asignado_en end;
  return cardinality(v_ids);
end;
$$;
revoke all on function public.asignar_ubicaciones_producto(uuid, uuid[], boolean) from public, anon;
grant execute on function public.asignar_ubicaciones_producto(uuid, uuid[], boolean) to authenticated, service_role;

-- 6b. Lo mismo, parado frente al mueble: confirmar, agregar, mover o quitar los productos de una ubicación (y de todo lo
--     que cuelga de ella). Al confirmar sin lista, se confirma todo lo que estaba por confirmar ahí.
create or replace function public.gestionar_productos_ubicacion(p_ubicacion_id uuid, p_accion text, p_productos uuid[] default null,
                                                                p_destino uuid default null)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rama uuid[];
  v_n integer := 0;
begin
  if v_uid is null or not public.personal_activo() then
    raise exception 'Solo el personal activo cambia las ubicaciones' using errcode = '42501';
  end if;
  if p_accion is null or p_accion not in ('confirmar', 'agregar', 'mover', 'quitar') then
    raise exception 'Acción no válida';
  end if;
  if p_accion <> 'confirmar' and coalesce(cardinality(p_productos), 0) = 0 then
    raise exception 'Elige al menos un producto';
  end if;
  if cardinality(p_productos) > 500 then
    raise exception 'Máximo 500 productos a la vez';
  end if;
  if not exists (select 1 from public.ubicaciones where id = p_ubicacion_id and activo) then
    raise exception 'La ubicación no existe o está desactivada';
  end if;

  if p_accion = 'agregar' then
    if exists (select 1 from unnest(p_productos) i where not exists (select 1 from public.productos p where p.id = i)) then
      raise exception 'Producto no encontrado';
    end if;
    if exists (select 1 from public.producto_ubicaciones where producto_id = any (p_productos) and ubicacion_id <> p_ubicacion_id
               group by producto_id having count(*) >= 10) then
      raise exception 'Máximo 10 ubicaciones por producto';
    end if;
    insert into public.producto_ubicaciones (producto_id, ubicacion_id, estado, origen, asignado_por)
    select distinct i, p_ubicacion_id, 'confirmada', 'manual', v_uid from unnest(p_productos) i
    on conflict (producto_id, ubicacion_id) do update
      set estado = 'confirmada', asignado_por = excluded.asignado_por, asignado_en = now();
    get diagnostics v_n = row_count;
    return v_n;
  end if;

  with recursive rama as (
    select id from public.ubicaciones where id = p_ubicacion_id
    union
    select u.id from public.ubicaciones u join rama r on u.padre_id = r.id
  )
  select array_agg(id) into v_rama from rama;

  if p_accion = 'confirmar' then
    update public.producto_ubicaciones
    set estado = 'confirmada', asignado_por = v_uid, asignado_en = now()
    where ubicacion_id = any (v_rama) and estado = 'por_confirmar' and (p_productos is null or producto_id = any (p_productos));
    get diagnostics v_n = row_count;
    return v_n;
  end if;

  if p_accion = 'mover' then
    if p_destino is null or not exists (select 1 from public.ubicaciones where id = p_destino and activo) then
      raise exception 'Elige a dónde se mueven';
    end if;
    -- Solo se mueve lo que de verdad está aquí
    select array_agg(distinct producto_id) into p_productos
    from public.producto_ubicaciones where ubicacion_id = any (v_rama) and producto_id = any (p_productos);
    if p_productos is null then return 0; end if;
  end if;

  delete from public.producto_ubicaciones
  where ubicacion_id = any (v_rama) and producto_id = any (p_productos) and ubicacion_id is distinct from p_destino;
  get diagnostics v_n = row_count;
  if p_accion = 'mover' then
    insert into public.producto_ubicaciones (producto_id, ubicacion_id, estado, origen, asignado_por)
    select i, p_destino, 'confirmada', 'manual', v_uid from unnest(p_productos) i
    on conflict (producto_id, ubicacion_id) do update
      set estado = 'confirmada', asignado_por = excluded.asignado_por, asignado_en = now();
    v_n := cardinality(p_productos);
  end if;
  return v_n;
end;
$$;
revoke all on function public.gestionar_productos_ubicacion(uuid, text, uuid[], uuid) from public, anon;
grant execute on function public.gestionar_productos_ubicacion(uuid, text, uuid[], uuid) to authenticated, service_role;
revoke all on function public.ruta_ubicacion(uuid) from public, anon;
grant execute on function public.ruta_ubicacion(uuid) to authenticated, service_role;
revoke all on function public.texto_ubicaciones_producto(uuid) from public, anon;
grant execute on function public.texto_ubicaciones_producto(uuid) to authenticated, service_role;

-- 7. Permisos: con sesión se lee todo; el mapa lo cambia el administrador; las asignaciones, solo la función de arriba
alter table public.mapa_plantas enable row level security;
alter table public.mapa_estructura enable row level security;
alter table public.ubicaciones enable row level security;
alter table public.producto_ubicaciones enable row level security;

-- Los permisos por defecto de Supabase dan todo a anon y authenticated (incluido TRUNCATE, que no pasa por RLS): se quitan
revoke all on public.mapa_plantas, public.mapa_estructura, public.ubicaciones, public.producto_ubicaciones from anon, authenticated, public;
grant select on public.mapa_plantas, public.mapa_estructura, public.ubicaciones, public.producto_ubicaciones to authenticated;
grant insert, update, delete on public.mapa_plantas, public.mapa_estructura, public.ubicaciones to authenticated;
grant all on public.mapa_plantas, public.mapa_estructura, public.ubicaciones, public.producto_ubicaciones to service_role;

drop policy if exists mapa_plantas_leer on public.mapa_plantas;
create policy mapa_plantas_leer on public.mapa_plantas for select to authenticated using (true);
drop policy if exists mapa_plantas_admin on public.mapa_plantas;
create policy mapa_plantas_admin on public.mapa_plantas for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists mapa_estructura_leer on public.mapa_estructura;
create policy mapa_estructura_leer on public.mapa_estructura for select to authenticated using (true);
drop policy if exists mapa_estructura_admin on public.mapa_estructura;
create policy mapa_estructura_admin on public.mapa_estructura for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists ubicaciones_leer on public.ubicaciones;
create policy ubicaciones_leer on public.ubicaciones for select to authenticated using (true);
drop policy if exists ubicaciones_admin on public.ubicaciones;
create policy ubicaciones_admin on public.ubicaciones for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists producto_ubicaciones_leer on public.producto_ubicaciones;
create policy producto_ubicaciones_leer on public.producto_ubicaciones for select to authenticated using (true);

-- Fotos de los muebles: bucket privado (muestran el interior del local). Las ve el personal activo con enlaces firmados que
-- vencen; las sube y las borra el administrador. Si la base no tiene Storage (pruebas locales), se omite.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('mapa', 'mapa', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    drop policy if exists mapa_fotos_leer on storage.objects;
    create policy mapa_fotos_leer on storage.objects for select to authenticated
      using (bucket_id = 'mapa' and (select public.personal_activo()));
    drop policy if exists mapa_fotos_subir on storage.objects;
    create policy mapa_fotos_subir on storage.objects for insert to authenticated
      with check (bucket_id = 'mapa' and (select public.is_admin()));
    drop policy if exists mapa_fotos_reemplazar on storage.objects;
    create policy mapa_fotos_reemplazar on storage.objects for update to authenticated
      using (bucket_id = 'mapa' and (select public.is_admin())) with check (bucket_id = 'mapa' and (select public.is_admin()));
    drop policy if exists mapa_fotos_borrar on storage.objects;
    create policy mapa_fotos_borrar on storage.objects for delete to authenticated
      using (bucket_id = 'mapa' and (select public.is_admin()));
  end if;
end;
$$;

-- 8. Bitácora de borrados, como las demás tablas del negocio (si la bitácora existe)
do $$
declare t text;
begin
  if to_regprocedure('public.fn_bitacora_borrado()') is not null then
    foreach t in array array['ubicaciones', 'producto_ubicaciones', 'mapa_estructura'] loop
      execute format('drop trigger if exists trg_bitacora_borrado on public.%I', t);
      execute format('drop trigger if exists trg_bitacora_vaciado on public.%I', t);
      execute format('create trigger trg_bitacora_borrado after delete on public.%I referencing old table as borradas for each statement execute function public.fn_bitacora_borrado()', t);
      execute format('create trigger trg_bitacora_vaciado after truncate on public.%I for each statement execute function public.fn_bitacora_vaciado()', t);
    end loop;
  end if;
end;
$$;

commit;

-- Deshacer:
-- begin;
-- drop policy if exists mapa_fotos_leer on storage.objects;
-- drop policy if exists mapa_fotos_subir on storage.objects;
-- drop policy if exists mapa_fotos_reemplazar on storage.objects;
-- drop policy if exists mapa_fotos_borrar on storage.objects;
-- (el bucket «mapa» se borra desde el panel de Supabase, después de vaciarlo)
-- drop function if exists public.gestionar_productos_ubicacion(uuid, text, uuid[], uuid);
-- drop function if exists public.asignar_ubicaciones_producto(uuid, uuid[], boolean);
-- drop table if exists public.producto_ubicaciones;
-- drop table if exists public.ubicaciones;
-- drop table if exists public.mapa_estructura;
-- drop table if exists public.mapa_plantas;
-- drop function if exists public.sincronizar_texto_ubicacion();
-- drop function if exists public.texto_ubicaciones_producto(uuid);
-- drop function if exists public.ruta_ubicacion(uuid);
-- drop function if exists public.tocar_actualizado_en();
-- drop function if exists public.una_sola_partida();
-- update public.productos set ubicacion = null where ubicacion is not null; -- solo si antes no había ubicaciones escritas
-- commit;
