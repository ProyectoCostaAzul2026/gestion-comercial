-- Asistente de WhatsApp: conversaciones (estado del chat, autorización de datos, baja y paso a una persona) y registro
-- de mensajes. Lo escribe solo el webhook del servidor con la clave de servicio (`abrir_turno_asistente` y
-- `cerrar_turno_asistente`); el administrador lo lee en el sistema. Los pedidos del asistente entran por el buzón de la
-- tienda (web.pedidos), con sus mismas validaciones y precios: aquí no se crea nada de ventas ni pedidos.
--
-- Ley 1581 de 2012: se guarda la autorización con fecha y el texto aceptado; "BAJA" deja de escribirle al número;
-- `borrar_conversacion_asistente` borra los datos de un número que lo pida; los mensajes se borran solos a los 180 días.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración asistente_whatsapp).
--
-- Deshacer: ver el final.

begin;

create table if not exists public.asistente_conversaciones (
  telefono text primary key check (telefono ~ '^[0-9]{8,15}$'),
  nombre text,
  estado jsonb not null default '{}'::jsonb,
  consentimiento boolean,
  consentimiento_en timestamptz,
  consentimiento_texto text,
  baja boolean not null default false,
  baja_en timestamptz,
  humano_hasta timestamptz,
  mensajes_dia integer not null default 0,
  dia date not null default (now() at time zone 'America/Bogota')::date,
  ultimo_mensaje_en timestamptz,
  creada_en timestamptz not null default now()
);

create table if not exists public.asistente_mensajes (
  id bigint generated always as identity primary key,
  telefono text not null references public.asistente_conversaciones(telefono) on delete cascade,
  direccion text not null check (direccion in ('entra', 'sale')),
  whatsapp_id text,
  contenido jsonb not null,
  creado_en timestamptz not null default now()
);
create index if not exists idx_asistente_mensajes_telefono on public.asistente_mensajes (telefono, creado_en desc);
create unique index if not exists asistente_mensajes_whatsapp_id on public.asistente_mensajes (whatsapp_id) where whatsapp_id is not null;
create index if not exists idx_asistente_conversaciones_ultimo on public.asistente_conversaciones (ultimo_mensaje_en desc);

alter table public.asistente_conversaciones enable row level security;
alter table public.asistente_mensajes enable row level security;
create policy asistente_conversaciones_admin on public.asistente_conversaciones for select to authenticated using ((select public.is_admin()));
create policy asistente_mensajes_admin on public.asistente_mensajes for select to authenticated using ((select public.is_admin()));
revoke all on public.asistente_conversaciones, public.asistente_mensajes from anon;

-- Llega un mensaje: lo anota (una sola vez aunque Meta lo reintente) y dice si se puede responder
create or replace function public.abrir_turno_asistente(
  p_telefono text, p_nombre text, p_whatsapp_id text, p_entrada jsonb, p_limite_dia integer default 150
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_conv public.asistente_conversaciones;
  v_filas integer;
begin
  insert into public.asistente_conversaciones (telefono, nombre) values (p_telefono, left(p_nombre, 80))
  on conflict (telefono) do nothing;

  insert into public.asistente_mensajes (telefono, direccion, whatsapp_id, contenido)
  values (p_telefono, 'entra', p_whatsapp_id, coalesce(p_entrada, '{}'::jsonb))
  on conflict do nothing;
  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    return jsonb_build_object('repetido', true, 'permitido', false);
  end if;

  update public.asistente_conversaciones
     set nombre = coalesce(left(p_nombre, 80), nombre),
         mensajes_dia = case when dia = v_hoy then mensajes_dia + 1 else 1 end,
         dia = v_hoy,
         ultimo_mensaje_en = now()
   where telefono = p_telefono
  returning * into v_conv;

  return jsonb_build_object(
    'repetido', false,
    'permitido', not v_conv.baja and v_conv.mensajes_dia <= p_limite_dia,
    'baja', v_conv.baja,
    'estado', v_conv.estado,
    'consentimiento', coalesce(v_conv.consentimiento, false),
    'limite', v_conv.mensajes_dia > p_limite_dia
  );
end;
$$;

-- El asistente respondió: guarda el estado, lo que mandó y las acciones (autorización, baja, paso a una persona)
create or replace function public.cerrar_turno_asistente(p_telefono text, p_estado jsonb, p_salidas jsonb, p_acciones jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_accion jsonb;
begin
  update public.asistente_conversaciones set estado = coalesce(p_estado, estado) where telefono = p_telefono;
  if not found then
    raise exception 'La conversación no existe';
  end if;
  for v_accion in select value from jsonb_array_elements(coalesce(p_acciones, '[]'::jsonb)) loop
    case v_accion ->> 'tipo'
      when 'consentimiento' then
        update public.asistente_conversaciones
           set consentimiento = (v_accion ->> 'acepta')::boolean, consentimiento_en = now(),
               consentimiento_texto = left(v_accion ->> 'texto', 2000)
         where telefono = p_telefono;
      when 'baja' then
        update public.asistente_conversaciones set baja = true, baja_en = now() where telefono = p_telefono;
      when 'pasar_a_persona' then
        update public.asistente_conversaciones
           set humano_hasta = coalesce((p_estado ->> 'humanoHasta')::timestamptz, now() + interval '12 hours')
         where telefono = p_telefono;
      else
        null;
    end case;
  end loop;
  if jsonb_array_length(coalesce(p_salidas, '[]'::jsonb)) > 0 then
    insert into public.asistente_mensajes (telefono, direccion, contenido) values (p_telefono, 'sale', p_salidas);
  end if;
end;
$$;

-- Derecho de supresión: borra los mensajes y los datos del número. Si pidió la baja, queda solo la marca para no
-- volver a escribirle.
create or replace function public.borrar_conversacion_asistente(p_telefono text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador borra conversaciones';
  end if;
  delete from public.asistente_mensajes where telefono = p_telefono;
  delete from public.asistente_conversaciones where telefono = p_telefono and not baja;
  update public.asistente_conversaciones
     set nombre = null, estado = '{}'::jsonb, consentimiento = null, consentimiento_texto = null, humano_hasta = null
   where telefono = p_telefono;
end;
$$;

revoke all on function public.abrir_turno_asistente(text, text, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.cerrar_turno_asistente(text, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.borrar_conversacion_asistente(text) from public, anon;
grant execute on function public.abrir_turno_asistente(text, text, text, jsonb, integer) to service_role;
grant execute on function public.cerrar_turno_asistente(text, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.borrar_conversacion_asistente(text) to authenticated, service_role;

-- Los mensajes se borran solos a los 180 días (tarea diaria de pg_cron, 8:20 UTC)
select cron.schedule('purgar-mensajes-asistente', '20 8 * * *',
  $$delete from public.asistente_mensajes where creado_en < now() - interval '180 days'$$);

commit;

-- Deshacer:
-- begin;
-- select cron.unschedule('purgar-mensajes-asistente');
-- drop function if exists public.borrar_conversacion_asistente(text);
-- drop function if exists public.cerrar_turno_asistente(text, jsonb, jsonb, jsonb);
-- drop function if exists public.abrir_turno_asistente(text, text, text, jsonb, integer);
-- drop table if exists public.asistente_mensajes;
-- drop table if exists public.asistente_conversaciones;
-- commit;
