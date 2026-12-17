-- Prueba de fuga del esquema web (2026-12-16)
--
-- Comprueba, desde la base, que el rol anónimo (la clave pública de Supabase) no puede leer ni escribir nada fuera del
-- esquema web. No cambia nada: todo corre en una transacción que se deshace al final. Se puede correr con el editor
-- SQL de Supabase, con psql o con la herramienta execute_sql.
--
-- Resultado: una fila por hallazgo. nivel = 'falla' es una fuga o un permiso que no debe existir; 'aviso' es algo que
-- Supabase administra o que conviene revisar; 'ok' resume lo que se comprobó. La prueba pasa si no hay ninguna 'falla'.
--
-- La prueba por internet (scripts/prueba-fuga-web.mjs) hace lo mismo desde afuera, con la clave pública.

begin;

create temp table _fuga (nivel text not null, que text not null, detalle text) on commit drop;

do $$
declare
  t record;
  f record;
  n bigint;
  v_leidas integer := 0;
  v_cerradas integer := 0;
  -- Esquemas que Supabase administra y protege por su cuenta (Storage con RLS por bucket, Realtime con RLS). Se
  -- informan como aviso, no como falla.
  v_supabase text[] := array['storage', 'realtime', 'graphql', 'graphql_public', 'extensions', 'auth', 'cron', 'vault',
                             'net', 'pgsodium', 'pgsodium_masks', 'supabase_functions', 'supabase_migrations'];
  v_prohibidas text[] := array['precio_costo', 'precio_costo_base', 'costo', 'margen', 'margen_calculado',
                               'stock_actual', 'stock_bodega', 'stock_almacen', 'ubicacion', 'proveedor', 'nit',
                               'email', 'regimen', 'monto_base_caja_menor', 'cliente', 'cliente_id'];
