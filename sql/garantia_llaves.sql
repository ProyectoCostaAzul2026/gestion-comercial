-- Garantía de los duplicados de llaves (23-dic-2026).
--
-- Un duplicado tiene garantía del 100 %: si no abre, se repasa; si sigue sin abrir, se hace otra sin cobrar (se gasta otro
-- modelo); y si tampoco, se devuelve el dinero. Aquí queda cada duplicado con su cliente y quién lo hizo
-- (duplicados_llaves) y cada paso de la garantía (duplicados_llaves_pasos).
--
--   - registrar_duplicados_llave: uno o varios a la vez, de una venta o sueltos. No mueve inventario ni dinero: el modelo
--     ya salió con la venta.
--   - garantia_duplicado_llave: 'repaso' (no gasta nada), 'rehecha' (saca del inventario los modelos gastados, sin cobrar)
--     o 'devolucion' (solo administrador: usa devolver_productos, así que cuadra con la venta, la caja y el crédito; el
--     modelo cortado no vuelve al inventario). Saltarse un paso exige escribir por qué.
--
-- Qué productos son llaves para duplicar lo dice producto_familias.es_llave (al aplicar: la familia «Llave Virgen»).
--
-- Estado: aplicada en la base real el 2026-12-23. Deshacer: ver el final.

begin;

alter table public.producto_familias add column es_llave boolean not null default false;
comment on column public.producto_familias.es_llave is 'Sus productos son modelos de llave para duplicar: la venta ofrece registrar el duplicado y su garantía';
update public.producto_familias set es_llave = true where nombre_base = 'Llave Virgen';

create table public.duplicados_llaves (
  id uuid primary key default gen_random_uuid(),
  numero integer generated always as identity unique,
  venta_id uuid references public.ventas(id) on delete set null,
  venta_item_id uuid references public.venta_items(id) on delete set null,
  producto_id uuid not null references public.productos(id) on delete restrict,
  nombre_modelo text not null check (length(nombre_modelo) between 1 and 300),
  cantidad integer not null default 1 check (cantidad between 1 and 100),
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nombre text check (length(cliente_nombre) <= 120),
  cliente_telefono text check (length(cliente_telefono) <= 30),
  hecha_por uuid references public.profiles(id) on delete set null,
  estado text not null default 'entregada' check (estado in ('entregada', 'repasada', 'rehecha', 'devuelta')),
  cantidad_devuelta integer not null default 0 check (cantidad_devuelta >= 0),
  notas text check (length(notas) <= 500),
  registrado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint duplicados_llaves_devueltas_check check (cantidad_devuelta <= cantidad)
);
create index idx_duplicados_llaves_venta on public.duplicados_llaves (venta_id) where venta_id is not null;
create index idx_duplicados_llaves_venta_item on public.duplicados_llaves (venta_item_id) where venta_item_id is not null;
create index idx_duplicados_llaves_producto on public.duplicados_llaves (producto_id);
create index idx_duplicados_llaves_cliente on public.duplicados_llaves (cliente_id) where cliente_id is not null;
create index idx_duplicados_llaves_hecha_por on public.duplicados_llaves (hecha_por);
create index idx_duplicados_llaves_registrado_por on public.duplicados_llaves (registrado_por);
create index idx_duplicados_llaves_fecha on public.duplicados_llaves (created_at desc, id);

