# Plan: cobros confirmados, cuentas de clientes, chat atendido y parte legal

Fecha: 2026-12-18. Pedido de Luis: ver la pantalla de pago en la tienda, confirmar los pagos desde el sistema (Nequi,
QR del vendedor, web) con aviso por voz, analizar la mejor pasarela para Colombia, registro opcional de clientes,
atender el chat de WhatsApp desde el sistema y dejar completa la parte legal y de seguridad. Medios que acepta el
negocio: efectivo, Nequi, Daviplata, tarjeta (datáfono) y crédito.

## 1. La mejor pasarela para este caso

| Pasarela | Costo por pago aprobado (2026) | Lo que importa aquí |
|---|---|---|
| Wompi (Bancolombia) | 2,65 % + $700 + IVA; QR de Bancolombia 1 % | Ya integrada. Sandbox abierto, eventos firmados, Nequi, PSE, tarjetas, botón y QR Bancolombia (lo pagan Nequi y la app Bancolombia). Dinero al día hábil siguiente, sin mensualidad. |
| Bold | 2,89 % a 3,29 % + $900; QR Pro 1,5 % + IVA | Datáfono, links y QR interoperable por Bre-B (cualquier banco). Webhook firmado. Según un desarrollador, el QR por API todavía no sale en producción: hay que confirmarlo con Bold. |
| ePayco (Davivienda) | 2,64 % + $690 + IVA con cuenta Davivienda o DaviPlata; si no, 3,29 % + $700 | Conviene solo si el negocio recibe en Davivienda. |
| Mercado Pago | Desde 2,79 % si el dinero llega a 14 días | Más barato si se espera el dinero; menos práctico para una ferretería. |
| PayU | 3,29 % + $300 | Cargo fijo bajo para compras pequeñas; su sitio pasó a Rapyd. |

**Recomendación: Wompi como pasarela principal.** Ya está construida y probada, su sandbox es abierto, confirma con
eventos firmados y su QR cuesta 1 %. Bold queda como alternativa si se quiere unir datáfono y QR de cualquier banco en
una sola cuenta. Las tarifas son de comparativas de 2026 y se confirman en la página de cada pasarela antes de firmar.

## 2. Confirmar los pagos desde el sistema

Regla de seguridad: un pago solo queda confirmado cuando lo dice la pasarela, con su evento firmado y una consulta del
servidor a la pasarela. Nunca por un pantallazo, un SMS o leyendo las notificaciones del celular: se falsifican fácil y
van contra las condiciones de Nequi.

- **Cobro con QR en el mostrador.** En Nueva venta, "Cobrar con QR": el sistema crea en Wompi un cobro por el total
  exacto de esa venta y muestra el QR en el celular de quien atiende. El cliente lo escanea con Nequi o Bancolombia (o
  abre el enlace y paga con PSE, tarjeta o Daviplata). El cobro vence a los pocos minutos y se puede cancelar.
- **Confirmación automática y voz.** Cuando llega el evento firmado, el sistema revisa monto y referencia, marca la
  venta como pagada y dice en voz alta: "Pago recibido por Nequi, cuarenta y nueve mil quinientos pesos". La voz es la
  del navegador (gratis, no manda datos afuera). Los navegadores exigen un toque para activar el sonido, así que en
  Caja y en Nueva venta habrá un botón "Activar avisos por voz". Lo mismo suena con los pagos de la tienda web.
- **QR fijo de Nequi Negocios, DaviPlata o Bre-B (gratis).** No hay una forma oficial de confirmarlo automático para un
  negocio pequeño: Nequi Negocios avisa por SMS a hasta 3 celulares y su API exige contrato y certificación. Se puede
  seguir usando con confirmación manual: quien atiende toca "Recibido" después de verlo en la app, queda en la bitácora
  con nombre y hora y no se anuncia como confirmado por el banco.
- **Medidas de seguridad.** Monto siempre desde la base; eventos con firma y consulta a la pasarela antes de dar por
  pagado; cada pago una sola vez (idempotencia) y con vencimiento; límite de intentos; secretos solo en Vault; registro
  de todo en la bitácora; doble factor (código de una app autenticadora, gratis en Supabase) obligatorio para los
  administradores en la configuración de pagos y en las confirmaciones manuales.

## 3. Pantalla de pago en la tienda y cuentas de clientes

- Se recorre la tienda sin cuenta. Al enviar el pedido aparece la invitación a crear cuenta con sus beneficios (ver el
  estado de los pedidos, no volver a escribir los datos, historial de compras y avisos), con "Seguir sin cuenta" si el
  cliente confirma por WhatsApp. Pagar en línea dentro de la tienda sí pide cuenta.
