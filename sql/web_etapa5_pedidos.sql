-- Migración web_etapa5_pedidos (aplicada en la base real el 2026-12-16)
--
-- Etapa 5 del plan de la página web: los pedidos y las solicitudes de cotización de la tienda llegan al sistema.
--
-- Qué hace:
--   1. public.pedidos_web: los pedidos que llegan de la tienda, con su estado (recibido, aceptado, en alistamiento,
--      listo, entregado, cancelado; las cotizaciones pasan a "cotizada"). Solo el sistema la ve. El administrador ve
--      todo; el empleado ve los pedidos ya aceptados, para alistarlos y entregarlos.
--   2. web.pedidos: el buzón de la tienda. La clave pública solo puede AGREGAR, en las columnas que la tienda llena; no
--      puede leer, cambiar ni borrar. Un trigger revisa lo que llega, recalcula los precios con web.catalogo (la
--      tienda no pone precios), revisa la zona de domicilio y su mínimo con web.negocio, limita cuántos pedidos entran
--      por teléfono y por minuto, y pasa el pedido a public.pedidos_web. El buzón siempre queda vacío: ningún dato de
--      clientes se queda en el esquema web.
--   3. Dos funciones para el sistema (usuarios con sesión): cambiar_estado_pedido_web y registrar_venta_pedido_web.
--
-- Por qué la clave pública puede agregar en web.pedidos: es la única forma de que un pedido llegue sin darle a la tienda
-- una clave secreta. No puede leer nada de lo que agrega, y la función del trigger no se puede llamar desde afuera
-- (devuelve trigger y no tiene permiso de ejecución para nadie). sql/web_prueba_fuga.sql acepta ese único permiso.
--
-- Para deshacer:
--   drop table web.pedidos; drop function web_copia.recibir_pedido();
--   drop function public.cambiar_estado_pedido_web(uuid, text, text);
--   drop function public.registrar_venta_pedido_web(uuid, uuid);
--   drop table public.pedidos_web;

-- 1. Pedidos en el sistema --------------------------------------------------------------------------------------------

create table if not exists public.pedidos_web (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^W-[2-9A-HJ-NP-Z]{5}$'),
  tipo text not null check (tipo in ('pedido', 'cotizacion')),
  estado text not null default 'recibido'
    check (estado in ('recibido', 'aceptado', 'alistamiento', 'listo', 'entregado', 'cancelado', 'cotizada')),
  entrega text not null default 'recoger' check (entrega in ('recoger', 'domicilio')),
  nombre text not null,
  telefono text not null check (telefono ~ '^[36][0-9]{9}$'),
  empresa text,
  correo text,
  direccion text,
  barrio text,
  notas text,
  zona_hasta_km numeric,
  costo_domicilio numeric not null default 0 check (costo_domicilio >= 0),
  subtotal numeric not null check (subtotal >= 0),
  total numeric not null check (total >= 0),
  total_cliente numeric,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  autoriza_datos boolean not null check (autoriza_datos),
  texto_autorizacion text not null,
  motivo text,
  venta_id uuid references public.ventas (id) on delete set null,
  historial jsonb not null default '[]'::jsonb check (jsonb_typeof(historial) = 'array'),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.pedidos_web is
  'Pedidos y solicitudes de cotización que llegan de la tienda web (por web.pedidos). Se cambian solo con '
  'cambiar_estado_pedido_web y registrar_venta_pedido_web.';
comment on column public.pedidos_web.items is
  'Renglones con el precio del sistema al recibirlo: [{producto_id, codigo, nombre, medida, modo (unidad|fraccion), '
  'unidad, cantidad, precio, total}].';
comment on column public.pedidos_web.total_cliente is
  'Total que la tienda le mostró a la persona. Si difiere de total, la tienda tenía precios viejos en memoria.';
comment on column public.pedidos_web.historial is
  'Cambios de estado: [{estado, por (usuario), en, motivo}].';

create index if not exists pedidos_web_estado_idx on public.pedidos_web (estado, creado_en desc);
create index if not exists pedidos_web_telefono_idx on public.pedidos_web (telefono, creado_en desc);
create index if not exists pedidos_web_creado_idx on public.pedidos_web (creado_en desc);
create index if not exists pedidos_web_venta_idx on public.pedidos_web (venta_id) where venta_id is not null;

alter table public.pedidos_web enable row level security;

drop policy if exists pedidos_web_admin on public.pedidos_web;
create policy pedidos_web_admin on public.pedidos_web for select to authenticated
  using ((select public.is_admin()));

drop policy if exists pedidos_web_empleado on public.pedidos_web;
create policy pedidos_web_empleado on public.pedidos_web for select to authenticated
  using (tipo = 'pedido' and estado in ('aceptado', 'alistamiento', 'listo', 'entregado')
         and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));

