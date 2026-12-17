-- Arreglos de cupones (auditoría del 17-dic). Requiere sql/cupones.sql y sql/pedido_web_venta_anulada.sql (estado
-- 'venta_anulada' de los pedidos web). No cambia cobros: solo cuándo un cupón cuenta como usado.
--
-- 1. Un cliente que gana un segundo cupón automático de la misma regla no lo podía usar. La regla "Compra desde un
--    valor" entrega otro código cuando el cliente ya usó el anterior, pero el índice "una vez por cliente y cupón"
--    también contaba los códigos automáticos (guardan en cupon_id la regla que los entregó), así que el segundo uso
--    chocaba con el primero y salía "ya se usó con este número". Ahora ese índice es solo para los cupones con código;
--    cada código automático sigue sirviendo una sola vez por su propio índice (cupones_usos_emitido_idx).
--
-- 2. Un pedido web cuya venta se anula pasa a 'venta_anulada', y desde ahí el administrador puede volver a aceptarlo y
--    venderlo otra vez con el precio del cupón. Pasar a 'venta_anulada' liberaba el uso, así que mientras tanto el
--    cliente podía usar el mismo cupón en otro pedido y quedaba usado dos veces. Ahora el uso de un pedido web solo se
--    libera al cancelarlo (también si se cancela desde 'venta_anulada').
--
-- Aplicada en la base real el 17-dic con el sí de Luis (migración cupones_arreglos; función igual a este archivo y
-- prueba de fugas sin fallas, 100 de 100). Deshacer: ver el final.

begin;

-- 1. "Una vez por cliente" solo para los cupones con código
drop index if exists public.cupones_usos_cliente_idx;
create unique index cupones_usos_cliente_idx on public.cupones_usos (cupon_id, telefono)
  where not anulado and emitido_id is null;

-- 2. El uso de un pedido web se libera solo al cancelarlo
create or replace function web_copia.tg_cupones_pedido()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  begin
    if new.estado = 'cancelado' and old.estado is distinct from new.estado then
      update public.cupones_usos set anulado = true where pedido_web_id = new.id and not anulado;
    end if;
    if new.venta_id is not null and old.venta_id is distinct from new.venta_id then
      update public.cupones_usos set venta_id = new.venta_id where pedido_web_id = new.id;
    end if;
  exception when others then
    perform web_copia.registrar_error('cupones pedido', sqlerrm, sqlstate);
  end;
  return null;
end;
$$;
revoke all on function web_copia.tg_cupones_pedido() from public, anon, authenticated;

commit;

-- Deshacer:
-- begin;
-- drop index if exists public.cupones_usos_cliente_idx;
-- -- Falla si un cliente ya tiene dos usos activos de la misma regla automática: anular antes el más nuevo.
-- create unique index cupones_usos_cliente_idx on public.cupones_usos (cupon_id, telefono) where not anulado;
-- -- Y volver a crear web_copia.tg_cupones_pedido desde sql/cupones.sql (sección 8), que también libera el uso en
-- -- 'venta_anulada'.
-- commit;
