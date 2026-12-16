# Seguridad antes de la página web (etapa 0)

Fecha: 2026-12-16. Revisión de lo que la clave pública de Supabase puede alcanzar hoy y pasos para dejarla limitada al
esquema `web` antes de construir la página. La revisión se hizo solo leyendo la base de producción.

**Estado al 2026-12-16.** El dueño cerró el registro de usuarios nuevos (paso 1). La migración del esquema web quedó
aplicada en producción y la prueba de fuga pasó allí: 85 de 85 tablas propias cerradas para la clave pública, sin
fallas, solo los avisos de Supabase descritos abajo (paso 2). Quedan los pasos 3 a 6.

## Lo que se encontró

**Datos expuestos hoy: ninguno.** Con la clave pública (rol `anon`) ninguna tabla devuelve filas: todas las políticas
RLS son para usuarios con sesión (`to authenticated`). Tampoco hay funciones `SECURITY DEFINER` que la clave pública
pueda ejecutar.

**Pero la protección depende de una sola puerta.** El rol `anon` conserva los permisos de tabla que Supabase da por
defecto en 44 tablas de `public`: leer, agregar, cambiar, borrar y vaciar (`TRUNCATE`). Hoy RLS los frena, pero una
política mal escrita en el futuro bastaría para abrir una tabla, y el permiso de vaciar no pasa por RLS (la API de
Supabase no lo usa, pero el permiso existe). Además, los privilegios por defecto de `postgres` en `public` le dan esos
permisos a cualquier tabla nueva. La migración `sql/web_etapa1_esquema_web.sql` le quita todo eso al rol `anon` y le
deja solo la lectura del esquema `web`.

**El registro de usuarios no se pudo comprobar desde aquí.** Es una opción de Supabase Auth que no está en la base. Si
está abierto, cualquiera puede crear una cuenta con la clave pública, y como las políticas de lectura piden solo tener
sesión, esa cuenta leería clientes, costos, créditos y todo lo demás. No hay señales de que haya pasado: hay 6 usuarios,
todos con su perfil de empleado, ninguno anónimo, y el último se creó el 2026-07-06. Por defecto Supabase deja el
registro abierto. El dueño confirmó el 2026-12-16 que lo apagó (paso 1 de abajo).

**Otros hallazgos.**

- Los privilegios por defecto de `supabase_admin` en `public` también le dan permisos a `anon`. El dueño del proyecto no
  los puede cambiar; la prueba de fuga los informa como aviso y la migración igual cubre las tablas que crea la app,
  porque las crea `postgres`.
- Storage: el bucket `imagenes` es público a propósito (fotos del catálogo). La clave pública lo ve, y está bien.
- `pg_stat_statements` y las tablas de Realtime y Storage las administra Supabase y tienen sus propias reglas; la
  prueba de fuga las lista como aviso.
- Defensa adicional que se puede considerar después: que las políticas de lectura exijan un perfil de empleado activo y
  no solo una sesión. Así, aunque alguien lograra una cuenta, no leería nada. Es un cambio grande (toca todas las
  políticas) y no hace parte de esta etapa.

## Pasos, en orden

Cada paso lo aprueba el dueño. Ninguno cuesta dinero.

1. **Cerrar el registro de usuarios** (hecho por el dueño el 2026-12-16, en el panel de Supabase): Authentication > Sign In / Providers >
   apagar "Allow new users to sign up" y guardar. Las invitaciones a empleados siguen funcionando, porque las genera la
   app con la clave secreta. Si estaba encendido, revisar en Authentication > Users que no haya cuentas desconocidas.
2. **Aplicar la migración** (hecho el 2026-12-16, con la aprobación del dueño) `sql/web_etapa1_esquema_web.sql` en producción (con `apply_migration`, nombre
   `web_etapa1_esquema_web`). Después: revisar los avisos de seguridad de Supabase, generar los tipos de TypeScript y
   correr `sql/web_prueba_fuga.sql` en el editor SQL. Debe terminar en "La clave pública no alcanza nada fuera del
   esquema web". Para deshacer, el final del archivo de la migración tiene los pasos.
3. **Exponer el esquema web** (lo hace el dueño): Project Settings > Data API > Exposed schemas, agregar `web`. No
   agregar `web_copia`.
4. **Activar la prueba de fuga automática** (lo hace el dueño en GitHub): Settings > Secrets and variables > Actions >
   Variables, crear `SUPABASE_URL` (la dirección del proyecto) y `SUPABASE_PUBLISHABLE_KEY` (la clave publicable, que es
   pública). Luego Actions > Prueba de fuga web > Run workflow. Corre sola en cada cambio que llega a main y cada lunes.
5. **Pasar a las claves nuevas de Supabase.** Supabase reemplaza las claves `anon` y `service_role` (JWT) por la clave
   publicable (`sb_publishable_...`, que ya existe en el proyecto) y la clave secreta (`sb_secret_...`). La app ya acepta
   las dos formas (`src/lib/supabase/claves.ts` y `src/app/actions/empleados.ts`), así que el cambio no la deja caída:
   - En Supabase, Project Settings > API Keys: crear una clave secreta.
   - En Vercel, Settings > Environment Variables (Production y Preview): agregar
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` (esta marcada como Sensitive) y volver a desplegar.
   - Probar: entrar al sistema, abrir inventario y generar el enlace de acceso de un empleado.
   - Cuando todo funcione, en Supabase desactivar las claves anteriores (API Keys > Legacy API Keys) y borrar de Vercel
     `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`. Desactivarlas también invalida cualquier copia vieja
     de la clave de servicio que pudiera andar por ahí.
6. **Unir el PR a main** cuando la migración esté aplicada, para que la prueba de fuga corra en verde desde el primer
   despliegue.