revoke all on public.pedidos_web from public, anon, authenticated;
grant select on public.pedidos_web to authenticated;
grant all on public.pedidos_web to service_role;

-- 2. Buzón de la tienda -----------------------------------------------------------------------------------------------

create table if not exists web.pedidos (
  codigo text not null,
  tipo text not null default 'pedido',
  entrega text not null default 'recoger',
  nombre text not null,
  telefono text not null,
  empresa text,
  correo text,
  direccion text,
  barrio text,
  notas text,
  zona_hasta_km numeric,
  total_cliente numeric,
  items jsonb not null,
  autoriza_datos boolean not null default false,
  texto_autorizacion text not null,
  recibido_en timestamptz not null default now()
);

comment on table web.pedidos is
  'Buzón de la tienda: la clave pública agrega pedidos aquí y el trigger los pasa a public.pedidos_web. Siempre vacío.';
comment on column web.pedidos.items is
  'Lo que pide la persona, sin precios: [{producto_id, modo (u = unidad, f = fracción), cantidad, nombre}]. '
  'El nombre solo se usa en los mensajes de error.';

alter table web.pedidos enable row level security;

drop policy if exists pedidos_agregar_tienda on web.pedidos;
create policy pedidos_agregar_tienda on web.pedidos for insert to anon with check (autoriza_datos);

revoke all on web.pedidos from public, anon, authenticated, service_role;
grant insert (codigo, tipo, entrega, nombre, telefono, empresa, correo, direccion, barrio, notas, zona_hasta_km,
              total_cliente, items, autoriza_datos, texto_autorizacion)
  on web.pedidos to anon;

create or replace function web_copia.recibir_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
  v_unidad text;
  v_minimo numeric;
  v_items jsonb := '[]'::jsonb;
  v_vistos text[] := '{}';
  v_subtotal numeric := 0;
  v_zona jsonb;
  v_costo numeric := 0;
  v_quien text;
