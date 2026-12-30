@AGENTS.md

# Contexto del proyecto — Gestión Comercial Ferreléctricos Costa Azul

> Claude Code carga este archivo en cada sesión. Mantenerlo al día cuando cambie algo importante
> (esquema de la BD, convenciones, estado de los datos). Última revisión: 2026-12-23.

## Qué es

Sistema de gestión para **Ferreléctricos Costa Azul**, ferretería en Bogotá. Cubre punto de venta (ventas,
cotizaciones, créditos, devoluciones, cambios, garantías), inventario con familias de productos, proveedores y
sus facturas, recepción de mercancía, clientes, caja (caja menor/mayor, arqueo, gastos, retiros), nómina, horario, reportes y
contabilidad. Interfaz *mobile-first*, tema oscuro, todo en español.

Roles: `administrador` (todo) y `empleado` (ventas, inventario, recepción de mercancía, clientes, horario y su propia
nómina).

## Stack

- Next.js 16.2 (App Router) + React 19.2 + TypeScript. **Leer `node_modules/next/dist/docs/` antes de escribir
  código de Next** (ver AGENTS.md). El middleware vive en `src/proxy.ts` (convención de Next 16).
- Tailwind CSS v4 y componentes shadcn sobre `@base-ui/react` en `src/components/ui/`. Colores de marca:
  `brand-yellow`, `brand-blue`, `brand-red`, `steel-*`.
- Supabase (PostgreSQL 17 + Auth + RLS + funciones RPC) con `@supabase/ssr`: `src/lib/supabase/client.ts`
  (navegador), `server.ts` (servidor), tipos en `database.types.ts`.
- Prisma 7 está instalado pero **la app no lo usa**: `prisma/` solo guarda la migración inicial (2026-06-19);
  el esquema real evolucionó directamente en Supabase.
- zod, react-hook-form, recharts, jspdf (recibos y cotizaciones en PDF), sonner, lucide-react.
- Pruebas: `.github/workflows/pruebas-sistema.yml` corre en cada PR tipos, `node --test` de cada `tests/*.test.mjs` (Node
  22.18+), lint sin errores nuevos (`node scripts/lint-sin-nuevos.mjs`) y el build. Además, specs de Karma y Jasmine en
  `specs/*.spec.ts` (`npm run specs`; tipos con `npm run specs:tipos`; corren en Chromium sin ventana, en la nube con
  `/opt/pw-browsers/chromium`; flujo `.github/workflows/specs.yml`). Las specs cubren la lógica de cobros y cálculos de
  `src/lib` con los mismos productos de las pruebas SQL (`specs/datos.ts`) y comparan los redondeos con la cuenta exacta
  de la base: toda regla de precio nueva lleva su spec. Comandos: `npm run dev`, `npm run build`, `npm run lint`.
- **Skills del proyecto** (`.claude/skills/`, versiones fijas en `skills-lock.json`): `find-skills` (buscar e instalar
  skills con `npx skills find` / `npx skills add <fuente> --skill <nombre> -a claude-code -y`), `frontend-design` (dirección
  visual) y `web-design-guidelines` (revisión de interfaz contra las Web Interface Guidelines de Vercel), y para los videos
  promocionales `remotion-best-practices` (entrada), `remotion-create`, `remotion-render` y `remotion-captions` (de
  `remotion-dev/skills`), y para la base `supabase` y `supabase-postgres-best-practices` (de `supabase/agent-skills`,
  desde el 2026-12-17: leerlas antes de escribir migraciones, índices, políticas o funciones). En la nube, el
  entorno "ProyectoCostaAzul" permite `skills.sh` (registro de skills); en otros entornos `npx skills find` falla, pero
  `npx skills add <dueño/repo>` funciona porque baja de GitHub.

## Infraestructura y acceso

- **Supabase**: proyecto `gestion-comercial`, ref `qmeegynucijohagywdcr`, región sa-east-1, plan gratuito:
  **se pausa tras unos 7 días sin uso** y la app deja de funcionar. Se reactiva con `restore_project` del
  conector o desde el panel de Supabase (tarda unos minutos). Para evitarlo, el flujo `latido-bases.yml` del repositorio
  de la tienda consulta cada mañana esta base y la de cuentas de clientes (y falla con aviso por correo si no responden).
- **Acceso a la BD desde Claude**: conector MCP de Supabase (`execute_sql`, `list_tables`, `apply_migration`,
  `get_advisors`, `list_migrations`, `generate_typescript_types`). No hay `DATABASE_URL` local.
- **Vercel**: proyecto `proyecto-costa-azul2026/gestion-comercial`, producción
  https://gestion-comercial-alpha.vercel.app. El repo local está enlazado (`.vercel/`, ignorado por git). Las
  variables están marcadas como *Sensitive*: `vercel env pull` solo trae marcadores `[SENSITIVE]`. El
  `.env.local` local tiene la URL y la anon key públicas (suficiente para `npm run dev` y `npm run build`); la
  clave de servicio sigue como marcador. Plantilla en `.env.example`.
