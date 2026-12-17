# Plan: factura electrónica, asistente de WhatsApp y pago en línea

Fecha: 2026-12-17. Orden pedido por Luis: primero la factura electrónica, después el asistente de WhatsApp y al final el
pago en línea. Regla de todo el proyecto: nada que cobre. Lo que necesite un servicio de pago se deja armado y probado,
con un corte justo antes del paso que cobraría, y se muestra como "no disponible todavía". Este plan actualiza las
partes de factura y WhatsApp de `docs/plan-etapa-6.md`.

## Resumen

| | Vía principal | Lo que es gratis | Lo único que cuesta | Pruebas sin costo |
|---|---|---|---|---|
| Factura electrónica | Directo con la DIAN (software propio) | Servicios web de la DIAN, habilitación, set de pruebas, numeración | Certificado de firma digital: unos $116.000 a $210.000 al año | Todo en local; contra la DIAN, solo con el certificado |
| Factura (respaldo) | API de Siigo | Nada nuevo si el plan ya la incluye | Depende del plan de Siigo (por confirmar) | Ambiente de pruebas que se pide a soporte de Siigo |
| Asistente de WhatsApp | API oficial de Meta (Cloud API), sin intermediario | La API, los mensajes que llegan y, según fuentes de 2026, las primeras 1.000 respuestas al mes | Respuestas por encima de 1.000 al mes (fracciones de centavo de dólar) y el modelo de IA si se activa | Simulador propio y número de prueba gratis de Meta (hasta 5 celulares) |
| Pago en línea | Wompi (Bancolombia) | Integración y sandbox, sin mensualidad | Comisión por pago aprobado: 2,65 % + $700 + IVA | Sandbox con llaves de prueba y tarjetas de prueba |

## 1. Factura electrónica

### Lo que se averiguó

- **La ferretería ya factura con Siigo**, así que ya está inscrita como facturadora electrónica ante la DIAN, con una
  resolución de numeración. La DIAN permite tener más de un modo de operación: se puede agregar "software propio" sin
  dejar Siigo, y se le pide un prefijo propio.
- **Software propio**: en el portal de habilitación se agrega el modo "Software propio" y se hace un set de pruebas de
  8 facturas, 1 nota débito y 1 nota crédito; cuando todas pasan, el estado queda "Habilitado". Los servicios web de la
  DIAN, la habilitación y la numeración no tienen costo.
- **El certificado de firma es el único costo.** La DIAN dice que para el set de pruebas "requieres firmar las facturas
  con tu certificado de firma digital". La DIAN regala un certificado (lo expide GSE), pero su guía oficial dice que
  solo funciona dentro de la "Facturación Gratuita DIAN"; un software propio necesita uno comprado a una entidad
  acreditada por ONAC (GSE, Certicámara, Andes SCD o revendedores): en 2026 se ven precios de unos $116.000 a $210.000
  por año para persona natural.
- **La Facturación Gratuita DIAN no sirve para automatizar**: es un portal que se llena a mano, sin API.
- **Siigo tiene API pública** (respaldo): sirve con Siigo Nube profesional independiente, emprendedor o premium, no con
  Siigo Pyme ni la versión de escritorio. Se crea la factura con `POST /v1/invoices` y, con `stamp.send = true`, Siigo
  la firma y la manda a la DIAN; responde el estado (aceptada o rechazada), el CUFE y da el PDF. También hay notas
  crédito. Las credenciales se generan en Siigo Nube y cada petición lleva el encabezado `Partner-Id`. Siigo no publica
  el precio de la API ni si las facturas por API gastan los documentos del plan; el ambiente de pruebas se pide a
  soporte. Cada producto debe existir en Siigo con su código, así que hay que sincronizar el catálogo.
- **Obligación**: una persona natural no responsable de IVA que cumple el artículo 437 del Estatuto Tributario puede no
  estar obligada a facturar; si factura en Siigo hoy, puede ser por obligación o voluntario. Eso define si toda venta
  necesita factura (o documento POS electrónico) o solo las que pide el cliente. Lo confirma el contador.

### Cómo se construye

Todo pasa por una sola pieza, el **motor de factura**, con tres conectores intercambiables. Así se prueba completo sin
costo y el día de activar solo se elige el conector:

- `simulado`: arma el documento, lo valida y lo da por aceptado. Sirve para probar todo el flujo en la app.
- `dian`: conexión directa. Detenido hasta que haya certificado y habilitación.
- `siigo`: respaldo por la API de Siigo. Detenido hasta tener credenciales y confirmar el plan.

Etapas:

1. **Datos fiscales** (base): datos del negocio, resoluciones de numeración (prefijo, rango, vigencia, clave técnica) con
   aviso antes de agotarse, datos de facturación del cliente (tipo y número de documento, correo) y la tabla
   `facturas_electronicas` (venta, número, estado, CUFE, XML firmado, respuesta, PDF, intentos), con su RLS. Toda
   factura se guarda al menos 5 años.
