-- Bandeja de WhatsApp atendida por el personal y configuración del asistente.
--
-- * Cualquier persona activa del equipo ve las conversaciones, toma una (el asistente deja de responder y queda a su
--   nombre), responde desde el sistema y la devuelve al asistente. El administrador puede tomar una que atiende otro.
-- * Responder solo se puede dentro de las 24 horas desde el último mensaje del cliente (regla de WhatsApp: después
--   solo con plantillas aprobadas, que cobran), si el cliente autorizó sus datos y no pidió la baja. La base decide;
--   el servidor solo envía lo que la base aprobó y anota si salió.
-- * Cuando el cliente pide un asesor, queda marcado para que la app avise al equipo.
-- * asistente_config: encender o apagar el asistente, saludo, horario de atención, mensaje fuera de horario, palabras
--   que piden asesor, horas con persona, límite diario por número y opciones del menú. La lee el webhook; la cambia el
--   administrador.
--
-- Aplicada en la base real el 18-dic con el sí de Luis (migración bandeja_whatsapp). Requiere asistente_whatsapp.
--
-- Deshacer: ver el final.

begin;

-- Persona activa del equipo (también la crea cobros_mostrador; es la misma)
create or replace function public.personal_activo()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and activo);
$$;
revoke all on function public.personal_activo() from public, anon;
grant execute on function public.personal_activo() to authenticated, service_role;

-- Configuración del asistente (un solo registro)
create table if not exists public.asistente_config (
  id boolean primary key default true check (id),
  activo boolean not null default true,
  saludo text check (length(saludo) <= 300),
  mensaje_fuera_horario text check (length(mensaje_fuera_horario) <= 300),
  atencion_desde time not null default '07:00',
  atencion_hasta time not null default '18:00',
  -- Días de atención, 1 = lunes ... 7 = domingo
  dias_atencion smallint[] not null default '{1,2,3,4,5,6}'
    check (dias_atencion <@ '{1,2,3,4,5,6,7}'::smallint[] and cardinality(dias_atencion) between 1 and 7),
  palabras_asesor text[] not null default '{}'
    check (cardinality(palabras_asesor) <= 20 and array_to_string(palabras_asesor, '') !~ '[^a-z0-9ñ ]'),
  horas_con_persona smallint not null default 12 check (horas_con_persona between 1 and 72),
  limite_dia smallint not null default 150 check (limite_dia between 10 and 1000),
  opciones jsonb not null default '{"buscar":true,"carrito":true,"estado":true,"horario":true,"persona":true}'::jsonb
    check (jsonb_typeof(opciones) = 'object'),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.profiles(id) on delete set null,
  check (atencion_desde < atencion_hasta)
);
create index if not exists idx_asistente_config_actualizado_por on public.asistente_config (actualizado_por);
insert into public.asistente_config (id) values (true) on conflict (id) do nothing;
alter table public.asistente_config enable row level security;
drop policy if exists asistente_config_leer on public.asistente_config;
create policy asistente_config_leer on public.asistente_config for select to authenticated
  using ((select public.personal_activo()));
drop policy if exists asistente_config_editar on public.asistente_config;
create policy asistente_config_editar on public.asistente_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.asistente_config from anon;
revoke insert, delete, truncate on public.asistente_config from authenticated;

create or replace function public.trg_asistente_config_autor()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := (select auth.uid());
  new.id := true;
  return new;
end;
$$;
drop trigger if exists trg_asistente_config_autor on public.asistente_config;
create trigger trg_asistente_config_autor before update on public.asistente_config
  for each row execute function public.trg_asistente_config_autor();

-- Quién atiende y cuándo pidió asesor
alter table public.asistente_conversaciones
  add column if not exists atendida_por uuid references public.profiles(id) on delete set null,
  add column if not exists atendida_desde timestamptz,
  add column if not exists pide_asesor_en timestamptz,
  add column if not exists ultimo_entrante_en timestamptz;
