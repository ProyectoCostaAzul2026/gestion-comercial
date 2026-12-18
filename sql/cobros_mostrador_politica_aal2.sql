-- Misma regla de cobros_mostrador (solo un administrador con verificación en dos pasos cambia pagos_config), escrita
-- para que auth.jwt() se evalúe una sola vez por consulta (aviso auth_rls_initplan de Supabase).
-- Aplicada en la base real el 18-dic con el sí de Luis (migración cobros_mostrador_politica_aal2).
-- Deshacer: volver a la versión de sql/cobros_mostrador.sql (es equivalente).

drop policy if exists pagos_config_editar on public.pagos_config;
create policy pagos_config_editar on public.pagos_config for update to authenticated
  using ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check ((select public.is_admin()) and ((select auth.jwt()) ->> 'aal') = 'aal2');
