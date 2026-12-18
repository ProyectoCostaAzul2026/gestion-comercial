-- Factura electrónica de venta (emisión): datos fiscales del cliente, configuración, numeraciones autorizadas,
-- facturas y notas crédito emitidas, y los secretos (certificado, PIN, clave técnica, credenciales de Siigo) en Vault.
--
-- Cómo funciona: la base reserva el número (consecutivo sin huecos y en una sola transacción) y guarda una foto de la
-- venta (`preparar_factura_electronica` y `preparar_nota_credito`). El servidor de la app (Route Handler) arma el XML
-- UBL, calcula el CUFE, firma y lo manda por el conector elegido: `simulado` (prueba completa, sin validez fiscal),
-- `dian` (directo, detenido hasta tener certificado y habilitación) o `siigo` (respaldo, detenido hasta tener
-- credenciales). El resultado lo anota solo el servidor con la clave de servicio (`registrar_resultado_factura`).
--
-- Requiere vault (Supabase Vault). No cambia ventas, devoluciones ni las RPC de venta.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración factura_electronica_emision).
--
-- Deshacer: ver el final.

begin;

-- 1. Datos fiscales del cliente (tabla 13.2.1 de tipos de documento del anexo técnico)
alter table public.clientes
  add column if not exists tipo_documento text not null default '13'
    check (tipo_documento in ('11', '12', '13', '21', '22', '31', '41', '42', '47', '48', '50', '91')),
  add column if not exists dv text check (dv ~ '^[0-9]$'),
  add column if not exists tipo_persona text not null default 'natural' check (tipo_persona in ('natural', 'juridica')),
  add column if not exists responsabilidad_fiscal text not null default 'R-99-PN'
    check (responsabilidad_fiscal ~ '^(O-13|O-15|O-23|O-47|R-99-PN)(;(O-13|O-15|O-23|O-47|R-99-PN))*$'),
  add column if not exists responsable_iva boolean not null default false,
  add column if not exists municipio_codigo text check (municipio_codigo ~ '^[0-9]{5}$');

-- 2. Configuración (un solo registro). Sin secretos: esos van en Vault.
create table if not exists public.facturacion_config (
  id boolean primary key default true check (id),
  conector text not null default 'simulado' check (conector in ('simulado', 'dian', 'siigo')),
  ambiente text not null default 'pruebas' check (ambiente in ('pruebas', 'produccion')),
  emisor jsonb not null default '{}'::jsonb check (jsonb_typeof(emisor) = 'object'),
  software_id text,
  test_set_id text,
  siigo jsonb not null default '{}'::jsonb check (jsonb_typeof(siigo) = 'object'),
  -- Emitir sola al registrar una venta con la casilla de factura marcada (apagado hasta que Luis lo active)
  emitir_al_vender boolean not null default false,
  actualizado_en timestamptz not null default now()
);
insert into public.facturacion_config (id) values (true) on conflict (id) do nothing;
alter table public.facturacion_config enable row level security;
create policy facturacion_config_leer on public.facturacion_config for select to authenticated using (true);
create policy facturacion_config_editar on public.facturacion_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- 3. Numeraciones: la resolución de facturas que da la DIAN y el consecutivo de notas crédito
create table if not exists public.facturacion_resoluciones (
  id uuid primary key default gen_random_uuid(),
  ambiente text not null check (ambiente in ('pruebas', 'produccion')),
  tipo text not null check (tipo in ('factura', 'nota_credito')),
  prefijo text not null default '' check (prefijo ~ '^[A-Z0-9]{0,4}$'),
  resolucion text,
  fecha_resolucion date,
  vigente_desde date,
  vigente_hasta date,
  desde bigint not null check (desde >= 0),
  hasta bigint not null,
  siguiente bigint not null,
  activa boolean not null default true,
  creada_en timestamptz not null default now(),
  check (hasta >= desde),
  check (siguiente between desde and hasta + 1),
  check (tipo <> 'factura' or (resolucion is not null and vigente_desde is not null and vigente_hasta is not null
                               and vigente_hasta >= vigente_desde))
);
create unique index if not exists facturacion_resoluciones_una_activa
  on public.facturacion_resoluciones (ambiente, tipo) where activa;
alter table public.facturacion_resoluciones enable row level security;
create policy facturacion_resoluciones_leer on public.facturacion_resoluciones for select to authenticated using (true);
create policy facturacion_resoluciones_crear on public.facturacion_resoluciones for insert to authenticated
  with check ((select public.is_admin()));
