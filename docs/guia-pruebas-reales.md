# Guía de pruebas reales

Revisada el 19-dic-2026 contra la base real, las variables de Vercel y el código en producción, después de dejar
configurado todo lo que no depende de Luis. Dice cómo funciona cada función que hoy existe pero no está encendida, qué
le falta, quién la usa y en qué orden probarla. La primera parte es gratis y solo pide configuración; la segunda
necesita pagar algo para terminar.

## Lo que te toca a ti, en orden

Todo lo demás ya quedó hecho. Esto queda para ti porque necesita tu identidad, tus cuentas, tu celular, una contraseña
que solo tú tienes o una decisión del negocio.

1. Verificación en dos pasos (Mi perfil). Es tu celular, y sin ella el sistema no deja guardar llaves de pago ni la
   conexión con WhatsApp (paso 1).
2. Políticas: que cada persona del equipo entre y toque "Leí y acepto" (faltan 7 de 8). Es la aceptación de cada uno.
3. Datos legales (Configuración › Datos del negocio): razón social como en el RUT, matrícula mercantil y correo de
   PQR. Pon esa misma razón social en Configuración › Factura electrónica, donde quedó provisional con el nombre del
   negocio (paso 2).
4. Tienda (Página web): marcar en el mapa la ubicación del local, poner las redes y confirmar que las 3 zonas de
   domicilio que ya hay tienen las distancias y los valores reales (paso 9).
5. Tu celular: abrir la app instalada una vez, activar los avisos de pedidos y los avisos por voz (paso 3).
6. Factura simulada: vender a "Cliente Prueba 1", tocar "Facturar" y probar la nota crédito. Ya no hay nada que
   configurar (paso 4).
7. Meta for Developers con el Facebook del negocio: crear la app, pegar sus datos en el sistema y la URL del webhook
   en Meta (paso 5).
8. Wompi (comercios.wompi.co, a tu nombre): crear la cuenta, pegar la llave y los secretos de pruebas en el sistema y
   la URL de eventos en Wompi (paso 6).
9. QR fijo: subir la foto del QR de Nequi Negocios o DaviPlata (paso 7).
10. Cuentas de clientes: en el panel de Supabase del proyecto de cuentas, la Site URL y la redirección; el cliente de
    Google en Google Cloud y el sitio de Turnstile en Cloudflare. Cuando esté, me dices y conecto la tienda (paso 8).
11. Copia semanal de la base: los secretos `COPIA_BD_URL` (lleva la contraseña de la base) y `COPIA_CLAVE` en GitHub,
    en el repositorio de la tienda. Detalle en `docs/seguridad.md` de la tienda.
12. Decisión: si el empleado puede enviar el enlace de pago de un pedido ya aceptado (parte 4).

## Lo que ya quedó configurado y por qué

- Factura simulada (19-dic, `sql/configuracion_pruebas_reales.sql`): datos del emisor tomados de Datos del
  negocio; persona natural, porque el NIT corresponde a una cédula; no responsable de IVA (R-99-PN) y Bogotá.
  También la numeración de prueba PRUE (facturas) y NCP (notas crédito), y "Cliente Prueba 1" con datos para facturar.
  Su número es el 222222222222, el genérico de consumidor final de la DIAN, que no es de ninguna persona. Así la prueba
  queda en vender y facturar. La razón social quedó provisional porque solo tú la conoces como está en el RUT.
- Asistente de WhatsApp: atención con persona de lunes a sábado de 8 a. m. a 7 p. m., el mismo horario que publica
  la tienda. Antes era de 7 a. m. a 6 p. m. El domingo el asistente responde solo. Se cambia en WhatsApp › Asistente.
- Latido de las bases (flujo `latido-bases.yml` de la tienda): cada mañana hace una consulta mínima a la base del
  sistema y a la de cuentas, porque el plan gratis de Supabase pausa un proyecto que pasa una semana con poco uso.
  Si una base no responde, GitHub avisa por correo.
- Proyecto de cuentas de clientes (`costa-azul-cuentas`): creado gratis, con sus tablas y permisos revisados. Lo dejé
  sin conectar a propósito: sin Google ni correo propio, el registro le fallaría a quien lo intente.
- Integraciones desde el sistema: WhatsApp, factura, pagos y cuentas se configuran en Configuración y no en Vercel,
  para que puedas cambiarlos sin depender de nadie. Lo de dinero y conexiones pide la verificación en dos pasos.