begin
  -- Datos de la persona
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

  -- Límites para que nadie llene el buzón
  if (select count(*) from public.pedidos_web where telefono = v_tel and creado_en > now() - interval '1 hour') >= 5 then
    raise exception 'Ya recibimos varios pedidos de este número en la última hora. Escríbenos por WhatsApp y te ayudamos.';
  end if;
  if (select count(*) from public.pedidos_web where creado_en > now() - interval '10 minutes') >= 40 then
    raise exception 'En este momento estamos recibiendo muchos pedidos. Inténtalo en unos minutos o escríbenos por WhatsApp.';
  end if;

  -- Renglones, con el precio del sistema
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'Tu lista está vacía.';
  end if;
  if jsonb_array_length(new.items) > 80 then
    raise exception 'La lista tiene demasiados productos para un pedido web. Escríbenos por WhatsApp y te ayudamos.';
  end if;

  for v_item in select value from jsonb_array_elements(new.items) loop
    v_quien := coalesce(nullif(left(btrim(v_item ->> 'nombre'), 80), ''), 'Un producto de tu lista');
    v_modo := v_item ->> 'modo';
    if jsonb_typeof(v_item -> 'cantidad') <> 'number' or v_modo not in ('u', 'f')
       or coalesce(v_item ->> 'producto_id', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'El pedido llegó incompleto. Recarga la página e inténtalo de nuevo.';
    end if;
    v_cant := (v_item ->> 'cantidad')::numeric;
    if (v_item ->> 'producto_id') || v_modo = any (v_vistos) then
      raise exception '% aparece dos veces en la lista.', v_quien;
    end if;
    v_vistos := v_vistos || ((v_item ->> 'producto_id') || v_modo);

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
      -- Como en Nueva venta: la cantidad es múltiplo de la cantidad mínima del producto (mínimo 3 m: 3, 6, 9...)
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
      -- Precio por cantidad: el tramo con el "desde" más alto que no pase la cantidad
      select coalesce((select (t ->> 'precio')::numeric
                         from jsonb_array_elements(v_prod.precios_cantidad) t
                        where (t ->> 'desde')::numeric <= v_cant and (t ->> 'precio')::numeric > 0
                        order by (t ->> 'desde')::numeric desc
                        limit 1), v_prod.precio)
        into v_precio;
      v_unidad := 'unidad';
    end if;

    v_items := v_items || jsonb_build_object(
      'producto_id', v_prod.producto_id, 'codigo', v_prod.codigo, 'nombre', v_prod.nombre, 'medida', v_prod.medida,
      'modo', case v_modo when 'f' then 'fraccion' else 'unidad' end, 'unidad', v_unidad,
      'cantidad', v_cant, 'precio', v_precio, 'total', round(v_precio * v_cant));
    v_subtotal := v_subtotal + round(v_precio * v_cant);
  end loop;

  -- Entrega
  if new.tipo = 'cotizacion' then
    new.entrega := 'recoger';
  elsif new.entrega = 'domicilio' then
    if v_direccion is null or v_barrio is null then
      raise exception 'Para el domicilio escribe la dirección y el barrio.';
    end if;
    select z into v_zona
      from web.negocio n, jsonb_array_elements(n.domicilios) z
     where n.id = 1 and (z ->> 'hasta_km')::numeric = new.zona_hasta_km
     limit 1;
    if v_zona is null then
      raise exception 'La zona de domicilio que elegiste ya no está disponible. Recarga la página y elige otra.';
    end if;
    if v_subtotal < coalesce((v_zona ->> 'minimo')::numeric, 0) then
      raise exception 'Para domicilio en esa zona el pedido mínimo es de $%. Agrega productos o elige recoger en el local.',
        replace(to_char((v_zona ->> 'minimo')::numeric, 'FM999,999,999'), ',', '.');
    end if;
    v_costo := coalesce((v_zona ->> 'costo')::numeric, 0);
  end if;

  insert into public.pedidos_web (codigo, tipo, entrega, nombre, telefono, empresa, correo, direccion, barrio, notas,
                                  zona_hasta_km, costo_domicilio, subtotal, total, total_cliente, items,
                                  autoriza_datos, texto_autorizacion, historial)
  values (new.codigo, new.tipo, new.entrega, v_nombre, v_tel, v_empresa, v_correo,
          case when new.entrega = 'domicilio' then v_direccion end,
          case when new.entrega = 'domicilio' then v_barrio end, v_notas,
          case when new.entrega = 'domicilio' then new.zona_hasta_km end, v_costo, v_subtotal, v_subtotal + v_costo,
          new.total_cliente, v_items, true, btrim(new.texto_autorizacion),
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'por', null, 'en', now(), 'motivo', null)));

  -- Nada se guarda en el buzón
  return null;
end;
$$;

revoke execute on function web_copia.recibir_pedido() from public, anon, authenticated, service_role;

drop trigger if exists trg_recibir_pedido on web.pedidos;
create trigger trg_recibir_pedido before insert on web.pedidos
  for each row execute function web_copia.recibir_pedido();

-- 3. Cambios desde el sistema -----------------------------------------------------------------------------------------

