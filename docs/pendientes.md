# Pendientes

Lista viva de lo que falta. Se actualiza al cerrar cada tarea. Última revisión: 2026-12-23.

## Dependen del dueño o del administrador

Guía paso a paso para probar cada función con configuración real (gratis y de pago): `docs/guia-pruebas-reales.md`.

1. **Mandar el enlace nuevo a los empleados que no han podido entrar**: Empleados, abrir su ficha y "Generar enlace para
   crear o cambiar la contraseña". El enlace nuevo no se gasta al abrirse (2026-12-23).
2. **Correo propio en Supabase (opcional)**: para que "Olvidé mi contraseña" llegue por correo a cualquier persona hay
   que configurar un SMTP (Gmail con contraseña de aplicación, Brevo o Resend) y cambiar la plantilla "Reset Password".
   Mientras tanto, el enlace lo genera el administrador.
3. **Borrar los datos de prueba** (marca `PRUEBA SISTEMA`, clientes "Cliente Prueba" y "Proveedor Prueba Sistema")
   cuando todo el personal haya visto el sistema. Antes se muestra el SQL.
4. **Validar el catálogo** y, después, borrar las tablas del esquema `respaldo`.
5. **Confirmar datos del catálogo**: nombres de los 3 proveedores provisionales, costo de las medidas nuevas de costo
   estimado (se confirma con la primera compra), términos del lote 1 que pueden ser marcas y la medida de dos piezas Kaudal.
6. **Logo del negocio en la base**: `configuracion_negocio.logo_url` apunta a una dirección que ya expiró. La app usa el
   logo local, pero conviene subir el logo a Supabase Storage para recibos y documentos.
7. **Repositorio público**: valorar hacerlo privado (y entonces instalar la app de Claude en GitHub).
8. **Probar en producción lo del 2026-11-21**: ventas paralelas en dos celulares (pasar una venta a otro vendedor,
   aceptarla y registrarla), el aviso de borrador (dejar una venta paralela 15 minutos sin tocar), tomar y recortar una
   foto, y los bonos por ventas (poner los topes en Configuración y revisar la nómina del día).
9. **Plan gratuito de Supabase**: se pausa tras unos 7 días sin uso y no tiene copias de seguridad diarias; la protección
   de contraseñas filtradas requiere el plan Pro.
10. **Seguridad antes de la página web** (pasos en `docs/seguridad-web-etapa-0.md`; el registro de usuarios ya está
    cerrado y la migración del esquema web ya está aplicada, ambos el 2026-12-16): exponer el esquema `web` en la API; crear las variables de la prueba de fuga en GitHub; pasar a las claves nuevas de Supabase
    en Vercel y luego desactivar las anteriores.
11. **Datos de la web**: poner el horario de atención y las redes en Configuración (columnas nuevas de
    `configuracion_negocio`), cambiar las tarifas de domicilio provisionales del acta por las reales y elegir los
    productos destacados.
12. **Avisos de pedidos nuevos al celular** (`sql/avisos_pedidos_web.sql`): la migración y los secretos de Vault
    (`avisos_url`, `avisos_clave`) ya están en la base real (2026-12-17). Falta unir el PR; las claves de Web Push las
    genera y guarda el sistema solo la primera vez, y en Vercel no hay que poner nada nuevo (usa `SUPABASE_SECRET_KEY`).
    El aviso por WhatsApp queda armado y detenido: necesita la API de WhatsApp Business (de pago) y además
    `WHATSAPP_AVISOS_ACTIVO=si`.
13. **Verificación en dos pasos con Google Authenticator** (desde el 18-dic, migración `cobros_mostrador` ya aplicada):
    cambiar la llave, los secretos o los QR del pago en línea exige confirmar la identidad con un código de 6 dígitos.
    Cada administrador, una sola vez: instalar Google Authenticator en el celular (gratis; sirven también Microsoft
    Authenticator o Authy), entrar al sistema, ir a Mi perfil › Verificación en dos pasos › Activar, escanear el QR con la
    app y escribir el código que muestra. Después, en Configuración › Pago en línea se escribe el código del momento.
    La pantalla para activarla ya está en producción (PR unido el 18-dic). Mientras ningún administrador la active, nadie
    puede cambiar la configuración de pagos. Si se pierde el celular, otro administrador no puede quitarla:
    se quita desde el panel de Supabase (Authentication › Users › el usuario › MFA factors).
14. **Lo demás de los cobros, el chat y las cuentas** (todo aplicado en la base el 18-dic): subir los QR fijos de Nequi
    Negocios y DaviPlata en Configuración › Pago en línea; cada persona del equipo acepta las políticas nuevas al entrar;
    llenar razón social, matrícula y correo de PQR en Configuración; para las cuentas de clientes, crear el proyecto
    aparte y las cuentas gratis de correo y Turnstile (`docs/cuentas-clientes.md`).

