-- Cupones de descuento (mejoras 17-dic). Dos clases, las dos creadas y manejadas solo por un administrador:
--
-- - Cupón con código (tipo 'codigo'): el administrador escribe el código, por ejemplo para un evento, y lo reparte
--   impreso. El cliente lo escribe en la tienda web o lo dice en caja.
-- - Cupón automático (tipo 'automatico'): una regla que entrega a cada cliente su propio código cuando pasa algo:
--   'compra_mayor' (compra por encima de un monto), 'primera_compra', 'registro' (se registra en la tienda) o
--   'instalar_app' (instala la app). Los dos primeros funcionan en caja: al terminar la venta, caja pide los cupones
--   que ganó el cliente (emitir_cupones_venta) y los muestra para entregárselos. 'registro' e 'instalar_app' quedan
--   listos pero no se entregan todavía: la tienda aún no tiene registro de clientes ni app (corte "no disponible").
--
-- Reglas de cobro (las mismas de promociones, listas y kits):
-- - Descuento de 1 % a 10 %, solo sobre productos a precio normal y por unidad. Una línea en promoción, con precio por
--   cantidad, con precio de lista o dentro de un kit completo no lleva cupón: nunca se suman dos descuentos.
-- - El precio con cupón es el mismo de un kit con ese porcentaje (public.precio_kit): redondeado a 50 hacia arriba y
--   nunca bajo el costo con IVA; si quedaría bajo el costo, ese producto se cobra a precio normal.
-- - Cada cliente (su celular) usa cada cupón una sola vez. Un código automático es de un solo cliente y un solo uso.
-- - Un pedido cancelado o una venta anulada liberan el uso (un pedido web con la venta anulada lo conserva hasta que se
--   cancela, ver sql/cupones_arreglos.sql). Una venta anulada también anula, si no se han usado, los
--   cupones que esa venta le dio al cliente.
-- - En la tienda los cupones no se anuncian: solo hay un espacio para escribir el código.
--
-- La tienda lee web.cupones, que no tiene los códigos: solo una pista de dos letras, una sal y el resultado de
-- PBKDF2-SHA256 (100.000 vueltas). La tienda compara el código escrito en su servidor. El pedido se vuelve a revisar
-- completo en web_copia.recibir_pedido con los datos de public.cupones.
--
-- Requiere sql/kits_descuento.sql (precio_kit y recibir_pedido con kits). Deshacer: ver el final.

begin;

-- 1. Tablas del sistema (solo administradores las leen; se escriben con las funciones de abajo)
create table if not exists public.cupones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  tipo text not null check (tipo in ('codigo', 'automatico')),
  disparador text check (disparador in ('compra_mayor', 'primera_compra', 'registro', 'instalar_app')),
  codigo text unique check (codigo is null or codigo ~ '^[A-Z0-9]{5,20}$'),
  sal bytea,
  codigo_hash text,
  pista text,
  descuento_pct numeric(4, 1) not null check (descuento_pct between 1 and 10),
  minimo_compra numeric not null default 0 check (minimo_compra >= 0),
  monto_disparo numeric check (monto_disparo is null or monto_disparo > 0),
  dias_vigencia integer check (dias_vigencia is null or dias_vigencia between 1 and 365),
  desde timestamptz,
  hasta timestamptz,
  usos_max integer check (usos_max is null or usos_max >= 1),
  categorias uuid[],
  descripcion text check (descripcion is null or length(descripcion) <= 300),
  activo boolean not null default true,
  creado_por uuid references public.profiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint cupones_tipo_ok check (
    (tipo = 'codigo' and codigo is not null and disparador is null and sal is not null and codigo_hash is not null)
    or (tipo = 'automatico' and codigo is null and disparador is not null and dias_vigencia is not null
        and (disparador <> 'compra_mayor' or monto_disparo is not null))),
  constraint cupones_fechas_ok check (desde is null or hasta is null or desde < hasta)
);
comment on table public.cupones is
  'Cupones: con código (tipo codigo) o reglas que entregan un código a cada cliente (tipo automatico). '
  'Se escriben solo con guardar_cupon y eliminar_cupon.';

create table if not exists public.cupones_emitidos (
  id uuid primary key default gen_random_uuid(),
  cupon_id uuid not null references public.cupones (id) on delete restrict,
  codigo text not null unique check (codigo ~ '^CA[2-9A-HJ-NP-Z]{8}$'),
  sal bytea not null,
  codigo_hash text not null,
  pista text not null,
  telefono text not null check (telefono ~ '^[36][0-9]{9}$'),
  cliente_id uuid references public.clientes (id) on delete set null,
  venta_origen_id uuid references public.ventas (id) on delete set null,
  descuento_pct numeric(4, 1) not null check (descuento_pct between 1 and 10),
  minimo_compra numeric not null default 0,
  categorias uuid[],
  vence timestamptz not null,
  anulado boolean not null default false,
  creado_en timestamptz not null default now()
);
comment on table public.cupones_emitidos is
  'Código propio de un cliente que entregó un cupón automático. Un solo uso, solo con el celular del cliente. '
  'Guarda el porcentaje y el mínimo con que se entregó.';
create unique index if not exists cupones_emitidos_venta_idx on public.cupones_emitidos (cupon_id, venta_origen_id)
  where venta_origen_id is not null;
create index if not exists cupones_emitidos_tel_idx on public.cupones_emitidos (telefono, cupon_id);

create table if not exists public.cupones_usos (
  id uuid primary key default gen_random_uuid(),
  cupon_id uuid not null references public.cupones (id) on delete restrict,
  emitido_id uuid references public.cupones_emitidos (id) on delete restrict,
  telefono text not null,
  pedido_web_id uuid references public.pedidos_web (id) on delete set null,
  venta_id uuid references public.ventas (id) on delete set null,
  descuento numeric not null default 0,
  anulado boolean not null default false,
  creado_en timestamptz not null default now()
);
comment on table public.cupones_usos is
  'Cada vez que un cupón se usa en un pedido web o en caja. Un pedido cancelado o una venta anulada lo marcan anulado.';
-- Una vez por cliente y cupón, y un código automático una sola vez
create unique index if not exists cupones_usos_cliente_idx on public.cupones_usos (cupon_id, telefono)
  where not anulado;
create unique index if not exists cupones_usos_emitido_idx on public.cupones_usos (emitido_id)
  where not anulado and emitido_id is not null;
create index if not exists cupones_usos_pedido_idx on public.cupones_usos (pedido_web_id) where pedido_web_id is not null;
create index if not exists cupones_usos_venta_idx on public.cupones_usos (venta_id) where venta_id is not null;

alter table public.cupones enable row level security;
alter table public.cupones_emitidos enable row level security;
alter table public.cupones_usos enable row level security;
drop policy if exists cupones_admin on public.cupones;
create policy cupones_admin on public.cupones for select to authenticated using ((select public.is_admin()));
drop policy if exists cupones_emitidos_admin on public.cupones_emitidos;
create policy cupones_emitidos_admin on public.cupones_emitidos for select to authenticated
  using ((select public.is_admin()));
drop policy if exists cupones_usos_admin on public.cupones_usos;
create policy cupones_usos_admin on public.cupones_usos for select to authenticated using ((select public.is_admin()));
revoke all on public.cupones, public.cupones_emitidos, public.cupones_usos from anon, authenticated;
grant select on public.cupones, public.cupones_emitidos, public.cupones_usos to authenticated;