create index if not exists idx_asistente_conversaciones_atendida_por on public.asistente_conversaciones (atendida_por);
create index if not exists idx_asistente_conversaciones_pide_asesor on public.asistente_conversaciones (pide_asesor_en)
  where pide_asesor_en is not null;

-- Mensajes del personal: quién lo mandó y si WhatsApp lo recibió
alter table public.asistente_mensajes
  add column if not exists enviado_por uuid references public.profiles(id) on delete set null,
  add column if not exists envio text check (envio in ('pendiente', 'enviado', 'fallido'));
create index if not exists idx_asistente_mensajes_enviado_por on public.asistente_mensajes (enviado_por);

-- Todo el personal activo atiende (antes solo el administrador leía)
drop policy if exists asistente_conversaciones_admin on public.asistente_conversaciones;
drop policy if exists asistente_mensajes_admin on public.asistente_mensajes;
drop policy if exists asistente_conversaciones_personal on public.asistente_conversaciones;
drop policy if exists asistente_mensajes_personal on public.asistente_mensajes;
create policy asistente_conversaciones_personal on public.asistente_conversaciones for select to authenticated
  using ((select public.personal_activo()));
create policy asistente_mensajes_personal on public.asistente_mensajes for select to authenticated
  using ((select public.personal_activo()));
-- Segunda barrera: nadie escribe estas tablas directo, solo las funciones
revoke insert, update, delete, truncate on public.asistente_conversaciones, public.asistente_mensajes from authenticated;