create table public.duplicados_llaves_pasos (
  id uuid primary key default gen_random_uuid(),
  duplicado_id uuid not null references public.duplicados_llaves(id) on delete cascade,
  tipo text not null check (tipo in ('repaso', 'rehecha', 'devolucion')),
  cantidad integer not null default 1 check (cantidad between 1 and 100),
  -- Modelo gastado al hacerla de nuevo (puede ser otro) y lo que costó cada uno
  producto_id uuid references public.productos(id) on delete restrict,
  costo_unitario numeric(12,2) not null default 0,
  hecho_por uuid references public.profiles(id) on delete set null,
  monto numeric(12,2) not null default 0 check (monto >= 0),
  medio text check (medio in ('efectivo', 'nequi', 'daviplata', 'tarjeta')),
  nota text check (length(nota) <= 500),
  registrado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_duplicados_llaves_pasos_duplicado on public.duplicados_llaves_pasos (duplicado_id, created_at);
create index idx_duplicados_llaves_pasos_producto on public.duplicados_llaves_pasos (producto_id) where producto_id is not null;
create index idx_duplicados_llaves_pasos_hecho_por on public.duplicados_llaves_pasos (hecho_por);
create index idx_duplicados_llaves_pasos_registrado_por on public.duplicados_llaves_pasos (registrado_por);
create index idx_duplicados_llaves_pasos_fecha on public.duplicados_llaves_pasos (created_at desc, id);

-- Las lee el personal activo; solo las escriben las dos funciones de abajo
alter table public.duplicados_llaves enable row level security;
alter table public.duplicados_llaves_pasos enable row level security;
revoke all on public.duplicados_llaves, public.duplicados_llaves_pasos from public, anon, authenticated;
grant select on public.duplicados_llaves, public.duplicados_llaves_pasos to authenticated;
grant all on public.duplicados_llaves, public.duplicados_llaves_pasos to service_role;
create policy duplicados_llaves_select on public.duplicados_llaves for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));
create policy duplicados_llaves_pasos_select on public.duplicados_llaves_pasos for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));

-- Registrar: [{producto_id, cantidad, venta_id?, cliente_id?, cliente_nombre?, cliente_telefono?, hecha_por?, notas?}]
create function public.registrar_duplicados_llave(p_llaves jsonb)
returns uuid[] language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_llave jsonb;
  v_producto record;
  v_venta record;
  v_item_id uuid;
  v_vendidas integer;
  v_registradas integer;
  v_cantidad integer;
  v_cliente_id uuid;
  v_nombre text;
  v_telefono text;
  v_hecha_por uuid;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  if p_llaves is null or jsonb_typeof(p_llaves) <> 'array' or jsonb_array_length(p_llaves) not between 1 and 30 then
    raise exception 'Elige entre 1 y 30 llaves para registrar';
  end if;

  for v_llave in select value from jsonb_array_elements(p_llaves) loop
    select p.id, p.nombre, p.unidad_medida, coalesce(f.es_llave, false) as es_llave into v_producto
    from productos p left join producto_familias f on f.id = p.familia_id
    where p.id = (v_llave->>'producto_id')::uuid;
    if not found then raise exception 'El modelo de llave ya no existe'; end if;
    if not v_producto.es_llave then raise exception '"%" no es un modelo de llave para duplicar', v_producto.nombre; end if;

    v_cantidad := coalesce((v_llave->>'cantidad')::integer, 1);
    if v_cantidad not between 1 and 100 then raise exception 'La cantidad de llaves debe estar entre 1 y 100'; end if;

    v_hecha_por := coalesce(nullif(v_llave->>'hecha_por', '')::uuid, v_uid);
    if not exists (select 1 from profiles where id = v_hecha_por and activo) then
      raise exception 'Elige quién hizo la llave';
    end if;

    v_cliente_id := nullif(v_llave->>'cliente_id', '')::uuid;
    v_nombre := nullif(left(trim(coalesce(v_llave->>'cliente_nombre', '')), 120), '');
    v_telefono := nullif(left(trim(coalesce(v_llave->>'cliente_telefono', '')), 30), '');
    v_item_id := null;

    if nullif(v_llave->>'venta_id', '') is not null then
      -- El bloqueo de la venta evita registrar dos veces las mismas llaves
      select * into v_venta from ventas where id = (v_llave->>'venta_id')::uuid for update;
      if not found then raise exception 'La venta no existe'; end if;
      if v_venta.estado = 'anulada' then raise exception 'Esa venta está anulada'; end if;
      select vi.id into v_item_id from venta_items vi
      where vi.venta_id = v_venta.id and vi.producto_id = v_producto.id and not vi.es_fraccionado
      order by vi.cantidad desc, vi.id limit 1;
      if v_item_id is null then raise exception 'La venta no tiene la llave "%"', v_producto.nombre; end if;
      select coalesce(sum(vi.cantidad), 0) into v_vendidas from venta_items vi
      where vi.venta_id = v_venta.id and vi.producto_id = v_producto.id and not vi.es_fraccionado;
      select coalesce(sum(d.cantidad), 0) into v_registradas from duplicados_llaves d
      where d.venta_id = v_venta.id and d.producto_id = v_producto.id;
      if v_registradas + v_cantidad > v_vendidas then
        raise exception 'De "%" se vendieron % en esa venta y ya hay % registradas', concat_ws(' ', v_producto.nombre, v_producto.unidad_medida), v_vendidas, v_registradas;
      end if;
      -- Sin cliente escrito, el de la venta (menos el Cliente General)
      if v_cliente_id is null and v_nombre is null then
        select c.id into v_cliente_id from clientes c where c.id = v_venta.cliente_id and not c.es_cliente_generico;
      end if;
    end if;

    if v_cliente_id is not null then
      select coalesce(v_nombre, c.nombre), coalesce(v_telefono, c.telefono) into v_nombre, v_telefono
      from clientes c where c.id = v_cliente_id;
      if not found then raise exception 'El cliente no existe'; end if;
    end if;

    insert into duplicados_llaves (venta_id, venta_item_id, producto_id, nombre_modelo, cantidad, cliente_id, cliente_nombre,
      cliente_telefono, hecha_por, notas, registrado_por)
    values (nullif(v_llave->>'venta_id', '')::uuid, v_item_id, v_producto.id,
      v_producto.nombre || coalesce(' ' || v_producto.unidad_medida, ''), v_cantidad, v_cliente_id, left(v_nombre, 120),
      left(v_telefono, 30), v_hecha_por, nullif(left(trim(coalesce(v_llave->>'notas', '')), 500), ''), v_uid)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end;