- Detenido a propósito: el envío real de facturas, que necesita el certificado (parte 2), y el pago en línea, que
  necesita tus llaves de Wompi. No se encienden solos.

Regla para las pruebas en la base real: todo lo que se haga queda guardado. Escribe `PRUEBA SISTEMA` en las
observaciones o notas, usa los clientes "Cliente Prueba" y, al terminar, anula las ventas de prueba (devuelven stock y
dinero) y cancela los pedidos web de prueba. Las facturas simuladas se borran con su botón.

## Estado hoy

| Función | Estado | La usa | Cuesta |
|---|---|---|---|
| Verificación en dos pasos | Lista; ningún administrador la ha activado | Administrador (empleado opcional) | Gratis |
| Políticas del sistema | Lista; 1 de 8 personas las aceptó | Todos | Gratis |
| Datos legales del vendedor | Faltan razón social, matrícula y correo de PQR | Administrador | Gratis |
| Actualizar la app | Lista y en producción | Todos | Gratis |
| Avisos por voz | Listos (se activan en cada celular) | Todos | Gratis |
| Avisos al celular de pedidos web | Listos; nadie suscrito | Administrador | Gratis |
| Factura electrónica simulada | Lista: emisor, numeración de prueba y Cliente Prueba 1 configurados | Vendedor factura; administrador configura | Gratis |
| Factura electrónica real (DIAN) | Construida y apagada | Igual | Certificado digital |
| Asistente de WhatsApp | Simulador listo; sin conexión con Meta | Administrador configura | Gratis para probar |
| Bandeja de WhatsApp | Lista; sin conversaciones | Todos atienden | Gratis para probar |
| Pago en línea (Wompi) | Sin llave ni secretos | Administrador configura | Gratis en pruebas |
| Cobro con QR de Wompi | Depende de la llave de Wompi | Vendedor cobra | Gratis en pruebas |
| QR fijo Nequi o DaviPlata | Sin QR cargados | Vendedor cobra; administrador sube el QR | Gratis |
| Cuentas de clientes y pago al enviar | Proyecto de cuentas creado; falta Google o correo y conectarlo | Cliente de la tienda | Gratis para probar |
| Tienda abierta al público | Cerrada (solo trabajadores) | Clientes | Ver parte 2 |

## Parte 1. Gratis, solo con configuración (en este orden)

### 1. Verificación en dos pasos (Google Authenticator)

Cómo funciona: además de la contraseña, se pide un código de 6 dígitos que cambia cada 30 segundos en una app del
celular. Así, aunque alguien sepa la contraseña, no puede cambiar los pagos, la conexión con WhatsApp ni encender la
factura real.

Pasos (cada administrador, una vez):
1. Instalar Google Authenticator (o Microsoft Authenticator, o Authy) en el celular.
2. En el sistema: Mi perfil › Verificación en dos pasos › Activar.
3. Escanear el código con la app y escribir el número que muestra.
4. Cuando una pantalla pida "confirma que eres tú", escribir el código del momento.

Si alguien pierde el celular, se le quita desde el panel de Supabase (Authentication › Users › el usuario › MFA).

### 2. Políticas y datos legales

Cómo funciona: cada persona del equipo acepta las políticas (datos, uso del sistema, confidencialidad, WhatsApp) la
primera vez que entra; queda la fecha y la versión. La tienda publica la identificación del vendedor que pide la Ley
1480 (razón social, NIT, dirección, teléfono, correo y matrícula).

Pasos:
1. Que cada persona entre al sistema y toque "Leí y acepto".
2. Configuración › Datos del negocio: llenar razón social (como en el RUT), matrícula mercantil (cámara de comercio) y
   correo para peticiones, quejas y reclamos. La tienda lo muestra en el pie en unos segundos.

### 3. Actualizar la app, avisos por voz y avisos al celular

Cómo funciona:
- Actualizar la app: cuando hay una versión nueva, la app avisa y marca "Más". El botón está en el menú, junto a Salir
  (la tienda lo tiene al final de cada página).
- Avisos por voz: el celular dice en voz alta los pagos confirmados y cuando un cliente pide un asesor por WhatsApp. Se
  activa con el botón "Activar avisos por voz" (en Pedidos web, WhatsApp y el cobro con QR), una vez por sesión.
- Avisos al celular: llega una notificación cuando entra un pedido de la tienda, aunque la app esté cerrada.

