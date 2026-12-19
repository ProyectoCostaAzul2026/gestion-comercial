# Cuentas de clientes y pago al enviar el pedido: cómo funciona y cómo activarlo

Fecha: 2026-12-18. Plan en `docs/plan-cobros-clientes-legal.md`; datos en la nota 41 de `DATABASE.md`.

## Cómo funciona

- Se recorre la tienda y se pide sin cuenta, como hoy. Al enviar el pedido, la tienda crea una clave secreta para ese
  pedido (256 bits al azar) que queda en el navegador del cliente y, si tiene cuenta, en su cuenta. A la base del
  sistema llega solo su huella SHA-256: sin la clave nadie consulta ni paga ese pedido desde la tienda, aunque sepa el
  código.
- Pago al enviar: con cuenta, la confirmación del pedido muestra «Pagar ahora en línea». El sistema lo deja pagar ya si
  es un pedido para recoger (o a domicilio con su costo de zona), sin productos por fracción, con existencias y con menos
  de 2 horas. Si hay algo por revisar, dice que se le manda el enlace de pago por WhatsApp al confirmarlo, como hoy.
- Sin cuenta: «Avisar por WhatsApp» sigue igual y la tienda le manda el enlace de pago al aceptar el pedido. La
  confirmación invita a crear la cuenta con sus beneficios, sin obligar.
- Mi cuenta (`/cuenta`): entrar con un código de un solo uso al correo o con Google, sin contraseña; datos para los
  pedidos; ofertas solo si las acepta; borrar la cuenta (Ley 1581). Mis pedidos (`/cuenta/pedidos`): estado de cada
  pedido y «Pagar en línea» cuando se puede. El último pedido hecho sin cuenta en ese navegador se guarda en la cuenta al
  entrar.
- Seguridad: las cuentas viven en un proyecto de Supabase aparte (un cliente nunca tiene sesión en la base del negocio);
  la tienda habla con él solo desde su servidor, con la clave publicable y una cookie propia (`costa-cuenta`); Cloudflare
  Turnstile frena registros de robots; el enlace de pago solo se acepta si apunta a la página de pago de la misma tienda
  y del mismo pedido.

## Cómo activarlo (todo gratis; cada paso espera el sí de Luis)

1. Migración `pedidos_clave_cliente` en la base del sistema: aplicada el 18-dic.
2. Proyecto de cuentas: creado el 19-dic (`costa-azul-cuentas`, São Paulo, plan gratis, ref `dlalorpmkyrvjmqtrpun`) con
   `sql/cuentas/cuentas.sql` aplicado (migración `cuentas_clientes`) y `sql/cuentas/latido.sql` (migración
   `latido`): el flujo `latido-bases.yml` de la tienda lo llama cada mañana para que el plan gratis no pause el proyecto.
3. En ese proyecto, Authentication:
   - Email: activar el código de un solo uso (OTP) y cambiar la plantilla para que muestre `{{ .Token }}`.
   - SMTP propio (el correo gratis de Supabase solo llega al equipo): Resend o Brevo en su plan gratis.
   - Bot protection: Cloudflare Turnstile con su clave secreta (la de sitio va en Vercel).
   - Opcional, Google: crear el cliente OAuth en Google Cloud y ponerlo en Providers > Google; en URL Configuration,
     agregar `https://<tienda>/cuenta/google` a las direcciones permitidas.
4. En el sistema (desde el 19-dic): Configuración › Cuentas de clientes: la dirección y la clave publicable
   (`sb_publishable_`) del proyecto nuevo, la clave de sitio de Turnstile y encender Google. Las variables de Vercel
   `CUENTAS_*` y `TURNSTILE_SITE_KEY` de la tienda quedan de respaldo.

Mientras falte algo, la tienda funciona sin cuentas: `/cuenta` dice que estarán disponibles pronto y el pedido entra
igual. Sin la migración, el pedido entra sin clave (sin pago al enviar ni Mis pedidos).

## Cómo se verificó

- 23 casos SQL del sistema (`sql/pruebas_web/18_pedidos_clave_cliente.sql`) y 11 del proyecto de cuentas
  (`sql/cuentas/prueba.sql` de la tienda), en bases locales.
- Specs de la clave y del enlace de pago en los dos repositorios y pruebas de Playwright de la tienda (`cuentas.spec.ts`).