2. **Documento UBL 2.1** según el anexo técnico vigente: factura, nota crédito (devolución, anulación, cambio) y nota
   débito; CUFE y CUDE con SHA-384, código QR, representación gráfica en PDF y `AttachedDocument` para el cliente. Con
   specs de Karma que comparan el CUFE con los ejemplos del anexo y validación contra los esquemas XSD de la DIAN.
3. **Firma XAdES-EPES** con la política de firma de la DIAN, en el servidor (Route Handler en Vercel, nunca en el
   navegador). En pruebas se firma con un certificado de prueba creado aquí; el certificado real se guarda como secreto
   y nunca pasa por el repositorio.
4. **Envío y consulta** (conector `dian`): cliente SOAP de los servicios de la DIAN (envío del set de pruebas en
   habilitación, envío en producción y consulta del estado), con su firma WS-Security. Corte: sin certificado ni la
   variable que lo activa, responde "no disponible todavía" y no envía nada.
5. **Pantalla**: botón "Facturar" en el detalle de la venta y en Nueva venta (la casilla ya existe), estado visible
   ("Aceptada por la DIAN" o el motivo del rechazo para corregir), reintento, nota crédito automática al devolver o
   anular una venta facturada y envío al cliente por correo (gratis con Gmail y contraseña de aplicación) o con enlace de
   WhatsApp.
6. **Conector Siigo** (respaldo, en paralelo o si la vía directa no se aprueba): sincronizar productos y clientes por
   código, crear la factura con `stamp.send`, leer CUFE y PDF, y notas crédito.
7. **Activación**: con el certificado comprado, registrar el software propio, hacer el set de pruebas de la DIAN (10
   documentos), pedir el prefijo y pasar a producción. El contador revisa el primer lote real.

Pruebas sin costo: todo el flujo con el conector `simulado`, specs del CUFE y del XML, validación XSD y firma con
certificado de prueba. Facturas de prueba ante la DIAN (habilitación): solo con el certificado comprado. Con Siigo: el
ambiente de pruebas que dé su soporte.

### Decisiones de Luis

1. ¿Qué Siigo usan: Siigo Nube (en el navegador) o Siigo Pyme (instalado)? ¿Qué plan?
2. ¿Facturan todas las ventas o solo a quien la pide? El contador confirma si están obligados.
3. Cuando el motor esté listo: comprar el certificado (vía directa) o seguir con Siigo por API.

## 2. Asistente de WhatsApp

### Lo que se averiguó

- **API oficial de Meta (Cloud API), sin intermediario**: usarla no tiene costo propio. Desde julio de 2025 Meta cobra
  por mensaje entregado; los que escribe el cliente no se cobran. Varias fuentes de 2026 dicen que desde el 1 de
  octubre de 2026 las respuestas dentro de las 24 horas (mensajes de servicio) son gratis hasta 1.000 al mes por número
  y después cuestan del orden de USD 0,0008 cada una en Colombia; los avisos que inicia el negocio con plantilla cuestan
  más (utilidad del orden de USD 0,0008 y marketing de USD 0,0125). Las cifras difieren entre fuentes: se confirman en
  la tabla de Meta antes de activar.
- **Número de prueba gratis**: al crear la app en Meta for Developers se recibe un número de prueba que puede escribir
  gratis hasta a 5 celulares registrados, sin método de pago. Sirve para probar de punta a punta sin costo.
- **Política**: desde el 15 de enero de 2026 Meta prohíbe en la API los asistentes de IA de propósito general; los de
  atención y ventas de un negocio siguen permitidos.
- **La inteligencia artificial cobra por uso**. Un asistente por reglas (menú, palabras clave y la búsqueda de productos
  que ya tiene el sistema) no cuesta nada.
- No se usan librerías no oficiales que imitan WhatsApp Web: van contra las condiciones de WhatsApp y el número puede
  quedar bloqueado.

### Cómo se construye

1. **Motor de conversación** en `src/lib` (sin WhatsApp): recibe un mensaje y el estado de la conversación y responde.
   Por reglas: saludo y menú, buscar producto (con la búsqueda del sistema y disponibilidad en tres niveles, sin
   existencias exactas), cotizar, hacer un pedido para recoger o a domicilio (entra a Pedidos web como los de la
   tienda, con los mismos precios y cupones), estado de un pedido, horario y ubicación, hablar con una persona y "BAJA".
   Con specs de Karma para cada conversación.
2. **Simulador** en el sistema (`/dashboard/whatsapp`, solo administrador): un chat igual al de WhatsApp que usa el mismo
   motor. Sirve para probar y para entrenar al personal, sin ninguna conexión.