## Técnicos

- **Anular venta no funciona desde el celular** (visto el 2026-12-16 con el ticket 1, venta de prueba del pedido web
  W-PRUEB): al tocar "Confirmar anulación" no llega ningún llamado a `anular_venta` (los registros de Supabase solo
  muestran que se abrió la venta varias veces). La función de la base está bien: ese ticket se anuló desde la base con
  ella. Revisar `venta-acciones.tsx` (`handleAnular` y la ventana de `confirmar`) en un celular Android; la última
  anulación hecha desde la app es del 2026-11-14.
- Imágenes subidas: al cambiar o quitar una foto, el archivo anterior se queda en el bucket `imagenes`. Cuando pese,
  limpiar los archivos que ningún registro usa (el plan gratuito trae 1 GB de almacenamiento).
- Probar en producción la subida de una foto desde el celular (la prueba se hizo con un servidor que imita a Supabase).
- Ventas paralelas: el aviso de venta recibida llega en hasta 15 segundos (la app revisa cada 15 s). Si hace falta que
  sea inmediato, activar Supabase Realtime en `ventas_en_curso`.
- Las ventas en curso no apartan stock: se valida al registrar, como siempre.
- Imágenes: unos 1190 grupos sin foto específica y 458 productos sin imagen; algunas fotos son de productos equivalentes.
- Recepción de mercancía: repartir fletes y descuentos en el costo de los renglones. (Adjuntar la foto o el PDF de la factura: hecho el 17-dic, `sql/recepcion_adjuntos_factura.sql`.)
- **Recepción desde factura electrónica** (2026-12-17, `sql/recepcion_factura_electronica.sql`): el XML o el ZIP de la
  DIAN se lee gratis en el navegador y abre la recepción con los renglones, el proveedor por el NIT y los productos por
  la referencia, el código o el nombre. Falta aplicar la migración en la base real.
- **Lectura de facturas con IA (fotos y PDF escaneados): pre implementada y detenida** porque es un servicio de pago.
  Están listas la petición (`src/lib/factura-ia.ts`: modelo, instrucciones y esquema de la respuesta) y la validación
  (`facturaDesdeIa`, que entrega lo mismo que el lector del XML). La ruta `/dashboard/recepcion/factura-ia` responde
  siempre "no disponible todavía". Para activarla: crear una cuenta en la consola de Anthropic con medio de pago,
  guardar la clave como variable de entorno del servidor en Vercel (nunca en el repositorio), instalar
  `@anthropic-ai/sdk`, poner la llamada en la ruta (comentario "Corte") y cambiar `estadoFacturaIa()`. Decisión del dueño.
- Reportes en celular: hecho el 17-dic, en el celular se ve una sección a la vez con botones arriba; "Todo" muestra el reporte completo.
- La búsqueda del inventario filtra en el navegador (bien con ~3300 productos; pasar al servidor si crece).
- `pg_trgm` sigue en el esquema `public` (moverla puede romper `buscar_productos`).
- Lint: unos 300 avisos de `any` heredados; no bloquean el build.
- Pruebas automáticas: desde el 17-dic, `.github/workflows/pruebas-sistema.yml` corre en cada PR tipos, `tests/*.test.mjs`, lint sin errores nuevos (`scripts/lint-sin-nuevos.mjs`, base en `scripts/lint-base.json`) y el build. Faltan pruebas de pantallas (Playwright) y de la base (SQL).
- Web: la bitácora no registra los cambios de `web_publicar`, `web_nombre` y `web_destacado` (se pueden agregar a `trg_bitacora_cambio`).
- Lo que buscan (2026-12-17): aplicar `sql/web_busquedas_y_demanda.sql` en la base real y correr la prueba de fuga.
  Hasta entonces la pestaña "Lo que buscan" de Página web muestra que falta la migración, y la tienda no anota nada
  (su llamado falla en silencio). La tienda envía las búsquedas desde su PR `claude/busquedas-sin-resultado`.

## Orden del catálogo con la referencia de Ranger

Tomar de la tienda de Ranger (ranger.com.co, 2.365 productos de herramienta) solo información de referencia, nunca fotos
ni textos copiados: cómo nombra y agrupa los productos (catálogo, sección, categoría, subcategoría), las medidas y las
unidades de empaque. Con eso se proponen cambios por lotes a nombres, familias, grupos de medidas, categorías y
descripciones de nuestras herramientas (unos 830 productos en 74 familias), siguiendo las reglas del catálogo de
`CLAUDE.md`. Cada lote se revisa antes y se aplica con el SQL a la vista; los datos extraídos se guardan fuera del
repositorio. **Terminado el 2026-11-19** en 3 lotes (6 categorías nuevas, productos reubicados, volvedores
separados de Rache y otros nombres en 257 descripciones; nota 23 de `DATABASE.md`). Esta sección se puede borrar en la
próxima revisión.

