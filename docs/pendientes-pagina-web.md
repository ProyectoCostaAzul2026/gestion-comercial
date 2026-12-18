# Pendientes pospuestos de la página web (Ferreléctricos Costa Azul)

Lista viva de todo lo que Luis decidió dejar para después. Cada hilo que posponga algo lo agrega aquí (fecha, qué, por
qué, de qué etapa) y lo tacha cuando se resuelva. Releer antes de escribir, cambios pequeños.

Es el PENDIENTES.md que venía en el documento de contexto del 17-dic. Se guarda con este nombre porque ya existe
`docs/pendientes.md` (pendientes del sistema) y en Windows, que no distingue mayúsculas, `PENDIENTES.md` y
`pendientes.md` serían el mismo archivo.

## Pruebas de Luis

- 16-dic, etapa 5: guardar la ubicación del local (Sistema > Página web > Configuración de la tienda, "Usar mi ubicación
  actual") y probar "Usar mi ubicación" en la tienda. Pospuesta: Luis no estaba en el local.
- 16-dic, etapa 6: instalar y probar la app en Android y iPhone, incluida la prueba sin señal. El enlace del 16-dic ya
  apunta a una versión vieja; se probará con la tienda publicada cuando entre el arreglo de instalación (ver Publicar).
- 16-dic, etapa 7: medir la rapidez con Lighthouse en Chrome (Móvil) y pasar los cuatro números. Pospuesta: Luis pasó a
  la etapa 8. El enlace de medición vence el 17-dic a las 2:13 p. m.; después hay que pedir uno nuevo.
- 17-dic, portada y Página web en pestañas (ya publicadas): entrar a Sistema > Página web, revisar las pestañas (Resumen,
  Productos con cambios de varios a la vez, Portada, Horario), guardar un aviso, un banner y un día especial, y verlos en
  la tienda con la cuenta del sistema (tarda hasta 5 minutos). Quitarlos después si eran de prueba (auditoría 17-dic:
  siguen activos en la base el aviso y el banner "10 % en iluminación", del 17 al 23-dic, y el día especial de ejemplo
  del 23-dic; ver Auditoría). Lo hace Luis: desde aquí no se puede entrar con una cuenta del sistema ni abrir las
  páginas publicadas. Ya comprobado desde aquí: pruebas automáticas de la tienda en main, despliegues listos sin errores
  y la copia de aviso, banners y días a la tienda en la base (prueba deshecha, no quedó nada).
- 17-dic: probar el diseño y la programación de banners con vista previa en Sistema > Página web (Codex, sistema PR #46
  y tienda PR #5, ya en main y producción; también sistema PR #45 y tienda PR #4: panel recuperado, portada y domicilios
  en celular, perfil activo e ingreso en celular).
- 17-dic, auditoría: lo que no se pudo probar desde aquí y queda para Luis: entrar con una cuenta real, un pedido de
  punta a punta hasta Pedidos web, instalar la app, el modo sin conexión, Lighthouse, el enlace de acceso por correo y
  "Olvidé mi contraseña".

## Publicar (esperan el sí de Luis)

- 17-dic: fusionar a main la Página web en pestañas y la portada (aviso, banners, categorías, días especiales). Hecho el
  17-dic con el sí de Luis (sistema PR #44, main c8a9ba7; tienda PR #3, main b724133).
- Etapa 5: fusionar a main y publicar. Quedó en main y en producción el 16-dic por la noche, dentro de los PR de
  integración (tienda #2, sistema #43).
- Etapa 6: fusionar a main y publicar. En main y producción desde el 16-dic (tienda PR #2, sistema PR #43).
- 17-dic, etapa 6: la tienda publicada no deja instalar la app porque el ingreso de Vercel bloquea el manifiesto. Hecho
  el 17-dic: arreglo publicado (main 6a503ff); la tienda sigue privada. Ya instala quien tenga sesión de Vercel.
- 17-dic, etapa 6: ingreso de los trabajadores con su cuenta del sistema. Hecho el 17-dic: publicado (main 748088d) y
  protección de Vercel de la tienda igual a la del sistema (solo vistas previas cerradas). Comprobado sin sesión: la
  tienda pide el ingreso del sistema y el manifiesto abre.
- 17-dic, etapa 6: que Luis instale la app de la tienda en el celular (Android o iPhone) desde tienda-costa-azul.vercel.app
  con su cuenta del sistema.
- 17-dic: fusionar a main el arreglo de las pruebas de la tienda con el ingreso encendido. Hecho el 17-dic con el sí de
  Luis (main 92d9871); las pruebas pasan en main y la tienda sigue cerrada.
- Abrir la tienda al público en el lanzamiento: hoy la cierra el ingreso con cuentas del sistema. Se apaga con la
  variable INGRESO_TRABAJADORES=no en Vercel (producción) y un nuevo despliegue; las vistas previas siguen con el
  ingreso de Vercel.
- Etapa 7: fusionar a main y publicar. En main y producción desde el 16-dic (tienda PR #2).
- 16-dic, etapa 8: fusionar a main y publicar. En main y producción desde el 16-dic (tienda PR #2): ya corren las
  pruebas en main y la copia semanal (le faltan sus secretos, ver Seguridad).
- 16-dic, etapa 7: al abrir la tienda, poner SITIO_PUBLICO=si en Vercel (producción) para que Google pueda leerla.
  Mientras no esté, robots y cabeceras dicen "no indexar".

## Arreglos

- 16-dic: el botón "Anular venta" no anula en el celular (falla antes de enviar a la base). Anotado también en
  docs/pendientes.md de gestion-comercial. 17-dic: arreglo preventivo en el PR #47 del sistema (falta probar en el
  celular y unir; ver Mejoras del 17-dic).
- 16-dic: el pedido W-PRUEB quedó como entregado aunque su venta se anuló; falta un estado para pedido con venta
  anulada. 17-dic: estado "Venta anulada" en el PR #47 (solo actúa en anulaciones nuevas; W-PRUEB hay que cancelarlo o
  borrarlo aparte, con el sí de Luis). 17-dic: W-PRUEB borrado de la base real con el sí de Luis.
- 17-dic, auditoría de Claude Code: dos errores en los cupones (un segundo cupón automático no se podía usar; un pedido
  con la venta anulada dejaba usar el cupón dos veces). Arreglo en el PR #59 del sistema (`sql/cupones_arreglos.sql`),
  aplicado en la base real el 17-dic con el sí de Luis; falta unir el PR. Ver Auditoría de Claude Code.

## Datos reales por definir

- Zonas, valores y mínimos de domicilio reales (hoy son de prueba: 2 km $4.000, 3,5 km $6.000, 5 km $8.000; mínimos
  50.000/50.000/80.000). Requiere estudio.
- Precios por metro del cable dúplex (hoy solo precio de rollo).
- Foto del Vinipel (destacado) muestra logos de otra organización: cambiarla.
- Fotos propias para reemplazar las de terceros (Falabella, Easy) antes del lanzamiento.
- 17-dic, pausada por Luis: imágenes de familias. Avance: revisadas las 8 fotos de Herramientas de Medición (tiralíneas,
  nivel y plomada muestran otro producto o material; calibrador de láminas no tiene foto). Listas flexómetro y
  decámetro en PNG de 800 px (120 y 137 KB) en imagenes-familias/herramientas-de-medicion/; escuadra, pie de rey y
  plomada solo en vista previa de 200 px (previas-200px/); indicaciones para las 6 que faltan en
  imagenes-familias/prompts-herramientas-de-medicion.md. Criterio: imagen genérica sin marca, fondo blanco, 800 px, PNG
  de 128 colores. Evaluado: Canva (usa foto de referencia, pero el plan gratis se agotó tras 5 imágenes; renueva el
  1-ene, unas 3 imágenes al mes), Vercel AI Gateway (rápido, unos 2 centavos de dólar por imagen; Luis no quiere pagar),
  API de Gemini/Nano Banana (sin cupo gratis para imágenes; el plan Plus de Luis solo sirve en la app), app Gemini a
  mano (Luis no la quiere), Hugging Face, Cloudflare y Pollinations (cuentas nuevas y la red de este entorno los
  bloquea). Falta: retomar el 1-ene con Canva (renueva cupo) o con otra opción gratuita y rápida que elija Luis. No se
  cambió nada en la base ni en el almacenamiento.
- Textos legales provisionales: revisar antes del lanzamiento.

## Seguridad (etapa 8)

- 16-dic: regla del cortafuegos de Vercel "Límite de envíos por IP" (10 envíos por minuto por IP, solo pedidos y zona).
  Luis dijo que sí (20:33), pero Vercel no deja aplicarla desde aquí (permiso denegado, 403): la crea Luis en el panel
  de Vercel, pasos en docs/seguridad.md de la tienda.
- 16-dic: entorno de pruebas aparte. Hoy las vistas previas leen la base real y un pedido de prueba llega al sistema
  real. Propuesta: segundo proyecto gratis de Supabase solo para pruebas (cuenta como servicio nuevo, decide Luis).
- 16-dic: copia semanal: faltan los secretos COPIA_BD_URL y COPIA_CLAVE en el repositorio de la tienda (tarea de Luis,
  pasos en docs/seguridad.md) y fusionar la etapa 8.
- 16-dic: las 6 fotos subidas a Supabase Storage no van en la copia semanal (solo su lista). Decidir si se copian aparte.
- 16-dic: ensayo de restauración de la copia una vez al mes, en un proyecto de prueba (nunca sobre la base real).
- 16-dic: Supabase avisa que la protección de contraseñas filtradas está apagada (Authentication). Encenderla si el plan
  lo permite.

## Tareas de Luis

- Borrar en GitHub las variables viejas SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY (etapa 2).

## Google Play

- Dominio definitivo, cuenta de desarrollador de USD 25 y tienda pública. Ícono, capturas y config de Bubblewrap ya
  listos (tienda, carpeta play/).
- 16-dic, etapa 6: con el dominio, publicar el archivo assetlinks.json (sin él, la app de Play muestra la barra del
  navegador). Confirmar el nombre del paquete co.costaazul.tienda, que no se puede cambiar después. Guardar en lugar
  seguro la llave de firma que crea Bubblewrap.

## Buscadores y rapidez (etapa 7)

- 16-dic: con el dominio definitivo, poner SITIO_URL en Vercel y dar de alta Search Console (propiedad de dominio por
  DNS, o etiqueta HTML en GOOGLE_SITE_VERIFICATION), enviar sitemap.xml y revisar productos y migas. Pasos en el README
  de la tienda.
- 16-dic: medir la rapidez con Lighthouse. Pospuesta: la página está privada y no hubo forma de medirla desde aquí sin
  una llave o servicio nuevo; depende del método que elija Luis.
- 16-dic: analítica de visitas de Vercel lista pero apagada. Encendida el 16-dic con el sí de Luis (Web Analytics activo
  y ANALITICA_VERCEL=si en producción y vista previa). Empieza a contar en producción cuando se publique la etapa 7.

## Lanzamiento (etapa 9)

- 16-dic: etapa 9 pospuesta por Luis. Incluye decidir pagos, paso a la base propia, fotos propias completas, dominio y
  redes, sistema a su subdominio, prueba con el personal, publicación y perfil de Google.

## Después del lanzamiento (del plan)

- Avisos push al cliente, Google Shopping, catálogo de WhatsApp, pago en línea.

## Configuración de la tienda desde el sistema (pospuesto, 17-dic)

- Cupones de descuento. 17-dic: hechos en sistema PR #58 y tienda PR #11; sql/cupones.sql ya aplicado en la base real;
  falta unir (ver Mejoras del 17-dic). Arreglos de la auditoría en el sistema PR #59.
- Listas de precios para contratistas o clientes frecuentes. 17-dic: hechas en sistema PR #55 (migración aplicada); falta
  unir.
- Blog o artículos en la tienda.
- Kits o combos de productos. 17-dic: hechos en sistema PR #56 y #57, tienda PR #9 y #10 (migraciones aplicadas); falta
  unir.
- Fichas técnicas en PDF por producto.
- Carga masiva de productos por Excel (fuera de las mejoras del 17-dic por pedido de Luis).
- Medios de pago en la tienda (va con el lanzamiento, etapa 9).
- Carritos abandonados (necesita cuentas de cliente).
- Que la tienda muestre al instante lo que se guarda en el sistema (hoy tarda hasta 5 minutos). Depende de cambiar la
  protección de Vercel de la tienda, decide Luis.

## Auditoría del 17-dic (solo lectura; cada arreglo espera el sí de Luis)

Informe completo en el Claude Doc "Costa Azul: estado del proyecto y auditoría". Resultado: pruebas de la tienda 80/80,
pruebas del sistema 10/10, prueba de fugas 87/87 tablas cerradas (en transacción deshecha, no quedó nada), migraciones
al día, tareas automáticas sin fallas en 7 días, sin errores vigentes en Vercel ni Supabase.

- Alta: quitar de la portada el contenido de prueba (aviso y banner del 10 %, día especial de ejemplo) antes de abrir.
- Media: pasar a privado el repositorio del sistema (gestion-comercial es público).
- Media: agregar pruebas automáticas del sistema en GitHub en cada cambio (hoy solo corre la prueba de fugas). 17-dic:
  hecho en el sistema PR #49, falta unir.
- Media: el panel de Página web falló 13 veces el 16-dic entre 10:54 y 10:56 p. m. en una vista previa
  ("PESTANAS.some is not a function"); no se repitió y lo cubre el arreglo de Codex del 17-dic. Vigilar.
- Baja: unificar el nombre del negocio (base "Ferrelectricos", tienda "Ferroeléctricos", notas "Ferreléctricos") y
  "Bogota" sin tilde. Decide Luis el nombre oficial.
- Baja: la imagen de un banner apunta a tienda-costa-azul.vercel.app; cambiarla con el dominio propio.
- Baja: subir actions/checkout y setup-node de la tienda a la versión que no depende de Node 20.
- Baja: unir las dos políticas de lectura de pedidos_web; limpiar 33 índices sin uso, tablas de respaldo sin clave
  principal y mover pg_trgm fuera de public al borrar el esquema respaldo.
- Baja: dejar de registrar como error las sesiones vencidas (refresh_token_not_found) en el sistema.
- Baja: marcar productos destacados (hoy 0) antes de abrir.
- Baja: igualar la versión de Node entre sistema (24) y tienda (26).
- No se pudo revisar desde aquí: las ejecuciones de GitHub del repositorio del sistema (acceso rechazado) ni compilar o
  revisar el estilo del sistema (pide instalar dependencias, espera el sí de Luis). 17-dic: hecho en la auditoría de
  Claude Code (abajo).

## Auditoría de Claude Code del 17-dic (PR #47 a #58 del sistema y #6 a #11 de la tienda)

Informe completo en `docs/auditoria-2026-12-17.md`. En la base real todo fue de solo lectura. Resultado: sin cobros
equivocados ni fugas; precios de la tienda iguales a los del sistema; ninguna venta bajo el costo con IVA; sin datos de
prueba en la base; los cortes de lo que es de pago funcionan. Pruebas: sistema sin fallas en todas las ramas y compila;
tienda 100/100 en Playwright; prueba de fugas 100/100 tablas cerradas; las 67 funciones de los PR están en la base igual
que en los archivos.

- Media: un segundo cupón automático de la misma regla no se podía usar ("ya se usó con este número"). Arreglo en el
  PR #59 (`sql/cupones_arreglos.sql`, punto 1). Aplicado en la base real el 17-dic con el sí de Luis.
- Media: un pedido web con la venta anulada liberaba el cupón y se podía usar dos veces. Arreglo en el PR #59 (punto 2):
  el cupón del pedido solo se libera al cancelarlo. Aplicado en la base real el 17-dic con el sí de Luis.
- Baja: en caja, el uso del cupón se anota después de registrar la venta, en un paso aparte; si ese paso falla, el
  cliente podría usarlo otra vez (nunca más del 10 % que ya puede dar un vendedor). Propuesta: anotarlo dentro de
  registrar_venta. Decide Luis.
- Baja: el cupón por compra grande no se anula si la venta se devuelve (solo si se anula). Propuesta: anularlo cuando
  la devolución deja la venta por debajo del valor de la regla. Decide Luis.
- Baja: 11 claves foráneas sin índice en las tablas nuevas. Arreglo en el PR #59
  (`sql/indices_claves_foraneas_17dic.sql`), aplicado en la base real el 17-dic con el sí de Luis.
- Media: un pedido web con cupón convertido en venta podía salir $100 más caro que el pedido (en 0,23 % de las
  combinaciones de precio y porcentaje, por la coma flotante). Lo encontraron las specs de Karma; arreglado en el código
  del PR #59, sin tocar la base.
- Baja: el formulario de Kits podía mostrar el precio de kit $50 más alto que el de la base (13 de 3,6 millones de
  casos; solo pantalla). Arreglado en el PR #59.
- Specs de Karma y Jasmine: 188 en el sistema (PR #59) y 51 en la tienda (PR #12), con los mismos productos de las
  pruebas SQL; corren en cada PR en GitHub.
- Skills: quedan en el PR #59 las oficiales de Supabase (`supabase` y `supabase-postgres-best-practices`), traídas de
  GitHub porque skills.sh está bloqueado en la red de la sesión en la nube.

## Mejoras del 17-dic (hilo "Implementar las mejoras y nuevas funciones")

Forma de trabajo pedida por Luis: cada mejora se prueba y queda en un PR a main sin esperar sus pruebas; él audita
después. Unir, aplicar migraciones en la base real y cambiar ajustes de Vercel siguen esperando su sí. Orden para unir
(17-dic): sistema #47, #48, #49, #50, #51, #52, #53, #54, #55, #56, #57, #58, #59; tienda #6, #7, #8, #9, #10, #11, #12.
Varios PR van encima de otro: al unir uno, borrar su rama (o cambiar la base del siguiente a main) para que el siguiente
pase a apuntar a main. Si GitHub muestra un conflicto, pedirle a Claude que lo resuelva. Unir a main publica
producción, así que conviene hacerlo cuando se pueda revisar enseguida. Detenido por pedido de Luis (17-dic, tras los
cupones): carritos abandonados, listas sin terminar, blog, pago en línea, asistente de WhatsApp y factura electrónica
DIAN.

### Sistema PR #47, anular venta en el celular y pedido web con la venta anulada

Migración ya aplicada en la base real (17-dic). Prueba de Luis, ya unido y con la migración: en el celular, abrir una
venta de prueba > Anular, escribir el motivo, tocar "Confirmar anulación" con el teclado abierto y luego "Anular venta";
debe anularse. Si cierra la ventana sin anular, debe salir el aviso "La venta no se anuló". Con un pedido web de prueba:
convertirlo en venta, anular esa venta y ver en Pedidos web que el pedido sale como "Venta anulada" en "Por revisar";
probar "Volver a aceptar para vender de nuevo" y "Cancelar" (pide motivo).

### Sistema PR #48, factura del proveedor en Recepción y reportes por secciones en el celular

Migración ya aplicada en la base real (17-dic, bucket privado "facturas"). Prueba de Luis, ya unido: en Recepción, abrir
una recepción abierta, tocar "Adjuntar foto o PDF", tomar una foto con el celular y subir un PDF; ver que aparecen, que
abren al tocarlos y que se pueden quitar. Con una cuenta de vendedor, ver que puede adjuntar pero no quitar lo que subió
otro. En Reportes desde el celular, tocar cada botón de sección y "Todo".

### Sistema PR #49, pruebas automáticas en cada PR (GitHub, "Pruebas del sistema")

Sin migración. Prueba de Luis: en GitHub, abrir cualquier PR y ver la marca verde de "Pruebas del sistema" en la parte
de abajo; si sale roja, tocar "Details" para ver qué paso falló.

### Sistema PR #50, aviso al celular cuando entra un pedido de la página web

Migración y secretos de Vault ya aplicados en la base real (17-dic); las claves de Web Push las genera y guarda el
sistema solo la primera vez, sin variables nuevas en Vercel. Solo falta unir el PR. Prueba de Luis, ya unido y
configurado: en el celular, abrir el sistema (en iPhone, agregarlo antes a la pantalla de inicio y abrirlo desde ahí),
ir a Pedidos web, tocar "Activar avisos" y permitir; tocar "Enviar aviso de prueba" y ver que llega. Luego hacer un
pedido de prueba en la tienda con la app cerrada y ver que llega el aviso "Pedido nuevo W-…"; tocarlo y ver que abre
Pedidos web. Con la app abierta en otra página, debe salir además el aviso con el botón Ver. WhatsApp debe decir "no
disponible todavía".

### Sistema PR #51 y tienda PR #6, "Lo que buscan": búsquedas sin resultado y agotados más pedidos

Migración aplicada en la base real (17-dic, prueba de fugas 90/90 sin fallas); solo falta unir los dos PR. Prueba de
Luis, ya unidos: 1) en la página web busca algo que no exista, por ejemplo "taladro inventado xyz", dos veces y una vez
sin tildes; 2) en el sistema, Página web, pestaña "Lo que buscan": debe salir una sola fila con 3 veces; 3) márcala como
resuelta con una nota y revisa que pase a "Resueltas"; 4) busca algo con un correo o un número de celular: no debe
aparecer; 5) revisa la lista "Agotados más pedidos" y abre un producto desde ahí.

