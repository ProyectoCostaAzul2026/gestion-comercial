# Factura electrónica de venta: cómo probarla y cómo activarla

Fecha: 2026-12-17. Plan y requisitos en `docs/plan-factura-whatsapp-pagos.md`; datos en la nota 35 de `DATABASE.md`.

## Qué quedó construido

La factura se pide desde el detalle de una venta ("Facturar") y solo para el cliente que la pide. El sistema reserva el
siguiente número de la resolución, arma el documento UBL 2.1 del anexo técnico 1.9 de la DIAN, calcula el CUFE con
SHA-384, lo firma con XAdES-EPES y la política de firma de la DIAN, y lo manda por uno de tres caminos, que se eligen en
Configuración › Factura electrónica:

- **Simulado**: hace todo lo anterior con un certificado de prueba y revisa lo que la DIAN rechaza de entrada (datos que
  faltan, totales que no cuadran, número fuera de rango o resolución vencida). Sirve para probar y enseñar al personal.
  El PDF sale marcado "Documento de prueba sin validez fiscal".
- **Directo con la DIAN**: arma el ZIP y lo envía por los servicios web de la DIAN con el sobre SOAP firmado. Está
  detenido: sin certificado, sin los datos del software y sin la variable `FACTURACION_DIAN_ACTIVA=si` en Vercel, dice
  qué falta y no envía nada ni gasta números.
- **Siigo Nube**: crea el cliente si no existe y la factura con `stamp.send`, para que Siigo la firme y la mande a la DIAN.
  Está detenido hasta tener las credenciales de la API, los identificadores de Siigo y `FACTURACION_SIIGO_ACTIVA=si`.

Con la factura aceptada se descarga el PDF (con el QR de consulta de la DIAN y el CUFE) y el XML, y se manda el aviso al
cliente por WhatsApp. Si después se devuelven productos o se anula la venta, el detalle pide la nota crédito y la hace
con un toque (solo administrador). Los productos que entran en un cambio se facturan en una venta nueva.

En Nueva venta la casilla de factura sigue mandando el WhatsApp de siempre al número del negocio. Si en Configuración se
enciende "Emitir sola al vender", además se factura al registrar la venta, sin detener la caja.

## Cómo probar hoy, sin costo

1. La migración `factura_electronica_emision` ya está aplicada (18-dic).
2. En Configuración › Factura electrónica: revisar los datos del negocio (se llenan con los de Configuración), tocar
   "Crear numeración de prueba (PRUE y NCP)" y guardar con el conector "Simulado".
3. En Clientes, abrir un cliente y llenar su documento y "Para la factura electrónica" (tipo de documento, persona,
   municipio). Al cliente general no se le factura.
4. Hacer una venta a ese cliente, abrir su detalle y tocar "Facturar". Debe quedar "Aceptada (simulada)" con su CUFE;
   descargar el PDF y el XML y probar el botón de WhatsApp.
5. Devolver un producto de esa venta: en el detalle aparece "Nota crédito por la devolución". Hacerla y descargar su PDF.
   Anular la venta: aparece "Nota crédito por la anulación".
6. Probar un error: quitarle el documento al cliente de otra venta y tocar "Facturar" (debe pedir completar los datos).
7. Al terminar, "Borrar facturas de prueba" en Configuración › Factura electrónica.

## Cómo activar la vía directa con la DIAN

Lo único que cuesta es el certificado de firma digital (unos $116.000 a $210.000 al año en 2026).

1. Comprar el certificado de firma digital para facturación electrónica a una entidad acreditada por ONAC (GSE,
   Certicámara, Andes SCD o un revendedor). Piden cédula, RUT con QR y una validación de identidad en línea. Llega como
   archivo `.p12` o `.pfx` con su clave.
2. Entrar al portal de habilitación de la DIAN (el token llega al correo del RUT): Participantes › Facturador ›
   Configurar modos de operación › Software propio. Registrar el software con un nombre y un PIN. El portal da el
   identificador del software y el del set de pruebas (TestSetId), y muestra la numeración de pruebas y su clave técnica.
3. En Configuración › Factura electrónica: escribir el identificador del software y el TestSetId; en "Datos secretos"
   guardar el PIN, la clave técnica de pruebas, el certificado y su clave; crear la numeración de pruebas con el prefijo,
   la resolución y el rango que da el portal; elegir "Directo con la DIAN" y el ambiente "Pruebas".
4. En la misma página, «Envío real › Directo con la DIAN» (desde el 19-dic; pide la verificación en dos pasos). La
   variable `FACTURACION_DIAN_ACTIVA=si` de Vercel sigue sirviendo de respaldo.
5. Emitir el set de pruebas que pide el portal (facturas, una nota crédito y una nota débito) con ventas de prueba y
   revisar en el portal que pasen. Cuando todas pasan, el software queda "Habilitado".
6. Pedir en MUISCA la numeración de producción para este software (prefijo de hasta 4 caracteres) y asociarla en el
   portal. Guardar su clave técnica (producción), crear la numeración de producción y cambiar el ambiente a
   "Producción". El contador revisa el primer lote real.

Pendiente para cuando haya certificado (no se puede probar antes contra la DIAN): la nota débito del set de pruebas, la
consulta del resultado del set (`GetStatusZip`), el documento `AttachedDocument` que se entrega al cliente con la
respuesta de la DIAN y el envío por correo (necesita un correo de salida).

## Cómo activar Siigo (si la vía directa no es viable)

1. Confirmar con Siigo que el plan de Siigo Nube incluye la API y si las facturas por API gastan documentos del plan.
2. Generar las credenciales en Siigo Nube › Alianzas › Mis credenciales y pedir a soporte el ambiente de pruebas.
3. Guardar el usuario y la llave en "Datos secretos" y llenar los identificadores de Siigo (comprobante de factura y de
   nota, vendedor, formas de pago) que da la API.
4. Crear en Siigo los productos con el mismo código del sistema (`productoSiigo` en `src/lib/facturacion/siigo.ts` arma
   el alta) y revisar que no descuenten inventario en Siigo, porque el inventario lo lleva el sistema.
5. Elegir "Siigo Nube", agregar en Vercel `FACTURACION_SIIGO_ACTIVA=si` y probar en el ambiente de pruebas de Siigo.

## Cómo se verificó

- El CUFE da exacto el del ejemplo del anexo técnico de la DIAN.
- La factura y la nota crédito, con y sin IVA, cumplen el esquema UBL 2.1 oficial de OASIS.
- La firma se verificó con herramientas independientes: las huellas con la forma canónica de lxml y la firma RSA con
  openssl (también el sobre SOAP, con la forma canónica exclusiva). La huella de la política de firma se calculó sobre
  el PDF publicado por la DIAN.
- Pruebas: 18 specs de Karma y Jasmine (`specs/facturacion.spec.ts`), 3 pruebas de Node (`tests/factura-emision.test.mjs`,
  con un certificado `.p12` generado en la prueba) y 53 casos de la base local (`sql/pruebas_web/12_factura_electronica.sql`).
