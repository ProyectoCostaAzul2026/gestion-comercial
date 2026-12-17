-- Pedido web cuya venta se anula (mejoras 17-dic).
-- Antes: al anular la venta de un pedido web, el pedido seguía "Entregado" con su venta_id apuntando a una venta anulada.
-- Ahora: el pedido pasa solo al estado nuevo 'venta_anulada' ("Venta anulada") y vuelve a la bandeja "Por revisar".
-- Desde ahí un administrador decide: cancelarlo (con motivo) o volver a aceptarlo, lo que suelta la venta anulada
-- para poder registrar otra venta del mismo pedido.
--
-- Deshacer: ver el bloque comentado al final.

begin;

-- 1. Estado nuevo
alter table public.pedidos_web drop constraint pedidos_web_estado_check;
alter table public.pedidos_web add constraint pedidos_web_estado_check check (estado = any (array[
  'recibido', 'aceptado', 'alistamiento', 'listo', 'entregado', 'cancelado', 'cotizada', 'venta_anulada']));

-- 2. Al anular una venta, su pedido web (si tiene) pasa a "Venta anulada"
create or replace function public.fn_pedido_web_venta_anulada()
returns trigger
language plpgsql
security definer  -- el pedido cambia aunque quien anula no pueda editar pedidos (la anulación ya la validó anular_venta)
set search_path to ''
as $$
begin
  update public.pedidos_web
     set estado = 'venta_anulada',
         actualizado_en = now(),
         historial = historial || jsonb_build_object(
           'estado', 'venta_anulada', 'por', (select auth.uid()), 'en', now(),
           'motivo', left('Se anuló la venta' || coalesce(' #' || new.numero_ticket::text, '')
                          || coalesce(': ' || nullif(btrim(new.motivo_anulacion), ''), ''), 300))
   where venta_id = new.id
     and estado <> 'venta_anulada';
  return null;
end;
$$;

revoke all on function public.fn_pedido_web_venta_anulada() from public, anon, authenticated;

drop trigger if exists trg_pedido_web_venta_anulada on public.ventas;
create trigger trg_pedido_web_venta_anulada
  after update of estado on public.ventas
  for each row
  when (new.estado = 'anulada' and old.estado is distinct from 'anulada')
  execute function public.fn_pedido_web_venta_anulada();

-- 3. Pasos permitidos: desde 'venta_anulada' solo un administrador puede aceptar de nuevo o cancelar.
--    Al aceptar de nuevo se suelta la venta anulada (venta_id = null) para registrar otra.
create or replace function public.cambiar_estado_pedido_web(p_id uuid, p_estado text, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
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
    or (v_p.estado = 'venta_anulada' and p_estado in ('aceptado', 'cancelado'))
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
         venta_id = case when v_p.estado = 'venta_anulada' and p_estado = 'aceptado' then null else venta_id end,
         actualizado_en = now(),
         historial = historial || jsonb_build_object('estado', p_estado, 'por', v_uid, 'en', now(),
                                                     'motivo', left(v_motivo, 300))
   where id = p_id;
end;
$function$;

commit;

-- Deshacer (solo si ningún pedido quedó en 'venta_anulada'; si hay, primero pásalos a 'cancelado'):
-- begin;
-- drop trigger if exists trg_pedido_web_venta_anulada on public.ventas;
-- drop function if exists public.fn_pedido_web_venta_anulada();
-- alter table public.pedidos_web drop constraint pedidos_web_estado_check;
-- alter table public.pedidos_web add constraint pedidos_web_estado_check check (estado = any (array[
--   'recibido', 'aceptado', 'alistamiento', 'listo', 'entregado', 'cancelado', 'cotizada']));
-- -- y volver a crear cambiar_estado_pedido_web sin la línea de 'venta_anulada' (ver sql/web_etapa5_pedidos.sql)
-- commit;