### Sistema PR #52 (va encima del #48, unir el #48 primero), recepción desde la factura electrónica

Recepción desde la factura electrónica (XML o ZIP de la DIAN) y lectura con IA de fotos y PDF escaneados pre
implementada pero detenida (es de pago). Migración aplicada en la base real (17-dic, prueba de fugas sin fallas); solo
falta unir el #48 y luego este. Prueba de Luis, ya unido: 1) en Recepción tocar "Desde factura electrónica" y subir el
ZIP o XML que llegó al correo de un proveedor real; 2) ver que reconoce al proveedor por el NIT (o que ofrece crearlo) y
los productos por referencia o nombre; 3) aceptar o rechazar las sugerencias por nombre y cambiar alguna cantidad; 4)
importar y ver que se abre la recepción con los renglones, el número de factura y el PDF adjunto; 5) subir la misma
factura otra vez y ver que avisa que ya existe; 6) en un renglón pendiente tocar crear producto y ver que trae la marca y
el IVA de la factura; 7) subir una foto de una factura y ver el aviso "no disponible todavía".

### Sistema PR #53 y tienda PR #7, promociones con fecha que se cobran igual en caja y en la web

La migración ya está aplicada en la base real (17 dic, promociones_1 a promociones_6; prueba de fugas 92/92 sin fallas);
el #53 y el #7 se pueden unir cuando Luis los revise. Prueba de Luis, una vez unidos: 1) en Administración >
Promociones, crear "Promo prueba" con un producto, fechas de hoy a mañana y precio fijo; intentar un precio por debajo
del costo y ver que lo rechaza; 2) en Nueva venta, buscar ese producto y ver el precio de promoción con el normal
tachado, y que no deja ponerle descuento a ese renglón; vender; 3) hacer una cotización con ese producto y ver el texto
"(promoción …, hasta …)"; 4) en un cambio de productos de una venta, agregar ese producto y ver el precio de promoción;
5) en la página web, abrir el producto: debe salir el nombre de la promoción, la fecha y el precio normal tachado;
agregarlo a la lista, hacer el pedido y ver en Pedidos web que entra al precio de promoción; 6) pausar la promoción y
ver que vuelve el precio normal en caja y en la web (la web tarda lo que tarde en copiarse el catálogo); 7) subir el
costo del producto por encima del precio de promoción: la promoción debe dejar de aplicarse en caja y en la web y
cobrarse el precio normal; volver a bajar el costo; 8) crear otra promoción que termine en 5 minutos, dejar una venta
abierta con ese producto y esperar: al pasar la hora, la línea vuelve sola al precio normal con un aviso, y en la web,
con la página abierta, el precio pasa al normal en menos de un minuto; 9) eliminarla. El texto del aviso de la portada
que dice "no aplica en caja" es contenido que Luis edita en Página web.

