-- Buscador de productos: la medida exacta sale primero.
-- Estado: aplicada en la base real el 2026-12-23 (migración buscador_prioriza_medida).
--
-- Antes, «bombillo 9» ordenaba solo por parecido con el nombre, y todas las medidas de un grupo se llaman igual: el de 9 W
-- podía salir después del de 15 W. Ahora manda cuántas palabras cumple el producto, contando la medida; luego, el parecido
-- de siempre. No cambian los datos que devuelve, los permisos ni qué productos encuentra, solo el orden.

begin;

CREATE OR REPLACE FUNCTION public.buscar_productos(p_query text)
 RETURNS TABLE(id uuid, nombre text, codigo text, descripcion text, marca text, unidad_medida text, precio_venta numeric, stock_almacen integer, stock_bodega integer, ubicacion text, vender_por_fraccion boolean, medida_venta text, cantidad_total_unidad numeric, cantidad_minima_venta numeric, precio_por_unidad_medida numeric, remanente_fraccion numeric, tiene_iva boolean, iva_incluido boolean, porcentaje_iva numeric, imagen_url text, peso_unitario_g numeric, precios_cantidad jsonb, precios_fraccion jsonb, promocion jsonb, similitud real)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with palabras as (
    select unnest(string_to_array(trim(p_query), ' ')) as palabra
  ),
  scores as (
    select
      p.id,
      p.nombre,
      p.codigo,
      p.descripcion,
      p.marca,
      p.unidad_medida,
      p.precio_venta,
      p.stock_almacen,
      p.stock_bodega,
      p.ubicacion,
      p.vender_por_fraccion,
      p.medida_venta,
      p.cantidad_total_unidad,
      p.cantidad_minima_venta,
      p.precio_por_unidad_medida,
      p.remanente_fraccion,
      p.tiene_iva,
      p.iva_incluido,
      p.porcentaje_iva,
      p.imagen_url,
      p.peso_unitario_g,
      -- Precios por cantidad del producto, de menor a mayor cantidad mínima
      (select coalesce(jsonb_agg(jsonb_build_object('cantidad_minima', t.cantidad_minima,
                                                    'precio_unitario', t.precio_unitario)
                                 order by t.cantidad_minima), '[]'::jsonb)
       from precios_cantidad t where t.producto_id = p.id) as precios_cantidad,
      -- Lo mismo para la venta por fracción (desde tantos metros o kilos)
      (select coalesce(jsonb_agg(jsonb_build_object('cantidad_minima', t.cantidad_minima,
                                                    'precio_unitario', t.precio_unitario)
                                 order by t.cantidad_minima), '[]'::jsonb)
       from precios_fraccion t where t.producto_id = p.id and p.vender_por_fraccion) as precios_fraccion,
      -- Promoción vigente: {id, nombre, precio, hasta} o null
      (select jsonb_build_object('id', pr.promocion_id, 'nombre', pr.nombre, 'precio', pr.precio, 'hasta', pr.hasta)
       from precio_promocion(p.id) pr) as promocion,
      -- Similitud combinada: exacta tiene más peso
      greatest(
        similarity(p.nombre, p_query),
        similarity(coalesce(p.marca, ''), p_query),
        similarity(coalesce(p.descripcion, ''), p_query),
        word_similarity(p_query, p.nombre),
        word_similarity(p_query, coalesce(p.marca, '')),
        case when p.nombre ilike '%' || p_query || '%' then 1.0 else 0 end,
        case when coalesce(p.marca, '') ilike '%' || p_query || '%' then 0.9 else 0 end,
        case when coalesce(p.codigo, '') ilike '%' || p_query || '%' then 0.9 else 0 end
      ) as similitud
    from productos p
    where p.activo = true
      and (
        -- Coincidencia exacta parcial en cualquier campo
        p.nombre ilike '%' || p_query || '%'
        or coalesce(p.codigo, '') ilike '%' || p_query || '%'
        or coalesce(p.marca, '') ilike '%' || p_query || '%'
        or coalesce(p.descripcion, '') ilike '%' || p_query || '%'
        or coalesce(p.unidad_medida, '') ilike '%' || p_query || '%'
        -- Búsqueda por palabras individuales
        or exists (
          select 1 from palabras
          where p.nombre ilike '%' || palabra || '%'
             or coalesce(p.marca, '') ilike '%' || palabra || '%'
             or coalesce(p.descripcion, '') ilike '%' || palabra || '%'
        )
        -- Búsqueda difusa (tolera typos)
        or similarity(p.nombre, p_query) > 0.2
        or similarity(coalesce(p.marca, ''), p_query) > 0.2
        or word_similarity(p_query, p.nombre) > 0.3
      )
  )
  select s.*
  from scores s
  cross join lateral (
    -- Cuántas palabras de la búsqueda cumple el producto. Un número es una medida: vale completo si es la medida exacta
    -- («9» es 9 W, no 15 W) y menos si es una parte
    -- («3/4» o «10» en 3/4x10) o solo empieza así.
    select coalesce(sum(
      case
        when w ~ '[0-9]' then
          case
            when w = any (string_to_array(lower(coalesce(s.unidad_medida, '')), ' '))
              or w = replace(lower(coalesce(s.unidad_medida, '')), ' ', '')
              or w = lower(coalesce(s.codigo, '')) then 1
            when w = any (regexp_split_to_array(lower(coalesce(s.unidad_medida, '')), '[ x]+')) then 0.8
            when starts_with(lower(coalesce(s.unidad_medida, '')), w) or strpos(lower(s.nombre), w) > 0 then 0.6
            else 0
          end
        when length(w) > 1 and (strpos(lower(s.nombre), w) > 0 or strpos(lower(coalesce(s.marca, '')), w) > 0) then 1
        when w = any (string_to_array(lower(coalesce(s.unidad_medida, '')), ' ')) then 0.5
        when length(w) > 1 and strpos(lower(coalesce(s.descripcion, '')), w) > 0 then 0.3
        else 0
      end), 0) as puntos
    from (select distinct lower(palabra) as w from palabras where palabra <> '') x
  ) c
  order by c.puntos desc, s.similitud desc, s.nombre, s.codigo
  limit 10;
$function$;

commit;

-- Deshacer: volver a correr el «create or replace function public.buscar_productos» de sql/precios_por_fraccion.sql.
