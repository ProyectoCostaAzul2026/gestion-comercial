-- Cargar el mapa del local en un solo viaje (23-dic-2026).
--
-- La página pedía las ubicaciones en 2 páginas y todas las asignaciones de productos en 4, una detrás de otra, solo para
-- contarlas. mapa_completo() devuelve en una consulta las plantas, la estructura, las ubicaciones activas (sin los campos
-- vacíos ni los que tienen su valor por defecto, que completa expandirMapa en src/lib/mapa-servidor.ts) y los conteos ya
-- sumados. mapa_conteos() vuelve a contar después de asignar o quitar productos, sin traer otra vez el mapa.
-- Las dos respetan RLS (security invoker): solo leen lo que ya puede leer quien tiene sesión.
--
-- Estado: aplicada en la base real el 2026-12-23. Deshacer: ver el final.

begin;

-- {"<ubicacion_id>": [productos, por confirmar]}
create function public.mapa_conteos()
returns jsonb language sql stable security invoker set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(ubicacion_id, jsonb_build_array(total, por_confirmar)), '{}'::jsonb)
  from (select ubicacion_id, count(*) total, count(*) filter (where estado = 'por_confirmar') por_confirmar
        from producto_ubicaciones group by ubicacion_id) c;
$$;

create function public.mapa_completo()
returns jsonb language sql stable security invoker set search_path to 'public' as $$
  select jsonb_build_object(
    'plantas', (select coalesce(jsonb_agg(to_jsonb(p) order by p.nivel), '[]'::jsonb) from mapa_plantas p),
    'estructura', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(e)) order by e.id), '[]'::jsonb) from mapa_estructura e),
    'ubicaciones', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', u.id, 'codigo', u.codigo, 'nombre', u.nombre, 'tipo', u.tipo, 'area', u.area, 'planta_id', u.planta_id, 'padre_id', u.padre_id,
        'x', u.x, 'y', u.y, 'z', nullif(u.z, 0), 'ancho', u.ancho, 'fondo', u.fondo, 'alto', u.alto, 'rotacion', nullif(u.rotacion, 0),
        'orden', nullif(u.orden, 0), 'frente', u.frente, 'cuerpo', u.cuerpo, 'color', u.color, 'forma', u.forma,
        'columnas', nullif(u.columnas, 1), 'descripcion', u.descripcion, 'foto', u.foto, 'es_partida', nullif(u.es_partida, false)
      )) order by u.codigo), '[]'::jsonb) from ubicaciones u where u.activo),
    'conteos', public.mapa_conteos());
$$;

revoke execute on function public.mapa_conteos(), public.mapa_completo() from public, anon;
grant execute on function public.mapa_conteos(), public.mapa_completo() to authenticated, service_role;

commit;

-- Deshacer:
-- drop function public.mapa_completo();
-- drop function public.mapa_conteos();