### Sistema PR #54 y tienda PR #8, catálogo al instante

La tienda deja de esperar 5 minutos para mostrar un precio, una existencia o un dato del negocio que cambió. La
migración ya está aplicada en la base real (17 dic, catalogo_al_instante) con el secreto de Vault tienda_aviso_url;
prueba de fugas 92/92 sin fallas. El #54 y el #8 se pueden unir cuando Luis los revise. Solo se nota cuando la tienda
abra al público: mientras pida ingreso, el aviso no le llega y sigue la espera de 5 minutos. Prueba de Luis, cuando la
tienda ya esté abierta: cambiar el precio de un producto publicado en el sistema, esperar unos segundos y recargar la
página del producto dos veces; la segunda debe mostrar el precio nuevo.

### Sistema PR #55 (va encima del #53, unir el #53 primero), listas de precios para clientes frecuentes

Migración aplicada en la base real el 17-dic (3 tablas, 6 funciones, la columna venta_items.lista_precio_id y las
ventas cobrando con precio_especial; prueba de fugas sin fallas; se deshace con el bloque comentado al final de
sql/listas_precios.sql). Falta unir el PR. Prueba de Luis, ya unido: 1) en Administración > Listas de precios, crear
"Lista prueba" con 10 % y un producto con precio propio; intentar un precio bajo el costo y ver que lo rechaza; agregar
un cliente de prueba y guardar; 2) en Nueva venta, elegir ese cliente: debe decir que tiene la lista y los productos
deben salir con "Precio de lista" y el normal tachado, sin dejar ponerles descuento; vender; 3) cambiar a Mostrador con
los productos en el carrito y ver que vuelven al precio normal; 4) con un producto que también esté en promoción, ver
que se cobra el más barato de los dos y nunca los dos juntos; 5) pausar la lista y ver que el cliente paga el precio
normal; 6) eliminarla.

