# Acta de decisiones de la página web

Fecha: 2026-12-16. Decisiones del dueño sobre la página web pública de la ferretería (etapa 8), tomadas sobre el plan
de la página web y aplicadas desde la etapa 0. Este documento manda sobre `docs/plan-pagina-web.md`, que queda como el
análisis inicial. Si una decisión cambia, se corrige aquí con la fecha.

## Decisiones

1. **Pedidos por WhatsApp.** El cliente arma su lista en la web y la envía al WhatsApp del negocio con el mensaje ya
   escrito. El pago en línea queda para una fase posterior.
2. **Precios a la vista.** Se muestra el precio final, con IVA incluido, como lo exige la ley de protección al
   consumidor.
3. **Todo el catálogo activo.** Se publican todos los productos activos con precio, categoría y familia. Cada producto
   trae la marca `web_publicar` (por defecto sí) para que el administrador pueda sacar alguno.
4. **Agotados visibles, código interno solo donde ayuda.** Los agotados se muestran como agotados. El código interno
   (COD-0012) aparece solo donde sirve para encontrar el producto en la tienda: la lista de pedido, el mensaje de
   WhatsApp y la vista del pedido para el personal; no en las fichas de producto. Los precios por cantidad se muestran.
5. **Misma base por ahora.** La web usa la misma base de Supabase mientras se construye y se prueba, sin pagar planes.
   Cuando salga al público se migra a una base nueva y ahí sí se paga, a menos que haya una opción gratuita o de prueba.
   Por eso la web lee solo un esquema propio (`web`) con tablas que no dependen del resto: moverlo es copiar ese
   esquema.
6. **Nombre provisional: Costa Azul.** La app de ventas se llama Costa Azul por ahora; la app del sistema pasa a
   llamarse Costa Azul Gestión cuando convivan. Publicar en Google Play se decide cuando el proyecto esté avanzado; se
   construye de forma que sea rápido hacerlo (aplicación web instalable).
7. **Dominio y redes, después.** Se dejan para más adelante, pero la web ya tiene dónde mostrarlas
   (`configuracion_negocio.redes_sociales` y `horario_atencion`).
8. **Fotos.** Mientras se prueba, se usan las fotos que ya tiene el sistema, subidas o por enlace. Antes de abrir la web
   al público el catálogo debe tener fotos propias. `web.catalogo.foto_propia` dice cuáles lo son, para medir el avance.
9. **Identidad visual.** La del sistema (colores, tipografía, logo), mejorada o adaptada donde haga falta.
10. **Domicilios.** Se hacen a partir de un monto mínimo, se cobran y no pasan de 5 km. Valores provisionales, inventados
    pero coherentes, hasta que el dueño ponga los reales:

    | Distancia | Costo del domicilio | Pedido mínimo |
    | --- | --- | --- |
    | Hasta 2 km | COP 4.000 | COP 50.000 |
    | De 2 a 3,5 km | COP 6.000 | COP 50.000 |
    | De 3,5 a 5 km | COP 8.000 | COP 80.000 |
    | Más de 5 km | No se hace domicilio | — |

11. **Ningún pago aprobado.** No se contrata ningún plan, dominio ni servicio pago. La decisión se toma al final, viendo
    la calidad del producto.
12. **Quién mantiene qué.** Las fotos y datos los mantienen los empleados desde el sistema: al actualizar el sistema se
    actualiza la web. Los destacados los elige el administrador (`web_destacado`). Los pedidos web los acepta el
    administrador y pasan a los empleados para alistarlos o llevarlos a domicilio.
13. **Herramientas.** Se pueden usar las herramientas que hagan falta mientras no impliquen pagos ni riesgos de
    seguridad. De las skills de Vercel se usan `vercel-react-best-practices`, `next-best-practices`,
    `next-cache-components`, `web-design-guidelines`, `vercel-composition-patterns` y `vercel-react-view-transitions`;
    `deploy-to-vercel` solo con aprobación de cada despliegue.

## Seguridad confirmada

- 2026-12-16: el dueño apagó en Supabase el registro de usuarios nuevos ("Allow new users to sign up"). Los empleados
  siguen entrando por invitación.
- 2026-12-16: con la aprobación del dueño se aplicó en producción la migración del esquema web. La prueba de fuga pasó
  allí sin fallas.

## Reglas que salen de estas decisiones

- La web nunca lee el esquema `public`. Lee solo el esquema `web`, que se llena en un solo sentido desde el sistema
  (triggers y una reconstrucción nocturna). Ver la sección Esquema web de `DATABASE.md`.
- La clave pública (la que ve el navegador) solo puede leer el esquema `web`. Lo comprueba la prueba de fuga
  (`sql/web_prueba_fuga.sql` y `scripts/prueba-fuga-web.mjs`), que corre en cada cambio que llega a main y cada semana.
- En la web no se muestran costos, márgenes, proveedores, stock exacto, ubicación en bodega ni datos de clientes.
- Ningún cambio en la base de producción, en la configuración de Supabase, en las claves ni en Vercel se hace sin la
  aprobación del dueño.

## 2026-12-18: identificación del vendedor en la tienda

Luis aprobó publicar en la tienda la razón social, el NIT, la dirección, el teléfono y el correo del negocio, porque la
Ley 1480 de 2011 (artículo 50) lo exige en el comercio electrónico. Se publican en `web.negocio.legal`, leídos de
Configuración; nunca se escriben en el código ni en el repositorio. El resto de datos privados sigue fuera de la web.