-- El turno anota la hora del último mensaje del cliente (para la ventana de 24 horas) y usa el límite configurado.
-- Se borra y se crea de nuevo porque cambia el valor por defecto del límite (antes 150 fijo).
drop function if exists public.abrir_turno_asistente(text, text, text, jsonb, integer);
create function public.abrir_turno_asistente(
  p_telefono text, p_nombre text, p_whatsapp_id text, p_entrada jsonb, p_limite_dia integer default null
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
  v_limite integer := coalesce(p_limite_dia, (select limite_dia from public.asistente_config where id), 150);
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
         ultimo_mensaje_en = now(),
         ultimo_entrante_en = now()
   where telefono = p_telefono
  returning * into v_conv;

  return jsonb_build_object(
    'repetido', false,
    'permitido', not v_conv.baja and v_conv.mensajes_dia <= v_limite,
    'baja', v_conv.baja,
    'estado', v_conv.estado,
    'consentimiento', coalesce(v_conv.consentimiento, false),
    'limite', v_conv.mensajes_dia > v_limite,
    'atendida', v_conv.atendida_por is not null and v_conv.humano_hasta > now()
  );
end;
$$;

-- El asistente respondió. Además de lo de antes: pedir asesor deja la marca para el aviso, y si el cliente volvió al
-- menú (o se acabó el tiempo con persona) la conversación deja de estar a nombre de alguien.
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
        update public.asistente_conversaciones
           set baja = true, baja_en = now(), atendida_por = null, atendida_desde = null, pide_asesor_en = null
         where telefono = p_telefono;
      when 'pasar_a_persona' then
        update public.asistente_conversaciones
           set humano_hasta = coalesce((p_estado ->> 'humanoHasta')::timestamptz, now() + interval '12 hours'),
               pide_asesor_en = coalesce(pide_asesor_en, now())
         where telefono = p_telefono;
      else
        null;
    end case;
  end loop;
  if coalesce(p_estado ->> 'paso', '') <> 'humano' then
    update public.asistente_conversaciones
       set atendida_por = null, atendida_desde = null, pide_asesor_en = null, humano_hasta = null
     where telefono = p_telefono and (atendida_por is not null or pide_asesor_en is not null or humano_hasta is not null);
  end if;
  if jsonb_array_length(coalesce(p_salidas, '[]'::jsonb)) > 0 then
    insert into public.asistente_mensajes (telefono, direccion, contenido) values (p_telefono, 'sale', p_salidas);
  end if;
end;
$$;

-- Tomar una conversación: el asistente deja de responder mientras dure el tiempo con persona
create or replace function public.tomar_conversacion(p_telefono text)
returns public.asistente_conversaciones
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_c public.asistente_conversaciones;
  v_horas integer := coalesce((select horas_con_persona from public.asistente_config where id), 12);
  v_hasta timestamptz := now() + make_interval(hours => v_horas);
  v_quien text;
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  select * into v_c from public.asistente_conversaciones where telefono = p_telefono for update;
  if not found then
    raise exception 'No encontré la conversación';
  end if;
  if v_c.baja then
    raise exception 'El cliente pidió la baja: no se le puede escribir';
  end if;
  if v_c.atendida_por is not null and v_c.atendida_por <> (select auth.uid())
     and v_c.humano_hasta > now() and not public.is_admin() then
    select nombre_completo into v_quien from public.profiles where id = v_c.atendida_por;
    raise exception 'La atiende %: pídele que la devuelva o a un administrador', coalesce(v_quien, 'otra persona');
  end if;
  update public.asistente_conversaciones
     set atendida_por = (select auth.uid()), atendida_desde = now(), pide_asesor_en = null, humano_hasta = v_hasta,
         estado = estado || jsonb_build_object('paso', 'humano', 'humanoHasta', to_jsonb(v_hasta))
   where telefono = p_telefono
  returning * into v_c;
  return v_c;
end;
$$;

-- Devolver al asistente: vuelve a responder desde el menú
create or replace function public.devolver_conversacion(p_telefono text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_c public.asistente_conversaciones;
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  select * into v_c from public.asistente_conversaciones where telefono = p_telefono for update;
  if not found then
    raise exception 'No encontré la conversación';
  end if;
  if v_c.atendida_por is distinct from (select auth.uid()) and not public.is_admin() then
    raise exception 'Solo quien la atiende o un administrador la devuelve';
  end if;
  update public.asistente_conversaciones
     set atendida_por = null, atendida_desde = null, pide_asesor_en = null, humano_hasta = null,
         estado = estado || '{"paso":"menu","humanoHasta":null}'::jsonb
   where telefono = p_telefono;
end;
$$;

-- Respuesta de una persona: la base revisa todo y deja el mensaje "pendiente"; el servidor lo envía y lo marca
create or replace function public.preparar_respuesta_asesor(p_telefono text, p_texto text)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_c public.asistente_conversaciones;
  v_texto text := btrim(coalesce(p_texto, ''));
  v_id bigint;
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  if length(v_texto) = 0 or length(v_texto) > 2000 then
    raise exception 'Escribe un mensaje de hasta 2000 letras';
  end if;
  select * into v_c from public.asistente_conversaciones where telefono = p_telefono for update;
  if not found then
    raise exception 'No encontré la conversación';
  end if;
  if v_c.baja then
    raise exception 'El cliente pidió la baja: no se le puede escribir';
  end if;
  if not coalesce(v_c.consentimiento, false) then
    raise exception 'El cliente no ha autorizado sus datos: no se le puede escribir';
  end if;
  if v_c.atendida_por is distinct from (select auth.uid()) or coalesce(v_c.humano_hasta, '-infinity') <= now() then
    raise exception 'Primero toma la conversación';
  end if;
  if coalesce(v_c.ultimo_entrante_en, v_c.ultimo_mensaje_en, '-infinity') < now() - interval '24 hours' then
    raise exception 'Pasaron 24 horas desde el último mensaje del cliente: WhatsApp solo deja escribirle cuando vuelva a escribir';
  end if;
  -- Contra abusos: máximo 30 mensajes por persona y conversación en 10 minutos
  if (select count(*) from public.asistente_mensajes
       where telefono = p_telefono and enviado_por = (select auth.uid()) and creado_en > now() - interval '10 minutes') >= 30 then
    raise exception 'Demasiados mensajes seguidos: espera unos minutos';
  end if;
  insert into public.asistente_mensajes (telefono, direccion, contenido, enviado_por, envio)
  values (p_telefono, 'sale', jsonb_build_array(jsonb_build_object('tipo', 'texto', 'texto', v_texto)), (select auth.uid()), 'pendiente')
  returning id into v_id;
  update public.asistente_conversaciones
     set ultimo_mensaje_en = now(),
         humano_hasta = greatest(humano_hasta, now() + make_interval(hours => coalesce((select horas_con_persona from public.asistente_config where id), 12)))
   where telefono = p_telefono;
  return v_id;
end;
$$;

-- El servidor anota si WhatsApp recibió el mensaje (solo el mensaje pendiente de quien lo escribió, en 5 minutos)
create or replace function public.marcar_envio_asesor(p_id bigint, p_ok boolean, p_whatsapp_id text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.personal_activo() then
    raise exception 'Inicia sesión con un usuario activo';
  end if;
  update public.asistente_mensajes
     set envio = case when p_ok then 'enviado' else 'fallido' end,
         whatsapp_id = case when p_ok then left(p_whatsapp_id, 200) else whatsapp_id end
   where id = p_id and enviado_por = (select auth.uid()) and envio = 'pendiente' and creado_en > now() - interval '5 minutes';
  if not found then
    raise exception 'No encontré el mensaje pendiente';
  end if;
end;
$$;

-- Lo pendiente que nunca se marcó (el servidor se cayó en medio) queda como fallido
select cron.unschedule(jobname) from cron.job where jobname = 'vencer-mensajes-asesor';
select cron.schedule('vencer-mensajes-asesor', '*/10 * * * *',
  $$update public.asistente_mensajes set envio = 'fallido' where envio = 'pendiente' and creado_en < now() - interval '10 minutes'$$);

revoke all on function public.abrir_turno_asistente(text, text, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.cerrar_turno_asistente(text, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.tomar_conversacion(text) from public, anon;
revoke all on function public.devolver_conversacion(text) from public, anon;
revoke all on function public.preparar_respuesta_asesor(text, text) from public, anon;
revoke all on function public.marcar_envio_asesor(bigint, boolean, text) from public, anon;
revoke all on function public.trg_asistente_config_autor() from public, anon, authenticated;
grant execute on function public.abrir_turno_asistente(text, text, text, jsonb, integer) to service_role;
grant execute on function public.cerrar_turno_asistente(text, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.tomar_conversacion(text) to authenticated, service_role;
grant execute on function public.devolver_conversacion(text) to authenticated, service_role;
grant execute on function public.preparar_respuesta_asesor(text, text) to authenticated, service_role;
grant execute on function public.marcar_envio_asesor(bigint, boolean, text) to authenticated, service_role;

commit;

-- Deshacer:
-- begin;
-- select cron.unschedule('vencer-mensajes-asesor');
-- drop function if exists public.marcar_envio_asesor(bigint, boolean, text);
-- drop function if exists public.preparar_respuesta_asesor(text, text);
-- drop function if exists public.devolver_conversacion(text);
-- drop function if exists public.tomar_conversacion(text);
-- drop policy if exists asistente_conversaciones_personal on public.asistente_conversaciones;
-- drop policy if exists asistente_mensajes_personal on public.asistente_mensajes;
-- create policy asistente_conversaciones_admin on public.asistente_conversaciones for select to authenticated using ((select public.is_admin()));
-- create policy asistente_mensajes_admin on public.asistente_mensajes for select to authenticated using ((select public.is_admin()));
-- alter table public.asistente_mensajes drop column if exists enviado_por, drop column if exists envio;
-- alter table public.asistente_conversaciones drop column if exists atendida_por, drop column if exists atendida_desde,
--   drop column if exists pide_asesor_en, drop column if exists ultimo_entrante_en;
-- drop table if exists public.asistente_config;
-- drop function if exists public.trg_asistente_config_autor();
-- (volver a crear abrir_turno_asistente y cerrar_turno_asistente como en sql/asistente_whatsapp.sql; personal_activo
--  se deja si cobros_mostrador está aplicada)
-- commit;