Pasos:
1. Cerrar y abrir una vez la app instalada (la versión anterior no traía el aviso de actualizar).
2. Pedidos web › Activar avisos › Permitir. Tocar "Enviar aviso de prueba". En iPhone, la app debe estar instalada en
   la pantalla de inicio.
3. Hacer un pedido de prueba en la tienda (con un trabajador) y ver que llegue el aviso. Cancelarlo después.

### 4. Factura electrónica simulada

Cómo funciona: arma la factura completa como la pide la DIAN (XML UBL 2.1, CUFE, firma, PDF y código QR) pero sin
enviarla: sirve para practicar y revisar. El vendedor factura sus ventas; el administrador hace las notas crédito y la
configuración.

Pasos:
1. Hecho el 19-dic: datos del negocio, numeración de prueba PRUE y NCP y conector "Simulado". Solo falta cambiar la
   razón social provisional por la del RUT.
2. Hecho el 19-dic: "Cliente Prueba 1" tiene documento (222222222222, consumidor final) y municipio.
3. Hacer una venta a "Cliente Prueba 1" (observación `PRUEBA SISTEMA`), abrirla y tocar "Facturar". Descargar PDF y XML.
4. Devolver un producto y hacer la nota crédito; anular otra venta y hacer su nota.
5. Al terminar: "Borrar facturas de prueba" y anular las ventas de prueba.

### 5. Asistente y bandeja de WhatsApp (número de prueba de Meta)

Cómo funciona: el asistente responde solo por reglas (sin inteligencia artificial): pide la autorización de datos,
busca productos con precio y disponibilidad, arma pedidos que llegan a Pedidos web, dice cómo va un pedido y da el
horario. Si el cliente escribe "asesor", la conversación pasa a la bandeja: alguien del equipo la toma, responde desde
el sistema dentro de las 24 horas que permite WhatsApp y la devuelve al asistente.

Dónde se configura: todo en el sistema, en Configuración › WhatsApp (o WhatsApp › Asistente): identificador del
número, token, clave secreta de la app, token de verificación, encender la conexión, y cómo responde el asistente
(saludo, horario, palabras de asesor, menú). En Meta solo se crea la app y se pega la URL del webhook. Cambiar la
conexión pide la verificación en dos pasos.

Pasos:
1. Hoy mismo: WhatsApp › Asistente › Simulador, escribir como cliente ("hola", "codo pvc 1/2", "asesor"). El horario
   de atención con persona ya quedó igual al de la tienda.
2. Crear una cuenta en Meta for Developers con el Facebook del negocio, crear una app tipo "Empresa" y agregarle
   WhatsApp. Meta da un número de prueba gratis que escribe hasta a 5 celulares registrados.
3. En el sistema (Configuración › WhatsApp): pegar el identificador del número y el token de la página "Configuración de
   la API" de Meta, la clave secreta de la app (Configuración de la app › Básica) y tocar "Generar" en el token de
   verificación (copiarlo antes de guardar). Encender la conexión y guardar.
4. En Meta: WhatsApp › Configuración › Webhook: pegar la URL que muestra el sistema y el token de verificación;
   suscribirse a "messages".
5. Registrar en Meta los celulares del equipo y escribir al número de prueba. Probar "asesor", tomar la conversación en
   la bandeja y responder.
6. El token de prueba vence cada 24 horas: se cambia en el sistema. Para uno permanente, crear un usuario del sistema
   en el portafolio de empresa de Meta.

### 6. Pago en línea con Wompi (modo de pruebas)

Cómo funciona: el cliente paga en la página segura de Wompi (tarjeta, PSE, Nequi, Bancolombia). El monto siempre sale
de la base, nunca del navegador, y el pago solo se da por recibido con el aviso firmado de Wompi: nunca con un
pantallazo. Sirve para tres cosas: el enlace de pago de un pedido web aceptado, el pago al enviar el pedido (con cuenta)
y el QR de Wompi en el mostrador. En modo de pruebas no se mueve dinero.

Dónde se configura: en el sistema (Configuración › Pago en línea): llave pública y secretos. En Wompi solo se pega la
URL de eventos.

Pasos:
1. Tener activa la verificación en dos pasos (paso 1).
2. Crear la cuenta en comercios.wompi.co y entrar al modo de pruebas. En Desarrolladores están la llave `pub_test_`, el
   secreto de integridad `test_integrity_` y el de eventos `test_events_`.
3. En el sistema: pegar la llave y los dos secretos, encender "Ofrecer el pago en línea" y guardar. Copiar la URL de
   eventos y pegarla en Wompi (Desarrolladores › URL de eventos, ambiente de pruebas).
