-- Aprobar precios de una recepción grande (cientos de renglones) tardaba más que los 8 s que la API le da a cada
-- petición: la base la cancelaba (57014) y no quedaba guardado ningún precio. Esta función tiene ahora hasta 60 s.
-- PostgREST aplica el statement_timeout de la función a la petición (db-hoisted-tx-settings), por eso basta con esto.
-- Migración `tiempo_aprobar_precios`. No cambia datos, reglas ni permisos.
alter function public.aprobar_precios_recepcion(uuid, jsonb) set statement_timeout to '60s';
notify pgrst, 'reload schema';

-- Deshacer:
-- alter function public.aprobar_precios_recepcion(uuid, jsonb) reset statement_timeout;
-- notify pgrst, 'reload schema';
