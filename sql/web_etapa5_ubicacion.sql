-- Migración web_etapa5_ubicacion (aplicada en la base real el 2026-12-16)
--
-- Domicilio según la ubicación de la persona (pedido del dueño, 16 dic 2026). Gratis: sin servicios de mapas. La persona
-- toca "Usar mi ubicación" en la tienda, el navegador le pide permiso y la zona sale de la distancia en línea recta
-- entre su ubicación y la del local. Si no da permiso, elige la zona a mano como antes. La ubicación se guarda con el
-- pedido para que el domiciliario tenga el punto en el mapa (la autorización de datos de la tienda lo dice).
--
-- Qué hace:
--   1. configuracion_negocio.web_ubicacion: ubicación del local {"lat", "lng"}, se guarda en Sistema > Página web.
--      web.negocio.ubicacion_local la copia para la tienda (el local ya publica su dirección).
--   2. web.pedidos recibe cliente_lat y cliente_lng (la clave pública solo puede agregarlas, como el resto del buzón).
--   3. public.pedidos_web guarda cliente_lat, cliente_lng, distancia_km y zona_por ('ubicacion' o 'manual').
--   4. web_copia.recibir_pedido: con ubicación de la persona y del local, calcula la distancia y elige la zona más
--      cercana que la cubre (ignora la que mandó la tienda); si queda fuera de todas, rechaza el domicilio. Sin
--      ubicación, sigue con la zona elegida a mano.
--
-- Para deshacer:
--   volver a crear web_copia.recibir_pedido y web_copia.refrescar_negocio como en sql/web_etapa5_pedidos.sql y
--   sql/web_etapa4_configuracion.sql;
--   alter table public.pedidos_web drop column cliente_lat, drop column cliente_lng, drop column distancia_km,
--     drop column zona_por;
--   alter table web.pedidos drop column cliente_lat, drop column cliente_lng;
--   alter table web.negocio drop column ubicacion_local;
--   alter table public.configuracion_negocio drop column web_ubicacion;

-- 1. Ubicación del local ----------------------------------------------------------------------------------------------

alter table public.configuracion_negocio add column if not exists web_ubicacion jsonb;

alter table public.configuracion_negocio
  drop constraint if exists configuracion_web_ubicacion_punto,
  add constraint configuracion_web_ubicacion_punto check (
    web_ubicacion is null or (
      jsonb_typeof(web_ubicacion -> 'lat') = 'number' and jsonb_typeof(web_ubicacion -> 'lng') = 'number'
      and (web_ubicacion ->> 'lat')::numeric between -90 and 90
      and (web_ubicacion ->> 'lng')::numeric between -180 and 180));

comment on column public.configuracion_negocio.web_ubicacion is
  'Ubicación del local para calcular la distancia del domicilio: {"lat", "lng"}. null = zona elegida a mano.';

alter table web.negocio add column if not exists ubicacion_local jsonb;

comment on column web.negocio.ubicacion_local is 'Ubicación del local {"lat","lng"} (copia de configuracion_negocio.web_ubicacion).';

create or replace function web_copia.refrescar_negocio()
returns void
language sql
set search_path = ''
as $$
  insert into web.negocio as w (id, nombre, direccion, ciudad, telefono, whatsapp, horario_atencion, redes_sociales,
                                logo_url, horario, domicilios, ubicacion_local, actualizado_en)
  select 1, c.nombre, c.direccion, c.ciudad, c.telefono, c.whatsapp_negocio, c.horario_atencion,
         coalesce(c.redes_sociales, '{}'::jsonb), c.logo_url, c.web_horario, coalesce(c.web_domicilios, '[]'::jsonb),
         c.web_ubicacion, now()
  from public.configuracion_negocio c
  order by c.updated_at desc
  limit 1
  on conflict (id) do update set
    nombre = excluded.nombre, direccion = excluded.direccion, ciudad = excluded.ciudad, telefono = excluded.telefono,
    whatsapp = excluded.whatsapp, horario_atencion = excluded.horario_atencion,
    redes_sociales = excluded.redes_sociales, logo_url = excluded.logo_url, horario = excluded.horario,
    domicilios = excluded.domicilios, ubicacion_local = excluded.ubicacion_local, actualizado_en = now()
$$;

revoke execute on function web_copia.refrescar_negocio() from public, anon, authenticated, service_role;

-- 2 y 3. Ubicación de la persona -------------------------------------------------------------------------------------

alter table web.pedidos
  add column if not exists cliente_lat numeric,
  add column if not exists cliente_lng numeric;

grant insert (cliente_lat, cliente_lng) on web.pedidos to anon;

alter table public.pedidos_web
  add column if not exists cliente_lat numeric,
  add column if not exists cliente_lng numeric,
  add column if not exists distancia_km numeric,
  add column if not exists zona_por text;

alter table public.pedidos_web
  drop constraint if exists pedidos_web_zona_por,
  add constraint pedidos_web_zona_por check (zona_por is null or zona_por in ('ubicacion', 'manual'));

comment on column public.pedidos_web.cliente_lat is 'Ubicación que compartió la persona (solo domicilio), para el mapa.';
comment on column public.pedidos_web.distancia_km is 'Distancia en línea recta al local, si compartió la ubicación.';
comment on column public.pedidos_web.zona_por is 'Cómo se fijó la zona: ubicacion (calculada) o manual (la eligió).';

-- 4. El buzón calcula la zona --------------------------------------------------------------------------------------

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
  v_lat numeric := round(new.cliente_lat, 6);
  v_lng numeric := round(new.cliente_lng, 6);
  v_local jsonb;
  v_dist numeric;
  v_zona_por text;
  v_max numeric;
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
  if (v_lat is null) <> (v_lng is null) or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
    raise exception 'La ubicación llegó incompleta. Vuelve a tocar "Usar mi ubicación" o elige la zona a mano.';
  end if;
  if new.tipo = 'cotizacion' then
    new.entrega := 'recoger';
  elsif new.entrega = 'domicilio' then
    if v_direccion is null or v_barrio is null then
      raise exception 'Para el domicilio escribe la dirección y el barrio.';
    end if;
    -- Con la ubicación de la persona y la del local, la zona sale de la distancia en línea recta, no de lo que eligió.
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
                                  distancia_km, zona_por)
  values (new.codigo, new.tipo, new.entrega, v_nombre, v_tel, v_empresa, v_correo,
          case when new.entrega = 'domicilio' then v_direccion end,
          case when new.entrega = 'domicilio' then v_barrio end, v_notas,
          case when new.entrega = 'domicilio' then new.zona_hasta_km end, v_costo, v_subtotal, v_subtotal + v_costo,
          new.total_cliente, v_items, true, btrim(new.texto_autorizacion),
          jsonb_build_array(jsonb_build_object('estado', 'recibido', 'por', null, 'en', now(), 'motivo', null)),
          case when new.entrega = 'domicilio' then v_lat end, case when new.entrega = 'domicilio' then v_lng end,
          case when new.entrega = 'domicilio' then v_dist end, case when new.entrega = 'domicilio' then v_zona_por end);

  -- Nada se guarda en el buzón
  return null;
end;
$$;

revoke execute on function web_copia.recibir_pedido() from public, anon, authenticated, service_role;

select web_copia.refrescar_negocio();
