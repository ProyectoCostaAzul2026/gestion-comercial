-- Factura del proveedor adjunta en la recepción de mercancía (mejoras 17-dic).
--
-- 1. Bucket privado `facturas` en Supabase Storage (no se ve sin sesión). Acepta fotos ya reducidas en el navegador
--    (WebP, JPEG o PNG) y PDF, hasta 5 MB por archivo. Cada archivo va en recepciones/<id de la recepción>/.
--    Ver y subir pide sesión con usuario activo; borrar, ser administrador o quien lo subió.
-- 2. recepciones.adjuntos: lista de archivos [{ruta, nombre, tipo, peso, por, en}], máximo 10 por recepción.
--    Nadie la escribe directo: adjuntar_archivo_recepcion y quitar_archivo_recepcion (SECURITY DEFINER, solo con sesión).
--    Con la recepción cerrada solo el administrador agrega o quita.
--
-- Deshacer: ver el bloque comentado al final.

begin;

-- 1. Bucket y permisos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('facturas', 'facturas', false, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "facturas: ver con sesion activa" on storage.objects
  for select to authenticated
  using (bucket_id = 'facturas'
         and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));

create policy "facturas: subir con sesion activa" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'facturas'
              and (storage.foldername(name))[1] = 'recepciones'
              and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.activo));

create policy "facturas: borrar administrador o quien subio" on storage.objects
  for delete to authenticated
  using (bucket_id = 'facturas'
         and ((select public.is_admin()) or owner_id = (select auth.uid())::text));

-- 2. Columna
alter table public.recepciones add column if not exists adjuntos jsonb not null default '[]'::jsonb;
alter table public.recepciones add constraint recepciones_adjuntos_check
  check (jsonb_typeof(adjuntos) = 'array' and jsonb_array_length(adjuntos) <= 10);
comment on column public.recepciones.adjuntos is
  'Fotos o PDF de la factura del proveedor (bucket privado facturas): [{ruta, nombre, tipo, peso, por, en}]. '
  'Se escribe con adjuntar_archivo_recepcion y quitar_archivo_recepcion.';

-- 3. Funciones
create or replace function public.adjuntar_archivo_recepcion(
  p_recepcion_id uuid, p_ruta text, p_nombre text, p_tipo text, p_peso integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rec public.recepciones%rowtype;
  v_nuevo jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  select * into v_rec from public.recepciones where id = p_recepcion_id for update;
  if not found then raise exception 'La recepción ya no existe'; end if;
  if v_rec.estado <> 'abierta' and not (select public.is_admin()) then
    raise exception 'La recepción ya se cerró: solo un administrador puede adjuntar archivos';
  end if;
  if p_ruta is null or p_ruta not like 'recepciones/' || p_recepcion_id::text || '/%' then
    raise exception 'El archivo no corresponde a esta recepción';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'facturas' and name = p_ruta) then
    raise exception 'El archivo no se subió completo; inténtalo de nuevo';
  end if;
  if p_tipo not in ('image/webp', 'image/jpeg', 'image/png', 'application/pdf') then
    raise exception 'Solo se aceptan fotos o PDF';
  end if;
  if exists (select 1 from jsonb_array_elements(v_rec.adjuntos) a where a->>'ruta' = p_ruta) then
    return v_rec.adjuntos;
  end if;
  if jsonb_array_length(v_rec.adjuntos) >= 10 then
    raise exception 'La recepción ya tiene 10 archivos; quita alguno antes de adjuntar otro';
  end if;

  v_nuevo := jsonb_build_object(
    'ruta', p_ruta,
    'nombre', left(coalesce(nullif(btrim(p_nombre), ''), 'Factura'), 120),
    'tipo', p_tipo,
    'peso', greatest(coalesce(p_peso, 0), 0),
    'por', v_uid,
    'en', now());
  update public.recepciones set adjuntos = adjuntos || jsonb_build_array(v_nuevo) where id = p_recepcion_id
  returning adjuntos into v_rec.adjuntos;
  return v_rec.adjuntos;
end;
$$;

-- Quita el archivo de la lista. El archivo del bucket lo borra la app después (política de borrado de Storage).
create or replace function public.quitar_archivo_recepcion(p_recepcion_id uuid, p_ruta text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_rec public.recepciones%rowtype;
  v_adj jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and activo) then
    raise exception 'Tu sesión no es válida o tu usuario está inactivo';
  end if;
  v_admin := (select public.is_admin());
  select * into v_rec from public.recepciones where id = p_recepcion_id for update;
  if not found then raise exception 'La recepción ya no existe'; end if;
  select a into v_adj from jsonb_array_elements(v_rec.adjuntos) a where a->>'ruta' = p_ruta;
  if v_adj is null then return v_rec.adjuntos; end if;
  if not v_admin and (v_rec.estado <> 'abierta' or v_adj->>'por' is distinct from v_uid::text) then
    raise exception 'Solo un administrador o quien lo subió (con la recepción abierta) puede quitar este archivo';
  end if;

  update public.recepciones
     set adjuntos = coalesce((select jsonb_agg(a) from jsonb_array_elements(adjuntos) a where a->>'ruta' <> p_ruta), '[]'::jsonb)
   where id = p_recepcion_id
  returning adjuntos into v_rec.adjuntos;
  return v_rec.adjuntos;
end;
$$;

revoke all on function public.adjuntar_archivo_recepcion(uuid, text, text, text, integer) from public, anon;
revoke all on function public.quitar_archivo_recepcion(uuid, text) from public, anon;
grant execute on function public.adjuntar_archivo_recepcion(uuid, text, text, text, integer) to authenticated, service_role;
grant execute on function public.quitar_archivo_recepcion(uuid, text) to authenticated, service_role;

commit;

-- Deshacer (borra la lista de archivos; los archivos del bucket hay que vaciarlos desde el panel de Storage):
-- begin;
-- drop function if exists public.adjuntar_archivo_recepcion(uuid, text, text, text, integer);
-- drop function if exists public.quitar_archivo_recepcion(uuid, text);
-- alter table public.recepciones drop constraint if exists recepciones_adjuntos_check;
-- alter table public.recepciones drop column if exists adjuntos;
-- drop policy if exists "facturas: ver con sesion activa" on storage.objects;
-- drop policy if exists "facturas: subir con sesion activa" on storage.objects;
-- drop policy if exists "facturas: borrar administrador o quien subio" on storage.objects;
-- commit;