## Próximas etapas (en espera)

Quedan como pendientes hasta que el dueño responda las preguntas del final de `docs/plan-etapa-6.md`, donde está el plan
completo:

- **Etapa 6**: factura electrónica (los gráficos ampliables se hicieron el 2026-11-19 y el mapa de la ferretería el 2026-12-23).
- **Etapa 7**: asistente de ventas por WhatsApp (con preparativos que se pueden ir haciendo desde la etapa 6).
- **Etapa 8**: página web pública de la ferretería alimentada por la base, con el concepto de la tienda de Ranger y la
  identidad propia, instalable en el celular como app de ventas (aparte de la app del sistema). Plan, viabilidad y
  tiempos en `docs/plan-pagina-web.md`. **En construcción desde el 2026-12-16**: decisiones en
  `docs/acta-decisiones-web.md`; etapas 0 (seguridad) y 1 (esquema `web` aislado) aplicadas en producción el
  2026-12-16, con la prueba de fuga en verde.

## Mapa del local y códigos en los cajones

**Hecho el 2026-12-23**: el mapa está en `/dashboard/mapa` y la mayoría de los productos activos ya tiene ubicación, toda
por confirmar (nota 45 de `DATABASE.md`). Queda:

1. **Confirmar en el local**: medidas de los muebles y ubicación de los productos, mueble por mueble desde el mapa. Lo que
   no quedó asignado se agrega desde el mapa o al revisar el producto.
2. **Subir las fotos de los muebles** (Mapa, «Subir fotos de los muebles»); las guarda el bucket privado `mapa`.
3. **Códigos para escanear en el lugar, no en el producto**: un tornillo no lleva código, pero su cajón sí. En Nueva venta,
   leer el código del cajón (cámara del celular o lector USB) agrega el producto; si el cajón guarda varias medidas, se
   elige la medida. Primero en una sola zona (por ejemplo la tornillería).

## Videos promocionales

Se harán con Remotion (videos escritos en React, el mismo lenguaje de la app); las skills `remotion-*` ya están instaladas
en `.claude/skills/`. Los videos se arman en una carpeta propia (`videos/`), fuera de la app, y el resultado (MP4) no se
sube al repositorio.

1. **Video de la ferretería (largo, unos 2 a 3 minutos)**: qué es Ferreléctricos Costa Azul, dónde está y qué vende,
   recorriendo las categorías del catálogo (eléctricos, plomería, tornillería, herramientas y demás) con las fotos de los
   productos, la atención en el mostrador y cómo contactarla (WhatsApp, dirección, horario). Formato horizontal para
   YouTube y Facebook, y una versión vertical para estados e Instagram.
2. **Video del sistema de información**: hecho el 2026-11-19 en `videos/promo-app` (unos 95 segundos, vertical, modo
   claro). Graba la app real con datos de demostración (servidor que imita a Supabase), música generada por código y la
   firma "By: Luis Ortiz". Inicio con explosión y efectos de sonido (teclas, toques, cobro, notificaciones) desde el
   2026-11-19. Cómo rehacerlo en `videos/promo-app/README.md`. Falta: que el dueño lo revise y, si quiere,
   cambiar la música por una pista suya (mismo pulso, 120 por minuto) o grabar una versión horizontal.

3. **Tutorial para el equipo: completar un producto del catálogo** (20-dic, `videos/promo-app/src/tutorial/`, horizontal
   1920x1080, unos 13 minutos): 45 pasos en 10 partes con capturas reales de la app (datos de demostración) y el campo
   marcado: buscar el producto, datos, IVA y costos, existencias, formas de vender, grupo de medidas (con la escala de
   precios), familias y tarjetas, listas de trabajo y lo del administrador. Lo acompaña una guía escrita con las reglas y
   el plan de trabajo (con las cifras del catálogo; no se sube al repositorio). Cómo rehacerlo en el README del video.

4. **Videos tutoriales de todo el sistema** (23-dic, `videos/tutoriales`): 28 videos verticales narrados, 1 a 14 para todo el
   equipo y 15 a 28 solo para administradores, más un índice en PDF de qué video ver para cada tarea. Los archivos se
   entregan aparte, no van en el repositorio. Falta volver a grabar el 19 (Recepción, administrador): desde el 28-dic los precios
   se guardan producto por producto; el guion ya está cambiado.

Para el video de la ferretería se necesita del dueño: el logo en buena calidad, fotos o videos del local y del equipo, la música (con
licencia libre) y si el video lleva voz (grabada por alguien del negocio o generada). La licencia de Remotion es gratuita
para personas y empresas de hasta 3 empleados; si el negocio tiene más, confirmar si aplica la licencia de empresa.
