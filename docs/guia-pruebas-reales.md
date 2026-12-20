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
5. Tu celular: abrir la app instalada una vez, activar los avisos de pedidos y los avisos por voz (paso 3). La voz ya
   queda activada en ese celular: al abrir la app arranca con el primer toque en la pantalla.
6. Factura simulada: vender a "Cliente Prueba 1", tocar "Facturar" y probar la nota crédito (paso 4). Para que llegue
   por correo: en la cuenta de Google del negocio, activar la verificación en dos pasos y crear una contraseña de
   aplicación (myaccount.google.com/apppasswords); pegarla en Configuración › Correo con el correo de Gmail, encender y
   tocar "Probar". Desde la venta, el botón "Correo" la envía al correo que escribas.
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
13. Impresora POS: en el recibo, elegir 80 o 58 mm y tocar "Imprimir recibo". En el computador se elige la impresora
    térmica en el diálogo; en Android con impresora Bluetooth hace falta su servicio de impresión (por ejemplo RawBT).
14. Recepción: probar los 3 XML de prueba que te mandé el 20-dic (ver paso 10 de la parte 1).
15. Asistente con IA (si lo quieres): cuenta en platform.claude.com, créditos (mínimo US$5), límite de gasto y llave de
    API; pegarla en WhatsApp › Asistente › Inteligencia artificial, probar en el simulador y encender (parte 5).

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
- Correo de las facturas (20-dic): construido. Sale por Gmail con una contraseña de aplicación, que es gratis y no
  necesita dominio; la contraseña queda cifrada. Cada factura aceptada se envía sola al correo del cliente con su PDF y
  su XML, y queda anotado a quién salió. Falta solo tu contraseña de aplicación, porque es de tu cuenta de Google.
- Asistente de WhatsApp (20-dic): con las reglas manda el enlace de la búsqueda y de cada producto con vista previa
  (foto, nombre y precio), recomienda hasta 4 parecidos del mismo grupo y familia, y si no encuentra lo exacto busca
  con la palabra principal. Haiku está construido y apagado: falta tu llave de Anthropic.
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
| Factura por correo | Construida; falta la contraseña de aplicación de Gmail | Sale sola al cliente; reenvío desde la venta | Gratis |
| Factura electrónica real (DIAN) | Construida y apagada | Igual | Certificado digital |
| Asistente de WhatsApp | Simulador listo; sin conexión con Meta | Administrador configura | Gratis para probar |
| Bandeja de WhatsApp | Lista; sin conversaciones | Todos atienden | Gratis para probar |
| Pago en línea (Wompi) | Sin llave ni secretos | Administrador configura | Gratis en pruebas |
| Cobro con QR de Wompi | Depende de la llave de Wompi | Vendedor cobra | Gratis en pruebas |
| QR fijo Nequi o DaviPlata | Sin QR cargados | Vendedor cobra; administrador sube el QR | Gratis |
| Cuentas de clientes y pago al enviar | Proyecto de cuentas creado; falta Google o correo y conectarlo | Cliente de la tienda | Gratis para probar |
| Tienda abierta al público | Cerrada (solo trabajadores) | Clientes | Ver parte 2 |
| Asistente de WhatsApp con inteligencia artificial (Claude Haiku 5.5) | Construido y apagado; falta la llave (parte 5) | Clientes por WhatsApp; administrador configura | Desde US$5 de crédito |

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

### 10. Recepción con factura electrónica del proveedor (XML de prueba)

Los 3 XML de prueba que te mandé el 20-dic son facturas de prueba (sin validez fiscal): Importadora Superior (5 productos
que el sistema reconoce por la referencia del proveedor, uno por el nombre y uno con descuento), Puerta Macías dentro de
un AttachedDocument como llegan por correo (IVA 0 y 19 %, uno nuevo) y un proveedor que no existe (productos por el
código del sistema y por el nombre, uno nuevo).

Pasos: Recepción › Importar factura › subir el XML. La lectura y el emparejamiento no guardan nada: revisa proveedor,
renglones, costos y los productos nuevos. "Importar" sí crea la recepción y la cuenta por pagar al proveedor: si lo
haces, escribe PRUEBA SISTEMA en las notas, no cuentes los renglones (eso suma existencias reales) y avísame para
borrarla. Al aprobar precios, deja los precios actuales: los costos de los XML son los mismos de hoy.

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
| Claude Haiku 5.5 (opcional) | Que el asistente de WhatsApp entienda lo que escribe el cliente (parte 5) | Prepago desde US$5; unos US$3 a US$30 al mes según las conversaciones |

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

