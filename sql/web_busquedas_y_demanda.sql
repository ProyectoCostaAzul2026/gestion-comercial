-- Lo que buscan los clientes (2026-12-17)
--
-- 1. Búsquedas sin resultado: cuando la tienda busca y no encuentra nada, deja solo el texto buscado en el buzón
--    web.busquedas. Igual que web.pedidos, la clave pública solo puede agregar (columna texto), no lee, no cambia y el
--    buzón queda siempre vacío: un trigger normaliza el texto, descarta lo que parezca un dato personal (correo,
--    7 o más dígitos seguidos, enlaces), limita a 300 búsquedas por hora en total y lo suma en
--    public.busquedas_sin_resultado. No se guarda quién buscó, ni su IP, ni la hora exacta de cada búsqueda.
-- 2. Agotados más pedidos: agotados_mas_pedidos(p_dias) cruza los productos sin existencias (o por debajo del mínimo)
--    con lo que pidieron en la página y lo que se vendió en el mostrador.
--
-- Después de aplicar: correr sql/web_prueba_fuga.sql (debe salir sin fallas).

-- 1. Resumen de búsquedas sin resultado (solo administradores)
create table if not exists public.busquedas_sin_resultado (
  id uuid primary key default gen_random_uuid(),
  texto text not null unique check (length(texto) between 2 and 80),
  ejemplo text not null check (length(ejemplo) between 2 and 80),
  veces integer not null default 1 check (veces > 0),
  primera timestamptz not null default now(),
  ultima timestamptz not null default now(),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'resuelta', 'ignorada')),
  nota text check (nota is null or length(nota) <= 300),
  revisada_por uuid references public.profiles (id) on delete set null,
  revisada_en timestamptz
);
create index if not exists busquedas_sin_resultado_pendientes on public.busquedas_sin_resultado (estado, veces desc);
comment on table public.busquedas_sin_resultado is
  'Textos que se buscaron en la página web sin encontrar productos (normalizados: minúsculas y sin tildes). '
  'Los llena web_copia.recibir_busqueda; el administrador los marca con marcar_busqueda.';

alter table public.busquedas_sin_resultado enable row level security;
create policy busquedas_sin_resultado_admin on public.busquedas_sin_resultado
  for select to authenticated using ((select public.is_admin()));
revoke all on public.busquedas_sin_resultado from anon, authenticated;
grant select on public.busquedas_sin_resultado to authenticated;