4. Pedido web: hacer uno de prueba, aceptarlo, "Enviar enlace de pago", pagar con la tarjeta 4242 4242 4242 4242
   (cualquier fecha futura y código). Debe quedar "Pagado en línea" y sonar el aviso por voz. Probar la 4111 1111 1111
   1111, que sale rechazada.
5. Mostrador: Nueva venta › Cobrar con QR › QR de Wompi; abrir el QR en otro celular y pagar con la tarjeta de prueba.
   La venta queda con el cobro unido. Anularla después.

### 7. QR fijo de Nequi Negocios o DaviPlata

Cómo funciona: el cliente escanea el QR del negocio y paga. Es gratis, pero ningún banco avisa al sistema: quien
atiende revisa en la app del negocio que llegó el dinero y toca "Recibido"; queda a su nombre. Nunca se confirma por
un pantallazo del cliente.

Pasos:
1. Tener Nequi Negocios o DaviPlata para comercios (gratis) y descargar o fotografiar su QR.
2. Configuración › Pago en línea › Cobro con QR: subir la foto de cada QR (solo fotos subidas; los enlaces se rechazan).
3. Nueva venta › Cobrar con QR › QR fijo; pagar un valor pequeño real, verlo en la app del negocio y tocar "Recibido".

### 8. Cuentas de clientes y pago al enviar el pedido

Cómo funciona: el cliente recorre la tienda sin cuenta. Al enviar el pedido puede seguir sin cuenta (avisa por WhatsApp
y le mandan el enlace de pago al confirmar) o crear una cuenta gratis: con ella paga en línea apenas envía, si todo está
disponible, y ve sus pedidos en "Mis pedidos". Las cuentas viven en un proyecto de Supabase aparte para que un cliente
nunca toque la base del negocio.

Dónde se configura: la dirección, la clave publicable, Google y la clave de sitio de Turnstile en el sistema
(Configuración › Cuentas de clientes). El correo, la clave secreta de Turnstile y Google se ponen una vez en el panel
del proyecto de cuentas.

Proyecto creado el 19-dic: `costa-azul-cuentas` (São Paulo, plan gratis), con las tablas de `sql/cuentas/cuentas.sql`
ya aplicadas y revisadas (cada cliente ve solo lo suyo; sin sesión no se toca nada). Dirección
`https://dlalorpmkyrvjmqtrpun.supabase.co` y clave publicable `sb_publishable_z1PBHmP8m9zHyEsNCN6GSQ_4qfWDnCx`
(valores públicos: la tienda los usa a la vista). El latido diario de la tienda lo mantiene activo, para que el plan
gratis no lo pause mientras se configura.

Pasos que siguen (en el panel de Supabase, proyecto costa-azul-cuentas):
1. Authentication › URL Configuration: Site URL `https://tienda-costa-azul.vercel.app` y, en Redirect URLs,
   `https://tienda-costa-azul.vercel.app/cuenta/google`.
2. Google (gratis, la forma más rápida de probar): en Google Cloud crear la pantalla de consentimiento y un cliente
   OAuth de tipo "Aplicación web" con el URI de redirección que muestra Supabase en Authentication › Providers ›
   Google; pegar ahí el ID y el secreto del cliente y encender Google.
3. Turnstile (gratis): crear el sitio en Cloudflare para `tienda-costa-azul.vercel.app`; la clave secreta va en
   Authentication › Bot protection (Turnstile) y la de sitio en el sistema.
4. En el sistema: Configuración › Cuentas de clientes: pegar la dirección y la clave publicable de arriba, la clave de
   sitio de Turnstile, encender Google y guardar (o avísame y lo hago). Desde ese momento la tienda ofrece las cuentas.
5. Probar: entrar con Google en la tienda, hacer un pedido para recoger con productos con existencias y tocar "Pagar
   ahora en línea" con la tarjeta de prueba de Wompi (necesita el paso 6 de esta guía).
6. Código al correo (opcional): el correo gratis de Supabase solo llega a los miembros del equipo y sin un servicio
   propio no deja cambiar la plantilla. Hay que poner un SMTP (Brevo o Resend, gratis) en Authentication › Emails y
   cambiar las plantillas "Magic Link" y "Confirm signup" para que muestren `{{ .Token }}`. Para que llegue bien a
   cualquier persona hace falta un dominio propio (parte 2).

### 9. Detalles de la tienda antes de abrirla