-- Pasos permitidos:
--   recibido -> aceptado | cotizada (solo cotizaciones) | cancelado
--   cotizada -> aceptado | cancelado
--   aceptado -> alistamiento | listo | cancelado
--   alistamiento -> listo | cancelado
--   listo -> entregado | cancelado
-- Aceptar, cancelar y marcar cotizada: solo el administrador. El empleado alista y entrega lo aceptado.
create or replace function public.cambiar_estado_pedido_web(p_id uuid, p_estado text, p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_p public.pedidos_web%rowtype;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  v_admin := (select public.is_admin());
  select * into v_p from public.pedidos_web where id = p_id for update;
  if not found then raise exception 'El pedido ya no existe'; end if;
  if v_p.estado = p_estado then return; end if;

  if not (
       (v_p.estado = 'recibido' and p_estado in ('aceptado', 'cancelado'))
    or (v_p.estado = 'recibido' and p_estado = 'cotizada' and v_p.tipo = 'cotizacion')
    or (v_p.estado = 'cotizada' and p_estado in ('aceptado', 'cancelado'))
    or (v_p.estado = 'aceptado' and p_estado in ('alistamiento', 'listo', 'cancelado'))
    or (v_p.estado = 'alistamiento' and p_estado in ('listo', 'cancelado'))
    or (v_p.estado = 'listo' and p_estado in ('entregado', 'cancelado'))
  ) then
    raise exception 'El pedido está en "%" y no puede pasar a "%"', v_p.estado, p_estado;
  end if;
  if p_estado in ('aceptado', 'cancelado', 'cotizada') and not v_admin then
    raise exception 'Solo un administrador puede aceptar, cancelar o cotizar pedidos de la web';
  end if;
  if not v_admin and not (v_p.tipo = 'pedido' and v_p.estado in ('aceptado', 'alistamiento', 'listo')) then
    raise exception 'No tienes acceso a este pedido';
  end if;
  if p_estado = 'cancelado' and v_motivo is null then
    raise exception 'Escribe el motivo de la cancelación';
  end if;

  update public.pedidos_web
     set estado = p_estado,
         motivo = case when p_estado = 'cancelado' then left(v_motivo, 300) else motivo end,
         actualizado_en = now(),
         historial = historial || jsonb_build_object('estado', p_estado, 'por', v_uid, 'en', now(),
                                                     'motivo', left(v_motivo, 300))
   where id = p_id;
end;
$$;

revoke execute on function public.cambiar_estado_pedido_web(uuid, text, text) from public, anon;
grant execute on function public.cambiar_estado_pedido_web(uuid, text, text) to authenticated, service_role;

-- Une el pedido con la venta que se registró para él y lo da por entregado. La venta la registra el sistema como
-- cualquier otra (Ventas > Nueva venta con el pedido cargado).
create or replace function public.registrar_venta_pedido_web(p_id uuid, p_venta_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_p public.pedidos_web%rowtype;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  v_admin := (select public.is_admin());
  select * into v_p from public.pedidos_web where id = p_id for update;
  if not found then raise exception 'El pedido ya no existe'; end if;
  if v_p.venta_id is not null then raise exception 'Este pedido ya tiene una venta registrada'; end if;
  if v_p.estado not in ('aceptado', 'alistamiento', 'listo') then
    raise exception 'Primero acepta el pedido. Ahora está en "%"', v_p.estado;
  end if;
  if not v_admin and v_p.tipo <> 'pedido' then raise exception 'No tienes acceso a este pedido'; end if;
  if not exists (select 1 from public.ventas where id = p_venta_id and estado <> 'anulada') then
    raise exception 'La venta no existe o está anulada';
  end if;
  if exists (select 1 from public.pedidos_web where venta_id = p_venta_id) then
    raise exception 'Esa venta ya está unida a otro pedido de la web';
  end if;

  update public.pedidos_web
     set estado = 'entregado', venta_id = p_venta_id, actualizado_en = now(),
         historial = historial || jsonb_build_object('estado', 'entregado', 'por', v_uid, 'en', now(),
                                                     'motivo', 'Venta registrada')
   where id = p_id;
end;
$$;

revoke execute on function public.registrar_venta_pedido_web(uuid, uuid) from public, anon;
grant execute on function public.registrar_venta_pedido_web(uuid, uuid) to authenticated, service_role;