- La pantalla de pago (`/pagar`) ya existe; se lleva al flujo de compra y a "Mis pedidos", con el estado del pago.
- **Las cuentas de clientes van en un proyecto de Supabase aparte (gratis).** Si los clientes se registran en la base
  del sistema, reciben el mismo rol "autenticado" que los empleados y muchas políticas los dejarían leer datos del
  negocio. En un proyecto aparte no pueden tocar nada del sistema. Entrar con Google o con un código al correo (necesita
  un servicio de correo gratis: Resend o Brevo) y con Cloudflare Turnstile (gratis) contra registros de robots.

## 4. Chat de WhatsApp atendido desde el sistema

En Más › WhatsApp, además del simulador:

- **Bandeja de conversaciones** con los mensajes de cada cliente, aviso cuando alguien pide "asesor", "Tomar
  conversación" (el asistente se calla y queda quién la tomó), responder desde el sistema (gratis dentro de las 24 horas
  desde el último mensaje del cliente, regla de Meta) y "Devolver al asistente". La atienden empleados y administradores.
- **Configuración del asistente** (administrador): encendido o apagado, saludo, horario y mensaje fuera de horario,
  palabras para pedir asesor, límite diario y qué opciones muestra el menú.

## 5. Parte legal

No reemplaza la revisión de un abogado; se basa en las normas citadas.

Tienda:
- Identificación del vendedor en el pie y en una página propia: nombre o razón social, NIT, dirección, teléfono y
  correo (Ley 1480 de 2011, artículo 50). Hoy la tienda no muestra el NIT; hay que publicarlo.
- Términos y condiciones de compra: precios con IVA, disponibilidad, domicilios, medios de pago, derecho de retracto
  (5 días hábiles, artículo 47, con sus excepciones), reversión del pago (artículo 51 y Decreto 587 de 2016), garantía
  legal (artículos 7 y 8) y cambios.
- Política de tratamiento de datos completa (Ley 1581 de 2012 y Decreto 1377 de 2013): responsable, finalidades,
  derechos, canal y plazos de consultas y reclamos, vigencia; términos de la cuenta; aviso de cookies (solo las
  necesarias); canal de peticiones, quejas y reclamos; enlace a la Superintendencia de Industria y Comercio.
- WhatsApp (Ley 2300 de 2023): el asistente solo responde a quien escribe; los avisos de pedido y de pago son
  confirmaciones de operaciones (excepción de la ley); nada de promociones fuera del horario permitido.

Sistema:
- Autorización de datos del cliente de mostrador (casilla con fecha y quién la tomó), política y aviso de privacidad
  para empleados al crear su cuenta, términos de uso del sistema y confidencialidad, y tiempos de conservación.

## 6. Etapas

1. Parte legal de la tienda y del sistema, con la identificación del vendedor.
2. Cuentas de clientes (proyecto aparte), invitación a registrarse, pago dentro del flujo de compra y "Mis pedidos".
3. Cobro con QR en el mostrador, confirmación automática, voz, confirmación manual auditada y doble factor.
4. Bandeja de WhatsApp atendida y configuración del asistente.

Cada etapa con sus pruebas; las migraciones y las cuentas nuevas (proyecto de Supabase, Google, correo, Turnstile,
Wompi) esperan el sí de Luis.

## Fuentes

- Comparativas de pasarelas 2026: https://codwelt.com/pasarelas-de-pago-colombia/,
  https://mentoracolombia.com/pasarelas-de-pago-colombia-2026-comisiones-wompi-bold-mercadopago/,
  https://danielzarate.com/blog/comparativa-pasarelas-de-pago-colombia/
- Nequi API (QR con consulta de estado, push con webhook, contrato y certificación): https://conecta.nequi.com.co/apis/pagos-con-qr-code,
  https://www.nequi.com.co/negocios/pago-en-linea, https://www.nequi.com.co/negocios/como-te-integras
- Bold webhooks y QR Pro: https://www.developers.bold.co/webhook, https://bold.co/cf/qr
- Bre-B para comercios (costos y topes): https://www.tiendycolombia.com/blog/bre-b-para-negocios/
- Nequi Negocios, SMS de confirmación: https://www.valoraanalitik.com/?p=614713
- Decreto 587 de 2016 (reversión del pago): https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=69037
- Ley 2300 de 2023: https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=213990
