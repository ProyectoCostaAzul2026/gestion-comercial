-- Revisión del catálogo (20-dic-2026): cuándo se revisó por última vez cada producto y quién lo hizo.
--
-- La columna updated_at no sirve para esto porque se mueve con cada venta (el stock cambia). Esta fecha solo la pone una
-- persona que recorre todos los datos del producto: «Revisar» abre Editar producto en modo revisión y el botón «Revisado»,
-- al final del formulario, guarda y llama a marcar_productos_revisados. Así Inventario › Revisión muestra qué falta.
--
-- Aplicada en la base real el 20-dic-2026 con el sí de Luis (migración revision_productos), sin el begin y commit de este
-- archivo. Después: avisos de seguridad sin cambios y prueba de fuga de la web sin fallas (112 de 112 tablas cerradas).
--
-- Deshacer: ver el final.

begin;

alter table public.productos
  add column if not exists revisado_en timestamptz,
  add column if not exists revisado_por uuid references public.profiles(id) on delete set null;
create index if not exists idx_productos_revisado_en on public.productos (revisado_en);
create index if not exists idx_productos_revisado_por on public.productos (revisado_por);

-- Marca como revisados hasta 500 productos a nombre de quien llama. Personal activo (administrador o empleado).
create or replace function public.marcar_productos_revisados(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_filas integer;
begin
  if (select auth.uid()) is null or not public.personal_activo() then
    raise exception 'Solo el personal activo marca productos revisados' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then
    raise exception 'Lista de productos no válida (1 a 500)';
  end if;
  update public.productos
     set revisado_en = now(), revisado_por = (select auth.uid())
   where id = any(p_ids);
  get diagnostics v_filas = row_count;
  return v_filas;
end;
$$;

revoke all on function public.marcar_productos_revisados(uuid[]) from public, anon;
grant execute on function public.marcar_productos_revisados(uuid[]) to authenticated, service_role;

-- Desde la app nadie escribe la fecha a mano: solo la función de arriba (corre como dueño) la cambia. La base, las tareas
-- automáticas y el arreglo de catálogo por lotes sí pueden.
create or replace function public.proteger_revision_productos()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and (new.revisado_en is not null or new.revisado_por is not null)
       or tg_op = 'UPDATE' and (new.revisado_en, new.revisado_por) is distinct from (old.revisado_en, old.revisado_por) then
      raise exception 'La revisión solo se marca con el botón «Revisado» al revisar el producto' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_proteger_revision_productos on public.productos;
create trigger trg_proteger_revision_productos
  before insert or update of revisado_en, revisado_por on public.productos
  for each row execute function public.proteger_revision_productos();

commit;

-- Deshacer:
-- begin;
-- drop trigger if exists trg_proteger_revision_productos on public.productos;
-- drop function if exists public.proteger_revision_productos();
-- drop function if exists public.marcar_productos_revisados(uuid[]);
-- drop index if exists public.idx_productos_revisado_por;
-- drop index if exists public.idx_productos_revisado_en;
-- alter table public.productos drop column if exists revisado_por, drop column if exists revisado_en;
-- commit;