Todo en el sistema, sin costo: ubicación del local (Página web, para calcular el domicilio por distancia), zonas y
valores reales de domicilio, fotos propias en lugar de las de otras tiendas, horario y redes.

## Parte 2. Lo que cuesta

| Qué | Para qué | Costo aproximado (2026) |
|---|---|---|
| Certificado de firma digital | Factura electrónica real con la DIAN (software propio) | $116.000 a $210.000 al año |
| Siigo Nube (alternativa) | Factura por Siigo si la vía directa no se usa | Mensualidad del plan |
| Número real de WhatsApp | Asistente en el número del negocio | Una SIM nueva; responder dentro de 24 horas no cobra |
| Plantillas de WhatsApp | Avisos que inicia el negocio (pedido listo, recordatorios) | Cobro por mensaje según la tabla de Meta |
| Wompi en producción | Cobrar dinero real | Sin mensualidad; 2,65 % + $700 + IVA por pago aprobado (QR Bancolombia 1 %) |
| Dominio propio | Correos de la tienda que lleguen bien (códigos de cuenta) y marca | $60.000 a $100.000 al año |
| Vercel Pro | El plan gratis de Vercel es para uso personal, no comercial: al vender al público | US$20 al mes |
| Supabase Pro | Copias diarias, sin pausa por inactividad, protección de contraseñas filtradas | US$25 al mes |
| Google Play | Publicar la app de la tienda en la tienda de Android | US$25 una sola vez |

Pasos de la factura real con la DIAN: comprar el certificado (GSE, Certicámara, Andes SCD), registrar el software
propio en el portal de habilitación de la DIAN, cargar en Configuración › Factura electrónica el identificador del
software, el TestSetId, el PIN, la clave técnica, el certificado y su clave, encender "Envío real › Directo con la DIAN"
(con la verificación en dos pasos) y emitir el set de pruebas. Detalle en `docs/factura-electronica.md`.

Pasos de Wompi real: completar el registro del comercio (RUT, cámara de comercio, cuenta bancaria), cambiar en el
sistema a la llave `pub_prod_` y los secretos `prod_`, y poner la URL de eventos en el ambiente de producción de Wompi.

## Parte 3. Qué se configura dónde

En el sistema, y se puede cambiar cuando quieras (todo lo de dinero y conexiones pide la verificación en dos pasos):
llave y secretos de Wompi, QR fijos, conexión con WhatsApp (número, token, secretos, encendido), cómo responde el
asistente, factura electrónica (datos, numeración, secretos, envío real), cuentas de clientes de la tienda, datos
legales, zonas de domicilio, ubicación, portada y fotos de la tienda.

Fuera del sistema, una sola vez: crear la app de Meta y pegar la URL del webhook; pegar la URL de eventos en Wompi;
en el proyecto de cuentas, el correo, la clave secreta de Turnstile y Google; el portal de la DIAN. En Vercel quedan
solo las decisiones de lanzamiento: abrir la tienda (`INGRESO_TRABAJADORES=no`) y dejar que Google la lea
(`SITIO_PUBLICO=si`). Las variables viejas de WhatsApp, factura y cuentas en Vercel siguen sirviendo de respaldo, pero ya
no hacen falta.

## Parte 4. Quién ve qué

| Función | Administrador | Empleado |
|---|---|---|
| Configuración (pagos, WhatsApp, factura, cuentas, legales, bonos) | Sí | No |
| Caja, contabilidad, reportes, nómina, proveedores, promociones, cupones, bitácora, página web | Sí | No |
| Vender, cobrar con QR, confirmar un QR fijo, facturar sus ventas | Sí | Sí |
| Notas crédito, anular, devolver y cambiar ventas | Sí | No |
| Pedidos web: revisar y aceptar | Sí | No |
| Pedidos web: alistar, entregar y enviar el enlace de pago | Sí | Sí |
| WhatsApp: tomar y responder conversaciones | Sí | Sí |
| WhatsApp: quitar una conversación a otra persona, borrar datos de un número | Sí | No |
| Configuración del asistente | Sí | No (tampoco la puede leer en la base) |
| Cobros del mostrador | Ve todos | Ve solo los suyos |
| Avisos de cobros pagados tarde | Sí | No |
| Instrucciones, políticas, mi perfil, actualizar la app, voz | Sí | Sí |

Decisión tuya: hoy el empleado puede enviar el enlace de pago de un pedido que el administrador ya aceptó. Si prefieres
que solo el administrador lo envíe, se cambia en un momento.