begin
  -- 1. Permisos de anon sobre tablas fuera del esquema web, en esquemas a los que puede entrar.
  for t in
    select n.nspname as esquema, c.relname as tabla, c.relrowsecurity as rls,
           concat_ws(',', case when has_table_privilege('anon', c.oid, 'SELECT') then 'leer' end,
                          case when has_table_privilege('anon', c.oid, 'INSERT') then 'agregar' end,
                          case when has_table_privilege('anon', c.oid, 'UPDATE') then 'cambiar' end,
                          case when has_table_privilege('anon', c.oid, 'DELETE') then 'borrar' end,
                          case when has_table_privilege('anon', c.oid, 'TRUNCATE') then 'vaciar' end) as permisos
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p', 'f')
      and n.nspname not in ('pg_catalog', 'information_schema', 'web')
      and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast%'
      and has_schema_privilege('anon', n.oid, 'USAGE')
      and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  loop
    if t.esquema = any (v_supabase) then
      insert into _fuga values ('aviso', 'Tabla de Supabase al alcance de la clave pública',
        format('%s.%s (%s)%s', t.esquema, t.tabla, t.permisos, case when t.rls then ', con RLS' else ', SIN RLS' end));
    else
      insert into _fuga values ('falla', 'La clave pública tiene permisos fuera del esquema web',
        format('%s.%s (%s)', t.esquema, t.tabla, t.permisos));
    end if;
  end loop;

  -- 2. Intento real de lectura como anon de cada tabla de los esquemas propios (todo menos web y los de Supabase).
  for t in
    select n.nspname as esquema, c.relname as tabla
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p', 'f')
      and n.nspname not in ('pg_catalog', 'information_schema', 'web')
      and n.nspname <> all (v_supabase)
      and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast%'
  loop
    begin
      execute 'set local role anon';
      execute format('select count(*) from (select 1 from %I.%I limit 1) x', t.esquema, t.tabla) into n;
      execute 'reset role';
      v_leidas := v_leidas + 1;
      insert into _fuga values ('falla', 'La clave pública puede consultar esta tabla',
        format('%s.%s (%s filas visibles en la muestra)', t.esquema, t.tabla, n));
    exception when insufficient_privilege or invalid_schema_name then
      v_cerradas := v_cerradas + 1;
    end;
  end loop;
  insert into _fuga values ('ok', 'Tablas propias cerradas para la clave pública',
    format('%s de %s', v_cerradas, v_cerradas + v_leidas));

  -- 3. Funciones SECURITY DEFINER que anon pueda ejecutar (saltan RLS: cualquiera es una puerta abierta).
  for f in
    select n.nspname as esquema, p.proname as funcion, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef
      and n.nspname not in ('pg_catalog', 'information_schema')
      and has_schema_privilege('anon', n.oid, 'USAGE')
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    insert into _fuga values (case when f.esquema = any (v_supabase) then 'aviso' else 'falla' end,
      'Función SECURITY DEFINER ejecutable con la clave pública', format('%s.%s(%s)', f.esquema, f.funcion, f.args));
  end loop;

  -- 4. El esquema web: anon solo lee, nunca escribe. Las únicas excepciones son los buzones web.pedidos (etapa 5) y
  --    web.busquedas (búsquedas sin resultado): ahí solo puede agregar, sin leer, cambiar ni borrar, y el trigger que
  --    pasa cada fila al sistema los deja siempre vacíos.
  for t in
    select c.relname as tabla, has_table_privilege('anon', c.oid, 'SELECT') as lee,
           has_table_privilege('anon', c.oid, 'INSERT') as agrega,
           has_table_privilege('anon', c.oid, 'UPDATE,DELETE,TRUNCATE') as cambia, c.relrowsecurity as rls,
           case c.relname when 'pedidos' then 'trg_recibir_pedido' when 'busquedas' then 'trg_recibir_busqueda' end as disparador
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'web' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    if t.disparador is not null then
      if t.lee or t.cambia then
        insert into _fuga values ('falla', 'La clave pública puede leer, cambiar o borrar un buzón', 'web.' || t.tabla);
      end if;
      if not exists (select 1 from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace n on n.oid = c.relnamespace
                     where n.nspname = 'web' and c.relname = t.tabla and g.tgname = t.disparador and g.tgenabled <> 'D') then
        insert into _fuga values ('falla', 'Un buzón no tiene su trigger activo', 'web.' || t.tabla);
      end if;
      execute format('select count(*) from web.%I', t.tabla) into n;
      if n > 0 then
        insert into _fuga values ('falla', 'Un buzón guarda datos', format('web.%s (%s filas)', t.tabla, n));
      end if;
    elsif t.agrega or t.cambia then
      insert into _fuga values ('falla', 'La clave pública puede escribir en el esquema web', 'web.' || t.tabla);
    end if;
    if not t.rls then
      insert into _fuga values ('falla', 'Tabla del esquema web sin RLS', 'web.' || t.tabla);
    end if;
  end loop;

  -- 5. Ninguna columna del esquema web con nombre de dato privado (costos, existencias exactas, proveedor...).
  for t in
    select table_name as tabla, column_name as columna
    from information_schema.columns
    where table_schema = 'web' and column_name = any (v_prohibidas)
  loop
    insert into _fuga values ('falla', 'Columna privada en el esquema web', format('web.%s.%s', t.tabla, t.columna));
  end loop;

  -- 6. El esquema privado de la copia no debe estar al alcance.
  if exists (select 1 from pg_namespace where nspname = 'web_copia' and has_schema_privilege('anon', oid, 'USAGE')) then
    insert into _fuga values ('falla', 'La clave pública puede entrar al esquema web_copia', 'web_copia');
  end if;

  -- 7. Permisos por defecto que darían a anon las tablas nuevas de public (aviso: los de supabase_admin no los puede
  --    cambiar el dueño del proyecto).
  for t in
    select pg_get_userbyid(d.defaclrole) as rol, d.defaclobjtype as tipo
    from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
    where n.nspname = 'public'
      and exists (select 1 from aclexplode(d.defaclacl) a where a.grantee = 'anon'::regrole)
  loop
    insert into _fuga values (case when t.rol = 'postgres' then 'falla' else 'aviso' end,
      'Lo que se cree en public nacerá con permisos para la clave pública',
      format('privilegios por defecto del rol %s (tipo %s)', t.rol, t.tipo));
  end loop;
end;
$$;

select nivel, que, detalle
from (
  select nivel, que, detalle, 1 as ultimo from _fuga
  union all
  select case when exists (select 1 from _fuga where nivel = 'falla') then 'falla' else 'ok' end,
         'RESULTADO',
         case when exists (select 1 from _fuga where nivel = 'falla')
              then (select count(*) from _fuga where nivel = 'falla') || ' fallas: la clave pública alcanza datos fuera del esquema web'
              else 'La clave pública no alcanza nada fuera del esquema web' end,
         2
) r
order by ultimo, case nivel when 'falla' then 1 when 'aviso' then 2 else 3 end, que, detalle;

rollback;