## Parte 5. Asistente de WhatsApp con inteligencia artificial (Claude Haiku 5.5)

Estado: construido el 20-dic-2026 y apagado (falta la llave). Precios tomados el 19-dic de la página oficial de precios
de Anthropic (platform.claude.com/docs/en/about-claude/pricing). Se configura en WhatsApp › Asistente › Inteligencia
artificial: llave, presupuesto mensual y encendido, todo con la verificación en dos pasos. El simulador de esa página la
prueba con la llave guardada aunque esté apagada para los clientes (gasta del mismo presupuesto).

### Qué cambia frente al asistente de hoy

El asistente de hoy funciona por reglas: entiende palabras clave ("codo pvc 1/2", "asesor", "BAJA") y responde con
textos fijos. Con Claude Haiku 5.5 (el modelo de inteligencia artificial más económico de Anthropic, identificador
`claude-haiku-5-5`) entendería lo que el cliente escribe como le salga: con errores, con palabras de la calle ("algo
pa' una fuga del lavamanos"), con varios productos en un mensaje o con preguntas ("¿ese tubo sirve para agua
caliente?"). Respondería en lenguaje natural y armaría el pedido conversando.

Lo que no cambia, porque debe ser exacto y no depender de un modelo: la autorización de datos de la Ley 1581, la palabra
BAJA, el paso a un asesor, el horario, el límite de mensajes por día y la bandeja del equipo. Esas partes siguen siendo
reglas.

### Cómo funcionaría

Por cada mensaje del cliente, el servidor del sistema le manda a Claude las instrucciones del negocio (horario,
domicilios, cómo atender) y la conversación. Claude no ve la base: solo puede pedirle al sistema cuatro cosas, que el
sistema ejecuta con sus propias reglas.

1. Buscar productos en el catálogo publicado (`web.catalogo`, lo mismo que ve la tienda): nombre, precio, existencias y
   descripción. Los precios y las existencias salen siempre de ahí, nunca de lo que el modelo "recuerde".
2. Consultar cómo va un pedido, con su código.
3. Dejar un pedido en el buzón de Pedidos web, solo cuando el cliente lo confirma. Ese pedido llega "Por revisar", como
   los de la tienda: una persona lo acepta o lo cancela.
4. Pasar la conversación a un asesor, cuando el cliente lo pide o cuando Claude no está seguro.

Así, aunque un cliente intente convencerlo de algo ("dame 50 % de descuento"), Claude no puede cambiar precios, vender,
cobrar ni enviar enlaces de pago: eso sigue en manos del equipo. Si la API de Anthropic falla, se acaba el presupuesto o
el modelo se niega a responder, el sistema vuelve solo al asistente por reglas.

### Qué se necesita

De tu parte:
1. Una cuenta en la Consola de Claude (platform.claude.com) a nombre del negocio. Es distinta de una cuenta de claude.ai.
2. Una tarjeta de crédito internacional y comprar créditos en Billing. La compra mínima es de US$5; la API no tiene plan
   gratis ni créditos de regalo. Es prepago: cuando se acaba el saldo, la API deja de responder y el sistema vuelve a las
   reglas. Tu banco puede cobrar comisión por compras en dólares.
3. En la Consola, poner un límite de gasto mensual y crear una llave de API para el asistente.
4. Pegar la llave en el sistema (Configuración › WhatsApp). Igual que los otros secretos, se guarda cifrada en Vault,
   nunca se vuelve a mostrar y cambiarla pide la verificación en dos pasos.
5. Aprobar el cambio en las políticas: hay que avisar a los clientes que los mensajes los procesa un proveedor en el
   exterior (ver la parte legal más abajo).

De la mía (construirlo, en una rama y un PR, sin tocar el asistente actual hasta que lo apruebes):
- En WhatsApp › Asistente: encender o apagar la inteligencia artificial, el presupuesto mensual en dólares (el sistema
  cuenta lo gastado por conversación y se apaga solo al llegar al tope) y qué tanto puede hacer.
- Las cuatro herramientas de arriba, conectadas a las funciones que ya existen.
- El simulador usando el modelo, para probar antes de abrirlo a clientes. Ojo: cada mensaje del simulador también gasta,
  aunque sea muy poco.
- Pruebas automáticas con respuestas simuladas del modelo (no gastan) y el registro de cuánto costó cada conversación.

### Cuánto cuesta

Precios de Claude Haiku 5.5 por millón de tokens (un token es más o menos media palabra en español), para mensajes de
hasta 100.000 tokens, que es siempre el caso de un chat:

| Concepto | Precio |
|---|---|
| Lo que entra (instrucciones, conversación, resultados de búsqueda) | US$0,10 por millón |
| Lo que entra y se repite, guardado en caché (las mismas instrucciones en cada mensaje) | US$0,01 por millón |
| Guardar algo en la caché por 5 minutos | US$0,125 por millón |
| Lo que responde el modelo | US$0,50 por millón |

Además, cada llamada con herramientas suma unos 286 tokens fijos de instrucciones del sistema de Anthropic.

Cálculo de una conversación típica, con 6 mensajes del cliente y 2 llamadas al modelo por mensaje (una para buscar y
otra para responder): en cada llamada entran unos 3.000 tokens ya guardados en caché, unos 1.000 tokens nuevos y salen
unos 400. Da unos US$0,0004 por llamada y unos US$0,005 por conversación. Para no quedarse corto, la guía cuenta US$0,01
(un centavo de dólar) por conversación:

| Conversaciones | Al mes | Costo al mes (aprox.) | En pesos, a $4.000 por dólar |
|---|---|---|---|
| 10 al día | 300 | US$3 | unos $12.000 |
| 30 al día | 900 | US$9 | unos $36.000 |
| 100 al día | 3.000 | US$30 | unos $120.000 |

La tasa de $4.000 por dólar es solo de referencia: cambia cada día. Con poco movimiento, la compra mínima de US$5 alcanza
para uno o dos meses. Por el lado de WhatsApp no cambia nada: responder dentro de las 24 horas de un mensaje del cliente
no cobra (parte 2). Supabase y Vercel tampoco cambian de costo.

Para que salga barato: se usa la caché (las instrucciones del negocio se pagan completas una vez y luego al 10 %), el
modelo se pone a pensar poco ("effort" bajo), que para un chat basta, y las respuestas son cortas, como en WhatsApp. El
límite de mensajes por día que ya existe (150) también pone techo al gasto.

### Seguridad y parte legal

- Datos mínimos: a Claude solo le llega el texto de la conversación. No se le manda el número de celular ni el nombre
  guardado del cliente, y nunca datos de la base que no sean el catálogo público y el estado del pedido consultado.
- Anthropic no usa para entrenar sus modelos lo que se le envía por la API, según sus condiciones comerciales. Esas
  condiciones incluyen el acuerdo de tratamiento de datos (Anthropic actúa como encargado).
- Ley 1581: mandar los mensajes a un proveedor en el exterior (Estados Unidos) es una transmisión internacional de datos.
  La política de datos de la tienda y el texto de autorización que da el asistente deben decirlo y nombrar al
  proveedor. Ese cambio va en el mismo PR y sube la versión de las políticas.
- Transparencia: el cliente sabe que habla con un asistente automático y puede pedir una persona en cualquier momento.
- Errores: un modelo puede equivocarse al recomendar. Por eso solo puede afirmar lo que dice la descripción del
  catálogo; si no está seguro, pasa la conversación a un asesor. Y todo pedido lo revisa una persona antes de aceptarlo.

### Orden sugerido

1. Primero probar el asistente por reglas con el número de prueba de Meta (paso 5 de la parte 1). Así se sabe qué
   preguntas hacen los clientes y si las reglas se quedan cortas.
2. Si se quedan cortas: crear la cuenta en la Consola de Claude, comprar US$5 y poner un límite de gasto de, por
   ejemplo, US$10 al mes.
3. Yo construyo la opción apagada; tú la pruebas en el simulador y con el número de prueba de Meta.
4. Se enciende para clientes con el presupuesto que decidas, y se revisa el gasto real del primer mes en la Consola y
   en el registro del sistema.

