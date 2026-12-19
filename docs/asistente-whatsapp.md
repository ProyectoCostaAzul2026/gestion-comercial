# Asistente de WhatsApp: cómo probarlo y cómo conectarlo

Fecha: 2026-12-17. Plan en `docs/plan-factura-whatsapp-pagos.md`; datos en la nota 36 de `DATABASE.md`.

## Qué quedó construido

Un asistente por reglas, sin inteligencia artificial y sin costo, para el número nuevo del negocio. Pide la autorización
de datos (Ley 1581) antes de atender; busca productos en el mismo catálogo de la tienda web con precio y disponibilidad
(disponible, pocas unidades o agotado, nunca el stock exacto); arma un pedido con cantidades por unidad o por fracción y
lo envía para recoger o a domicilio (con la ubicación que comparte el cliente); dice cómo va un pedido con su código
`W-XXXXX`; da el horario y la ubicación; pasa a una persona por 12 horas cuando el cliente escribe "asesor"; y con "BAJA"
no vuelve a escribirle.

Los pedidos entran a Pedidos web por la misma puerta que los de la tienda: la base vuelve a poner los precios y valida
todo, así que los precios del chat son una guía. El código está en `src/lib/asistente/` (motor, catálogo, pedido y API
de WhatsApp) y el webhook en `src/app/api/whatsapp/webhook/route.ts`.

## Bandeja atendida por el equipo (desde el 18-dic, migración `bandeja_whatsapp`)

En Más › WhatsApp (todo el equipo) están las conversaciones del número. «Por atender» muestra a quien pidió un asesor (el
que más espera, arriba) y las que atiende cada quien. Una persona toma la conversación (el asistente calla y queda a su
nombre), responde desde el sistema dentro de las 24 horas siguientes al último mensaje del cliente (regla de WhatsApp:
después solo con plantillas aprobadas, que cobran) y la devuelve al asistente. La app avisa, con voz si está activada,
cuando alguien pide un asesor y cuando escribe un cliente que uno atiende. El número del cliente no va en la dirección de
la página, para que no quede en registros. El administrador borra los datos de un número que lo pida (Ley 1581).

En Más › WhatsApp › Asistente (administrador) se configura: encendido o apagado, saludo, días y horas de atención,
mensaje fuera de horario, palabras que piden asesor, horas con persona, límite diario por número y opciones del menú. El
simulador usa esa misma configuración.

## Cómo probar hoy, sin costo

En el sistema, Más › WhatsApp › Asistente (solo administrador) hay un simulador con el catálogo real: escribir "hola",
aceptar, buscar "codo pvc 1/2", elegir, escribir la cantidad, "Enviar pedido", "Recoger en tienda", el nombre y
confirmar. El simulador no crea pedidos ni envía mensajes; muestra en gris lo que haría (guardar la autorización, crear el
pedido, pasar a una persona, dar de baja). La migración `asistente_whatsapp` (conversaciones reales) ya está aplicada
(18-dic).

## Cómo conectarlo (gratis con el número de prueba de Meta)

1. Crear una cuenta en Meta for Developers (developers.facebook.com) con el Facebook del negocio, crear una app de tipo
   "Empresa" y agregarle el producto WhatsApp. Meta da un número de prueba gratis que puede escribir hasta a 5 celulares
   registrados, sin método de pago.
2. En el sistema (desde el 19-dic, migración `integraciones_configurables`): Configuración › WhatsApp, con la
   verificación en dos pasos. Pegar el identificador del número y el token de acceso (para pruebas el temporal de 24
   horas, que se cambia aquí sin desplegar; después uno permanente de un usuario del sistema), la clave secreta de la app
   (Configuración de la app › Básica) y generar el token de verificación. Encender la conexión. Las variables de Vercel
   `WHATSAPP_*` siguen sirviendo de respaldo, pero ya no hacen falta.
3. En Meta, WhatsApp › Configuración › Webhook: la URL que muestra el sistema
   (`https://gestion-comercial-alpha.vercel.app/api/whatsapp/webhook`), el mismo token de verificación, y suscribirse al
   campo `messages`.
4. Registrar hasta 5 celulares del equipo como destinatarios de prueba y escribir al número de prueba.
5. Para el número nuevo del negocio: agregarlo en WhatsApp Manager (no puede estar activo en la app de WhatsApp),
   verificar el portafolio de empresa en Meta y pedir el nombre visible. Desde ahí Meta cobra por mensaje según su tabla
   vigente (las respuestas dentro de 24 horas a quien escribió tienen una cuota gratis al mes); se confirma antes de
   activar.

Las mismas variables `WHATSAPP_TOKEN` y `WHATSAPP_TELEFONO_ID` ya las usan los avisos de pedidos web, que siguen
apagados con su propia variable.

## Cómo se verificó

15 specs de Karma (`specs/asistente.spec.ts`): las conversaciones completas, la firma HMAC de Meta con el vector de
referencia, la lectura de mensajes y los límites de botones y listas; y 18 casos SQL en la base local
(`sql/pruebas_web/13_asistente_whatsapp.sql`). La búsqueda se revisó contra el catálogo real con una consulta de lectura.