create policy facturacion_resoluciones_editar on public.facturacion_resoluciones for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy facturacion_resoluciones_borrar on public.facturacion_resoluciones for delete to authenticated
  using ((select public.is_admin()));

-- 4. Facturas y notas crédito. Nadie escribe directo: solo las funciones de abajo.
create table if not exists public.facturas_electronicas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('factura', 'nota_credito')),
  venta_id uuid not null references public.ventas(id),
  factura_id uuid references public.facturas_electronicas(id),
  devolucion_id uuid references public.devoluciones(id),
  resolucion_id uuid not null references public.facturacion_resoluciones(id),
  ambiente text not null check (ambiente in ('pruebas', 'produccion')),
  conector text not null check (conector in ('simulado', 'dian', 'siigo')),
  prefijo text not null,
  numero bigint not null,
  numero_completo text generated always as (prefijo || numero::text) stored,
  emitida_en timestamptz not null default now(),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aceptada', 'rechazada', 'error', 'no_disponible')),
  cufe text,
  xml text,
  respuesta jsonb,
  mensajes jsonb not null default '[]'::jsonb,
  intentos integer not null default 0,
  documento jsonb not null,
  total numeric(14, 2) not null check (total >= 0),
  motivo_codigo text check (motivo_codigo in ('1', '2', '3', '4', '5', '6')),
  motivo text,
  externo_id text,
  creada_por uuid default auth.uid(),
  actualizada_en timestamptz not null default now(),
  unique (ambiente, prefijo, numero),
  check ((tipo = 'factura') = (factura_id is null)),
  check (tipo = 'nota_credito' or (devolucion_id is null and motivo_codigo is null))
);
create unique index if not exists facturas_electronicas_una_por_venta
  on public.facturas_electronicas (venta_id, ambiente, conector) where tipo = 'factura';
create unique index if not exists facturas_electronicas_una_por_devolucion
  on public.facturas_electronicas (factura_id, devolucion_id) where devolucion_id is not null;
create unique index if not exists facturas_electronicas_una_anulacion
  on public.facturas_electronicas (factura_id) where motivo_codigo = '2';
create index if not exists idx_facturas_electronicas_venta on public.facturas_electronicas (venta_id);
create index if not exists idx_facturas_electronicas_factura on public.facturas_electronicas (factura_id);
create index if not exists idx_facturas_electronicas_devolucion on public.facturas_electronicas (devolucion_id);
create index if not exists idx_facturas_electronicas_resolucion on public.facturas_electronicas (resolucion_id);
create index if not exists idx_facturas_electronicas_estado on public.facturas_electronicas (estado, emitida_en desc);
alter table public.facturas_electronicas enable row level security;
create policy facturas_electronicas_leer on public.facturas_electronicas for select to authenticated using (true);