$function$;

-- Un paso de la garantía. Devuelve {estado, gastadas, monto}
create function public.garantia_duplicado_llave(
  p_duplicado_id uuid, p_tipo text, p_cantidad integer default 1, p_hecho_por uuid default null, p_nota text default null,
  p_producto_id uuid default null, p_medio text default null, p_monto numeric default null
) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_dup record;
  v_producto record;
  v_hecho_por uuid := coalesce(p_hecho_por, v_uid);
  v_nota text := nullif(left(trim(coalesce(p_nota, '')), 500), '');
  v_quedan integer;
  v_de_almacen integer;
  v_resto integer;
  v_linea record;
  v_items jsonb := '[]'::jsonb;
  v_antes uuid[];
  v_monto numeric := 0;
  v_deuda numeric := 0;
  v_medio text;
  v_estado text;
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  if p_tipo is null or p_tipo not in ('repaso', 'rehecha', 'devolucion') then
    raise exception 'Paso de garantía no válido';
  end if;

  select * into v_dup from duplicados_llaves where id = p_duplicado_id for update;
  if not found then raise exception 'Ese duplicado ya no existe'; end if;
  v_quedan := v_dup.cantidad - v_dup.cantidad_devuelta;
  if v_quedan <= 0 then raise exception 'A este duplicado ya se le devolvió el dinero'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > v_quedan then
    raise exception 'La cantidad debe estar entre 1 y %', v_quedan;
  end if;
  if not exists (select 1 from profiles where id = v_hecho_por and activo) then raise exception 'Elige quién la hizo'; end if;

  if p_tipo = 'repaso' then
    insert into duplicados_llaves_pasos (duplicado_id, tipo, cantidad, hecho_por, nota, registrado_por)
    values (v_dup.id, 'repaso', p_cantidad, v_hecho_por, v_nota, v_uid);
    v_estado := case when v_dup.estado = 'entregada' then 'repasada' else v_dup.estado end;

  elsif p_tipo = 'rehecha' then
    if v_nota is null and not exists (select 1 from duplicados_llaves_pasos where duplicado_id = v_dup.id and tipo = 'repaso') then
      raise exception 'Primero se repasa la llave. Si no tiene caso repasarla, escribe por qué';
    end if;
    select p.*, coalesce(f.es_llave, false) as es_llave into v_producto
    from productos p left join producto_familias f on f.id = p.familia_id
    where p.id = coalesce(p_producto_id, v_dup.producto_id) for update of p;
    if not found then raise exception 'El modelo de llave ya no existe'; end if;
    if not v_producto.es_llave then raise exception '"%" no es un modelo de llave para duplicar', v_producto.nombre; end if;
    if v_producto.stock_actual < p_cantidad then
      raise exception 'No quedan suficientes de "%" (hay %)', concat_ws(' ', v_producto.nombre, v_producto.unidad_medida), v_producto.stock_actual;
    end if;
    v_de_almacen := least(greatest(v_producto.stock_almacen, 0), p_cantidad);
    update productos set stock_almacen = stock_almacen - v_de_almacen, stock_bodega = stock_bodega - (p_cantidad - v_de_almacen)
    where id = v_producto.id;
    insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id, notas)
    values (v_producto.id, 'ajuste', p_cantidad, v_producto.stock_actual, v_producto.stock_actual - p_cantidad, v_dup.id,
      'garantia_llave', v_uid, format('Garantía del duplicado %s: se hizo de nuevo, sin cobro', v_dup.numero));
    insert into duplicados_llaves_pasos (duplicado_id, tipo, cantidad, producto_id, costo_unitario, hecho_por, nota, registrado_por)
    values (v_dup.id, 'rehecha', p_cantidad, v_producto.id, coalesce(v_producto.precio_costo_base, 0), v_hecho_por, v_nota, v_uid);
    v_estado := case when v_dup.estado = 'devuelta' then 'devuelta' else 'rehecha' end;

  else
    if not exists (select 1 from profiles where id = v_uid and rol = 'administrador' and activo) then
      raise exception 'Solo un administrador puede devolver el dinero';
    end if;
    if v_nota is null and not exists (select 1 from duplicados_llaves_pasos where duplicado_id = v_dup.id and tipo = 'rehecha') then
      raise exception 'Antes de devolver el dinero se hace otra llave. Si no tiene caso, escribe por qué';
    end if;
    v_medio := lower(coalesce(nullif(trim(p_medio), ''), 'efectivo'));
    if v_medio not in ('efectivo', 'nequi', 'daviplata', 'tarjeta') then raise exception 'Medio de devolución no válido: %', p_medio; end if;

    if v_dup.venta_id is not null then
      -- Lo que falta por devolver en las líneas de esa llave (puede ir en más de una: suelta y en un kit)
      v_resto := p_cantidad;
      for v_linea in
        select vi.id, vi.cantidad - coalesce((select sum(di.cantidad) from devolucion_items di where di.venta_item_id = vi.id), 0)::integer as quedan
        from venta_items vi
        where vi.venta_id = v_dup.venta_id and vi.producto_id = v_dup.producto_id and not vi.es_fraccionado
        order by (vi.id = v_dup.venta_item_id) desc nulls last, vi.id
      loop
        exit when v_resto = 0;
        continue when v_linea.quedan <= 0;
        v_items := v_items || jsonb_build_object('venta_item_id', v_linea.id, 'cantidad', least(v_resto, v_linea.quedan));
        v_resto := v_resto - least(v_resto, v_linea.quedan);
      end loop;
      if v_resto > 0 then raise exception 'Esas llaves ya se devolvieron en la venta'; end if;

      select coalesce(array_agg(d.id), '{}') into v_antes from devoluciones d where d.venta_id = v_dup.venta_id;
      perform devolver_productos(v_dup.venta_id, v_items,
        format('Garantía del duplicado de llave %s%s', v_dup.numero, coalesce(': ' || v_nota, '')), v_medio);
      -- La devolución que acaba de quedar: lo que salió en dinero y lo que bajó de la deuda
      select d.monto_devuelto, -coalesce(d.ajuste_credito, 0) into v_monto, v_deuda
      from devoluciones d where d.venta_id = v_dup.venta_id and d.id <> all (v_antes);

      -- devolver_productos regresa el modelo al inventario, pero la llave ya está cortada: vuelve a salir
      select * into v_producto from productos where id = v_dup.producto_id for update;
      update productos set stock_almacen = stock_almacen - p_cantidad where id = v_dup.producto_id;
      insert into movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, referencia_id, referencia_tipo, empleado_id, notas)
      values (v_dup.producto_id, 'ajuste', p_cantidad, v_producto.stock_actual, v_producto.stock_actual - p_cantidad, v_dup.id,
        'garantia_llave', v_uid, format('Garantía del duplicado %s: la llave cortada no vuelve al inventario', v_dup.numero));
    else
      v_monto := round(coalesce(p_monto, 0), 2);
      if v_monto <= 0 then raise exception 'Escribe cuánto dinero se devuelve'; end if;
      perform registrar_gasto_caja(format('Devolución de dinero, duplicado de llave %s', v_dup.numero), 'Otros', v_monto,
        jsonb_build_array(jsonb_build_object('fuente', v_medio, 'monto', v_monto)), null, v_nota);
    end if;

    insert into duplicados_llaves_pasos (duplicado_id, tipo, cantidad, hecho_por, monto, medio, nota, registrado_por)
    values (v_dup.id, 'devolucion', p_cantidad, null, coalesce(v_monto, 0) + coalesce(v_deuda, 0), v_medio, v_nota, v_uid);
    update duplicados_llaves set cantidad_devuelta = cantidad_devuelta + p_cantidad where id = v_dup.id;
    v_estado := case when v_quedan = p_cantidad then 'devuelta' else v_dup.estado end;
  end if;

  update duplicados_llaves set estado = v_estado where id = v_dup.id;
  return jsonb_build_object('estado', v_estado,
    'gastadas', case when p_tipo = 'rehecha' then p_cantidad else 0 end,
    'monto', coalesce(v_monto, 0), 'deuda', coalesce(v_deuda, 0));
