-- Aprobar precios por partes (migración `aprobar_precios_por_partes`): `aprobar_precios_recepcion` recibe uno, varios o todos
-- los renglones de la recepción y solo guarda esos; los demás quedan como estaban. Antes exigía todos en una sola petición.
-- Con esto la app guarda cada producto por separado y las listas largas por tandas. La versión anterior de la app (que manda
-- todos) sigue funcionando igual. Aplicar antes de publicar la app. Prueba en `pruebas_web/28_aprobar_precios_por_partes.sql`.

create or replace function public.aprobar_precios_recepcion(p_recepcion_id uuid, p_precios jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '60s'
AS $function$
declare
  v_usuario_id uuid := auth.uid();
  v_rol text;
  v_recepcion record;
  v_item record;
  v_producto record;
  v_precio numeric;
  v_costo numeric;
  v_factor numeric;
  v_n integer := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  select rol into v_rol from profiles where id = v_usuario_id and activo;
  if v_rol is distinct from 'administrador' then
    raise exception 'Solo un administrador puede aprobar precios';
  end if;

  select * into v_recepcion from recepciones where id = p_recepcion_id for update;
  if not found then
    raise exception 'Recepción no encontrada';
  end if;
  if v_recepcion.estado <> 'abierta' then
    raise exception 'La recepción ya está cerrada';
  end if;
  if p_precios is null or jsonb_typeof(p_precios) <> 'array' or jsonb_array_length(p_precios) = 0 then
    raise exception 'No hay precios para aprobar';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_precios) e
    where not exists (select 1 from recepcion_items i
                      where i.id = (e->>'renglon_id')::uuid and i.recepcion_id = p_recepcion_id and i.producto_id is not null)
  ) then
    raise exception 'Los renglones de la recepción cambiaron: recarga la página y vuelve a aprobar';
  end if;

  perform set_config('app.origen_precio', 'recepcion', true);

  for v_item in
    -- Solo los renglones que llegaron: se puede guardar uno, una tanda o todos
    select * from recepcion_items where recepcion_id = p_recepcion_id and producto_id is not null
      and id in (select (e->>'renglon_id')::uuid from jsonb_array_elements(p_precios) e)
    order by created_at, id for update
  loop
    select * into v_producto from productos where id = v_item.producto_id for update;
    select (e->>'precio_venta')::numeric into v_precio
    from jsonb_array_elements(p_precios) e where (e->>'renglon_id')::uuid = v_item.id limit 1;
    if v_precio is null then
      raise exception 'Falta el precio de "%": recarga la página y vuelve a aprobar', v_producto.nombre;
    end if;
    v_precio := round(v_precio, 2);
    if v_precio <= 0 then
      raise exception 'El precio de "%" debe ser mayor que cero', v_producto.nombre;
    end if;

    -- Cómo estaba el producto antes de esta recepción (la primera vez): con eso eliminar_recepcion lo devuelve
    if v_item.antes is null or v_item.antes->>'producto_id' is distinct from v_producto.id::text then
      update recepcion_items set antes = jsonb_build_object(
        'producto_id', v_producto.id, 'en', clock_timestamp(), 'precio_venta', v_producto.precio_venta,
        'margen_calculado', v_producto.margen_calculado, 'activo', v_producto.activo,
        'proveedor', (select jsonb_build_object('precio_costo', pp.precio_costo, 'referencia', pp.referencia_proveedor)
                      from producto_proveedores pp where pp.producto_id = v_producto.id and pp.proveedor_id = v_recepcion.proveedor_id),
        'costo_fijo_de', (select jsonb_agg(pp.proveedor_id) from producto_proveedores pp where pp.producto_id = v_producto.id and pp.es_costo_base_manual))
      where id = v_item.id;
    end if;

    -- Costo del renglón en la forma del producto: el costo de un producto con iva_incluido trae el IVA
    v_factor := 1 + v_producto.porcentaje_iva / 100;
    v_costo := v_item.costo_unitario;
    if v_producto.tiene_iva and v_recepcion.costos_con_iva and not v_producto.iva_incluido then
      v_costo := v_costo / v_factor;
    elsif v_producto.tiene_iva and not v_recepcion.costos_con_iva and v_producto.iva_incluido then
      v_costo := v_costo * v_factor;
    end if;
    v_costo := round(v_costo, 2);

    if v_costo > 0 then
      update producto_proveedores set
        precio_costo = v_costo,
        referencia_proveedor = coalesce(v_item.referencia, referencia_proveedor)
      where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      if not found then
        insert into producto_proveedores (producto_id, proveedor_id, precio_costo, referencia_proveedor)
        values (v_producto.id, v_recepcion.proveedor_id, v_costo, v_item.referencia);
      end if;
      if exists (select 1 from producto_proveedores
                 where producto_id = v_producto.id and proveedor_id <> v_recepcion.proveedor_id and precio_costo = 0) then
        update producto_proveedores set es_costo_base_manual = false
        where producto_id = v_producto.id and proveedor_id <> v_recepcion.proveedor_id and es_costo_base_manual;
        update producto_proveedores set es_costo_base_manual = true
        where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
      end if;
    elsif v_item.referencia is not null then
      update producto_proveedores set referencia_proveedor = v_item.referencia
      where producto_id = v_producto.id and proveedor_id = v_recepcion.proveedor_id;
    end if;

    begin
      update productos p set
        precio_venta = v_precio,
        -- Mismo cálculo que calcularMargenCalculado (precio-utils.ts), con el costo base ya actualizado
        margen_calculado = case
          when coalesce(p.precio_costo_base, 0) > 0 then
            greatest(least(round((1 - (case when p.tiene_iva and p.iva_incluido
                                             then p.precio_costo_base / (1 + p.porcentaje_iva / 100)
                                             else p.precio_costo_base end)
                                      / (v_precio / (1 + p.porcentaje_iva / 100))) * 100, 2), 999.99), -999.99)
          else p.margen_calculado
        end,
        activo = true
      where p.id = v_producto.id;
    exception when unique_violation then
      raise exception 'No se puede activar "% %": ya hay un producto activo con el mismo nombre, marca y medida',
        v_producto.nombre, coalesce(v_producto.unidad_medida, '');
    end;

    update recepcion_items set precio_aprobado = v_precio, antes = antes || jsonb_build_object('costo_puesto', v_costo) where id = v_item.id;
    v_n := v_n + 1;
  end loop;

  perform set_config('app.origen_precio', '', true);
  update recepciones set precios_aprobados_at = now() where id = p_recepcion_id;
  return v_n;
end;
$function$;

revoke execute on function public.aprobar_precios_recepcion(uuid, jsonb) from public, anon;
grant execute on function public.aprobar_precios_recepcion(uuid, jsonb) to authenticated, service_role;

-- Deshacer: volver a crear la función con la versión de `eliminar_recepcion.sql` y aplicar `tiempo_aprobar_precios.sql`.