### Sistema PR #56 (va encima del #55) y tienda PR #9 (va encima del #7), kits

sql/kits.sql ya está aplicado en la base real (17-dic, con el sí de Luis; prueba de fugas sin fallas); falta unir los dos
PR. El kit no tiene precio propio: cada producto se cobra como línea normal. Prueba de Luis, ya unido y aplicado: 1) en
Administración > Kits, crear "Kit prueba lámpara" con 2 o 3 productos y cantidades, activo y con "Mostrar en la tienda";
2) en Nueva venta, botón Kit, elegirlo: deben entrar todos los productos con su precio normal (o el de promoción si lo
tienen); probar con un producto sin existencia en almacén y ver que no agrega nada y dice qué falta; 3) en la tienda, a
los pocos minutos, ver el kit en la portada y en /kits, abrirlo y agregarlo a la lista: cada producto queda como renglón
aparte; 4) desactivar uno de sus productos y ver que el kit desaparece de la tienda; reactivarlo y ver que vuelve; 5)
pausar y eliminar el kit.

### Sistema PR #57 (va encima del #56) y tienda PR #10 (va encima del #9), descuento por kit completo

Descuento por kit completo (hasta 10 %) y kits a la vista en la tienda. sql/kits_descuento.sql ya está aplicado en la
base real (17-dic, con el sí de Luis; funciones iguales a la copia probada, prueba de fugas sin fallas) (columnas
descuento_pct y banner en kits, kit_id en venta_items, funciones precio_kit, kits_completos, validar_kits_venta y
kits_venta, y registrar_venta, registrar_venta_credito y recibir_pedido cobrando el precio de kit solo con el kit
completo; se deshace con el bloque comentado al final). Probado en la base de prueba: 42 casos sin fallas. Falta unir
los PR. Prueba de Luis, ya aplicado y unido: 1) en Administración > Kits, editar el kit de prueba, poner 8 % y "Mostrar
como banner"; probar 11 % y un descuento que deje un producto bajo el costo y ver que lo rechaza con el máximo; 2) en
Nueva venta, botón Kit: las líneas deben decir "Kit …, completo lleva 8 % menos" y no dejar ponerles descuento; quitar
un producto o cambiar una cantidad y ver el aviso de kit incompleto y el precio normal; vender completo; 3) en la
tienda, ver el banner del kit en la portada (fotos, "Llévalos juntos y ahorra 8 %" y "Ver el kit"), la sección de kits
más arriba, el enlace Kits del menú en computador, el aviso arriba del catálogo y "Viene en este kit" en la ficha de sus
productos; 4) agregar el kit a la lista, ver el precio de kit, cambiar una cantidad y ver que vuelve al de siempre;
dejarlo completo, enviar el pedido y ver en Pedidos web el precio de kit y la marca "kit …"; 5) con un producto del kit
en promoción más barata que el precio de kit, ver que se cobra la promoción y no las dos.

