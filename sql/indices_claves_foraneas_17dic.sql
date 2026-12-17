-- Índices para las claves foráneas de las tablas del 17-dic (aviso unindexed_foreign_keys de Supabase). Postgres no
-- crea índice para una clave foránea: sin él, borrar una promoción, una lista o un cupón, o un perfil, obliga a
-- recorrer entera la tabla que lo nombra para revisar que nadie lo use. Hoy casi todas están vacías y no se nota, pero
-- venta_items crece con cada venta. Solo crea índices: no cambia datos, permisos ni funciones.
--
-- Requiere las migraciones de búsquedas (PR #51), promociones, listas, kits y cupones (PR #53 a #58), todas ya
-- aplicadas en la base real. Aplicada en la base real el 17-dic con el sí de Luis (migración
-- indices_claves_foraneas_17dic; prueba de fugas sin fallas, 100 de 100). Deshacer: ver el final.

begin;

create index if not exists venta_items_promocion_id_idx on public.venta_items (promocion_id);
create index if not exists venta_items_lista_precio_id_idx on public.venta_items (lista_precio_id);
create index if not exists pedidos_web_cupon_id_idx on public.pedidos_web (cupon_id);
create index if not exists cupones_emitidos_cliente_id_idx on public.cupones_emitidos (cliente_id);
create index if not exists cupones_emitidos_venta_origen_id_idx on public.cupones_emitidos (venta_origen_id);
create index if not exists cupones_creado_por_idx on public.cupones (creado_por);
create index if not exists promociones_creado_por_idx on public.promociones (creado_por);
create index if not exists listas_precios_creado_por_idx on public.listas_precios (creado_por);
create index if not exists cliente_listas_asignado_por_idx on public.cliente_listas (asignado_por);
create index if not exists kits_creado_por_idx on public.kits (creado_por);
create index if not exists busquedas_sin_resultado_revisada_por_idx on public.busquedas_sin_resultado (revisada_por);

commit;

-- Deshacer:
-- begin;
-- drop index if exists public.venta_items_promocion_id_idx, public.venta_items_lista_precio_id_idx,
--   public.pedidos_web_cupon_id_idx, public.cupones_emitidos_cliente_id_idx, public.cupones_emitidos_venta_origen_id_idx,
--   public.cupones_creado_por_idx, public.promociones_creado_por_idx, public.listas_precios_creado_por_idx,
--   public.cliente_listas_asignado_por_idx, public.kits_creado_por_idx, public.busquedas_sin_resultado_revisada_por_idx;
-- commit;