-- El pedido web guarda el cupón que usó
alter table public.pedidos_web
  add column if not exists cupon_codigo text,
  add column if not exists cupon_id uuid references public.cupones (id) on delete set null,
  add column if not exists descuento_cupon numeric not null default 0;
comment on column public.pedidos_web.cupon_codigo is 'Código del cupón que usó el pedido (las líneas con cupon = true).';
comment on column public.pedidos_web.descuento_cupon is 'Lo que descontó el cupón (ya restado de subtotal y total).';

-- Buzón: la tienda manda el código escrito
alter table web.pedidos add column if not exists cupon text;
grant insert (cupon) on web.pedidos to anon;

-- 2. Ayudas: código canónico, PBKDF2 y pista
create or replace function web_copia.cupon_canonico(p text)
returns text
language sql
immutable
set search_path to ''
as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), '');
$$;

-- PBKDF2-HMAC-SHA256, 32 bytes, en hexadecimal: igual a crypto.pbkdf2Sync(codigo, sal, vueltas, 32, 'sha256') de Node
create or replace function web_copia.pbkdf2_hex(p_codigo text, p_sal bytea, p_vueltas integer)
returns text
language plpgsql
immutable
set search_path to ''
as $$
declare
  k bytea := convert_to(p_codigo, 'UTF8');
  u bytea;
  t bit(256);
begin
  u := extensions.hmac(p_sal || '\x00000001'::bytea, k, 'sha256');
  t := ('x' || encode(u, 'hex'))::bit(256);
  for i in 2..p_vueltas loop
    u := extensions.hmac(u, k, 'sha256');
    t := t # ('x' || encode(u, 'hex'))::bit(256);
  end loop;
  return (select string_agg(lpad(to_hex(substring(t from g * 8 + 1 for 8)::integer), 2, '0'), '' order by g)
            from generate_series(0, 31) g);
end;
$$;

create or replace function web_copia.pista_cupon(p_codigo text)
returns text
language sql
immutable
set search_path to ''
as $$
  select left(encode(pg_catalog.sha256(convert_to(p_codigo, 'UTF8')), 'hex'), 2);
$$;

revoke all on function web_copia.cupon_canonico(text) from public, anon, authenticated;
revoke all on function web_copia.pbkdf2_hex(text, bytea, integer) from public, anon, authenticated;
revoke all on function web_copia.pista_cupon(text) from public, anon, authenticated;

-- 3. Copia de la tienda
create table if not exists web.cupones (
  id text primary key,
  pista text not null,
  sal text not null,
  hash text not null,
  vueltas integer not null,
  descripcion text,
  descuento_pct numeric not null,
  minimo_compra numeric not null,
  desde timestamptz,
  hasta timestamptz,
  categorias uuid[],
  actualizado_en timestamptz not null default now()
);
comment on table web.cupones is
  'Cupones que se pueden usar hoy, sin el código: pista (2 letras del SHA-256 del código), sal y PBKDF2. '
  'La tienda compara en su servidor el código escrito.';
create index if not exists web_cupones_pista_idx on web.cupones (pista);

create table if not exists web.cupones_excluidos (
  descuento_pct numeric not null,
  producto_id uuid not null,
  primary key (descuento_pct, producto_id)
);
comment on table web.cupones_excluidos is
  'Productos que con ese porcentaje quedarían bajo el costo: el cupón no los toca. Solo los porcentajes en uso.';

alter table web.cupones enable row level security;
alter table web.cupones_excluidos enable row level security;
drop policy if exists cupones_lectura on web.cupones;
create policy cupones_lectura on web.cupones for select to anon using (true);
drop policy if exists cupones_excluidos_lectura on web.cupones_excluidos;
create policy cupones_excluidos_lectura on web.cupones_excluidos for select to anon using (true);
revoke all on web.cupones, web.cupones_excluidos from public, anon, authenticated, service_role;
grant select on web.cupones, web.cupones_excluidos to anon;

-- Excluidos de un porcentaje (todos los productos activos)
create or replace function web_copia.refrescar_cupones_excluidos()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_pct numeric;
begin
  delete from web.cupones_excluidos e
   where not exists (select 1 from web.cupones c where c.descuento_pct = e.descuento_pct);
  for v_pct in select distinct c.descuento_pct from web.cupones c
                where not exists (select 1 from web.cupones_excluidos e where e.descuento_pct = c.descuento_pct)
                  and not exists (select 1 from web.cupones_excluidos e where e.descuento_pct = -c.descuento_pct) loop
    insert into web.cupones_excluidos (descuento_pct, producto_id)
    select v_pct, p.id from public.productos p
     where p.activo and coalesce(p.precio_venta, 0) > 0 and public.precio_kit(p.id, v_pct) >= p.precio_venta;
    -- Marca que el porcentaje ya se calculó aunque no excluya ninguno
    insert into web.cupones_excluidos (descuento_pct, producto_id) values (-v_pct, '00000000-0000-0000-0000-000000000000');
  end loop;
  delete from web.cupones_excluidos e
   where e.descuento_pct < 0 and not exists (select 1 from web.cupones c where c.descuento_pct = -e.descuento_pct);
end;
$$;
revoke all on function web_copia.refrescar_cupones_excluidos() from public, anon, authenticated;