-- 5. Secretos en Vault: se guardan desde Configuración y nunca se devuelven a la app; solo el servidor los lee.
create or replace function public.guardar_secreto_facturacion(p_nombre text, p_valor text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador cambia los datos de la factura electrónica';
  end if;
  if p_nombre not in ('fe_certificado', 'fe_certificado_clave', 'fe_software_pin', 'fe_clave_tecnica_pruebas',
                      'fe_clave_tecnica_produccion', 'siigo_usuario', 'siigo_llave') then
    raise exception 'Dato no válido: %', p_nombre;
  end if;
  select id into v_id from vault.secrets where name = p_nombre;
  if coalesce(p_valor, '') = '' then
    if v_id is not null then
      delete from vault.secrets where id = v_id;
    end if;
    return;
  end if;
  if length(p_valor) > 20000 then
    raise exception 'El dato es demasiado largo';
  end if;
  if v_id is null then
    perform vault.create_secret(p_valor, p_nombre, 'Factura electrónica');
  else
    perform vault.update_secret(v_id, p_valor);
  end if;
end;
$$;

create or replace function public.secretos_facturacion_guardados()
returns table (nombre text, actualizado timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  select s.name::text, s.updated_at
    from vault.secrets s
   where public.is_admin()
     and s.name in ('fe_certificado', 'fe_certificado_clave', 'fe_software_pin', 'fe_clave_tecnica_pruebas',
                    'fe_clave_tecnica_produccion', 'siigo_usuario', 'siigo_llave');
$$;

create or replace function public.secretos_facturacion()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(s.name, s.decrypted_secret), '{}'::jsonb)
    from vault.decrypted_secrets s
   where s.name in ('fe_certificado', 'fe_certificado_clave', 'fe_software_pin', 'fe_clave_tecnica_pruebas',
                    'fe_clave_tecnica_produccion', 'siigo_usuario', 'siigo_llave');
$$;

-- 6. Reservar el número de una factura y guardar la foto de la venta (vendedor o administrador)
create or replace function public.preparar_factura_electronica(p_venta_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_conf public.facturacion_config;
  v_ambiente text;
  v_venta public.ventas;
  v_cliente public.clientes;
  v_res public.facturacion_resoluciones;
  v_id uuid;
  v_doc jsonb;
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and activo) then
    raise exception 'Inicia sesión para facturar';
  end if;
  select * into v_conf from public.facturacion_config where id;
  v_ambiente := case when v_conf.conector = 'simulado' then 'pruebas' else v_conf.ambiente end;

  select * into v_venta from public.ventas where id = p_venta_id for update;
  if not found then
    raise exception 'La venta no existe';
  end if;
  if v_venta.estado = 'anulada' then
    raise exception 'La venta está anulada: no se puede facturar';
  end if;

  select id into v_id from public.facturas_electronicas
   where venta_id = p_venta_id and tipo = 'factura' and ambiente = v_ambiente and conector = v_conf.conector;
  if v_id is not null then
    return v_id; -- ya tiene número: se reintenta con el mismo
  end if;

  select * into v_cliente from public.clientes where id = v_venta.cliente_id;
  if v_cliente.es_cliente_generico then
    raise exception 'Para facturar, la venta debe tener un cliente con sus datos (no el cliente general)';
  end if;
  if length(regexp_replace(coalesce(v_cliente.nit_cc, ''), '[^0-9]', '', 'g')) < 5 then
    raise exception 'Falta el número de documento del cliente';
  end if;

  select * into v_res from public.facturacion_resoluciones
   where ambiente = v_ambiente and tipo = 'factura' and activa for update;
  if not found then
    raise exception 'Falta la numeración de facturas de % en Configuración > Factura electrónica', v_ambiente;
  end if;
  if v_res.siguiente > v_res.hasta then
    raise exception 'Se acabó la numeración autorizada: pide una nueva resolución a la DIAN';
  end if;
  if (now() at time zone 'America/Bogota')::date not between v_res.vigente_desde and v_res.vigente_hasta then
    raise exception 'La resolución de numeración no está vigente';
  end if;

  v_doc := jsonb_build_object(
    'venta', jsonb_build_object('id', v_venta.id, 'numero_ticket', v_venta.numero_ticket, 'fecha', v_venta.fecha,
      'hora', v_venta.hora, 'total', v_venta.total, 'tipo_pago', v_venta.tipo_pago),
    'cliente', jsonb_build_object('nombre', v_cliente.nombre, 'nit_cc', v_cliente.nit_cc,
      'tipo_documento', v_cliente.tipo_documento, 'dv', v_cliente.dv, 'tipo_persona', v_cliente.tipo_persona,
      'responsabilidad_fiscal', v_cliente.responsabilidad_fiscal, 'responsable_iva', v_cliente.responsable_iva,
      'direccion', v_cliente.direccion, 'municipio_codigo', v_cliente.municipio_codigo, 'email', v_cliente.email,
      'telefono', v_cliente.telefono),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', p.codigo, 'nombre', i.nombre_producto, 'cantidad', i.cantidad,
               'cantidad_fraccion', i.cantidad_fraccion, 'es_fraccionado', i.es_fraccionado,
               'unidad_medida', p.unidad_medida, 'precio_unitario', i.precio_unitario, 'subtotal', i.subtotal_linea,
               'iva_porcentaje', case when p.tiene_iva then p.porcentaje_iva else 0 end) order by i.id)
        from public.venta_items i left join public.productos p on p.id = i.producto_id
       where i.venta_id = p_venta_id), '[]'::jsonb),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', s.nombre_servicio, 'precio', s.precio_aplicado) order by s.created_at, s.id)
        from public.venta_servicios s where s.venta_id = p_venta_id), '[]'::jsonb),
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('metodo', vp.metodo, 'monto', vp.monto) order by vp.created_at, vp.id)
        from public.venta_pagos vp where vp.venta_id = p_venta_id), '[]'::jsonb),
    'credito', (select jsonb_build_object('fecha_pago_programada', vc.fecha_pago_programada)
                  from public.ventas_credito vc where vc.venta_id = p_venta_id limit 1)
  );

  insert into public.facturas_electronicas (tipo, venta_id, resolucion_id, ambiente, conector, prefijo, numero, documento, total)
  values ('factura', p_venta_id, v_res.id, v_ambiente, v_conf.conector, v_res.prefijo, v_res.siguiente, v_doc, v_venta.total)
  returning id into v_id;
  update public.facturacion_resoluciones set siguiente = siguiente + 1 where id = v_res.id;
  update public.ventas set factura_electronica = true where id = p_venta_id and not factura_electronica;
  return v_id;
