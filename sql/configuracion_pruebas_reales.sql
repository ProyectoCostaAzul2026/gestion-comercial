-- Configuración para las pruebas reales (19-dic-2026). Solo datos, sin cambios de esquema.
-- Deja lista la factura electrónica simulada y alinea el horario del asistente de WhatsApp con el de la tienda.
-- Estado: aplicado en la base real el 19-dic-2026 (con el sí de Luis), con execute_sql: son solo datos.
--
-- 1. Datos del emisor, tomados de Configuración › Datos del negocio. La razón social queda provisional con el nombre
--    del negocio mientras se llena la del RUT (en una factura simulada no tiene efecto; antes de la factura real se
--    cambia en Configuración › Factura electrónica). NIT de 10 dígitos que empieza por 1: persona natural, no
--    responsable de IVA (R-99-PN), como ya traía la pantalla por defecto.
-- 2. Numeración de prueba PRUE (facturas) y NCP (notas crédito), igual al botón "Crear numeración de prueba".
-- 3. "Cliente Prueba 1" con datos para facturar: 222222222222 es el número genérico de consumidor final de la DIAN, así
--    que no corresponde a ninguna persona.
-- 4. Atención con persona en WhatsApp de lunes a sábado de 8 a. m. a 7 p. m., el horario publicado de la tienda (antes
--    7 a. m. a 6 p. m.). El domingo el asistente responde solo y avisa cuándo atiende una persona.
--
-- Cada paso se salta si ya hay algo guardado, así que correrlo dos veces no cambia nada.

begin;

update public.facturacion_config f set
  emisor = jsonb_build_object(
    'razon_social', coalesce(nullif(trim(n.razon_social), ''), n.nombre),
    'nombre_comercial', n.nombre,
    'nit', regexp_replace(split_part(trim(n.nit), '-', 1), '\D', '', 'g'),
    'dv', right(trim(n.nit), 1),
    'tipo_persona', 'natural',
    'responsabilidades', 'R-99-PN',
    'responsable_iva', false,
    'direccion', n.direccion,
    'municipio_codigo', '11001',
    'correo', n.email,
    'telefono', n.telefono,
    'matricula', coalesce(n.matricula_mercantil, '')
  ),
  actualizado_en = now()
from public.configuracion_negocio n
where f.id and f.emisor = '{}'::jsonb and trim(n.nit) ~ '^[0-9.\s]+-\s*[0-9]$';

insert into public.facturacion_resoluciones
  (ambiente, tipo, prefijo, resolucion, fecha_resolucion, vigente_desde, vigente_hasta, desde, hasta, siguiente, activa)
select 'pruebas', 'factura', 'PRUE', 'PRUEBA', h.d, h.d, (h.d + interval '5 years')::date, 1, 1000000, 1, true
from (select (now() at time zone 'America/Bogota')::date as d) h
where not exists (select 1 from public.facturacion_resoluciones where ambiente = 'pruebas' and tipo = 'factura' and activa);

insert into public.facturacion_resoluciones (ambiente, tipo, prefijo, desde, hasta, siguiente, activa)
select 'pruebas', 'nota_credito', 'NCP', 1, 1000000, 1, true
where not exists (select 1 from public.facturacion_resoluciones where ambiente = 'pruebas' and tipo = 'nota_credito' and activa);

-- (tipo de documento 13, persona natural y R-99-PN ya son los valores por defecto de la ficha)
update public.clientes set nit_cc = '222222222222', municipio_codigo = '11001'
where nombre = 'Cliente Prueba 1' and notas = 'PRUEBA SISTEMA' and coalesce(nit_cc, '') = '';

update public.asistente_config set atencion_desde = '08:00', atencion_hasta = '19:00'
where atencion_desde = '07:00' and atencion_hasta = '18:00';

commit;

-- Deshacer:
-- begin;
-- update public.facturacion_config set emisor = '{}'::jsonb, actualizado_en = now() where id;
-- delete from public.facturacion_resoluciones r where r.ambiente = 'pruebas' and r.prefijo in ('PRUE', 'NCP')
--   and not exists (select 1 from public.facturas_electronicas f where f.prefijo = r.prefijo);
-- update public.clientes set nit_cc = null, municipio_codigo = null
--   where nombre = 'Cliente Prueba 1' and notas = 'PRUEBA SISTEMA' and nit_cc = '222222222222';
-- update public.asistente_config set atencion_desde = '07:00', atencion_hasta = '18:00';
-- commit;