### Sistema PR #58 (va encima del #57) y tienda PR #11 (va encima del #10), cupones de descuento

sql/cupones.sql ya está aplicado en la base real (17-dic, migraciones cupones_1 a cupones_3; funciones iguales a lo
probado y prueba de fugas sin fallas, 100 de 100 tablas cerradas). La migración crea 3 tablas de cupones, 2 tablas de
copia para la tienda, 3 columnas en pedidos_web y 1 en web.pedidos, 6 funciones nuevas y cambia recibir_pedido; se
deshace con el bloque comentado al final del archivo. Probado en la base de prueba: 63 casos sin fallas (68 con los
arreglos del PR #59). Reglas: de 1 a 10 %, solo en productos a precio normal (sin promoción, lista, precio por cantidad
ni kit completo), nunca bajo el costo con IVA, una vez por cliente (celular). Cupones por registrarse y por instalar la
app quedan listos pero no se entregan hasta que existan la cuenta de cliente y la app. Prueba de Luis, ya aplicado y
unido: 1) en Administración > Cupones, "Con código": crear FERIA10, 10 %, sin mínimo, y uno solo para una categoría; 2)
"Automático": "Compra desde un valor" de $100.000, 5 %, 30 días; 3) en Nueva venta, elegir un cliente con celular,
agregar un producto a precio normal y otro en promoción, tocar Cupón y escribir FERIA10: solo debe bajar el de precio
normal, y el botón Descuento no debe dejarse usar; cambiar una cantidad y ver que el cupón se quita y pide aplicarlo
otra vez; vender; 4) intentar FERIA10 otra vez con el mismo cliente y ver "ya se usó con este número"; 5) hacer una
venta de más de $100.000 a un cliente con celular y ver al final la ventana con el código CA-XXXX-XXXX, Copiar y el
enlace de WhatsApp; 6) en la tienda, en la lista de pedido, tocar "¿Tienes un cupón?", escribir el código CA con el
mismo celular del cliente y enviar el pedido; en Pedidos web ver la línea "con cupón" y el descuento, y convertirlo en
venta con el precio del cupón; 7) con otro celular el mismo código CA debe decir que es de otro cliente; 8) anular la
venta de caja del paso 3 y ver que FERIA10 vuelve a servir con ese cliente (con el arreglo de la auditoría, ya aplicado
en la base, anular la venta del pedido del paso 6 deja el pedido en "Venta anulada" con el cupón todavía usado; al
cancelar el pedido vuelve a servir); 9) pausar y eliminar los cupones de prueba y anular los entregados en "Últimos
cupones entregados".