end;
$$;

-- 7. Nota crédito de una factura aceptada: por una devolución (concepto 1) o por la anulación de la venta (concepto 2)
create or replace function public.preparar_nota_credito(p_factura_id uuid, p_devolucion_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_fac public.facturas_electronicas;
  v_res public.facturacion_resoluciones;
  v_estado text;
  v_id uuid;
  v_items jsonb;
  v_servicios jsonb := '[]'::jsonb;
  v_total numeric;
  v_codigo text;
  v_motivo text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador hace notas crédito';
  end if;
  select * into v_fac from public.facturas_electronicas where id = p_factura_id and tipo = 'factura' for update;
  if not found then
    raise exception 'La factura no existe';
  end if;
  if v_fac.estado <> 'aceptada' then
    raise exception 'La factura no está aceptada: reintenta o corrígela antes de hacer la nota';
  end if;

  if p_devolucion_id is null then
    select estado into v_estado from public.ventas where id = v_fac.venta_id;
    if v_estado <> 'anulada' then
      raise exception 'La venta no está anulada: para una devolución, elige la devolución';
    end if;
    select id into v_id from public.facturas_electronicas where factura_id = p_factura_id and motivo_codigo = '2';
    if v_id is not null then
      return v_id;
    end if;
    v_items := coalesce(v_fac.documento -> 'items', '[]'::jsonb);
    v_servicios := coalesce(v_fac.documento -> 'servicios', '[]'::jsonb);
    v_total := v_fac.total - coalesce((select sum(total) from public.facturas_electronicas where factura_id = p_factura_id), 0);
    v_codigo := '2';
    v_motivo := 'Anulación de la venta';
  else
    if not exists (select 1 from public.devoluciones where id = p_devolucion_id and venta_id = v_fac.venta_id) then
      raise exception 'La devolución no es de esta venta';
    end if;
    select id into v_id from public.facturas_electronicas where factura_id = p_factura_id and devolucion_id = p_devolucion_id;
    if v_id is not null then
      return v_id;
    end if;
    select jsonb_agg(jsonb_build_object('codigo', p.codigo, 'nombre', di.nombre_producto, 'cantidad', di.cantidad,
             'cantidad_fraccion', di.cantidad_fraccion, 'es_fraccionado', coalesce(vi.es_fraccionado, false),
             'unidad_medida', p.unidad_medida, 'precio_unitario', di.precio_unitario, 'subtotal', di.subtotal_devuelto,
             'iva_porcentaje', case when p.tiene_iva then p.porcentaje_iva else 0 end) order by di.id),
           coalesce(sum(di.subtotal_devuelto), 0)
      into v_items, v_total
      from public.devolucion_items di
      left join public.venta_items vi on vi.id = di.venta_item_id
      left join public.productos p on p.id = di.producto_id
     where di.devolucion_id = p_devolucion_id;
    v_codigo := '1';
    v_motivo := 'Devolución de productos';
  end if;

  if coalesce(v_total, 0) <= 0 then
    raise exception 'No hay nada que acreditar';
  end if;
  if v_total + coalesce((select sum(total) from public.facturas_electronicas where factura_id = p_factura_id), 0) > v_fac.total then
    raise exception 'La nota supera lo que queda de la factura';
  end if;

  select * into v_res from public.facturacion_resoluciones
   where ambiente = v_fac.ambiente and tipo = 'nota_credito' and activa for update;
  if not found then
    raise exception 'Falta la numeración de notas crédito de % en Configuración > Factura electrónica', v_fac.ambiente;
  end if;
  if v_res.siguiente > v_res.hasta then
    raise exception 'Se acabó la numeración de notas crédito';
  end if;

  insert into public.facturas_electronicas (tipo, venta_id, factura_id, devolucion_id, resolucion_id, ambiente, conector,
                                           prefijo, numero, documento, total, motivo_codigo, motivo)
  values ('nota_credito', v_fac.venta_id, v_fac.id, p_devolucion_id, v_res.id, v_fac.ambiente, v_fac.conector,
          v_res.prefijo, v_res.siguiente,
          v_fac.documento || jsonb_build_object(
            'items', v_items, 'servicios', v_servicios, 'pagos', '[]'::jsonb, 'total_nota', v_total,
            'referencia', jsonb_build_object('numero', v_fac.numero_completo, 'cufe', v_fac.cufe,
                                             'fecha', (v_fac.emitida_en at time zone 'America/Bogota')::date,
                                             'externo_id', v_fac.externo_id)),
          v_total, v_codigo, v_motivo)
  returning id into v_id;
  update public.facturacion_resoluciones set siguiente = siguiente + 1 where id = v_res.id;
  return v_id;
end;
$$;

-- 8. Resultado del envío: solo el servidor (clave de servicio). Una factura aceptada ya no cambia.
create or replace function public.registrar_resultado_factura(
  p_id uuid, p_estado text, p_cufe text, p_xml text, p_emitida_en timestamptz, p_respuesta jsonb, p_mensajes jsonb,
  p_externo_id text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  update public.facturas_electronicas
     set estado = p_estado,
         cufe = coalesce(p_cufe, cufe),
         xml = coalesce(p_xml, xml),
         emitida_en = coalesce(p_emitida_en, emitida_en),
         respuesta = p_respuesta,
         mensajes = coalesce(p_mensajes, '[]'::jsonb),
         intentos = intentos + 1,
         externo_id = coalesce(p_externo_id, externo_id),
         actualizada_en = now()
   where id = p_id and estado <> 'aceptada';
  if not found then
    raise exception 'La factura no existe o ya fue aceptada';
  end if;
end;
$$;

-- 9. Borrar las facturas del conector simulado (pruebas de Luis y del personal), sin tocar las reales
create or replace function public.borrar_facturas_simuladas()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_n integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador borra las facturas de prueba';
  end if;
  delete from public.facturas_electronicas where conector = 'simulado' and tipo = 'nota_credito';
  delete from public.facturas_electronicas where conector = 'simulado';
  get diagnostics v_n = row_count;
  update public.facturacion_resoluciones r
     set siguiente = coalesce((select max(f.numero) + 1 from public.facturas_electronicas f where f.resolucion_id = r.id), r.desde)
   where r.ambiente = 'pruebas';
  return v_n;
end;
$$;

revoke all on function public.guardar_secreto_facturacion(text, text) from public, anon;
revoke all on function public.secretos_facturacion_guardados() from public, anon;
revoke all on function public.secretos_facturacion() from public, anon, authenticated;
revoke all on function public.preparar_factura_electronica(uuid) from public, anon;
revoke all on function public.preparar_nota_credito(uuid, uuid) from public, anon;
revoke all on function public.registrar_resultado_factura(uuid, text, text, text, timestamptz, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.borrar_facturas_simuladas() from public, anon;
grant execute on function public.guardar_secreto_facturacion(text, text) to authenticated, service_role;
grant execute on function public.secretos_facturacion_guardados() to authenticated, service_role;
grant execute on function public.secretos_facturacion() to service_role;
grant execute on function public.preparar_factura_electronica(uuid) to authenticated, service_role;
grant execute on function public.preparar_nota_credito(uuid, uuid) to authenticated, service_role;
grant execute on function public.registrar_resultado_factura(uuid, text, text, text, timestamptz, jsonb, jsonb, text) to service_role;
grant execute on function public.borrar_facturas_simuladas() to authenticated, service_role;

revoke all on public.facturacion_config, public.facturacion_resoluciones, public.facturas_electronicas from anon;

commit;

-- Deshacer (borra las facturas emitidas: solo si todavía no hay facturas reales):
-- begin;
-- drop function if exists public.borrar_facturas_simuladas();
-- drop function if exists public.registrar_resultado_factura(uuid, text, text, text, timestamptz, jsonb, jsonb, text);
-- drop function if exists public.preparar_nota_credito(uuid, uuid);
-- drop function if exists public.preparar_factura_electronica(uuid);
-- drop function if exists public.secretos_facturacion();
-- drop function if exists public.secretos_facturacion_guardados();
-- drop function if exists public.guardar_secreto_facturacion(text, text);
-- drop table if exists public.facturas_electronicas;
-- drop table if exists public.facturacion_resoluciones;
-- drop table if exists public.facturacion_config;
-- alter table public.clientes drop column if exists tipo_documento, drop column if exists dv,
--   drop column if exists tipo_persona, drop column if exists responsabilidad_fiscal,
--   drop column if exists responsable_iva, drop column if exists municipio_codigo;
-- delete from vault.secrets where name in ('fe_certificado', 'fe_certificado_clave', 'fe_software_pin',
--   'fe_clave_tecnica_pruebas', 'fe_clave_tecnica_produccion', 'siigo_usuario', 'siigo_llave');
-- commit;
