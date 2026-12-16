# Prueba local de la migración web

Base de prueba para la migración `sql/web_etapa1_esquema_web.sql` y la prueba de fuga, sin tocar producción. Necesita
un PostgreSQL 15 o más reciente (local o en un contenedor) y `psql`.

```bash
createdb prueba_web
for f in 00_base_supabase.sql 01_tablas_public.sql 02_semilla.sql ../web_etapa1_esquema_web.sql; do
  psql -v ON_ERROR_STOP=1 -q -d prueba_web -f "$f"
done
psql -d prueba_web -f 03_pruebas_triggers.sql   # cambios de venta, precio, familia, grupo... y su efecto en la web
psql -d prueba_web -f ../web_prueba_fuga.sql     # debe terminar en "La clave pública no alcanza nada fuera del esquema web"
```

Antes de la migración, la prueba de fuga en esta misma base falla (la clave pública tiene permisos en las tablas de
public), igual que en producción hoy. En el paso 10 de `03_pruebas_triggers.sql` el error "Solo un administrador puede
publicar..." es lo esperado.