### Sistema PR #59 (va encima del #58), arreglos de la auditoría de Claude Code

`sql/cupones_arreglos.sql` (los dos errores de cupones) ya está aplicado en la base real (17-dic, con el sí de Luis;
función igual a la probada, prueba de fugas 100 de 100 sin fallas, avisos de Supabase sin cambios; anotado en
DATABASE.md); falta unir el PR. `sql/indices_claves_foraneas_17dic.sql` (índices) también está aplicado (17-dic, con el sí
de Luis; prueba de fugas 100 de 100). Incluye el informe `docs/auditoria-2026-12-17.md`,
este archivo, las skills de Supabase, las 188 specs de Karma y Jasmine (`npm run specs`) y el arreglo del porcentaje de
cupón al convertir un pedido web en venta. Prueba de Luis en GitHub: abrir el PR #59 y ver en verde "Specs (Karma y
Jasmine)"; si sale en rojo, tocar "Details" para ver qué spec falló. Para correrlas en su computador: `npm install` y
`npm run specs` (necesita Chrome). Prueba de Luis, ya aplicado y unido: 1) en Administración > Cupones, crear o
usar la regla "Compra desde un valor" (por ejemplo $100.000, 5 %); 2) hacer una venta de más de ese valor a un cliente
de prueba con celular y anotar el código CA que sale; 3) usar ese código en una venta de caja (Cupón) con el mismo
cliente y venderla; 4) hacer otra venta de más del valor al mismo cliente: debe salir un código CA nuevo; 5) usar ese
segundo código en otra venta: debe aplicarse (antes decía "ya se usó con este número"); 6) con un pedido de la tienda
que use un cupón, convertirlo en venta y anular la venta: en Pedidos web el pedido queda en "Venta anulada" y, si se
intenta usar el mismo cupón en otro pedido, dice que ya se usó; cancelar el pedido y ver que el cupón vuelve a servir;
7) con un pedido web de prueba que lleve un cupón, convertirlo en venta y ver que el total de Nueva venta es el mismo
del pedido; 8) anular las ventas, cancelar los pedidos y eliminar los cupones de prueba.