create or replace function public.marcar_busqueda(p_id uuid, p_estado text, p_nota text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede marcar búsquedas' using errcode = '42501';
  end if;
  if p_estado not in ('pendiente', 'resuelta', 'ignorada') then
    raise exception 'Estado no válido' using errcode = '22023';
  end if;
  update public.busquedas_sin_resultado
     set estado = p_estado,
         nota = nullif(left(btrim(coalesce(p_nota, '')), 300), ''),
         revisada_por = case when p_estado = 'pendiente' then null else (select auth.uid()) end,
         revisada_en = case when p_estado = 'pendiente' then null else now() end
   where id = p_id;
  if not found then
    raise exception 'La búsqueda ya no existe' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.marcar_busqueda(uuid, text, text) from public, anon;
grant execute on function public.marcar_busqueda(uuid, text, text) to authenticated, service_role;

-- 2. Límite global por hora (privado)
create table if not exists web_copia.limite_busquedas (
  hora timestamptz primary key,
  total integer not null
);
revoke all on web_copia.limite_busquedas from public, anon, authenticated;

-- 3. Buzón de la tienda
create table if not exists web.busquedas (
  texto text not null
);
comment on table web.busquedas is
  'Buzón: la tienda deja aquí el texto de una búsqueda sin resultados. Siempre vacío (trg_recibir_busqueda).';
alter table web.busquedas enable row level security;
create policy busquedas_agregar_tienda on web.busquedas for insert to anon with check (true);
revoke all on web.busquedas from public, anon, authenticated, service_role;
grant insert (texto) on web.busquedas to anon;

create or replace function web_copia.recibir_busqueda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ejemplo text;
  v_texto text;
  v_hora timestamptz := date_trunc('hour', now());
  v_total integer;
begin
  v_ejemplo := left(regexp_replace(btrim(coalesce(new.texto, '')), '\s+', ' ', 'g'), 80);
  -- Minúsculas y sin tildes (la ñ se queda: "uña" no es "una"). Las mayúsculas con tilde se pasan a mano porque
  -- lower() con la intercalación C no las cambia.
  v_texto := translate(lower(v_ejemplo), 'áéíóúüàèìòùÁÉÍÓÚÜÀÈÌÒÙÑ', 'aeiouuaeiouaeiouuaeiouñ');
  if length(v_texto) < 2 then
    return null;
  end if;
  -- Nada que parezca un dato personal o un enlace
  if v_texto ~ '@' or v_texto ~ '[0-9]{7,}' or v_texto ~ '(https?://|www\.)' then
    return null;
  end if;

  insert into web_copia.limite_busquedas as l (hora, total) values (v_hora, 1)
  on conflict (hora) do update set total = l.total + 1
  returning total into v_total;
  if v_total > 300 then
    return null;
  end if;
  delete from web_copia.limite_busquedas where hora < v_hora - interval '2 days';

  insert into public.busquedas_sin_resultado as b (texto, ejemplo) values (v_texto, v_ejemplo)
  on conflict (texto) do update
     set veces = b.veces + 1,
         ultima = now(),
         ejemplo = excluded.ejemplo,
         -- Si ya se había resuelto y vuelve a fallar, queda otra vez por revisar
         estado = case when b.estado = 'resuelta' then 'pendiente' else b.estado end;
  return null;
end;
$$;
revoke all on function web_copia.recibir_busqueda() from public, anon, authenticated;

drop trigger if exists trg_recibir_busqueda on web.busquedas;
create trigger trg_recibir_busqueda before insert on web.busquedas
  for each row execute function web_copia.recibir_busqueda();

-- 4. Agotados más pedidos (solo administradores; corre con los permisos de quien llama)
create or replace function public.agotados_mas_pedidos(p_dias integer default 90)
returns table (
  producto_id uuid,
  nombre text,
  codigo text,
  stock_actual integer,
  stock_minimo integer,
  pedidos_web integer,
  unidades_pedidas numeric,
  unidades_vendidas numeric,
  ultima_vez timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_desde timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dias, 90), 7), 365));
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede ver este reporte' using errcode = '42501';
  end if;
  return query
  with pedidos as (
    select (i ->> 'producto_id')::uuid as producto_id, count(distinct w.id)::integer as pedidos,
           sum(case when i ->> 'modo' = 'unidad' then (i ->> 'cantidad')::numeric else 0 end) as unidades,
           max(w.creado_en) as ultima
    from public.pedidos_web w, jsonb_array_elements(w.items) i
    where w.creado_en >= v_desde and (i ->> 'producto_id') ~ '^[0-9a-f-]{36}$'
    group by 1
  ),
  vendidos as (
    select vi.producto_id, sum(vi.cantidad)::numeric as unidades,
           max(v.fecha::timestamptz) as ultima
    from public.venta_items vi join public.ventas v on v.id = vi.venta_id
    where v.estado <> 'anulada' and v.fecha >= (v_desde at time zone 'America/Bogota')::date and not vi.es_fraccionado
    group by 1
  )
  select p.id, p.nombre::text, p.codigo::text, p.stock_actual, p.stock_minimo,
         coalesce(pe.pedidos, 0), coalesce(pe.unidades, 0), coalesce(ve.unidades, 0),
         greatest(pe.ultima, ve.ultima)
  from public.productos p
  left join pedidos pe on pe.producto_id = p.id
  left join vendidos ve on ve.producto_id = p.id
  where p.activo and p.stock_actual <= greatest(p.stock_minimo, 0)
    and (pe.producto_id is not null or ve.producto_id is not null)
  order by coalesce(pe.pedidos, 0) desc, coalesce(pe.unidades, 0) + coalesce(ve.unidades, 0) desc, p.nombre
  limit 60;
end;
$$;
revoke all on function public.agotados_mas_pedidos(integer) from public, anon;
grant execute on function public.agotados_mas_pedidos(integer) to authenticated, service_role;

-- Deshacer:
-- drop function if exists public.agotados_mas_pedidos(integer);
-- drop trigger if exists trg_recibir_busqueda on web.busquedas;
-- drop function if exists web_copia.recibir_busqueda();
-- drop table if exists web.busquedas;
-- drop table if exists web_copia.limite_busquedas;
-- drop function if exists public.marcar_busqueda(uuid, text, text);
-- drop table if exists public.busquedas_sin_resultado;
