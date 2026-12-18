# Pago en línea con Wompi: cómo probarlo y cómo activarlo

Fecha: 2026-12-18. Plan en `docs/plan-factura-whatsapp-pagos.md`; datos en la nota 37 de `DATABASE.md`.

## Cómo funciona

1. El cliente hace su pedido en la tienda web, como hoy.
2. La tienda lo revisa y lo acepta en Pedidos web (confirma existencias, domicilio y total).
3. En el detalle del pedido aceptado aparece "Enviar enlace de pago": abre WhatsApp con un mensaje para el cliente y un
   enlace firmado a la tienda (`/pagar/W-XXXXX?t=...`). El enlace no se puede adivinar ni cambiar de pedido.
4. El cliente ve el resumen y paga en la página segura de Wompi (tarjeta, PSE, Nequi, Botón Bancolombia). El monto sale
   de la base, nunca del navegador; la firma de integridad se calcula en el servidor del sistema con el secreto de Vault.
5. Wompi avisa al sistema con un evento firmado y el pedido queda "Pagado en línea". Si el aviso tarda, la página de
   resultado consulta la transacción en Wompi.
6. Al tocar "Convertir en venta", la venta se registra con el medio Tarjeta y la referencia del pago en las
   observaciones (el dinero llega al banco como un pago con datáfono).

Se paga después de que la tienda acepta para no cobrar productos agotados ni domicilios fuera de zona.

## Cómo probar sin dinero real (sandbox de Wompi)

1. La migración `pagos_en_linea` ya está aplicada (18-dic).
2. Crear una cuenta gratis en Wompi (comercios.wompi.co) y entrar al modo de pruebas. En Desarrolladores están la llave
   pública `pub_test_...`, el secreto de integridad `test_integrity_...` y el de eventos `test_events_...`.
3. En el sistema, Configuración › Pago en línea: pegar la llave pública y los dos secretos, marcar "Ofrecer el pago en
   línea" y guardar. Copiar la "URL de eventos" y pegarla en el panel de Wompi (Desarrolladores › URL de eventos, en el
   ambiente de pruebas).
4. En Vercel, proyecto de la tienda: `SISTEMA_URL=https://gestion-comercial-alpha.vercel.app` (ya puesta el 18-dic).
5. Hacer un pedido de prueba en la tienda, aceptarlo en Pedidos web, tocar "Enviar enlace de pago" y abrir el enlace con
   una sesión de trabajador (mientras la tienda no sea pública, solo los trabajadores la ven).
6. Pagar con los datos de prueba de Wompi: la tarjeta 4242 4242 4242 4242 sale aprobada y la 4111 1111 1111 1111
   rechazada (cualquier fecha futura y CVC). El pedido debe quedar "Pagado en línea" en Pedidos web.
7. Cancelar los pedidos de prueba.

## Cómo activarlo de verdad

Cuando Luis decida cobrar: completar el registro del comercio en Wompi (documentos y cuenta bancaria), cambiar en
Configuración › Pago en línea a la llave `pub_prod_` y los secretos `prod_integrity_` y `prod_events_`, y poner la URL de
eventos en el ambiente de producción de Wompi. Wompi cobra 2,65 % + $700 + IVA por pago aprobado (QR 1 %), sin
mensualidad.

Decisión pendiente de Luis: dejar los pagos en línea con el medio Tarjeta o crear en Caja un medio propio "En línea" (toca
las pantallas y funciones de caja).

## Cobro con QR en el mostrador

En Nueva venta, con un solo medio, el botón «Cobrar con QR» abre el cobro en el celular de quien atiende. Hay dos formas
para probar las dos y luego quitar la que menos convenga (nota 39 de `DATABASE.md`):

- **QR de Wompi**: el celular muestra un QR por el total exacto. El cliente lo escanea y paga con Nequi, Bancolombia, PSE,
  tarjeta o DaviPlata. El sistema lo da por pagado solo cuando llega el evento firmado de Wompi (revisa cada 3
  segundos), lo dice en voz alta si la voz está activada y deja la venta con el medio Tarjeta y la referencia. Cobra la
  comisión de Wompi. Usa la misma llave y los mismos secretos del pago en línea.
- **QR fijo del negocio**: el administrador sube en Configuración › Pago en línea la foto del QR de Nequi Negocios o de
  DaviPlata (solo fotos subidas, nunca enlaces). Es gratis, pero nadie lo confirma solo: quien atiende revisa en la app
  del negocio que el dinero llegó y toca «Recibido»; queda a su nombre. Nunca se confirma por un pantallazo del cliente.

Avisos por voz: el botón «Activar avisos por voz» (en el cobro con QR, en Pedidos web y en WhatsApp) deja la voz lista en ese
celular mientras la pestaña siga abierta; el navegador solo deja hablar después de un toque. Los pagos en línea de
pedidos web se anuncian a todo el personal que tenga la app abierta.

Seguridad: cambiar la llave, los secretos o los QR exige la verificación en dos pasos (Mi perfil › Verificación en dos
pasos, con Google Authenticator, Microsoft Authenticator o Authy; gratis). Las rutas de pago del personal rechazan
peticiones de otros sitios (`src/lib/seguridad/mismo-origen.ts`).

Para probarlo (la migración `cobros_mostrador` ya está aplicada, 18-dic): unir el PR, activar la verificación en dos pasos,
subir un QR fijo, y en Nueva venta cobrar con cada forma. Con la llave de pruebas, el QR de Wompi se paga con la tarjeta
4242 4242 4242 4242.

## Cómo se verificó

- La firma de integridad da exacto la del ejemplo de la documentación de Wompi; el checksum de los eventos sigue sus
  pasos (el valor de su ejemplo es ilustrativo; se comparó contra openssl).
- 7 specs del sistema (`specs/pagos.spec.ts`), 27 casos SQL en la base local (`sql/pruebas_web/14_pagos_en_linea.sql`),
  5 specs y 3 pruebas de Playwright en la tienda.
- Cobro en el mostrador: 36 casos SQL (`sql/pruebas_web/16_cobros_mostrador.sql`), specs de la voz
  (`specs/voz.spec.ts`) y de la barrera de origen (`specs/seguridad.spec.ts`).