### Tienda PR #12 (va encima del #11), specs de Karma y Jasmine

51 specs de la lógica de cobros de la tienda (precios por cantidad, promociones, lista de pedido con kits, cupones,
domicilio, horario y formato), con los mismos casos de las pruebas SQL del sistema; corren en el flujo "Pruebas de la
tienda" de GitHub, antes de Playwright. No cambia nada de lo que ve el cliente. Prueba de Luis: abrir el PR #12 y ver en
verde "Pruebas de la tienda"; en su computador, `npm install` y `npm run specs`.

Los PR #47 a #59 del sistema y #6 a #12 de la tienda se unieron a main el 17-dic con el sí de Luis (Claude Code los
integró y probó juntos antes de subir; pruebas de GitHub y despliegues de Vercel en verde). Las pruebas de Luis de cada
uno siguen pendientes y ya se pueden hacer en producción.

### Sistema PR #60, cupón de caja en la misma venta y cupón anulado al devolver

`sql/cupones_caja_y_devoluciones.sql` (probada en la base local: 23 casos nuevos y las pruebas de cupones, kits y listas
sin fallas) y el cambio en caja. Migración aplicada en la base real y PR unido a main el 17-dic con el sí de Luis
(prueba de fugas y avisos de Supabase sin cambios). Prueba de Luis:
1) en Nueva venta, cliente con celular, aplicar un cupón y vender: debe quedar la venta y, en Administración > Cupones,
el uso; 2) intentar el mismo cupón otra vez con ese cliente: debe decir "ya se usó con este número" y no registrar la
venta; 3) con la regla "Compra desde un valor", hacer una venta por encima del valor y anotar el código CA; devolver
parte de los productos hasta quedar por debajo del valor: en "Últimos cupones entregados" el código debe salir anulado;
4) anular las ventas y eliminar los cupones de prueba.