end;
$function$;

revoke execute on function public.registrar_duplicados_llave(jsonb) from public, anon;
revoke execute on function public.garantia_duplicado_llave(uuid, text, integer, uuid, text, uuid, text, numeric) from public, anon;
grant execute on function public.registrar_duplicados_llave(jsonb) to authenticated, service_role;
grant execute on function public.garantia_duplicado_llave(uuid, text, integer, uuid, text, uuid, text, numeric) to authenticated, service_role;

-- Bitácora de borrados, como las demás tablas del negocio
do $$
declare t text;
begin
  if to_regprocedure('public.fn_bitacora_borrado()') is not null then
    foreach t in array array['duplicados_llaves', 'duplicados_llaves_pasos'] loop
      execute format('create trigger trg_bitacora_borrado after delete on public.%I referencing old table as borradas for each statement execute function public.fn_bitacora_borrado()', t);
      execute format('create trigger trg_bitacora_vaciado after truncate on public.%I for each statement execute function public.fn_bitacora_vaciado()', t);
    end loop;
  end if;
end;
$$;

commit;

-- Deshacer (borra el registro de duplicados; las ventas, la caja y los movimientos de inventario no se tocan):
-- begin;
-- drop function public.garantia_duplicado_llave(uuid, text, integer, uuid, text, uuid, text, numeric);
-- drop function public.registrar_duplicados_llave(jsonb);
-- drop table public.duplicados_llaves_pasos;
-- drop table public.duplicados_llaves;
-- alter table public.producto_familias drop column es_llave;
-- commit;