3. **Seguridad y datos**: rol propio en la base que solo lee lo público y crea pedidos; límites de mensajes por número;
   autorización de datos (Ley 1581 de 2012) guardada con fecha, número y texto aceptado; registro de conversaciones.
4. **Conexión a Meta, detenida**: webhook en Vercel que verifica la firma de Meta (`X-Hub-Signature-256`) y el token de
   verificación, y envío por la Cloud API. Corte: sin las credenciales y la variable que lo activa, no envía nada.
5. **Prueba real gratis** con el número de prueba de Meta y hasta 5 celulares del equipo.
6. **IA opcional, detenida**: entender mensajes en lenguaje libre con un modelo de IA, apagado hasta que Luis decida.
7. **Activación**: número del negocio (uno nuevo, o el actual si se puede conectar), portafolio de empresa en Meta y
   nombre visible aprobado.

### Decisiones de Luis

1. ¿Qué número usaría el asistente: uno nuevo o el actual del negocio?
2. ¿Qué debe hacer el asistente además de buscar, cotizar y pedir?

## 3. Pago en línea (el último)

### Lo que se averiguó

- **Wompi** (Bancolombia): sin mensualidad; cobra 2,65 % + $700 + IVA por pago aprobado (tarjetas, PSE, Nequi, Daviplata,
  Botón Bancolombia y efectivo en corresponsales) y 1 % con QR, con el dinero al día hábil siguiente. Tiene **sandbox**
  con llaves de prueba (`pub_test_`, `prv_test_`, `test_events_`, `test_integrity_`) para simular pagos aprobados y
  rechazados sin dinero real, y eventos firmados para confirmar el pago en el servidor.
- Alternativas con comisión parecida: Bold, Mercado Pago y ePayco. Sin pasarela: mostrar la llave o el QR de Bre-B del
  negocio (transferencia inmediata) y confirmar el pago a mano; no confirma solo y el costo depende del banco.

### Cómo se construye

1. Estados de pago en los pedidos web y un medio de pago "en línea" en caja, para que el dinero cuadre.
2. Pago desde la tienda con el Web Checkout de Wompi: la firma de integridad se calcula en el servidor y el monto sale de
   la base, nunca del navegador.
3. Webhook que verifica la firma del evento, marca el pedido pagado y registra el ingreso; consulta del estado por si el
   evento no llega.
4. Devoluciones y anulaciones de pedidos pagados.
5. Todo probado en sandbox. Corte: con las llaves de prueba no hay dinero real; las de producción solo las pone Luis
   cuando decida cobrar.

## Orden de trabajo

1. Factura: datos fiscales, motor con el conector simulado, UBL, CUFE, firma con certificado de prueba, PDF y pantalla.
2. Factura: conector DIAN y conector Siigo, los dos detenidos.
3. WhatsApp: motor por reglas, simulador y seguridad.
4. WhatsApp: webhook y prueba con el número de prueba de Meta.
5. Pago en línea en sandbox.
6. Activaciones, cada una con el sí de Luis: certificado y habilitación DIAN (o Siigo), número de WhatsApp y llaves de
   producción de Wompi.

## Fuentes

- DIAN, instructivo de registro y habilitación:
  https://micrositios.dian.gov.co/sistema-de-facturacion-electronica/instructivo-de-registro-y-habilitacion-en-factura-electronica-dian/
- DIAN, guía de Facturación Gratuita: https://micrositios.dian.gov.co/sistema-de-facturacion-electronica/guia-de-facturacion-gratuita-dian/
- DIAN, uso del certificado gratuito: https://www.dian.gov.co/impuestos/factura-electronica/Documents/Capacitacion_solicitud_certificados_digitales.pdf
- Certificado digital para facturación 2026: https://siemprealdia.co/colombia/impuestos/certificado-digital-para-facturacion-electronica/
- Obligados a facturar en 2026: https://www.contoda.com.co/como-saber-si-estas-obligado-a-emitir-factura-electronica-segun-la-dian/
- Siigo API: https://www.siigo.com/blog/siigo-api/ y https://developers.siigo.com/docs/siigoapi
- WhatsApp Cloud API, primeros pasos: https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started
- Precios de WhatsApp 2026 (fuentes de terceros): https://www.bercont.com/en/blog/cobro-whatsapp-api-colombia-2026/ y
  https://formbeep.com/whatsapp-api-pricing/
- Política de asistentes de IA en WhatsApp: https://respond.io/blog/whatsapp-chatbot-policy-2026
- Wompi, ambientes y llaves: https://docs.wompi.co/en/docs/colombia/datos-de-prueba-en-sandbox/ y eventos:
  https://docs.wompi.co/en/docs/colombia/eventos/
- Comisiones de pasarelas 2026: https://www.skytienda.co/blog/pasarelas-de-pago-colombia