### Sistema: factura electrónica (simulada, DIAN y Siigo detenidos)

`sql/factura_electronica_emision.sql` (probada en la base local: 53 casos), motor en `src/lib/facturacion/`, pantalla en
el detalle de la venta y en Configuración › Factura electrónica, datos fiscales en la ficha del cliente. Orden: primero
la migración (espera el sí de Luis), después unir el PR; sin la migración, el detalle de la venta avisa que falta y la
ficha del cliente no muestra los datos fiscales. Prueba de Luis: los pasos de "Cómo probar hoy" en
`docs/factura-electronica.md`.

### Sistema: asistente de WhatsApp (simulador; conexión con Meta detenida)

`sql/asistente_whatsapp.sql` (probada en la base local: 18 casos), motor en `src/lib/asistente/`, simulador en Más ›
Asistente de WhatsApp y webhook en `/api/whatsapp/webhook`. Orden: la migración espera el sí de Luis; el simulador
funciona sin ella. Prueba de Luis: "Cómo probar hoy" de `docs/asistente-whatsapp.md`; para la conexión real, "Cómo
conectarlo".

### Sistema y tienda: pago en línea con Wompi (sandbox)

`sql/pagos_en_linea.sql` (probada en la base local: 26 casos), rutas `/api/pagos/*` y Configuración › Pago en línea en
el sistema; páginas `/pagar/[codigo]` en la tienda (PR tienda-costa-azul#14). Orden: migración (espera el sí de Luis),
unir los dos PR y poner `SISTEMA_URL` en Vercel de la tienda (también con su sí). Prueba de Luis: "Cómo probar sin dinero
real" de `docs/pago-en-linea.md`.