-- Fila de la copia para un cupón con código o un código entregado. Sale si ya no se puede usar.
create or replace function web_copia.refrescar_cupon(p_tipo text, p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id text := p_tipo || '-' || p_id;
begin
  delete from web.cupones where id = v_id;
  if p_tipo = 'c' then
    insert into web.cupones (id, pista, sal, hash, vueltas, descripcion, descuento_pct, minimo_compra, desde, hasta,
                             categorias, actualizado_en)
    select v_id, c.pista, encode(c.sal, 'hex'), c.codigo_hash, 100000, c.descripcion, c.descuento_pct, c.minimo_compra,
           c.desde, c.hasta, c.categorias, now()
      from public.cupones c
     where c.id = p_id and c.tipo = 'codigo' and c.activo and (c.hasta is null or c.hasta > now())
       and (c.usos_max is null
            or (select count(*) from public.cupones_usos u where u.cupon_id = c.id and not u.anulado) < c.usos_max);
  else
    insert into web.cupones (id, pista, sal, hash, vueltas, descripcion, descuento_pct, minimo_compra, desde, hasta,
                             categorias, actualizado_en)
    select v_id, e.pista, encode(e.sal, 'hex'), e.codigo_hash, 100000, c.descripcion, e.descuento_pct, e.minimo_compra,
           null, e.vence, e.categorias, now()
      from public.cupones_emitidos e
      join public.cupones c on c.id = e.cupon_id
     where e.id = p_id and not e.anulado and e.vence > now()
       and not exists (select 1 from public.cupones_usos u where u.emitido_id = e.id and not u.anulado);
  end if;
  perform web_copia.refrescar_cupones_excluidos();
end;
$$;
revoke all on function web_copia.refrescar_cupon(text, uuid) from public, anon, authenticated;

create or replace function web_copia.tg_cupones()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    if tg_table_name = 'cupones' then
      perform web_copia.refrescar_cupon('c', coalesce(new.id, old.id));
    elsif tg_table_name = 'cupones_emitidos' then
      perform web_copia.refrescar_cupon('e', coalesce(new.id, old.id));
    else -- cupones_usos
      perform web_copia.refrescar_cupon('c', coalesce(new.cupon_id, old.cupon_id));
      if coalesce(new.emitido_id, old.emitido_id) is not null then
        perform web_copia.refrescar_cupon('e', coalesce(new.emitido_id, old.emitido_id));
      end if;
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones() from public, anon, authenticated;

drop trigger if exists trg_web_cupones on public.cupones;
create trigger trg_web_cupones after insert or update or delete on public.cupones
  for each row execute function web_copia.tg_cupones();
drop trigger if exists trg_web_cupones_emitidos on public.cupones_emitidos;
create trigger trg_web_cupones_emitidos after insert or update or delete on public.cupones_emitidos
  for each row execute function web_copia.tg_cupones();
drop trigger if exists trg_web_cupones_usos on public.cupones_usos;
create trigger trg_web_cupones_usos after insert or update or delete on public.cupones_usos
  for each row execute function web_copia.tg_cupones();

-- Un cambio de precio, costo, IVA o estado de un producto cambia si un porcentaje lo deja bajo el costo
create or replace function web_copia.tg_cupones_producto()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    delete from web.cupones_excluidos where producto_id = new.id and descuento_pct > 0;
    if new.activo and coalesce(new.precio_venta, 0) > 0 then
      insert into web.cupones_excluidos (descuento_pct, producto_id)
      select x.pct, new.id
        from (select distinct c.descuento_pct as pct from web.cupones c) x
       where public.precio_kit(new.id, x.pct) >= new.precio_venta;
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones producto', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones_producto() from public, anon, authenticated;

drop trigger if exists trg_web_cupones_producto on public.productos;
create trigger trg_web_cupones_producto
  after insert or update of activo, precio_venta, precio_costo_base, tiene_iva, iva_incluido, porcentaje_iva
  on public.productos
  for each row
  execute function web_copia.tg_cupones_producto();

-- 4. Guardar, eliminar y anular (administrador)
create or replace function public.guardar_cupon(
  p_id uuid, p_nombre text, p_tipo text, p_disparador text, p_codigo text, p_descuento_pct numeric,
  p_minimo_compra numeric, p_monto_disparo numeric, p_dias_vigencia integer, p_desde timestamptz,
  p_hasta timestamptz, p_usos_max integer, p_categorias uuid[], p_descripcion text, p_activo boolean)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_id uuid := p_id;
  v_antes public.cupones%rowtype;
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_codigo text := web_copia.cupon_canonico(p_codigo);
  v_sal bytea;
  v_cats uuid[] := case when cardinality(p_categorias) > 0 then p_categorias end;
begin
  if v_usuario is null then
    raise exception 'No autenticado';
  end if;
  if not exists (select 1 from public.profiles where id = v_usuario and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los cupones';
  end if;
  if length(v_nombre) = 0 or length(v_nombre) > 80 then
    raise exception 'Escribe el nombre del cupón (máximo 80 letras)';
  end if;
  if p_tipo is null or p_tipo not in ('codigo', 'automatico') then
    raise exception 'Elige si el cupón lleva código o se entrega solo';
  end if;
  if p_descuento_pct is null or p_descuento_pct < 1 or p_descuento_pct > 10 or p_descuento_pct <> round(p_descuento_pct, 1) then
    raise exception 'El descuento debe ser de 1 %% a 10 %% (con un decimal como máximo)';
  end if;
  if coalesce(p_minimo_compra, 0) < 0 then
    raise exception 'La compra mínima no puede ser negativa';
  end if;
  if p_desde is not null and p_hasta is not null and p_desde >= p_hasta then
    raise exception 'La fecha final debe ser después de la inicial';
  end if;
  if p_descripcion is not null and length(p_descripcion) > 300 then
    raise exception 'El texto para el cliente puede tener máximo 300 letras';
  end if;
  if v_cats is not null and exists (select 1 from unnest(v_cats) c
                                     where not exists (select 1 from public.categorias_producto k where k.id = c)) then
    raise exception 'Una de las categorías ya no existe';
  end if;

  if v_id is not null then
    select * into v_antes from public.cupones where id = v_id for update;
    if not found then
      raise exception 'El cupón ya no existe';
    end if;
    if v_antes.tipo <> p_tipo then
      raise exception 'No se puede cambiar la clase de un cupón; crea uno nuevo';
    end if;
  end if;

  if p_tipo = 'codigo' then
    if v_codigo is null or v_codigo !~ '^[A-Z0-9]{5,20}$' then
      raise exception 'El código debe tener de 5 a 20 letras o números';
    end if;
    if v_codigo ~ '^CA[2-9A-HJ-NP-Z]{8}$' then
      raise exception 'Ese código tiene la forma de los que se entregan solos. Usa otro';
    end if;
    if exists (select 1 from public.cupones where codigo = v_codigo and id is distinct from v_id) then
      raise exception 'Ya hay otro cupón con el código %', v_codigo;
    end if;
    if coalesce(p_usos_max, 1) < 1 then
      raise exception 'El número de usos debe ser 1 o más, o dejarlo vacío para no limitarlo';
    end if;
  else
    if p_disparador is null or p_disparador not in ('compra_mayor', 'primera_compra', 'registro', 'instalar_app') then
      raise exception 'Elige cuándo se entrega el cupón';
    end if;
    if p_disparador = 'compra_mayor' and coalesce(p_monto_disparo, 0) <= 0 then
      raise exception 'Escribe desde qué valor de compra se entrega el cupón';
    end if;
    if p_dias_vigencia is null or p_dias_vigencia < 1 or p_dias_vigencia > 365 then
      raise exception 'Escribe por cuántos días sirve cada cupón entregado (1 a 365)';
    end if;
  end if;

  if p_tipo = 'codigo' and (v_id is null or v_antes.codigo is distinct from v_codigo) then
    v_sal := extensions.gen_random_bytes(16);
  end if;

  if v_id is null then
    insert into public.cupones (nombre, tipo, disparador, codigo, sal, codigo_hash, pista, descuento_pct, minimo_compra,
                                monto_disparo, dias_vigencia, desde, hasta, usos_max, categorias, descripcion, activo,
                                creado_por)
    values (v_nombre, p_tipo, case when p_tipo = 'automatico' then p_disparador end,
            case when p_tipo = 'codigo' then v_codigo end, v_sal,
            case when p_tipo = 'codigo' then web_copia.pbkdf2_hex(v_codigo, v_sal, 100000) end,
            case when p_tipo = 'codigo' then web_copia.pista_cupon(v_codigo) end,
            p_descuento_pct, coalesce(p_minimo_compra, 0),
            case when p_tipo = 'automatico' and p_disparador = 'compra_mayor' then p_monto_disparo end,
            case when p_tipo = 'automatico' then p_dias_vigencia end, p_desde, p_hasta,
            case when p_tipo = 'codigo' then p_usos_max end, v_cats, nullif(btrim(p_descripcion), ''),
            coalesce(p_activo, true), v_usuario)
    returning id into v_id;
  else
    update public.cupones
       set nombre = v_nombre,
           disparador = case when p_tipo = 'automatico' then p_disparador end,
           codigo = case when p_tipo = 'codigo' then v_codigo end,
           sal = coalesce(v_sal, sal),
           codigo_hash = case when v_sal is not null then web_copia.pbkdf2_hex(v_codigo, v_sal, 100000) else codigo_hash end,
           pista = case when p_tipo = 'codigo' then web_copia.pista_cupon(v_codigo) end,
           descuento_pct = p_descuento_pct,
           minimo_compra = coalesce(p_minimo_compra, 0),
           monto_disparo = case when p_tipo = 'automatico' and p_disparador = 'compra_mayor' then p_monto_disparo end,
           dias_vigencia = case when p_tipo = 'automatico' then p_dias_vigencia end,
           desde = p_desde, hasta = p_hasta,
           usos_max = case when p_tipo = 'codigo' then p_usos_max end,
           categorias = v_cats,
           descripcion = nullif(btrim(p_descripcion), ''),
           activo = coalesce(p_activo, true),
           actualizado_en = now()
     where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.guardar_cupon(uuid, text, text, text, text, numeric, numeric, numeric, integer,
  timestamptz, timestamptz, integer, uuid[], text, boolean) from public, anon;
grant execute on function public.guardar_cupon(uuid, text, text, text, text, numeric, numeric, numeric, integer,
  timestamptz, timestamptz, integer, uuid[], text, boolean) to authenticated, service_role;

create or replace function public.eliminar_cupon(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los cupones';
  end if;
  if exists (select 1 from public.cupones_usos where cupon_id = p_id)
     or exists (select 1 from public.cupones_emitidos where cupon_id = p_id) then
    raise exception 'Este cupón ya se usó o ya se entregó. Desactívalo en vez de eliminarlo';
  end if;
  delete from public.cupones where id = p_id;
end;
$$;
revoke all on function public.eliminar_cupon(uuid) from public, anon;
grant execute on function public.eliminar_cupon(uuid) to authenticated, service_role;

create or replace function public.anular_cupon_emitido(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and rol = 'administrador') then
    raise exception 'Solo un administrador puede cambiar los cupones';
  end if;
  update public.cupones_emitidos set anulado = true where id = p_id and not anulado;
end;
$$;
revoke all on function public.anular_cupon_emitido(uuid) from public, anon;
grant execute on function public.anular_cupon_emitido(uuid) to authenticated, service_role;

-- 5. Buscar un cupón para un celular. Devuelve {ok, mensaje} o {ok, cupon_id, emitido_id, codigo, nombre, pct,
--    minimo, categorias}. Lo usan la tienda (recibir_pedido) y caja.
create or replace function web_copia.buscar_cupon(p_codigo text, p_telefono text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_canon text := web_copia.cupon_canonico(p_codigo);
  v_c public.cupones%rowtype;
  v_e public.cupones_emitidos%rowtype;
  v_ver text;
begin
  if v_canon is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Escribe el código del cupón.');
  end if;
  v_ver := case when v_canon ~ '^CA[2-9A-HJ-NP-Z]{8}$'
                then 'CA-' || substr(v_canon, 3, 4) || '-' || substr(v_canon, 7, 4) else v_canon end;
  select * into v_e from public.cupones_emitidos where codigo = v_canon;
  if found then
    select * into v_c from public.cupones where id = v_e.cupon_id;
    if v_e.anulado then
      return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya no es válido.', v_ver));
    end if;
    if v_e.vence <= now() then
      return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya venció.', v_ver));
    end if;
    if exists (select 1 from public.cupones_usos where emitido_id = v_e.id and not anulado) then
      return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya se usó.', v_ver));
    end if;
    if p_telefono is distinct from v_e.telefono then
      return jsonb_build_object('ok', false, 'mensaje',
        format('El cupón %s es de otro cliente: se usa con el celular al que se le entregó.', v_ver));
    end if;
    return jsonb_build_object('ok', true, 'cupon_id', v_c.id, 'emitido_id', v_e.id, 'codigo', v_ver,
                              'nombre', v_c.nombre, 'pct', v_e.descuento_pct, 'minimo', v_e.minimo_compra,
                              'categorias', to_jsonb(v_e.categorias));
  end if;

  select * into v_c from public.cupones where codigo = v_canon and tipo = 'codigo';
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s no existe. Revisa que esté bien escrito.', v_ver));
  end if;
  if not v_c.activo then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya no está activo.', v_ver));
  end if;
  if v_c.desde is not null and v_c.desde > now() then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s todavía no se puede usar.', v_ver));
  end if;
  if v_c.hasta is not null and v_c.hasta <= now() then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya venció.', v_ver));
  end if;
  if v_c.usos_max is not null
     and (select count(*) from public.cupones_usos where cupon_id = v_c.id and not anulado) >= v_c.usos_max then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya se agotó.', v_ver));
  end if;
  if p_telefono is null then
    return jsonb_build_object('ok', false, 'mensaje',
      'Para usar un cupón el cliente debe tener su celular registrado.');
  end if;
  if exists (select 1 from public.cupones_usos where cupon_id = v_c.id and telefono = p_telefono and not anulado) then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya se usó con este número.', v_ver));
  end if;
  return jsonb_build_object('ok', true, 'cupon_id', v_c.id, 'emitido_id', null, 'codigo', v_ver,
                            'nombre', v_c.nombre, 'pct', v_c.descuento_pct, 'minimo', v_c.minimo_compra,
                            'categorias', to_jsonb(v_c.categorias));
end;
$$;
revoke all on function web_copia.buscar_cupon(text, text) from public, anon, authenticated;

-- Celular de un cliente en la forma de los pedidos web (10 dígitos), o null
create or replace function web_copia.telefono_cliente(p_cliente_id uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select case when t ~ '^[36][0-9]{9}$' then t end
    from (select case when length(d) = 12 and left(d, 2) = '57' then substr(d, 3) else d end as t
            from (select regexp_replace(coalesce(c.telefono, ''), '[^0-9]', '', 'g') as d
                    from public.clientes c where c.id = p_cliente_id and not c.es_cliente_generico) x) y;
$$;
revoke all on function web_copia.telefono_cliente(uuid) from public, anon, authenticated;

-- 6. Caja: revisar un cupón contra la venta en pantalla. p_items: [{producto_id, precio_unitario, cantidad,
--    es_fraccionado, kit_id}] con el precio que cobraría caja. Devuelve las líneas que llevan cupón y su precio.
create or replace function public.validar_cupon_caja(p_codigo text, p_cliente_id uuid, p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_tel text;
  v_cup jsonb;
  v_lineas jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_desc numeric := 0;
  v_it jsonb;
  v_p record;
  v_precio numeric;
  v_pc numeric;
  v_cant numeric;
  v_cats uuid[];
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  if p_cliente_id is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Elige el cliente (con su celular) para usar el cupón.');
  end if;
  v_tel := web_copia.telefono_cliente(p_cliente_id);
  if v_tel is null then
    return jsonb_build_object('ok', false, 'mensaje',
      'Para usar un cupón el cliente debe tener su celular de 10 dígitos registrado.');
  end if;
  v_cup := web_copia.buscar_cupon(p_codigo, v_tel);
  if not (v_cup ->> 'ok')::boolean then
    return v_cup;
  end if;
  v_cats := case when jsonb_typeof(v_cup -> 'categorias') = 'array'
                 then (select array_agg(x::uuid) from jsonb_array_elements_text(v_cup -> 'categorias') x) end;

  for v_it in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_precio := (v_it ->> 'precio_unitario')::numeric;
    v_cant := (v_it ->> 'cantidad')::numeric;
    v_total := v_total + coalesce(v_precio * v_cant, 0);
    select p.id, p.precio_venta, p.categoria_id into v_p from public.productos p
     where p.id = (v_it ->> 'producto_id')::uuid and p.activo;
    if found and not coalesce((v_it ->> 'es_fraccionado')::boolean, false) and nullif(v_it ->> 'kit_id', '') is null
       and v_precio = v_p.precio_venta and (v_cats is null or v_p.categoria_id = any (v_cats)) then
      v_pc := public.precio_kit(v_p.id, (v_cup ->> 'pct')::numeric);
      if v_pc < v_precio then
        v_lineas := v_lineas || jsonb_build_object('producto_id', v_p.id, 'precio_cupon', v_pc,
                                                   'descuento_porcentaje',
                                                   least(ceil((1 - v_pc / v_precio) * 100000000) / 1000000,
                                                         (v_cup ->> 'pct')::numeric));
        v_desc := v_desc + (v_precio - v_pc) * v_cant;
      end if;
    end if;
  end loop;

  if v_total < (v_cup ->> 'minimo')::numeric then
    return jsonb_build_object('ok', false, 'mensaje',
      format('El cupón %s es para compras desde $%s.', v_cup ->> 'codigo',
             replace(to_char((v_cup ->> 'minimo')::numeric, 'FM999,999,999'), ',', '.')));
  end if;
  if jsonb_array_length(v_lineas) = 0 then
    return jsonb_build_object('ok', false, 'mensaje',
      format('El cupón %s no aplica a ningún producto de la venta: no se suma a promociones, kits, listas ni precios '
             'por cantidad%s.', v_cup ->> 'codigo',
             case when v_cats is not null then ', y es solo para algunas categorías' else '' end));
  end if;
  return jsonb_build_object('ok', true, 'codigo', v_cup ->> 'codigo', 'nombre', v_cup ->> 'nombre',
                            'descuento_pct', (v_cup ->> 'pct')::numeric, 'lineas', v_lineas,
                            'descuento', round(v_desc));
end;
$$;
revoke all on function public.validar_cupon_caja(text, uuid, jsonb) from public, anon;
grant execute on function public.validar_cupon_caja(text, uuid, jsonb) to authenticated, service_role;

-- Caja: después de registrar la venta, deja el uso del cupón. Las líneas con descuento ya las revisó registrar_venta
-- (máximo 10 %, nunca en promoción, lista, kit ni precio por cantidad).
create or replace function public.canjear_cupon_venta(p_codigo text, p_venta_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_v record;
  v_tel text;
  v_cup jsonb;
  v_desc numeric;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  select id, cliente_id, estado, created_at into v_v from public.ventas where id = p_venta_id;
  if not found or v_v.estado = 'anulada' or v_v.created_at < now() - interval '1 day' then
    return jsonb_build_object('ok', false, 'mensaje', 'La venta no se encontró o ya no admite cupón.');
  end if;
  v_tel := web_copia.telefono_cliente(v_v.cliente_id);
  v_cup := web_copia.buscar_cupon(p_codigo, v_tel);
  if not (v_cup ->> 'ok')::boolean then
    return v_cup;
  end if;
  select sum(i.descuento_linea) into v_desc from public.venta_items i
   where i.venta_id = p_venta_id and i.descuento_porcentaje > 0
     and i.descuento_porcentaje <= (v_cup ->> 'pct')::numeric + 0.000001;
  if coalesce(v_desc, 0) <= 0 then
    return jsonb_build_object('ok', false, 'mensaje', 'La venta no tiene productos con el descuento del cupón.');
  end if;
  begin
    insert into public.cupones_usos (cupon_id, emitido_id, telefono, venta_id, descuento)
    values ((v_cup ->> 'cupon_id')::uuid, nullif(v_cup ->> 'emitido_id', '')::uuid, v_tel, p_venta_id, round(v_desc));
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'mensaje', format('El cupón %s ya se usó.', v_cup ->> 'codigo'));
  end;
  return jsonb_build_object('ok', true, 'codigo', v_cup ->> 'codigo', 'descuento', round(v_desc));
end;
$$;
revoke all on function public.canjear_cupon_venta(text, uuid) from public, anon;
grant execute on function public.canjear_cupon_venta(text, uuid) to authenticated, service_role;

-- 7. Entregar cupones automáticos
create or replace function web_copia.emitir_cupon(p_cupon_id uuid, p_telefono text, p_cliente_id uuid,
                                                  p_venta_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_c public.cupones%rowtype;
  v_abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_codigo text;
  v_b bytea;
  v_sal bytea := extensions.gen_random_bytes(16);
  v_id uuid;
begin
  select * into v_c from public.cupones where id = p_cupon_id and tipo = 'automatico';
  if not found then
    return null;
  end if;
  loop
    v_b := extensions.gen_random_bytes(8);
    v_codigo := 'CA' || (select string_agg(substr(v_abc, (get_byte(v_b, i) & 31) + 1, 1), '' order by i)
                           from generate_series(0, 7) i);
    exit when not exists (select 1 from public.cupones_emitidos where codigo = v_codigo)
          and not exists (select 1 from public.cupones where codigo = v_codigo);
  end loop;
  insert into public.cupones_emitidos (cupon_id, codigo, sal, codigo_hash, pista, telefono, cliente_id,
                                       venta_origen_id, descuento_pct, minimo_compra, categorias, vence)
  values (v_c.id, v_codigo, v_sal, web_copia.pbkdf2_hex(v_codigo, v_sal, 100000), web_copia.pista_cupon(v_codigo),
          p_telefono, p_cliente_id, p_venta_id, v_c.descuento_pct, v_c.minimo_compra, v_c.categorias,
          now() + make_interval(days => v_c.dias_vigencia))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function web_copia.emitir_cupon(uuid, text, uuid, uuid) from public, anon, authenticated;

-- Registro en la tienda e instalación de la app: listo para cuando existan. Hoy nada lo llama y no está abierto a
-- nadie (corte "no disponible todavía"). Entrega una sola vez por cliente y regla.
create or replace function web_copia.emitir_cupon_por(p_disparador text, p_telefono text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_regla uuid;
begin
  if p_disparador not in ('registro', 'instalar_app') or p_telefono !~ '^[36][0-9]{9}$' then
    return null;
  end if;
  select c.id into v_regla from public.cupones c
   where c.tipo = 'automatico' and c.disparador = p_disparador and c.activo
     and (c.desde is null or c.desde <= now()) and (c.hasta is null or c.hasta > now())
     and not exists (select 1 from public.cupones_emitidos e where e.cupon_id = c.id and e.telefono = p_telefono)
   order by c.creado_en limit 1;
  if v_regla is null then
    return null;
  end if;
  return web_copia.emitir_cupon(v_regla, p_telefono, null, null);
end;
$$;
revoke all on function web_copia.emitir_cupon_por(text, text) from public, anon, authenticated;

-- Caja la llama al terminar una venta. Entrega los cupones que ganó el cliente con esa compra y devuelve todos los
-- de esa venta (si se llama de nuevo, devuelve los mismos, para volver a mostrarlos).
create or replace function public.emitir_cupones_venta(p_venta_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_v record;
  v_tel text;
  v_r public.cupones%rowtype;
  v_falta_tel boolean := false;
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  select id, cliente_id, estado, total, created_at into v_v from public.ventas where id = p_venta_id;
  if not found or v_v.estado = 'anulada' or v_v.created_at < now() - interval '1 day' then
    return jsonb_build_object('cupones', '[]'::jsonb, 'falta_telefono', false);
  end if;
  v_tel := web_copia.telefono_cliente(v_v.cliente_id);

  for v_r in select * from public.cupones c
              where c.tipo = 'automatico' and c.activo and c.disparador in ('compra_mayor', 'primera_compra')
                and (c.desde is null or c.desde <= v_v.created_at) and (c.hasta is null or c.hasta > now())
              order by c.creado_en loop
    continue when exists (select 1 from public.cupones_emitidos e
                           where e.cupon_id = v_r.id and e.venta_origen_id = p_venta_id);
    if v_r.disparador = 'compra_mayor' then
      continue when v_v.total < v_r.monto_disparo;
      if v_tel is null then
        v_falta_tel := true;
        continue;
      end if;
      -- Uno a la vez: si tiene uno sin usar de esta regla, no se le entrega otro
      continue when exists (select 1 from public.cupones_emitidos e
                             where e.cupon_id = v_r.id and e.telefono = v_tel and not e.anulado and e.vence > now()
                               and not exists (select 1 from public.cupones_usos u
                                                where u.emitido_id = e.id and not u.anulado));
    else -- primera_compra
      if v_tel is null then
        v_falta_tel := true;
        continue;
      end if;
      continue when exists (select 1 from public.cupones_emitidos e where e.cupon_id = v_r.id and e.telefono = v_tel);
      continue when exists (select 1 from public.ventas x
                             where x.id <> p_venta_id and x.estado <> 'anulada' and x.created_at <= v_v.created_at
                               and web_copia.telefono_cliente(x.cliente_id) = v_tel);
    end if;
    perform web_copia.emitir_cupon(v_r.id, v_tel, v_v.cliente_id, p_venta_id);
  end loop;

  return jsonb_build_object(
    'falta_telefono', v_falta_tel,
    'cupones', coalesce((select jsonb_agg(jsonb_build_object(
                          'codigo', 'CA-' || substr(e.codigo, 3, 4) || '-' || substr(e.codigo, 7, 4),
                          'nombre', c.nombre, 'descripcion', c.descripcion, 'descuento_pct', e.descuento_pct,
                          'minimo_compra', e.minimo_compra, 'vence', e.vence, 'telefono', e.telefono)
                          order by e.creado_en)
                          from public.cupones_emitidos e join public.cupones c on c.id = e.cupon_id
                         where e.venta_origen_id = p_venta_id and not e.anulado), '[]'::jsonb));
end;
$$;
revoke all on function public.emitir_cupones_venta(uuid) from public, anon;
grant execute on function public.emitir_cupones_venta(uuid) to authenticated, service_role;

-- 8. Liberar usos y anular cupones entregados
create or replace function web_copia.tg_cupones_pedido()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    if new.estado in ('cancelado', 'venta_anulada') and old.estado is distinct from new.estado then
      update public.cupones_usos set anulado = true where pedido_web_id = new.id and not anulado;
    end if;
    if new.venta_id is not null and old.venta_id is distinct from new.venta_id then
      update public.cupones_usos set venta_id = new.venta_id where pedido_web_id = new.id;
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones pedido', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones_pedido() from public, anon, authenticated;
drop trigger if exists trg_cupones_pedido on public.pedidos_web;
create trigger trg_cupones_pedido after update of estado, venta_id on public.pedidos_web
  for each row execute function web_copia.tg_cupones_pedido();

create or replace function web_copia.tg_cupones_venta()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    if new.estado = 'anulada' and old.estado is distinct from 'anulada' then
      update public.cupones_usos set anulado = true where venta_id = new.id and pedido_web_id is null and not anulado;
      update public.cupones_emitidos e set anulado = true
       where e.venta_origen_id = new.id and not e.anulado
         and not exists (select 1 from public.cupones_usos u where u.emitido_id = e.id and not u.anulado);
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones venta', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones_venta() from public, anon, authenticated;
drop trigger if exists trg_cupones_venta on public.ventas;
create trigger trg_cupones_venta after update of estado on public.ventas
  for each row execute function web_copia.tg_cupones_venta();

-- 9. Pedidos web con cupón (recibir_pedido de sql/kits_descuento.sql, más el cupón)
CREATE OR REPLACE FUNCTION web_copia.recibir_pedido()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tel text := regexp_replace(coalesce(new.telefono, ''), '[^0-9]', '', 'g');
  v_nombre text := nullif(btrim(regexp_replace(coalesce(new.nombre, ''), '\s+', ' ', 'g')), '');
  v_empresa text := nullif(btrim(new.empresa), '');
  v_correo text := lower(nullif(btrim(new.correo), ''));
  v_direccion text := nullif(btrim(new.direccion), '');
  v_barrio text := nullif(btrim(new.barrio), '');
  v_notas text := nullif(btrim(new.notas), '');
  v_item jsonb;
  v_prod web.catalogo%rowtype;
  v_modo text;
  v_cant numeric;
  v_precio numeric;
  v_base numeric;
  v_unidad text;
  v_minimo numeric;
  v_items jsonb := '[]'::jsonb;
  v_vistos text[] := '{}';
  v_subtotal numeric := 0;
  v_zona jsonb;
  v_costo numeric := 0;
  v_quien text;
  v_lat numeric := round(new.cliente_lat, 6);
  v_lng numeric := round(new.cliente_lng, 6);
  v_local jsonb;
  v_dist numeric;
  v_zona_por text;
  v_max numeric;
  -- Kit completo con descuento
  v_kits_ok uuid[];
  v_kit_id uuid;
  v_cant_total numeric;
  -- Cupón
  v_cup jsonb;
  v_cup_pct numeric;
  v_cup_cats uuid[];
  v_pc numeric;
  v_con_cupon boolean;
  v_sin_cupon numeric := 0;
  v_desc_cupon numeric := 0;
  v_pedido_id uuid;
begin
  if length(v_tel) = 12 and left(v_tel, 2) = '57' then v_tel := substr(v_tel, 3); end if;
  if v_tel !~ '^[36][0-9]{9}$' then
    raise exception 'Escribe un celular o teléfono de 10 dígitos para que te podamos confirmar el pedido.';
  end if;
  if v_nombre is null or length(v_nombre) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if length(v_nombre) > 80 or length(coalesce(v_empresa, '')) > 120 or length(coalesce(v_correo, '')) > 120
     or length(coalesce(v_direccion, '')) > 200 or length(coalesce(v_barrio, '')) > 80
     or length(coalesce(v_notas, '')) > 500 or length(coalesce(new.texto_autorizacion, '')) > 800 then
    raise exception 'Alguno de los datos es demasiado largo. Revisa el formulario.';
  end if;
  if v_correo is not null and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no parece correcto. Revísalo o déjalo en blanco.';
  end if;
  if not coalesce(new.autoriza_datos, false) or nullif(btrim(new.texto_autorizacion), '') is null then
    raise exception 'Para enviar el pedido necesitamos tu autorización para usar tus datos.';
  end if;
  if new.tipo not in ('pedido', 'cotizacion') or new.entrega not in ('recoger', 'domicilio') then
    raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
  end if;
  if new.codigo !~ '^W-[2-9A-HJ-NP-Z]{5}$' then
    raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
  end if;

  if (select count(*) from public.pedidos_web where telefono = v_tel and creado_en > now() - interval '1 hour') >= 5 then
    raise exception 'Ya recibimos varios pedidos de este número en la última hora. Escríbenos por WhatsApp y te ayudamos.';
  end if;
  if (select count(*) from public.pedidos_web where creado_en > now() - interval '10 minutes') >= 40 then
    raise exception 'En este momento estamos recibiendo muchos pedidos. Inténtalo en unos minutos o escríbenos por WhatsApp.';
  end if;

  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'Tu lista está vacía.';
  end if;
  if jsonb_array_length(new.items) > 80 then
    raise exception 'La lista tiene demasiados productos para un pedido web. Escríbenos por WhatsApp y te ayudamos.';
  end if;

  -- Cupón: solo en pedidos (no en cotizaciones)
  if new.tipo = 'pedido' and web_copia.cupon_canonico(new.cupon) is not null then
    if length(new.cupon) > 40 then
      raise exception 'El código del cupón es demasiado largo. Revísalo.';
    end if;
    if (select count(*) from public.pedidos_web where telefono = v_tel and cupon_codigo is not null
          and creado_en > now() - interval '1 hour') >= 5 then
      raise exception 'Ya usaste varios cupones en la última hora. Escríbenos por WhatsApp y te ayudamos.';
    end if;
    v_cup := web_copia.buscar_cupon(new.cupon, v_tel);
    if not (v_cup ->> 'ok')::boolean then
      raise exception '%', v_cup ->> 'mensaje';
    end if;
    v_cup_pct := (v_cup ->> 'pct')::numeric;
    v_cup_cats := case when jsonb_typeof(v_cup -> 'categorias') = 'array'
                       then (select array_agg(x::uuid) from jsonb_array_elements_text(v_cup -> 'categorias') x) end;
  end if;

  -- Kits completos de la lista (las líneas de un kit incompleto se cobran con las reglas de siempre)
  v_kits_ok := public.kits_completos(new.items, true);

  for v_item in select value from jsonb_array_elements(new.items) loop
    v_quien := coalesce(nullif(left(btrim(v_item ->> 'nombre'), 80), ''), 'Un producto de tu lista');
    v_modo := v_item ->> 'modo';
    if jsonb_typeof(v_item -> 'cantidad') <> 'number' or v_modo not in ('u', 'f')
       or coalesce(v_item ->> 'producto_id', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    if nullif(v_item ->> 'kit_id', '') is not null
       and (v_item ->> 'kit_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    v_kit_id := case when v_modo = 'u' and (nullif(v_item ->> 'kit_id', ''))::uuid = any (v_kits_ok)
                     then (v_item ->> 'kit_id')::uuid end;
    v_cant := (v_item ->> 'cantidad')::numeric;
    if (v_item ->> 'producto_id') || v_modo || coalesce(v_item ->> 'kit_id', '') = any (v_vistos) then
      raise exception '% aparece dos veces en la lista.', v_quien;
    end if;
    v_vistos := v_vistos || ((v_item ->> 'producto_id') || v_modo || coalesce(v_item ->> 'kit_id', ''));

    select * into v_prod from web.catalogo where producto_id = (v_item ->> 'producto_id')::uuid;
    if not found then
      raise exception '% ya no está en la tienda. Quítalo de la lista para enviar el pedido.', v_quien;
    end if;
    if new.tipo = 'pedido' and v_prod.disponibilidad = 'agotado' then
      raise exception '% está agotado. Quítalo de la lista o pide una cotización.', v_prod.nombre;
    end if;
    if v_cant <= 0 or v_cant > 9999 or v_cant <> round(v_cant, 2) then
      raise exception 'La cantidad de % no es válida.', v_prod.nombre;
    end if;

    if v_modo = 'f' then
      if not v_prod.vender_por_fraccion or v_prod.precio_por_unidad_medida is null or v_prod.precio_por_unidad_medida <= 0 then
        raise exception '% ya no se vende por fracción. Quítalo de la lista y agrégalo de nuevo.', v_prod.nombre;
      end if;
      v_minimo := nullif(v_prod.cantidad_minima_venta, 0);
      if v_minimo is not null and (v_cant < v_minimo or abs(round(v_cant / v_minimo) * v_minimo - v_cant) > 0.000001) then
        raise exception '% se vende en múltiplos de %. Cambia la cantidad en la lista.', v_prod.nombre,
          case when v_minimo = trunc(v_minimo) then trunc(v_minimo)::bigint::text
               else replace(rtrim(v_minimo::text, '0'), '.', ',') end;
      end if;
      v_precio := v_prod.precio_por_unidad_medida;
      v_unidad := coalesce(v_prod.medida_venta, 'unidad');
    else
      if v_cant <> trunc(v_cant) then
        raise exception 'La cantidad de % debe ser un número entero.', v_prod.nombre;
      end if;
      -- El precio por cantidad cuenta todo lo que se lleva del producto (también lo que va en un kit), como en caja
      select coalesce(sum((e ->> 'cantidad')::numeric), 0) into v_cant_total
        from jsonb_array_elements(new.items) e
       where e ->> 'producto_id' = v_item ->> 'producto_id' and e ->> 'modo' = 'u'
         and jsonb_typeof(e -> 'cantidad') = 'number';
      -- Base: la promoción vigente más barata o el precio normal; un tramo aplica solo si es más barato que la base
      -- (igual que precioUnitario en src/lib/precios.ts de la tienda)
      select least(v_prod.precio, coalesce(min((t ->> 'precio')::numeric), v_prod.precio)) into v_base
        from jsonb_array_elements(v_prod.promociones) t
       where (t ->> 'desde')::timestamptz <= now() and now() < (t ->> 'hasta')::timestamptz
         and (t ->> 'precio')::numeric > 0;
      select coalesce((select (t ->> 'precio')::numeric
                         from jsonb_array_elements(v_prod.precios_cantidad) t
                        where (t ->> 'desde')::numeric <= v_cant_total and (t ->> 'precio')::numeric > 0
                          and (t ->> 'precio')::numeric < v_base
                        order by (t ->> 'desde')::numeric desc
                        limit 1), v_base)
        into v_precio;
      v_unidad := 'unidad';
      -- Kit completo: el menor entre el precio de kit y el que ya tiene, nunca los dos descuentos
      if v_kit_id is not null then
        v_precio := least(v_precio, public.precio_kit(v_prod.producto_id,
                                                      (select k.descuento_pct from public.kits k where k.id = v_kit_id)));
      end if;
    end if;

    -- Cupón: solo en una línea por unidad a precio normal (sin promoción, precio por cantidad ni kit) y en su categoría.
    -- El precio con cupón nunca queda bajo el costo con IVA (precio_kit).
    v_con_cupon := false;
    v_sin_cupon := v_sin_cupon + round(v_precio * v_cant);
    if v_cup is not null and v_modo = 'u' and v_kit_id is null and v_precio = v_prod.precio
       and (v_cup_cats is null or v_prod.categoria_id = any (v_cup_cats)) then
      v_pc := public.precio_kit(v_prod.producto_id, v_cup_pct);
      if v_pc < v_precio then
        v_con_cupon := true;
        v_desc_cupon := v_desc_cupon + round(v_precio * v_cant) - round(v_pc * v_cant);
        v_precio := v_pc;
      end if;
    end if;

    v_items := v_items || (jsonb_build_object(
      'producto_id', v_prod.producto_id, 'codigo', v_prod.codigo, 'nombre', v_prod.nombre, 'medida', v_prod.medida,
      'modo', case v_modo when 'f' then 'fraccion' else 'unidad' end, 'unidad', v_unidad,
      'cantidad', v_cant, 'precio', v_precio, 'total', round(v_precio * v_cant), 'kit_id', v_kit_id,
      'kit', (select w.nombre from web.kits w where w.kit_id = v_kit_id))
      || case when v_con_cupon then jsonb_build_object('cupon', true, 'precio_sin_cupon', v_prod.precio)
              else '{}'::jsonb end);
    v_subtotal := v_subtotal + round(v_precio * v_cant);
  end loop;

  if v_cup is not null then
    if v_sin_cupon < (v_cup ->> 'minimo')::numeric then
      raise exception 'El cupón % es para compras desde $%. Agrega productos o quita el cupón.', v_cup ->> 'codigo',
        replace(to_char((v_cup ->> 'minimo')::numeric, 'FM999,999,999'), ',', '.');
    end if;
    if v_desc_cupon <= 0 then
      raise exception 'El cupón % no aplica a ningún producto de tu lista: no se suma a promociones, kits ni precios por cantidad%.',
        v_cup ->> 'codigo', case when v_cup_cats is not null then ', y es solo para algunas categorías' else '' end;
    end if;
  end if;

  if (v_lat is null) <> (v_lng is null) or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
    raise exception 'La ubicación llegó incompleta. Vuelve a tocar "Usar mi ubicación" o elige la zona a mano.';
  end if;
  if new.tipo = 'cotizacion' then
    new.entrega := 'recoger';
  elsif new.entrega = 'domicilio' then
    if v_direccion is null or v_barrio is null then
      raise exception 'Para el domicilio escribe la dirección y el barrio.';
    end if;
    select n.ubicacion_local into v_local from web.negocio n where n.id = 1;
    if v_lat is not null and v_local is not null then
      v_dist := round((2 * 6371 * asin(sqrt(
                  power(sin(radians(v_lat - (v_local ->> 'lat')::numeric) / 2), 2)
                  + cos(radians((v_local ->> 'lat')::numeric)) * cos(radians(v_lat))
                    * power(sin(radians(v_lng - (v_local ->> 'lng')::numeric) / 2), 2))))::numeric, 2);
      select z into v_zona
        from web.negocio n, jsonb_array_elements(n.domicilios) z
       where n.id = 1 and (z ->> 'hasta_km')::numeric >= v_dist
       order by (z ->> 'hasta_km')::numeric
       limit 1;
      if v_zona is null then
        select max((z ->> 'hasta_km')::numeric) into v_max
          from web.negocio n, jsonb_array_elements(n.domicilios) z where n.id = 1;
        raise exception 'Tu ubicación está a % km del local y el domicilio llega hasta % km. Puedes recogerlo en el local.',
          replace(to_char(v_dist, 'FM990.0'), '.', ','), replace(rtrim(rtrim(coalesce(v_max, 0)::text, '0'), '.'), '.', ',');
      end if;
      v_zona_por := 'ubicacion';
    else
      select z into v_zona
        from web.negocio n, jsonb_array_elements(n.domicilios) z
       where n.id = 1 and (z ->> 'hasta_km')::numeric = new.zona_hasta_km
       limit 1;
      if v_zona is null then
        raise exception 'La zona de domicilio que elegiste ya no está disponible. Recarga la página y elige otra.';
      end if;
      v_zona_por := 'manual';
    end if;
    new.zona_hasta_km := (v_zona ->> 'hasta_km')::numeric;
    if v_subtotal < coalesce((v_zona ->> 'minimo')::numeric, 0) then
      raise exception 'Para domicilio en esa zona el pedido mínimo es de $%. Agrega productos o elige recoger en el local.',
        replace(to_char((v_zona ->> 'minimo')::numeric, 'FM999,999,999'), ',', '.');
    end if;
    v_costo := coalesce((v_zona ->> 'costo')::numeric, 0);
  end if;

  insert into public.pedidos_web (codigo, tipo, entrega, nombre, telefono, empresa, correo, direccion, barrio, notas,
                                  zona_hasta_km, costo_domicilio, subtotal, total, total_cliente, items,
                                  autoriza_datos, texto_autorizacion, historial, cliente_lat, cliente_lng,
                                  distancia_km, zona_por, cupon_codigo, cupon_id, descuento_cupon)
  values (new.codigo, new.tipo, new.entrega, v_nombre, v_tel, v_empresa, v_correo,
          case when new.entrega = 'domicilio' then v_direccion end,
          case when new.entrega = 'domicilio' then v_barrio end, v_notas,
          case when new.entrega = 'domicilio' then new.zona_hasta_km end, v_costo, v_subtotal, v_subtotal + v_costo,
          new.total_cliente, v_items, true, btrim(new.texto_autorizacion),
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'por', null, 'en', now(), 'motivo', null)),
          case when new.entrega = 'domicilio' then v_lat end, case when new.entrega = 'domicilio' then v_lng end,
          case when new.entrega = 'domicilio' then v_dist end, case when new.entrega = 'domicilio' then v_zona_por end,
          v_cup ->> 'codigo', (v_cup ->> 'cupon_id')::uuid, v_desc_cupon)
  returning id into v_pedido_id;

  if v_cup is not null then
    begin
      insert into public.cupones_usos (cupon_id, emitido_id, telefono, pedido_web_id, descuento)
      values ((v_cup ->> 'cupon_id')::uuid, nullif(v_cup ->> 'emitido_id', '')::uuid, v_tel, v_pedido_id, v_desc_cupon);
    exception when unique_violation then
      raise exception 'El cupón % ya se usó con este número.', v_cup ->> 'codigo';
    end;
  end if;

  return null;
end;
$function$;

-- 10. Copia inicial (vacía si no hay cupones)
do $$
declare v record;
begin
  for v in select id from public.cupones loop perform web_copia.refrescar_cupon('c', v.id); end loop;
  for v in select id from public.cupones_emitidos loop perform web_copia.refrescar_cupon('e', v.id); end loop;
  perform web_copia.refrescar_cupones_excluidos();
end $$;

commit;

-- Deshacer (en este orden):
-- begin;
-- 1) Volver a crear web_copia.recibir_pedido desde sql/kits_descuento.sql.
-- 2) drop trigger trg_cupones_venta on public.ventas; drop trigger trg_cupones_pedido on public.pedidos_web;
--    drop trigger trg_web_cupones_producto on public.productos;
-- 3) drop function public.emitir_cupones_venta(uuid); drop function public.canjear_cupon_venta(text, uuid);
--    drop function public.validar_cupon_caja(text, uuid, jsonb); drop function public.anular_cupon_emitido(uuid);
--    drop function public.eliminar_cupon(uuid);
--    drop function public.guardar_cupon(uuid, text, text, text, text, numeric, numeric, numeric, integer, timestamptz,
--      timestamptz, integer, uuid[], text, boolean);
-- 4) drop table web.cupones_excluidos; drop table web.cupones;
--    alter table web.pedidos drop column cupon;
--    alter table public.pedidos_web drop column descuento_cupon, drop column cupon_id, drop column cupon_codigo;
--    drop table public.cupones_usos; drop table public.cupones_emitidos; drop table public.cupones;
-- 5) drop function web_copia.tg_cupones_venta(); drop function web_copia.tg_cupones_pedido();
--    drop function web_copia.emitir_cupon_por(text, text),
--    web_copia.emitir_cupon(uuid, text, uuid, uuid), web_copia.telefono_cliente(uuid), web_copia.buscar_cupon(text, text),
--    web_copia.tg_cupones_producto(), web_copia.tg_cupones(), web_copia.refrescar_cupon(text, uuid),
--    web_copia.refrescar_cupones_excluidos(), web_copia.pista_cupon(text), web_copia.pbkdf2_hex(text, bytea, integer),
--    web_copia.cupon_canonico(text);
-- commit;