- Repositorio: GitHub `ProyectoCostaAzul2026/gestion-comercial`, rama principal `main`.
- Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (o la anterior
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`; ver `src/lib/supabase/claves.ts`), `NEXT_PUBLIC_SITE_URL`, `SUPABASE_SECRET_KEY` (o la
  anterior `SUPABASE_SERVICE_ROLE_KEY`; solo servidor, en `src/app/actions/empleados.ts`), `DATABASE_URL` y
  `DIRECT_URL` (solo Prisma). El paso a las claves nuevas está en `docs/seguridad-web-etapa-0.md`.

## Reglas de trabajo

- La BD es **producción** con datos reales. Consultar libremente; **antes de cualquier escritura**
  (INSERT/UPDATE/DELETE) o cambio de esquema, mostrar el SQL exacto y esperar la confirmación del usuario.
- Cambios de esquema con `apply_migration`, nunca DDL suelto. Después, correr `get_advisors` y actualizar
  `DATABASE.md` y `src/lib/supabase/database.types.ts`.
- No romper la lógica existente: proponer las mejoras primero y hacer los cambios grandes en una rama propia.
- **Página web**: lee solo el esquema `web` (tablas propias que llena `web_copia` desde el sistema); nunca `public`. El
  rol `anon` (clave pública) solo lee `web`: no darle permisos en `public` ni crear funciones `SECURITY DEFINER` que
  pueda ejecutar. Únicas excepciones: INSERT en los buzones `web.pedidos` y `web.busquedas`, que un trigger vacía
  hacia `pedidos_web` y `busquedas_sin_resultado`.
  Después de tocar permisos, correr `sql/web_prueba_fuga.sql`. Decisiones del dueño en
  `docs/acta-decisiones-web.md`; esquema en la sección Esquema web de `DATABASE.md`.
- Responder en español.

## Sesiones en la nube (Claude Code en la web)

- El repositorio de GitHub es **público**: no subir secretos (claves, `.env*`), datos de clientes ni cifras o
  identificadores del negocio (NIT, saldos, números de factura). Esos datos viven solo en la BD.
- Las sesiones en la nube parten de un clon de GitHub (rama `main` salvo que se elija otra): lo que no esté subido no
  lo ven. Cada sesión trabaja en su propia rama y abre un PR; nunca hace push a `main`.
- `.claude/settings.json` tiene un hook `SessionStart` que corre `scripts/install_pkgs.sh`: instala las dependencias
  con `npm ci` solo en la nube (`CLAUDE_CODE_REMOTE=true`) y se salta la instalación mientras `package.json` y
  `package-lock.json` no cambien. En local no hace nada.
- `npm run build` necesita `NEXT_PUBLIC_SUPABASE_URL` y la clave pública (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` o
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`) en las variables del entorno
  de nube (son valores públicos; la clave de servicio nunca va ahí). Si faltan, verificar con `npm run lint` y
  `npx tsc --noEmit`.
- La BD solo se toca con el conector de Supabase de claude.ai y con las mismas reglas de arriba (producción: mostrar
  el SQL y esperar confirmación). Si el conector no está disponible en la sesión, dejar el SQL en la descripción del PR.

## Estructura del código

- `src/app/dashboard/<módulo>/`: páginas (Server Components que consultan Supabase y pasan datos a
  componentes cliente). Módulos: `ventas` (nueva, cotización, servicios, recibo), `inventario` (navegación por tarjetas: categoría, familia, grupo de medidas; nuevo, editar,
  familia, agotados, desactivados, garantías), `recepcion` (detalle y producto nuevo de un renglón), `clientes`,
  `proveedores` (facturas, pagos), `empleados` (pestañas Equipo, `horario` y `nomina` con `nueva`; las rutas viejas
  `/dashboard/horario` y `/dashboard/nomina` redirigen; el empleado solo entra a `empleados/horario`, ver
  `RUTAS_PERMITIDAS_EMPLEADO` y `esRutaSoloAdmin` en `permissions.ts`), `caja` (`cierre`: arqueo en vista propia),
  `contabilidad` (`exportar`: Route Handler que arma el Excel del contador con `exceljs` y `src/lib/excel-contador.ts`),
  `reportes` (`flujo` proyectado, `cartera` por edades, `sin-movimiento`), `configuracion`, `instrucciones`, `mi-perfil`.
- **Periodos de Reportes y Contabilidad** (`src/lib/periodos.ts`, `selector-periodo.tsx`): día, semana (lunes a domingo),
  mes, año o rango, con flechas y `?periodo=&fecha=` (o `desde`/`hasta` en rango). Se comparan contra el periodo anterior
  con los mismos días si el actual va en curso (`periodoAnterior`); las cifras del anterior salen de `resumenPeriodo`
  (`src/lib/reportes-servidor.ts`). Reportes también muestra descuentos en el tiempo y utilidad por categoría y familia.
- **Vistas propias de acciones**: devolver, cambiar y anular una venta abren `/dashboard/ventas/[id]?accion=...` (el mismo
  `VentaAcciones` con la prop `accion`; al terminar o cancelar vuelve al detalle). El cierre de caja es `/dashboard/caja/cierre`.
- `EncabezadoPagina` (`src/components/ui/encabezado-pagina.tsx`): encabezado con franjas, título, atrás y acciones.
- `src/components/modulos/`: formularios y paneles cliente; aquí vive la lógica de negocio del front.
- `src/lib/`: `permissions.ts` (permisos por rol y `RUTAS_SOLO_ADMIN`), `precio-utils.ts` (margen e IVA),
  `escala-precios.ts` (motor de precios por medida: orden de medidas, redondeo, sugeridos, costos estimados y alertas),
  `peso.ts` (cuentas del peso por unidad), `precios-cantidad.ts` (precios por cantidad: tramo que aplica, validación y
  sugeridos), `recepcion.ts` (recepción de mercancía: costo con o sin IVA, diferencias del conteo y lo que falta para
  cerrar), `temas-ayuda.ts` (textos del panel Instrucciones), `festivos-colombia.ts` (festivos calculados para cualquier año con
  su nombre, jornada de festivo 9:00 a 17:00 y `turnoEnFecha`), `turnos.ts` (quién trabaja hoy: turno del día y sin
  permiso; lo usan Inicio, Caja y Nómina), `whatsapp.ts` (enlace wa.me con indicativo 57 y textos de recordatorio de
  crédito y de pedido), `pedido.ts` (cantidad sugerida), `conteo.ts` (conteo de inventario), `costo-venta.ts` (costo de una línea de venta:
  en las líneas por fracción `venta_items.costo_unitario` es el costo del rollo completo y hay que dividirlo entre
  `productos.cantidad_total_unidad`; lo usan Reportes y Contabilidad).
- `src/components/layout/NavigationShell.tsx`: barra inferior en celular (Inicio, Ventas, Vender, Inventario, Más) con el
  menú completo en un panel que sube desde abajo, y menú lateral fijo desde `lg`. El menú sale de `navItems` en
  `permissions.ts` (con `grupo`); `rutaActiva` marca el módulo también en sus subpáginas. Las subpáginas con encabezado
  fijo usan `-m-4 md:-m-6` y `sticky top-[calc(3.5rem+env(safe-area-inset-top))] lg:top-0` (quedan bajo la barra superior).
- **Tablas en celular**: el componente `Table` de `src/components/ui/table.tsx` apila cada fila como tarjeta de dos
  columnas con el título de su columna encima (`table[data-apilar]` en `globals.css`); `apilar={false}` lo desactiva.
  Los encabezados de página son compactos en celular y reservan espacio a la derecha para las franjas.
- **Navegación atrás** (`src/lib/navegacion.ts`, `src/components/ui/boton-atras.tsx`): la app lleva su propia pila de
  páginas visitadas (sessionStorage, la registra `NavigationShell`). `BotonAtras href=…` vuelve a la página anterior de la
  app o, si se entró directo por un enlace, a `href`. Después de guardar un formulario se usa `volver(ruta, { refrescar:
  true })` (no `router.push`), y para ir del formulario a lo recién creado, `reemplazar(ruta)`, así el formulario no queda
  en el historial. Los filtros que van en la dirección usan `router.replace(..., { scroll: false })`, no `push`.
- **Pantallas de precarga**: cada página del dashboard tiene `loading.tsx` con una silueta de `src/components/ui/esqueleto.tsx`
  (lista, tarjetas, detalle, formulario, panel, venta, semana). Una página nueva debe traer su `loading.tsx`.
  `barra-progreso.tsx` muestra una barra arriba apenas se toca un enlace interno.
- **Ingreso de empleados** (`src/lib/acceso-empleado.ts`, `acceso-empleado-servidor.ts`, `src/app/actions/empleados.ts`,
  página pública `/entrar/[codigo]`, `crear-contrasena.tsx`; desde el 2026-12-23): el administrador crea el empleado y manda
  un solo enlace (`enlace-acceso.tsx`, WhatsApp o copiar); el empleado escribe su contraseña y queda dentro. Los enlaces de
  Supabase no sirven para esto: se gastan al abrirse y WhatsApp los abre para la vista previa. El nuestro lleva el id y un
  secreto; en `app_metadata.acceso` del usuario queda su huella SHA-256 y la fecha (7 días, 1 día si ya había entrado). Abrir
  no cambia nada (el GET solo lee): se gasta al guardar la contraseña, y uno nuevo reemplaza al anterior. Desactivar al
  empleado lo anula. Las acciones devuelven `{ error }` en vez de lanzar (Next oculta los mensajes en producción).
  `/auth/confirm` y `/auth/reset-password` quedan para "Olvidé mi contraseña" por correo (necesita SMTP propio en Supabase).
- **Tema claro y oscuro** (desde el 2026-11-19): cada persona elige Claro, Oscuro o "Como el celular" en Mi perfil
  (`selector-tema.tsx`, cookie `tema`, por defecto oscuro; `src/lib/tema.ts`). Los colores son variables en `globals.css`
  (`:root` claro, `.dark` oscuro): usar `bg-fondo`, `bg-superficie`, `bg-superficie-2`, `text-tinta`, `text-suave`,
  `text-tenue`, `border-linea`, `bg-accion`/`text-sobre-accion` (amarillo en oscuro, azul en claro; `brand-yellow` es lo
  mismo), `text-enlace`, `text-entra`, `text-sale`, `text-aviso`. El amarillo del letrero en los dos modos es `bg-letrero`
  con `text-tinta-fija` (total de la venta, Vender, logo). Nunca `text-white` ni colores fijos de fondo oscuro. Cifras de
  dinero con la clase `cifra` (Barlow Condensed). Sin mayúsculas sostenidas ni franjas decorativas.
- **Diseño** (lienzo aprobado el 2026-11-19): celular primero; las tareas (`RUTAS_TAREA` en `NavigationShell.tsx`: vender,
  cotizar, las vistas de Caja y toda ruta que termine en `/nuevo`, `/nueva` o `/editar`) ocupan toda la pantalla sin barras;
  los encabezados fijos usan `top-[calc(var(--alto-barra,3.5rem)+env(safe-area-inset-top))]` y el botón de guardar va
  fijo abajo con `bottom-[var(--abajo-nav,0px)]` (variables que pone `NavigationShell`); listas con divisores en vez de tarjetas; avisos con fondo suave, ícono y
  acción; medios de pago con `MedioPagoIcono`.
- **Productos con foto y todo enlazado** (2026-11-19): todo lugar que muestre un producto lleva su foto con
  `MiniaturaProducto` o `ProductoConFoto` (`src/components/ui/producto-miniatura.tsx`; la consulta debe traer
  `imagen_url`). Un grupo de medidas lleva una sola foto, arriba. En Reportes no va foto, pero el producto abre su detalle.
  Todo lo que alude a algo (producto, venta, cliente, proveedor, empleado, movimiento de caja) lleva a ese algo. Logo en `public/logo-costa-azul.webp`, íconos `public/icono-*.png`.
- **Imágenes subidas** (2026-11-19): todo campo de imagen usa `CampoImagen` (`src/components/ui/campo-imagen.tsx`), con
  "Subir foto" (cámara o galería) y el enlace de otra web. La foto se reduce en el navegador (`src/lib/imagenes.ts`: WebP,
  800 px productos, categorías, familias y grupos; 512 px logos con transparencia; 400 px empleados) y se sube al bucket
  público `imagenes`. La foto subida tiene prioridad sobre el enlace: se guardan por aparte (`imagen_subida` /
  `imagen_enlace`, `logo_subido` / `logo_enlace`, `foto_subida` / `foto_enlace`) y el trigger `trg_sincronizar_imagen`
  llena la columna que lee la app (`imagen_url`, `logo_url`, `foto_url`; nota 24 de `DATABASE.md`). Donde el guardado
  pasa por RPC (producto, familia, grupo) solo se manda la imagen que se muestra y, con foto subida, el enlace de
  respaldo queda bloqueado; proveedor, logo del negocio y empleado mandan las tres columnas.
- **Gráficas** (2026-11-19): recharts con las ayudas de `src/lib/graficas.ts` (`ejeMoneda` para los ejes: "$1,5K", "-$450K";
  `pesos` para el globo; estilos `EJE`, `CUADRICULA`, `GLOBO`, `GLOBO_ITEM`; `ANCHO_MAX_BARRA`) y `LeyendaGrafica` cuando hay
  varias series. Un solo eje por gráfica, líneas rectas (`type="linear"`), positivos y negativos apilados con
  `stackOffset="sign"`. Toda gráfica va dentro de `GraficaAmpliable` (`src/components/ui/grafica-ampliable.tsx`): botón
  "Ampliar" a pantalla completa; en el celular vertical pide girar en Android y, si no se puede (iPhone), dibuja la gráfica
  girada. Medios de pago es una barra de proporciones con lista, no un pastel.
- **Fechas**: "hoy" siempre con `hoyBogota()` / `bogotaEnDias()` de `src/lib/fechas.ts`. Nunca
  `new Date().toISOString().slice(0, 10)` (es UTC: desde las 7 p. m. de Bogotá ya es mañana).
- **Ventanas modales y avisos** (2026-11-21): toda confirmación importante usa `confirmar({ titulo, mensaje, detalle,
  tono, textoConfirmar })` o `elegir({ opciones })` de `src/components/ui/confirmar.tsx` (promesa; la ventana la dibuja
  `ProveedorConfirmaciones` en el layout raíz), nunca `window.confirm` ni "¿Seguro? Sí / No" en línea. Ventanas propias con
  `Dialogo`, `PieDialogo` y `DetalleDialogo` (`src/components/ui/dialogo.tsx`). Los avisos se importan de `@/lib/avisos`
  (no de `sonner`): título corto y el detalle en `description`; la duración se calcula según lo largo del texto. Marcar
  un conteo de la recepción usa `avisarConteoGuardado`: verde si las unidades son las de la factura y fondo rojo si no.
- **Botones y filtros parejos**: `rejilla-2` (dos columnas; si quedan impares, el último a lo ancho) y `rejilla-3` (tres
  columnas sin huecos en el celular; desde `sm` manda su `sm:grid-cols-*`), en `globals.css`. Filas de Guardar y Cancelar
  con `grid grid-cols-2`; fechas "desde" y "hasta" lado a lado con el mismo ancho.
- **Fotos**: `CampoImagen` tiene "Tomar foto" (en el celular, `input capture`; en el computador, `CamaraDialogo` con la
  cámara) y toda foto nueva pasa por `RecortarDialogo` (cuadrado; círculo para personas; los logos no se recortan). Toda
  persona se muestra con `AvatarPersona` (`src/components/ui/avatar-persona.tsx`; la consulta debe traer `foto_url`).
- **Ventas paralelas** (`ventas-paralelas.tsx` envuelve a `NuevaVentaForm`, que recibe `inicial`, `onCambio`,
  `onRegistrada`, `onSalir`): hasta 3 ventas en pestañas; en modo paralelo se guardan en `ventas_en_curso`
  (`src/lib/ventas-en-curso.ts`). Una venta normal no se guarda: al salir con productos pregunta si se cancela.
  `VigilanteVentas` (en `NavigationShell`) revisa cada 15 s y avisa en ventana de borradores (15 min sin cambios; se
  eliminan a los 15 min más), ventas recibidas de otro vendedor (aceptar o rechazar) y devueltas; muestra «Ventas
  abiertas». Las reglas de tiempo también las aplica la tarea `pg_cron` `vencer-ventas-en-curso` (nota 25 de `DATABASE.md`).
- **Nómina › Pago de hoy**: por empleado, "Ajustes" (llegada tarde y tiempo extra por minutos, con el sueldo por hora =
  sueldo del día / horas trabajadas, que son las del turno menos 1 hora de almuerzo; tiempo extra con recargo 0, 25 o
  75 %; otro bono y otra deducción con motivo) y los bonos por ventas sugeridos (`src/lib/bonos-ventas.ts`, topes en
  Configuración › Bonos por ventas, columna `configuracion_negocio.bonos_ventas`) que el administrador aprueba o quita.
  Todo va a `registrar_nomina` como bonificación o deducción con su motivo.
- **Video promocional del sistema** (`videos/promo-app`, proyecto Remotion aparte, excluido del `tsconfig` y del lint de la
  app): graba la app con datos ficticios (`demo/`, servidor que imita a Supabase en el 54321) y arma el video con
  `src/linea.json` (pulsos a 120 por minuto), la música de `musica/generar.py` y los efectos de `musica/efectos.py` (las
  teclas y toques caen donde los anota `demo/grabar.js` en `src/eventos.json`). Pasos en su `README.md`.
- **Videos tutoriales** (`videos/tutoriales`, 2026-12-23): 28 videos verticales narrados (1 a 14 para todo el equipo, 15 a 28
  solo administradores), grabados sobre la app con una base local de datos inventados. Un guion por video en `guiones/`; si
  cambia una pantalla, se ajusta su guion y se graba solo ese. Los videos y el mapa real no van en el repositorio. Pasos en su
  `README.md`.
- `src/app/manifest.ts` e íconos `public/icono-*.png`: la app se puede instalar en la pantalla de inicio del celular con
  el nombre **Costa Azul Gestión** (fondo amarillo); la tienda web instalable se llama Costa Azul (fondo azul).
- **Actualizar la app** (`src/components/layout/actualizar-app.tsx`, `src/lib/version-app.ts`, `/api/version`): cada
  despliegue lleva su marca (`env.VERSION_APP` en `next.config.ts`: id del despliegue de Vercel o el commit). La app
  compara la suya con la publicada al abrir, al volver y cada 10 minutos; si cambió, avisa y marca «Más». El botón
  «Actualizar la app» va en el menú junto a Salir y pregunta antes en las tareas. La tienda tiene lo mismo en su pie.
- `src/proxy.ts`: exige sesión en `/dashboard`, cierra la sesión si el perfil está inactivo y manda a los
  empleados fuera de las rutas de administrador.
- `DATABASE.md`: tablas, RPC, índices y políticas RLS (al día al 2026-11-19; `database.types.ts` regenerado ese día). Mantenerlo actualizado.

## Base de datos: piezas clave

- Las operaciones de dinero y stock pasan por **funciones RPC `SECURITY DEFINER`**: `registrar_venta`,
  `registrar_venta_credito`, `anular_venta`, `devolver_productos`, `cambiar_productos`,
  `registrar_abono_credito`, `actualizar_fecha_pago_credito`, `registrar_gasto_caja`, `registrar_retiro`,
  `registrar_pago_factura`, `registrar_nomina`, `cerrar_caja_arqueo`, `transferir_entre_fondos`,
  `actualizar_denominaciones`, `mover_stock_bodega_almacen`, `recibir_garantia`, `buscar_productos`,
  `buscar_clientes`, `calcular_rotacion_productos`. Las de administrador validan `profiles.rol` por dentro.
- Cada RPC debe tener **una sola versión**: si se agrega un parámetro, borrar la firma vieja en la misma migración, o
  PostgREST responde 300 `PGRST203` y la llamada falla desde la app. `anular_venta`, `devolver_productos` y
  `cambiar_productos` son solo para administrador y reciben el medio por el que sale o entra el dinero; sus reglas están
  en `DATABASE.md` y la vista previa de `venta-acciones.tsx` las replica en `src/lib/ajustes-venta.ts` (cambiar las dos).
  En una venta a crédito ajustan primero la deuda (`ventas_credito.saldo_pendiente` y el saldo `credito`) y solo el resto
  pasa por caja; un crédito cuya venta se anula o se devuelve completa queda `anulado`. `devoluciones.ajuste_credito`
  guarda lo que cambió la deuda y `repartirAjusteCredito` replica el reparto en la vista previa.
- **Inventario por tarjetas** (`inventario-navegador.tsx`, lógica en `src/lib/inventario-arbol.ts`): categorías →
  familias → grupos de medidas → lista de medidas con la imagen del grupo; el nivel va en la dirección (`?cat=&fam=&g=`,
  con `window.history.pushState`). Un producto nuevo **solo se crea dentro de una categoría, familia y grupo** (tarjetas
  "Nueva categoría / familia / grupo" y "Agregar medida"); `inventario/nuevo` sin ese contexto manda al inventario. Mover,
  sacar del grupo y desactivar están en `acciones-inventario.tsx` (menú de tres puntos y detalle del producto) y usan la
  RPC `mover_productos` (`SECURITY DEFINER`, administrador y empleado; conserva código, stock y precios).
- **Unir grupos arrastrando** (`src/lib/usar-arrastre.ts`, `src/lib/unir-grupos.ts`, `unir-grupos-medidas.tsx`): en la lista
  de grupos de una familia, mantener presionada una tarjeta (400 ms con el dedo; con el ratón, arrastrar) y soltarla sobre
  otra abre una confirmación. Las medidas del origen toman la característica y la marca del destino con la RPC
  `unir_grupos_medidas` (una sola transacción: marca con nombre temporal y luego `mover_productos`; también deshace).
  `planearUnion` valida antes de guardar: medidas repetidas (se quedan en su grupo; si todas se repiten, no deja unir) y
  marcas distintas (avisa). El aviso de éxito trae "Deshacer". Los botones de la tarjeta llevan `data-sin-arrastre`.
- **Editar tarjetas** (`editar-tarjeta-inventario.tsx`, lápiz de la tarjeta o botón "Editar" del nivel): nombre e imagen
  (URL). Categoría: update directo. Familia: RPC `editar_familia` (renombra sus productos a `familia - característica`;
  la imagen es solo de la tarjeta). Grupo: RPC `editar_grupo_medidas` (cambia la característica y, si se cambió la
  imagen, la pone en **todas** sus medidas). La imagen de un solo producto se cambia en "Editar producto" y solo afecta a
  ese producto.
- El guardado de productos y familias va por `guardar_producto` y `guardar_familia` (`SECURITY INVOKER`, una sola
  transacción). `producto-form.tsx` y `familia-medidas-panel.tsx` las llaman con `supabase.rpc`.
- **Recepción de mercancía** (`recepciones`, `recepcion_items`): todo pasa por RPC (`crear_recepcion`,
  `guardar_renglon_recepcion`, `quitar_renglon_recepcion`, `contar_renglon_recepcion`, `crear_miembro_familia_renglon`,
  `aprobar_precios_recepcion`, `cerrar_recepcion`, `resolver_reclamacion_recepcion`). Flujo: los empleados transcriben →
  el administrador aprueba precios → se cuenta (un renglón sin producto o sin precio aprobado no se puede contar; conteo
  ciego que sí muestra el precio) repartiendo las buenas entre almacén (`cantidad_almacen`) y bodega → el administrador
  cierra. El stock entra al marcar cada renglón, con un movimiento por lugar. Abrir, crear productos, aprobar precios y
  cerrar son del administrador. `src/lib/recepcion.ts` replica sus reglas (si cambias una, cambia la otra). Reglas en
  `DATABASE.md` (notas 14 y 19).
- **Horario** (`horario-semanal.tsx`): los turnos (`horario_laboral`) son una plantilla por día de la semana que se repite.
  La vista muestra la semana real (lunes a domingo, con flechas hasta 12 semanas adelante), reconoce los festivos y ese
  día muestra el turno recortado a la jornada de festivo (el turno guardado no cambia). La nómina del día usa esas
  mismas horas y deja por fuera a quien tiene permiso.
- **Conteo de inventario** (`inventario/conteo`, `conteo-inventario.tsx`): se filtra por ubicación, categoría o búsqueda, se
  escribe lo contado en almacén y bodega (o se pesa con `ContarPorPeso` si el producto tiene peso por unidad) y se guarda
  todo junto con la RPC `registrar_conteo_inventario` (migración del 2026-11-13, SQL en `sql/`; deja el movimiento
  `ajuste` con la misma forma que `guardar_producto` y `referencia_tipo` = `conteo_inventario`). Lo
  contado queda como borrador en el navegador (`localStorage`) hasta guardar o descartar.
- **Revisión del catálogo** (`src/lib/revision.ts`, `revision-producto.tsx`, `revision-catalogo.tsx`, página
  `inventario/revision`, migración `revision_productos`, nota 44 de `DATABASE.md`): `productos.revisado_en` y
  `revisado_por` dicen cuándo y quién revisó el producto (no `updated_at`, que cambia con las ventas). Revisar es recorrer
  todo el formulario: «Revisar» (detalle, grupo y lista de revisión) abre `inventario/[id]/editar?revisar=1`, que es
  `ProductoForm` con `revision`: aviso arriba con lo que falta (`faltantesRevision`), el botón «Revisado» al final y no
  fijo, y al guardar llama `marcarRevisados()` (RPC `marcar_productos_revisados`). Los demás guardados no marcan. Tiempos:
  revisado hoy, últimos 7 días, últimos 30 días, últimos 3 meses, más de 3 meses y sin revisar (`tramoRevision`); al día =
  últimos 30 días.
- **Mapa del local** (`/dashboard/mapa`, ambos roles; `src/lib/mapa.ts`, `mapa-3d.tsx` con three.js cargado solo en el
  navegador por `mapa-visor.tsx`, `mapa-local.tsx`, `mapa-dialogo.tsx`; migración `mapa_local`, nota 45 de `DATABASE.md`):
  modelo 3D y por plantas de la ferretería (Piso 1 con almacén y bodega, Piso 2 bodega; 10,5 m de frente por 12 de fondo) con
  las ubicaciones zona › mueble › nivel › casilla. Los muebles se dibujan en `src/lib/muebles-3d.ts` según `cuerpo`, `forma`
  y `color` (ver «Estantes en 3D»). «¿Dónde está?» (`donde-esta.tsx`) en el detalle del producto, en el mapa
  (`?producto=`) y en cada línea de la venta (ventana, sin salir) resalta la casilla y marca el recorrido
  (`recorrido-mapa.tsx`, A* en rejilla de 25 cm, usa las escaleras). El recorrido sale de la ubicación marcada `es_partida`
  (centro del almacén) y con «Cambiar» (`?desde=`) de cualquier otra. Desde el mapa se confirman, mueven, quitan y agregan
  productos (`productos-ubicacion.tsx`) y el administrador edita muebles y sube fotos (`editar-ubicacion.tsx`, bucket
  privado `mapa`; el nombre del archivo trae los códigos). En Editar y Revisar producto la ubicación se elige con
  `selector-ubicaciones.tsx`. En three.js el fondo del modelo va hacia -z (si no, sale en espejo). El levantamiento se
  convierte en SQL con `scripts/mapa/levantamiento-a-sql.mjs`; el mapa real, las fotos y las asignaciones **no van en el
  repositorio** (es público).
- **Mapa rápido y mueble abierto** (2026-12-23): el mapa llega en una sola consulta (`mapa_completo`, migración `mapa_carga`,
  `src/lib/mapa-servidor.ts`), la dirección cambia con `window.history.replaceState` (nunca `router.replace`: volvía a pedir
  todo y a armar el 3D) y tras asignar solo se refrescan los conteos (`mapa_conteos`). `mapa-3d.tsx` une los muebles por piso y
  material, los guarda armados por mapa (`WeakMap`), detecta el toque con cajas y dibuja solo cuando algo cambia (`pedir()`):
  todo cambio en la escena debe terminar en `s.pedir()`. Tocar un mueble lo abre de frente (`mueble-abierto.tsx`) con sus
  cubículos para asignar o quitar productos; el camino sale solo al buscar un producto o con «Cómo llegar» (`?ruta=1`).
- **Estantes en 3D** (2026-12-24): en todo lugar que muestre una ubicación va el mueble en 3D parecido al real, con
  `FrenteMueble` (`frente-mueble.tsx`: detalle, Editar producto, elegir ubicación, «Ver ubicación» de la venta y los conteos,
  mapa). `muebles-3d.ts` arma el mueble (`malla-3d.ts` son las piezas) y `mercancia-3d.ts` lo que guarda, por el nombre del
  mueble («Pinturas» lleva tarros). Los colores de gavetas, entrepaños y niveles salen de la **descripción** del mueble:
  «gavetas azules (N3 a N5)», «entrepaños rojos», «repisa blanca encima (N5 a N7)»; para corregir uno se edita la descripción
  en el mapa. La opción `fino` agrega el detalle de cerca; el mapa completo va sin él. `estudio-3d.ts` usa un solo WebGL para
  todos los muebles de la página y copia el dibujo a un lienzo normal; sin WebGL queda el dibujo plano (`frente-plano.tsx`).
- **Borrar una recepción** (`borrar-recepcion.tsx`, RPC `eliminar_recepcion`, administrador): terminada, se borra solo la
  recepción (stock, precios, costos y factura quedan; los adjuntos pasan a la factura); abierta, se confirma y se deshace todo
  (stock marcado, precios y costos guardados en `recepcion_items.antes`, factura sin pagos).
- **Buscador del conteo** (`recepcion-conteo.tsx`, `coincideRenglon` en `src/lib/recepcion.ts`; 2026-12-23): arriba de Conteo y
  fijo al bajar. Con texto, lo listo para contar va primero; lo que no coincide se esconde sin desmontarse (no se pierde lo
  escrito). La medida debe empezar igual ("1/2" no trae "1-1/2"). Al marcar el último que coincidía se limpia para el siguiente.
  Cada tarjeta del conteo (de recepción y de inventario) trae «Ver ubicación» con el mapa en ventana (`UbicacionProducto` en
  `ubicacion-desplegable.tsx`).
- **Guardar los precios de la recepción** (`recepcion-precios.tsx`, `src/lib/precios-recepcion.ts`, 2026-12-28): cada producto
  tiene su botón «Guardar» y el del final guarda solo los que se escribieron (nunca un sugerido sin tocar), por tandas de 40 (`guardarPorTandas`: lo ya guardado queda, dice
  cuál rechazó la base y se detiene si no hay conexión). Lo escrito sin guardar es un borrador en `localStorage` por recepción y
  persona. Arriba lleva el mismo buscador del conteo (`buscador-renglones.tsx`) y «Solo los que faltan»; los dos esconden sin
  desmontar. Necesita la migración `aprobar_precios_por_partes`. La API corta toda petición de más de 8 s: una lista larga se
  manda siempre por partes.
- **Margen por producto en la recepción**: en Precios, cada renglón tiene su margen y su precio (uno calcula el otro); el
  general solo propone. Al marcar se ve grande el precio de venta.
- **Avisar al vendedor** (`enviar-proveedor.tsx`, `src/lib/mensaje-proveedor.ts`, `api/correo/proveedor`): la devolución o
  reclamación y sus observaciones por WhatsApp o por el correo del sistema, desde el cierre de la recepción, una devolución
  de venta o una garantía.
- **Garantía de llaves** (`/dashboard/llaves`, ambos roles; `llaves-panel.tsx`, `llaves-en-venta.tsx`, `src/lib/llaves.ts`,
  migración `garantia_llaves`): cada duplicado con su cliente y quién lo hizo; repasar, hacer otra (gasta un modelo, sin
  cobrar) o devolver el dinero. Es llave lo que está en una familia con `producto_familias.es_llave`.
- **Pedido sugerido** (Agotados y página del proveedor): `cantidadSugerida` toma la rotación de 90 días y, como mínimo,
  repone hasta el doble del stock mínimo (sin ventas la rotación es 0). Se descarga en PDF o se envía por WhatsApp.
- **Hoja de tareas** (`/dashboard/tareas`, `tareas-panel.tsx`, `src/lib/tareas.ts`; tablas `tareas` y `tareas_plantillas`,
  SQL en `sql/hoja_de_tareas.sql`): solo el administrador crea, edita y borra; prioridad alta, media o baja,
  asignada a un empleado o libre, con fecha límite opcional. No se repiten solas: se guardan como plantilla o se "crean de
  nuevo" desde una hecha. El empleado ve las suyas y las libres y las marca hechas (con nota) con la RPC `marcar_tarea`.
- **Vistas de Caja**: gasto, retiro, traslado entre medios y pago a proveedor son páginas propias (`caja/gasto`, `retiro`,
  `traslado`, `pago-proveedor`; formulario `movimiento-caja-form.tsx`, fuentes en `fuentes-pago.tsx`, saldos con
  `saldosMedios` de `src/lib/caja-servidor.ts`). Contabilidad registra el gasto en la misma vista (`?desde=contabilidad`).
  Pagar nómina se hace en Empleados › Nómina. `registrar_venta` exige que los pagos sumen el total (migración
  `validar_pagos_venta`, 2026-11-19).
- **Traslados en Caja**: un traslado deja dos movimientos `transferencia_caja_mayor`; el que tiene `referencia_tipo`
  `transferencia_salida` resta y el otro suma. Los totales de entradas y salidas no los cuentan.
- **Listas de ids largas** (recepciones de cientos de renglones): `traerPorIds()` de `src/lib/supabase/traer-todo.ts` consulta
  por tandas; un `.in()` con todos los ids se pasa del largo de la dirección.
- **Cierre de caja** (`cerrar_caja_arqueo`, `arqueo-panel.tsx`): lo que debe haber sobre la base es el saldo del medio
  `efectivo` en `saldos_medios_pago` desde el último cierre (lo mueven todas las RPC de dinero y el cierre lo deja en 0).
  Entradas y salidas del día salen de `movimientos_caja`; lo que no cuadra con ellas es efectivo de días sin cerrar.
  Migración `cierre_caja_saldo_efectivo` (2026-11-18; antes no contaba abonos y restaba dos veces las anulaciones).
- **Bitácora** (`/dashboard/bitacora`, solo administrador; `bitacora-panel.tsx`, `src/lib/bitacora.ts`): registro de cambios
  importantes (precios, activar o desactivar productos, roles y salarios, configuración, estados de ventas, ajustes
  manuales de stock, retiros, arqueos, devoluciones y cualquier borrado o vaciado de las tablas del negocio). La escriben
  solo triggers; la app solo lee. Cada registro dice si vino del sistema, directo de la base o de una tarea automática.
  Borrar la bitácora solo se puede en la base y deja una fila en `bitacora_borrados`, que rechaza UPDATE, DELETE y
  TRUNCATE. Migración `bitacora_y_borrado_productos` (2026-11-13), SQL en `sql/bitacora_y_borrado_productos.sql`. También
  registra gastos y pagos a proveedores.
- **Página web** (`/dashboard/pagina-web`, solo administrador; `pagina-web-panel.tsx`, `src/lib/pagina-web.ts`): por
  grupo de medidas, qué sale en la web (`productos.web_publicar`), cuáles son destacados (`web_destacado`) y el nombre
  para el público (`web_nombre`; vacío = nombre sugerido por la base). Muestra de dónde viene cada foto (propia, tienda,
  proveedor, libre) para cambiar las de terceros por propias antes de abrir al público. Lee `web.catalogo` para ver lo
  que de verdad sale.
- **Pedidos web** (`/dashboard/pedidos-web`, ambos roles; `pedidos-web-panel.tsx`, `src/lib/pedidos-web.ts`): bandeja de
  lo que llega de la tienda (tabla `pedidos_web`). Por revisar, Alistando, Listos y Cerrados; aceptar, alistar, listo y
  cancelar con `cambiar_estado_pedido_web`. "Convertir en venta" abre `/dashboard/ventas/nueva?pedido=` con los
  productos y el domicilio cargados (`lineaConCantidad` en `nueva-venta-form.tsx`); al registrar la venta,
  `registrar_venta_pedido_web` lo deja entregado. Si el cliente compartió su ubicación, el detalle muestra la distancia y
  "Ver en el mapa" (columnas de `web_etapa5_ubicacion`, leídas aparte para no romper la bandeja sin esa migración). La cotización se arma en `/dashboard/ventas/cotizacion?pedido=` y al
  enviarla por WhatsApp queda "cotizada". El Inicio del administrador avisa los pedidos por revisar.
- **Borrado de productos desactivados** (misma migración): `eliminar_producto_desactivado` (administrador) borra solo
  los que no tienen registros (ventas, devoluciones, garantías, recepciones, ni movimientos distintos de la carga inicial, que es tipo `entrada` con
  `referencia_tipo` = `carga_inicial`, y de los ajustes) y están sin stock; `purgar_productos_desactivados` los borra solos a los 3 meses de desactivados
  (`productos.desactivado_en`, tarea diaria de `pg_cron` a las 8:15 UTC). Los 45 inactivos que había al aplicar no tienen
  registros y empezaron a contar el 2026-11-13: se borran en febrero de 2027 si no se reactivan.
- **Permisos** (`permisos_empleado`, `permisos-empleados.tsx` en Horario): el empleado saca el día que no asiste (desde
  hoy); el administrador lo registra para cualquiera. Alerta en el Inicio del administrador (hoy a 7 días) y marca en la
  vista semanal.
- **Alta rápida** (Nueva venta): el producto nace con `productos.por_completar = true` y sale en Inventario › Por
  completar y en las alertas del Inicio. El trigger `trg_revisar_por_completar` lo apaga cuando tiene categoría, familia y
  proveedor con costo (`src/lib/por-completar.ts` replica la regla). "Editar producto" pone en su familia a un producto sin
  familia cuyo nombre sigue "Familia - Característica".
- **Solo un administrador cambia precios de venta** (`precio_venta`, `precio_por_unidad_medida`) de un producto existente:
  lo exige el trigger `trg_proteger_precios_productos` y el formulario bloquea esos campos a los empleados; crear un
  producto con su precio sigue permitido. Cada cambio queda en `historial_precios` (trigger, solo lo leen los admin).
- Ninguna RPC de negocio se puede ejecutar sin sesión. Al crear una RPC nueva: `revoke execute ... from public, anon` y
  `grant execute ... to authenticated, service_role`.
- Ninguna tabla se puede leer sin sesión. Las políticas usan `(select auth.uid())` / `(select is_admin())`.
- La API de Supabase devuelve como máximo **1000 filas por consulta** y corta el resto sin avisar. Toda lista que
  pueda pasar de 1000 filas (productos, ventas, ítems, pagos, movimientos, clientes) se trae con `traerTodo()` de
  `src/lib/supabase/traer-todo.ts`, que pide páginas con `.range()`; la consulta debe terminar en un orden único
  (`.order('id')`).
- El trigger `trg_proteger_campos_sensibles_profiles` impide que quien no es admin cambie `rol`, `salario_base` o `activo`.
- `is_admin()` alimenta las políticas RLS. Todas las RPC usan la zona horaria `America/Bogota`.
- Triggers: `productos.stock_actual = stock_bodega + stock_almacen`; `productos.precio_costo_base` toma el
  costo del proveedor marcado `es_costo_base_manual` o, si no hay, el menor de `producto_proveedores`.
- `configuracion_negocio` es un registro único: datos del negocio, logo, `margen_default` (0.40),
  `max_descuento_porcentaje` (0.10) y montos base de caja.
- **Factura electrónica de venta** (`src/lib/facturacion/`, `src/app/api/facturacion/`, migración
  `factura_electronica_emision`, nota 35 de `DATABASE.md`, guía en `docs/factura-electronica.md`): la base reserva el
  número y guarda la foto de la venta; el servidor arma el XML UBL 2.1, el CUFE (SHA-384), la firma XAdES-EPES y lo
  manda por el conector de Configuración › Factura electrónica: `simulado` (prueba completa sin validez), `dian`
  (software propio, detenido sin certificado y sin «Envío real» encendido en Configuración, columna `dian_activa`) o
  `siigo` (respaldo, `siigo_activa`); las variables `FACTURACION_*_ACTIVA` de Vercel quedan de respaldo. Secretos en Vault, nunca en el código. El XML no usa librerías: árbol
  propio con forma canónica (`xml.ts`); se verificó contra el XSD de OASIS y con lxml/openssl. Toda regla nueva lleva su
  spec en `specs/facturacion.spec.ts`. El negocio no es responsable de IVA: la factura sale sin IVA discriminado.
- **Asistente de WhatsApp** (`src/lib/asistente/`, webhook `src/app/api/whatsapp/webhook`, simulador
  `/dashboard/whatsapp`, migración `asistente_whatsapp`, nota 36 de `DATABASE.md`, guía en `docs/asistente-whatsapp.md`):
  motor por reglas sin IA (autorización Ley 1581, búsqueda en `web.catalogo`, pedido al buzón `web.pedidos`, estado de
  pedido, asesor y BAJA). Detenido sin la conexión encendida y las credenciales de Meta, que se guardan en
  Configuración › WhatsApp (tabla `whatsapp_conexion` y Vault, `src/lib/asistente/conexion-servidor.ts`; las variables
  `WHATSAPP_*` de Vercel quedan de respaldo); specs en
  `specs/asistente.spec.ts`. Bandeja del equipo en `/dashboard/whatsapp` (`bandeja-whatsapp.tsx`, reglas en
  `src/lib/asistente/bandeja.ts` que replican `preparar_respuesta_asesor`; respuesta por `src/app/api/whatsapp/responder`)
  y configuración con simulador en `/dashboard/whatsapp/asistente` (`asistente_config`, migración `bandeja_whatsapp`, nota
  40 de `DATABASE.md`); `VigilanteWhatsApp` avisa cuando piden asesor. Con las reglas, al buscar manda el enlace de la
  búsqueda en la tienda y al elegir un producto el de su página (con vista previa: `Salida.vistaPrevia`, `preview_url`;
  la tienda deja pasar al lector de WhatsApp a `/producto/*` aunque esté cerrada) y hasta 4 parecidos del mismo grupo y
  familia (`similaresCatalogo`); sin resultados exactos busca con la palabra principal. **IA con Claude Haiku 5.5**
  (`src/lib/asistente/ia.ts` y `ia-servidor.ts`, migración `correo_y_asistente_ia`, nota 43): apagada; solo interpreta
  el texto libre de quien aceptó la autorización que la menciona (`VERSION_AUTORIZACION_IA`), con tres herramientas
  (buscar en `web.catalogo`, estado de pedido, pasar a asesor), máximo 4 llamadas por mensaje, presupuesto mensual y
  regreso a las reglas si no responde. Se configura y se prueba (simulador, ruta `api/whatsapp/ia-simulador`) en
  WhatsApp › Asistente.
- **Pago en línea con Wompi** (`src/lib/pagos/`, rutas `src/app/api/pagos/`, Configuración › Pago en línea, migración
  `pagos_en_linea`, nota 37 de `DATABASE.md`, guía en `docs/pago-en-linea.md`): se paga después de aceptar el pedido web,
  con un enlace firmado a la tienda (`/pagar/[codigo]` en tienda-costa-azul, que pide los datos a
  `/api/pagos/wompi/preparar`); el monto sale de la base y el pago se confirma con el evento firmado de Wompi. En pruebas
  (`pub_test_`) no mueve dinero. Specs en `specs/pagos.spec.ts`.
- **Correo del sistema** (Configuración › Correo, `correo-config.tsx`, `src/lib/correo/`, nota 43): SMTP (Gmail con
  contraseña de aplicación) con la contraseña en Vault; las facturas aceptadas salen solas al correo del cliente con PDF
  (jsPDF en el servidor) y XML, y se pueden reenviar desde la venta (`api/facturacion/correo`); prueba en
  `api/correo/prueba`. Pruebas en `tests/correo.test.mjs`.
- **Voz e impresión**: los avisos por voz quedan activados en cada equipo (`localStorage`) y arrancan con el primer toque
  (`prepararVoz` en `NavigationShell`). El recibo se imprime en impresora POS de 80 o 58 mm desde un marco oculto
  (`src/lib/impresion.ts`, ancho recordado por equipo).
- **Parte legal** (`/dashboard/legal`, `src/lib/legal.ts`, migración `legal_tienda_y_sistema`, nota 38 de `DATABASE.md`):
  políticas del equipo (datos, uso y confidencialidad, cookies) que cada persona acepta por versión; aviso para clientes
  de mostrador y autorización de datos en su ficha; datos legales del vendedor en Configuración que la tienda publica.
  Si cambia el texto de `/dashboard/legal`, subir `VERSION_POLITICAS_SISTEMA`.
- **Cobro con QR en el mostrador** (`cobro-qr.tsx` en Nueva venta, ruta `src/app/api/pagos/mostrador`, migración
  `cobros_mostrador`, nota 39 de `DATABASE.md`): QR de Wompi (se confirma solo con el evento firmado) o QR fijo de Nequi
  Negocios o DaviPlata (confirmación manual a nombre de quien atiende). Voz con `src/lib/voz.ts` y `BotonVozPagos`;
  `VigilantePagos` anuncia los pagos web. Cambiar pagos exige verificación en dos pasos (`verificacion-dos-pasos.tsx`,
  sesión `aal2`). Las rutas de pago del personal pasan por `esMismoOrigen` (`src/lib/seguridad/mismo-origen.ts`).

## Modelo de productos y familias

- Una **familia** (`producto_familias.nombre_base`) agrupa variantes. Cada combinación
  **Característica + Medida + Marca** es un producto independiente, con su propio stock y precio.
- `productos.nombre` = `"<nombre_base> - <caracteristica>"`: **guion corto** con un espacio a cada lado
  (constante `SEPARADOR_FAMILIA` en `producto-form.tsx`). Ej: `Codo - PVC Presion`. Evitar `" - "` dentro del nombre
  base o de la característica (usar `/`). `productos.caracteristica` guarda la característica sola y
  `productos.marca` la marca (`Generica` cuando no tiene).
- Estilo de los nombres: palabras con mayúscula inicial y **sin tildes** (el buscador de Ventas `buscar_productos`
  usa `ilike`/trigramas sin `unaccent`, así que las tildes empeoran la búsqueda). La `ñ` sí se usa.
- `productos.unidad_medida` = `"<medida> <Unidad>"`. La unidad es la **última palabra** y debe existir en
  `unidades_medida` (Pulgada, Pie, Yarda, mm, cm, Metro, Libra, Onza, Kg, g, Tonelada, mL, L, Galón, A, W, V,
  Unidad, Caja, Docena, Par, Rollo, Calibre, Circuitos, Talla, DPP, Dientes, Newton, Ref). La medida es todo lo
  anterior: `1/2`, `1-1/4`, `3/8x2`, `1/2x1/2x40`, sin espacios alrededor de la `x`. `Ref` se usa para
  referencias de tamaño (remaches `4-2`, cable `RG6`/`Cat 6`, llantas `3.50-8`). Ver `parseUnidadMedida`.
- Al crear una familia, el producto de origen pasa a ser el primer miembro y sigue activo. Los demás nacen
  **inactivos**, con stock 0 y costo 0, y heredan categoría, IVA, proveedores, imagen y demás datos generales.
  Se activan solos la primera vez que se guardan en "Editar producto" (o con "Activar" en Desactivados).
- Índice único `idx_productos_unicos_nombre_marca_medida`: no puede haber dos productos **activos** con el mismo
  `lower(trim(nombre))` + marca + unidad_medida.
- `codigo` es único incluso entre inactivos. Es corto: 3 letras de la familia (lo que va antes de " - ") y un
  consecutivo, `COD-0012`. Si un producto llega sin código, lo asigna el trigger `trg_asignar_codigo_producto`
  (funciones `prefijo_codigo_producto` y `siguiente_codigo_producto`); un código escrito a mano se respeta y al editar
  sin código se conserva el anterior. El front ya no arma códigos (se quitó `generarSKU()`).
- El formulario "Editar producto" acepta la medida en texto libre, igual que el panel de familias
  (`MEDIDA_REGEX` solo exige una medida, sin `;`). Antes era más estricto y bloqueaba decimales y rangos.
- Un empleado no ve productos inactivos (RLS de SELECT), así que en el panel de familias solo ve los miembros activos.
- Un **grupo de medidas** son los productos de una familia con la misma característica y marca, que solo cambian de
  medida. No tiene tabla: se arma con `familia_id` + `caracteristica` + `marca` (página `inventario/[id]/grupo`, vista
  "por grupos" en Inventario). Las medidas se ordenan por tamaño (calibre o diámetro y luego largo) o por
  `productos.orden_medida` (orden manual, RPC `ordenar_medidas`). La escala de precios del grupo (solo admin) sugiere
  precios con un margen y el redondeo de `escala-precios.ts` ($50 bajo $1.000, $100 desde $1.000) y guarda con
  `aplicar_escala_precios`. Es una tabla con alertas y tiene su propia página, `inventario/[id]/grupo/precios` (botón
  "Precios" del grupo; la página del grupo queda para orden y pesos; datos con `src/lib/grupo-medidas-servidor.ts`).
- **Pago al enviar y cuentas de clientes** (migración `pedidos_clave_cliente`, nota 41 de `DATABASE.md`, ruta
  `src/app/api/tienda/pedidos`, guía en `docs/cuentas-clientes.md`): cada pedido web lleva una clave del cliente (la base
  guarda su SHA-256); con ella la tienda consulta el estado y pide el enlace de pago. Las cuentas de clientes viven en un
  proyecto de Supabase aparte (esquema en `sql/cuentas/cuentas.sql` del repositorio de la tienda); nunca en esta base.
  Sus datos públicos se configuran en Configuración › Cuentas de clientes (`configuracion_negocio.cuentas_clientes`, que
  `web_copia` copia a `web.negocio.cuentas`; migración `integraciones_configurables`, nota 42 de `DATABASE.md`).
  Guía para probar todo con configuración real: `docs/guia-pruebas-reales.md`.
- **Peso por unidad** (`productos.peso_unitario_g`, gramos, opcional y solo informativo): con él la app calcula cuánto
  deben pesar N unidades y cuántas unidades hay en un peso, en Nueva venta, en Editar producto ("Contar por peso" en
  bodega y almacén: peso total menos el recipiente, dividido por el peso de una unidad; al guardar, ese stock queda y
  `guardar_producto` deja el movimiento `ajuste` "Conteo por peso") y por medida en el grupo
  (`guardar_pesos_unitarios`). Las cuentas están en `src/lib/peso.ts` y los componentes en `peso-por-unidad.tsx`.
  `guardar_producto` solo cambia el peso si la petición trae la clave `peso_unitario_g` (null lo quita).
- **Precios por cantidad** (`precios_cantidad`, hasta 5 por producto): desde N unidades del mismo producto, cada unidad
  vale menos. Solo un administrador los define, en Editar producto (escribe el precio del paquete y la app muestra el
  unitario), y se guardan con `guardar_precios_cantidad`. Los aplican `registrar_venta`, `registrar_venta_credito` y
  `cambiar_productos` (lo agregado, salvo en una venta con descuento global); esa línea no admite descuento y la venta no
  admite descuento global ni total editado. Un producto por fracción tiene dos listas: la del rollo completo
  (`precios_cantidad`) y la de la fracción (`precios_fraccion`, migración `precios_por_fraccion`: desde 50 metros, cada metro
  a menos; cuenta todos los metros del producto en la venta). La lógica del front está en
  `src/lib/precios-cantidad.ts` y replica la de las RPC (si cambias una, cambia la otra); los componentes, en
  `precios-cantidad.tsx`. Reglas completas en `DATABASE.md` (Notas importantes).
- Para guardar un producto se exige al menos un proveedor con costo > 0 y un precio de venta > 0.
- Precio sugerido (`precio-utils.ts`): `costo_neto × (1 + IVA) / (1 − margen)`. Por defecto IVA 19 % y el
  IVA no viene incluido en el costo.
- El IVA de una venta es informativo y es el **contenido en el precio**: `precio − precio / (1 + IVA)` ($11.900 al 19 %
  → $1.900); nunca se suma al total. `iva_incluido` se refiere al costo, así que no cambia ese cálculo. Lo aplican
  `calcularIvaUnitario` en el front y las RPC `registrar_venta`, `registrar_venta_credito` y `cambiar_productos`.

## Estado de los datos (2026-10-31)

- **Catálogo real**, sacado de las facturas de proveedores (38 PDF de CamScanner en
  `C:\Users\USUARIO\Desktop\Facturas Proveedores`, 240 documentos transcritos): **3115 productos activos en 369
  familias** y 33 proveedores. Reemplazó al catálogo de prueba del 2026-10-29 (3064 productos), que quedó en
  `respaldo.*_20261031` y en `Facturas Proveedores\Resultados\Catalogo anterior (respaldo 2026-10-30).xlsx`. Los
  nombres siguen las convenciones de arriba y se reutilizó el nombre del catálogo anterior cuando la coincidencia era obvia.
- Costo, referencia del proveedor y stock salen de la **compra más reciente** de cada producto (todo el stock en
  `stock_almacen`, con su movimiento `carga_inicial`). Los empaques de artículos iguales se pasaron a unidad (161, con
  nota en `producto_proveedores`); los kits cuentan como una unidad. 87 rollos y productos por peso (cable, manguera,
  angeo, alambre, cadena, soldadura) se venden por fracción (metro o kg).
- IVA según el documento: 19 % (2357 productos), 0 % cuando el documento no cobra IVA (743: régimen simplificado, POS,
  manuscritos) y 5 % (15). Precio de venta = costo × (1 + IVA) / 0.60 redondeado hacia arriba a la centena (margen
  40 %); 3 productos conservan el precio escrito a mano en la factura. `stock_minimo` y `prioridad` calculados por
  producto (227 quedan en o bajo el mínimo porque se compraron 1 o 2 unidades).
- Código: todos los productos activos tienen el código corto desde el arreglo del catálogo (2026-11-05).
- **Arreglo del catálogo por lotes** (desde el 2026-11-05): por cada lote se corrigen nombres, familias, grupos de
  medidas, categorías, medidas y descripciones, se agregan las medidas intermedias comunes (activas, stock 0, costo
  estimado entre vecinas y nota "Costo estimado" en `producto_proveedores`) y se asigna el código corto. Antes del
  primero se copió el catálogo en `respaldo.*_20261105`. **Lotes 1 a 6 aplicados** (todo el catálogo): quedan 3134
  productos activos en 433 familias, con 19 medidas nuevas de costo estimado. Galvanizado es una familia propia (accesorios
  de hierro galvanizado); Inafer es marca de cerraduras; canaletas y vidrios de careta conservan sus medidas. Los
  productos repetidos que quedaron con la característica terminada en "Duplicado" se unieron el 2026-11-06 (ver abajo). El mapa de cada lote está en `respaldo.catalogo_lote_*` (nota 16 de
  `DATABASE.md`). Reglas: familia = tipo de producto (Codo, Tee, Tubo);
  característica = sistema y variante (PVC Presion, PVC Sanitario CxC, CPVC); la medida va en `unidad_medida`; la
  descripción dice función y características, sin datos del proveedor. Los duplicados se reportan, no se unen.
- **Referencia de Ranger** (ranger.com.co, 2.363 productos de herramienta y ferretería): se usa solo como información para
  ordenar el catálogo (cómo agrupa y nombra), nunca sus fotos ni sus textos (su política de contenidos lo prohíbe). Los
  datos extraídos se guardan fuera del repositorio. Lotes 1 a 3 aplicados (categorías, volvedores fuera de Rache y
  "También se conoce como ..." en las descripciones; nota 23 de `DATABASE.md`). Terminado: Ranger no cubre las demás
  categorías. Nunca se cambió marca, medida, código, stock ni precio.
- 20 productos tienen dos proveedores: el de la compra más reciente es el principal y está marcado `es_costo_base_manual`.
- **Webs de proveedores (2026-11-06)**: la imagen va por grupo de medidas (familia + característica + marca) y se enlaza
  desde la web del proveedor cuando la referencia coincide: Sumatec (GraphQL de Magento en sumatec.co/graphql),
  Importadora Superior, Ferremakros y Normaplas (Store API de WooCommerce, `/wp-json/wc/store/v1/products`, con
  `type=variation` para el SKU de cada medida) y Boccherini (VTEX, `/api/catalog_system/pub/products/search`). 1005
  productos (229 grupos) tienen foto del proveedor. En una segunda fase se buscó por nombre en Easy Colombia (VTEX,
  `easy.com.co/api/catalog_system/pub/products/search?ft=`) y en esos catálogos, con revisión foto por foto: 282 grupos
  más (carga en `respaldo.web_img2_20261106`), 175 de una tercera tanda (`respaldo.web_img3_20261106`) y 12 de Uyustools
  por código. Después, 39 grupos de Plastgrifos e Induma tomaron la foto de la web del fabricante (WooCommerce), en lugar
  de la de Easy o Wikimedia. El 2026-11-07 se buscó por nombre en Homecenter (página de búsqueda
  `homecenter.com.co/homecenter-co/search?Ntt=`, datos en `__NEXT_DATA__`, fotos en `media.falabella.com/sodimacCO/<id>/public`):
  204 grupos más revisados foto por foto (`respaldo.web_img4_20261107`) y 220 de una segunda tanda con menos coincidencia
  de nombre (`respaldo.web_img5_20261107`). En esa revisión se contaron 2483 productos con foto específica (572 de Easy y 643 de Homecenter),
  556 con la de Wikimedia por familia y 286 sin imagen. Se
  agregaron 236 medidas intermedias que esos proveedores venden dentro del rango de cada grupo (activas, stock 0, costo
  estimado entre vecinas con nota en `producto_proveedores`). Se unieron los 39 "Duplicado" y los grupos equivalentes
  "Drywall Negro" → "Drywall" y "Hexagonal Grado 2 Zincado UNC" → "Hexagonal Grado 2 Zincado": el stock pasó al producto
  que queda (movimiento `ajuste`), el proveedor del repetido quedó como adicional y el repetido está inactivo. Quedan
  3325 productos activos; 46 tienen dos proveedores. Respaldo en `respaldo.*_20261106`.
- Categorías: 30 desde el 2026-11-19 (6 nuevas con la referencia de Ranger y 3 inferidas del catálogo, nota 23 de `DATABASE.md`; todas con imagen;
  "Tanques y Recipientes" tiene un solo producto). Familias (329 de 433) tienen `imagen_url` propia para su tarjeta en Inventario; 13
  proveedores tienen `logo_url` y `sitio_web`.
- `facturas_proveedor`: 233 documentos (facturas, remisiones, pedidos, cuentas de cobro y cotizaciones de dos
  proveedores que fueron compras reales). Los vencidos al 2026-10-31 quedaron como pagados (215) sin filas en
  `pagos_factura_proveedor` ni movimientos de caja; 17 pendientes y 1 parcial. No se registraron 7 documentos sin
  fecha o sin total. Tres proveedores tienen nombre provisional (`Proveedor sin nombre - ...`).
- NIT del negocio corregido en `configuracion_negocio`. Se borraron las 2 ventas de prueba y los saldos de medios de
  pago están en 0.
- Hay 6 perfiles: 5 administradores y 1 empleado.
- **Datos de prueba (2026-11-18)**: se borraron las ventas de prueba anteriores (stock devuelto, saldos en 0) y se generaron,
  con las mismas RPC de la app y fechadas día a día del 1 de octubre al 18 de noviembre, ventas de varios usuarios (todos
  los medios, crédito, descuentos, servicios, fracción), abonos, devoluciones, cambios, una garantía, anulaciones, gastos,
  nómina diaria, retiros, traslados semanales, pagos a un proveedor de prueba y cierres de caja diarios (dos días sin
  cerrar; hoy abierto). Todo lleva la marca `PRUEBA SISTEMA` en observaciones o notas, con 4 "Cliente Prueba" y un
  "Proveedor Prueba Sistema". Bajaron el stock real de unos 260 productos. El cuadre cerró: cada medio contra sus
  movimientos, crédito contra la deuda de clientes, efectivo y cada cierre, cada venta contra lo que entró por ella y las
  facturas contra sus pagos. Un pago real a proveedor desde caja mayor, anterior al arreglo de caja mayor, no la había
  descontado; se ajustó el saldo el 2026-11-19 y ahora caja mayor cuadra con todos sus movimientos. Los datos de prueba se
  borrarán más adelante, cuando todo el personal haya visto cómo funciona el sistema.
- 2026-11-07 (migración `mejoras_inventario_recepcion_horario`): tablas y columnas nuevas `permisos_empleado`,
  `productos.por_completar` y `recepcion_items.cantidad_almacen` / `ingresado_bodega` / `ingresado_almacen` (reemplazan a
  `destino`).
- El `logo_url` de `configuracion_negocio` apunta a una URL temporal de Facebook que ya expiró (HTTP 403).

## Corregido el 2026-10-29

- Seguridad: un empleado podía hacerse administrador (trigger nuevo); las RPC y siete tablas se podían usar o leer
  sin sesión (revocado / exigen sesión); `search_path` fijo en las funciones de trigger.
- Rendimiento: políticas RLS con `(select ...)`, 40 índices de claves foráneas, índice duplicado de `ventas` eliminado.
- Calidad: guardado atómico de productos y familias (RPC), asignación de proveedores en "Editar Datos" en una sola
  llamada, SKU sin `useMemo` con efectos, validación de medida igual que en familias, guion corto en los nombres,
  README y `.env.example`. Los empleados ya pueden crear miembros de familia (antes el `INSERT ... RETURNING` de un
  producto inactivo les fallaba por RLS).

## Deuda técnica conocida (pendiente)

- Lista completa y al día de lo que falta en `docs/pendientes.md` (sistema) y `docs/pendientes-pagina-web.md` (página
  web y mejoras del 17-dic, con el orden para unir los PR y las pruebas de Luis); auditoría del 17-dic en
  `docs/auditoria-2026-12-17.md`; plan de las etapas 6 (factura electrónica, mapa,
  gráficos ampliables) y 7 (asistente de WhatsApp) en `docs/plan-etapa-6.md`, actualizado el 2026-12-17 por
  `docs/plan-factura-whatsapp-pagos.md` (factura DIAN directa con Siigo de respaldo, asistente con simulador y número
  de prueba de Meta, pago en línea con Wompi en sandbox; todo detenido antes de cobrar); plan de la etapa 8 (página web pública) en
  `docs/plan-pagina-web.md`.

- Activar la protección de contraseñas filtradas en Supabase Auth (requiere plan Pro).
- `pg_trgm` sigue en el esquema `public` (moverla puede romper `buscar_productos`).
- Plan gratuito de Supabase: el proyecto se pausa tras ~7 días sin uso y no hay copias de seguridad diarias.
- Reemplazar el logo expirado por uno alojado en Supabase Storage.
- Catálogo desde facturas: regenerar el Excel de revisión (`Resultados\Catalogo nuevo desde facturas (revision
  2026-10-31).xlsx`) con los SKU y precios de la BD; buscar imágenes (154 familias sin imagen) y completar datos en las
  webs de los proveedores; confirmar los nombres de los 3 proveedores provisionales.
- Borrar las tablas del esquema `respaldo` cuando el catálogo nuevo esté validado.
- Imágenes por grupo: 560 grupos siguen sin foto específica (ya revisados en Easy y Homecenter sin una foto que corresponda) (sobre todo de Logística Ferretera, J&L y Naty's, y
  marcas como Plastgrifos, Grival, Pavco, Mercury, Induma y Kaudal); las fotos de Easy
  se pueden cambiar por las del fabricante cuando su web tenga catálogo (Truper solo publica miniaturas; Ecoled limita las
  consultas). Las fotos de Easy son de productos equivalentes de la tienda, no siempre de la misma marca. Las imágenes enlazadas pueden romperse si el proveedor cambia su web; algunas de Ferremakros pesan
  más de 1 MB. Confirmar con la primera compra el costo de las medidas nuevas (19 del 2026-11-05 y 236 del 2026-11-06). Quedan por confirmar algunos términos del lote 1 que pueden ser marcas y la medida de dos piezas Kaudal.
- El repositorio de GitHub es público: valorar hacerlo privado. Si se hace, instalar la app de Claude en GitHub
  (github.com/apps/claude) para que las sesiones en la nube puedan clonarlo.
- La búsqueda del inventario filtra en el navegador (bien con ~3000 productos; pasar a búsqueda en el servidor si crece).
- Migración `garantias_y_fraccion` (2026-11-18): RPC `registrar_garantia` (saca del stock lo que va al proveedor;
  `recibir_garantia` lo suma al volver), movimiento de inventario al devolver por fracción y `anular_venta` pasando a
  unidades el sobrante de una línea por fracción.
- Correo de Supabase: para que "Olvidé mi contraseña" del login llegue por correo a cualquier persona hay que configurar
  un SMTP propio (Authentication > Emails > Set up SMTP; p. ej. Gmail con contraseña de aplicación, Brevo o Resend) y
  entonces cambiar la plantilla "Reset Password" a `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`.
  Mientras tanto, el administrador genera el enlace en la ficha del empleado.
- Migración `iva_fraccion_y_editar_factura` (2026-11-18): IVA informativo en las líneas por fracción y RPC
  `editar_factura_proveedor` (recalcula saldo y estado con lo pagado). Las 4 ventas por fracción anteriores conservan
  su IVA en 0.
- **El negocio no es responsable de IVA** (confirmado el 2026-11-18): el IVA pagado al proveedor es parte del costo.
  `costoPorUnidadVendida` (`src/lib/costo-venta.ts`) suma el IVA al costo cuando el producto tiene IVA y no lo trae
  incluido. El IVA de las ventas sigue siendo solo informativo.
- El total de una venta incluye sus servicios (`venta_servicios`): no sumarlos aparte a los ingresos.
- **Devoluciones en las cifras**: `devolver_productos` no baja `ventas.total`; anota lo devuelto en `ventas.monto_devolucion`
  y las unidades en `devolucion_items`. Toda suma de ventas usa `totalNetoVenta` y todo costo o cantidad por línea usa
  `cantidadNeta`, `subtotalNeto` y `costoLineaVenta` de `src/lib/costo-venta.ts` (la consulta debe traer
  `devolucion_items(cantidad, cantidad_fraccion)`). `cambiar_productos` sí actualiza el total.
- 2026-11-18: migraciones `hoja_de_tareas`, `cierre_caja_saldo_efectivo` y `unir_grupos_y_politicas_con_sesion` (las
  políticas RLS que eran "para public" pasaron a `authenticated`; `anon` ya no ejecuta `is_admin()` ni `rls_auto_enable()`),
  y `cuadre_caja_mayor` (`sql/cuadre_caja_mayor.sql`): el saldo de caja mayor es `saldos_medios_pago` medio `caja_mayor` y un
  trigger lo copia a `caja_mayor.saldo_actual`; `transferir_entre_fondos` deja movimiento de salida (`referencia_tipo`
  `transferencia_salida`) y de llegada; se creó `retiros.registrado_por` (antes todo retiro fallaba).
- Recepción de mercancía: quedan para después adjuntar la foto o el PDF de la factura y repartir fletes y descuentos en
  el costo de los renglones.
- El lint tiene unos 330 errores heredados (casi todos `any`), anotados en `scripts/lint-base.json`; CI solo falla con errores nuevos. Si arreglas viejos, corre `node scripts/lint-sin-nuevos.mjs --actualizar`.
- Verificación visual sin tocar producción: un servidor local que imita a Supabase (auth y pocas tablas) con
  `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321` y la cookie `sb-localhost-auth-token`; el host real de Supabase no
  está en la lista de red del entorno de nube.
- CI: `pruebas-sistema.yml` y `specs.yml` (cada PR) y `prueba-fuga-web.yml` (main y semanal). Las pruebas SQL corren a
  mano en una base local (`sql/pruebas_web/`).
