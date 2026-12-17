-- Catálogo al instante en la tienda web (mejoras 17-dic).
--
-- Hoy la tienda guarda el catálogo y los datos del negocio hasta 5 minutos. Con esto, cada vez que la copia cambia
-- web.catalogo o web.negocio, la tienda borra lo guardado en segundos y el cliente ve el precio y la existencia nuevos.
--
-- 1. web.cambios_catalogo: dos filas ('catalogo' y 'negocio') con la hora del último cambio. La tienda la lee con la
--    clave pública (solo lectura, como el resto del esquema web). No guarda nada privado.
-- 2. web_copia.marcar_cambio_tienda(): triggers AFTER por sentencia en web.catalogo (insert, update, delete) y
--    web.negocio (insert, update). Solo cuentan las sentencias que de verdad cambiaron filas. Actualizan la hora y, una
--    vez por transacción y por etiqueta, le piden a la tienda (POST, sin datos) que mire esa tabla. La dirección sale de
--    Supabase Vault (secreto tienda_aviso_url); mientras no exista, el trigger solo marca la hora. Si algo falla, la
--    escritura sigue igual.
--
-- La tienda no recibe ninguna clave: la ruta /api/catalogo-cambio no confía en lo que le mandan, solo lee
-- web.cambios_catalogo y borra lo guardado si la hora es nueva. Mientras la tienda pida el ingreso de Vercel, el aviso
-- no le llega y todo sigue con la espera de 5 minutos de hoy.
--
-- Después de aplicar, una vez (la dirección es pública, no es una clave):
--   select vault.create_secret('https://tienda-costa-azul.vercel.app/api/catalogo-cambio', 'tienda_aviso_url');
--
-- Deshacer: ver el bloque comentado al final.

begin;

create extension if not exists pg_net;

-- 1. Hora del último cambio
create table if not exists web.cambios_catalogo (
  etiqueta text primary key check (etiqueta in ('catalogo', 'negocio')),
  cambiado_en timestamptz not null default now()
);
comment on table web.cambios_catalogo is
  'Hora del último cambio de web.catalogo y web.negocio. La tienda la lee para borrar su copia guardada al instante.';

insert into web.cambios_catalogo (etiqueta) values ('catalogo'), ('negocio') on conflict (etiqueta) do nothing;

alter table web.cambios_catalogo enable row level security;
drop policy if exists cambios_catalogo_lectura on web.cambios_catalogo;
create policy cambios_catalogo_lectura on web.cambios_catalogo for select to anon, authenticated using (true);
revoke all on web.cambios_catalogo from anon, authenticated;
grant select on web.cambios_catalogo to anon, authenticated;

-- 2. Marca y aviso
create or replace function web_copia.marcar_cambio_tienda()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_etiqueta text := case tg_table_name when 'catalogo' then 'catalogo' when 'negocio' then 'negocio' end;
  v_url text;
begin
  if v_etiqueta is null or not exists (select 1 from cambiadas) then
    return null;
  end if;

  insert into web.cambios_catalogo as c (etiqueta, cambiado_en) values (v_etiqueta, now())
  on conflict (etiqueta) do update set cambiado_en = excluded.cambiado_en;

  -- Un solo aviso por transacción y etiqueta (la copia hace varias sentencias seguidas)
  if current_setting('web_copia.aviso_' || v_etiqueta, true) = '1' then
    return null;
  end if;
  perform set_config('web_copia.aviso_' || v_etiqueta, '1', true);

  begin
    if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then
      return null;
    end if;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'tienda_aviso_url' limit 1$q$
      into v_url;
    if v_url is null or v_url not like 'https://%' then
      return null;
    end if;
    -- pg_net manda la petición después de confirmar la transacción, cuando la tienda ya puede leer la hora nueva
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
      using v_url, '{}'::jsonb, jsonb_build_object('Content-Type', 'application/json');
  exception when others then
    raise warning 'No se pudo avisar a la tienda del cambio de %: %', v_etiqueta, sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function web_copia.marcar_cambio_tienda() from public, anon, authenticated;

drop trigger if exists trg_tienda_catalogo_ins on web.catalogo;
drop trigger if exists trg_tienda_catalogo_upd on web.catalogo;
drop trigger if exists trg_tienda_catalogo_del on web.catalogo;
drop trigger if exists trg_tienda_negocio_ins on web.negocio;
drop trigger if exists trg_tienda_negocio_upd on web.negocio;

create trigger trg_tienda_catalogo_ins after insert on web.catalogo
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
create trigger trg_tienda_catalogo_upd after update on web.catalogo
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
create trigger trg_tienda_catalogo_del after delete on web.catalogo
  referencing old table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
create trigger trg_tienda_negocio_ins after insert on web.negocio
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();
create trigger trg_tienda_negocio_upd after update on web.negocio
  referencing new table as cambiadas for each statement execute function web_copia.marcar_cambio_tienda();

commit;

-- Deshacer:
-- begin;
-- drop trigger if exists trg_tienda_catalogo_ins on web.catalogo;
-- drop trigger if exists trg_tienda_catalogo_upd on web.catalogo;
-- drop trigger if exists trg_tienda_catalogo_del on web.catalogo;
-- drop trigger if exists trg_tienda_negocio_ins on web.negocio;
-- drop trigger if exists trg_tienda_negocio_upd on web.negocio;
-- drop function if exists web_copia.marcar_cambio_tienda();
-- drop table if exists web.cambios_catalogo;
-- delete from vault.secrets where name = 'tienda_aviso_url';
-- commit;
