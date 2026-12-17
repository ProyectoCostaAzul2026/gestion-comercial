# Auditoría de lo hecho el 17-dic (sistema y tienda)

Revisión de los PR del 17-dic del sistema (#47 a #58) y de la tienda (#6 a #11), de las migraciones que ya están
aplicadas en la base real, de la seguridad, de los cobros y de los cortes de lo que es de pago. En la base real todo fue
de solo lectura: no se escribió ni se cambió nada. Los arreglos que tocan la base quedan escritos y probados en una base
local, esperando el sí de Luis.

## Resumen

No hay cobros equivocados ni fugas. Los precios de la tienda son iguales a los del sistema, ninguna venta quedó por
debajo del costo con IVA y no quedaron datos de prueba en la base. Lo de pago (IA, WhatsApp, pago en línea, DIAN) tiene
el corte y no puede llegar a cobrar.

Se encontraron dos errores de gravedad media, los dos en los cupones: un cliente que gana un segundo cupón automático no
lo puede usar, y un pedido web con la venta anulada dejaba usar el cupón dos veces. El arreglo está en
`sql/cupones_arreglos.sql` (PR #59, va encima del #58) y ya quedó aplicado en la base real el 17-dic con el sí de Luis
(prueba de fugas sin fallas después).

Después, las specs de Karma y Jasmine (188 en el sistema y 51 en la tienda) compararon las cuentas del navegador con las
de la base en millones de casos y encontraron un tercer error de gravedad media: al convertir en venta un pedido web con
cupón, en unas pocas combinaciones de precio y porcentaje la venta salía $100 más cara que el pedido. Está arreglado en
el código del PR #59, sin tocar la base. Lo demás es de gravedad baja.

## Qué se revisó y cómo salió

- Sistema, cada rama: tipos sin errores, pruebas automáticas sin fallas (mejoras 13, factura XML 27, pruebas 10, avisos
  17, búsquedas 14, catálogo al instante 10, cupones 50) y sin errores nuevos de estilo. La compilación de producción de
  la punta de la pila (cupones) termina sin errores.
- Tienda, punta de la pila (cupones): 100 pruebas de Playwright sin fallas, en celular y computador; estilo sin errores y
  tipos bien.
- GitHub: las vistas previas de Vercel de todos los PR abiertos están listas.
- Base real: están aplicadas todas las migraciones del 17-dic. Las 67 funciones que crean los archivos `sql/` de los PR
  están en la base tal cual: 59 idénticas y 8 que solo cambian en comentarios o espacios. Cada función tiene una sola
  versión, así que no hay riesgo del error PGRST203.
- Prueba de fugas (`sql/web_prueba_fuga.sql`, en lectura): 100 de 100 tablas propias cerradas para la clave pública.
  Solo avisa de piezas que maneja Supabase (esquemas net, storage y realtime).
- Datos: 0 filas de prueba en promociones, listas, kits, cupones, búsquedas, suscripciones de avisos, pedidos web y
  facturas adjuntas. Los 3325 productos de la tienda tienen el mismo precio que en el sistema, ninguno inactivo está
  publicado, ninguno se vendió por debajo del costo con IVA y la copia a la tienda no tiene errores.
- Pruebas SQL en una base local con datos inventados: promociones, listas de precios (33 casos), kits con descuento (42)
  y cupones (63, ahora 68 con los casos nuevos).

## Hallazgos, de más a menos grave

### Alta

Ninguno.

### Media

1. **Un segundo cupón automático de la misma regla no se puede usar.** La regla "Compra desde un valor" entrega otro
   código cuando el cliente ya usó el anterior, pero al usarlo sale "ya se usó con este número" en caja y en la tienda.
   Causa: el índice que limita cada cupón a una vez por cliente también contaba los códigos automáticos, que guardan la
   regla que los entregó. Arreglo: ese límite queda solo para los cupones con código; cada código automático sigue
   sirviendo una vez por su propio índice (`sql/cupones_arreglos.sql`, punto 1). Comprobado en la base local: sin el
   arreglo la prueba nueva falla con ese mensaje y con él pasa.
2. **Un pedido web con la venta anulada dejaba usar el cupón dos veces.** Al anular la venta de un pedido, el pedido pasa
   a "Venta anulada" y el cupón quedaba libre; pero desde ahí el administrador puede volver a aceptarlo y venderlo con el
   precio del cupón, y mientras tanto el cliente podía usar el mismo cupón en otro pedido. Arreglo: el cupón de un pedido
   web solo se libera al cancelar el pedido (`sql/cupones_arreglos.sql`, punto 2).
3. **Un pedido web con cupón convertido en venta podía cobrar $100 más.** Al convertir el pedido, caja pasa el precio con
   cupón a un porcentaje de descuento por línea (`porcentajeLinea`). En coma flotante ese porcentaje a veces quedaba una
   millonésima por debajo del que calcula la base (`validar_cupon_caja`), la línea quedaba fracciones de peso por encima
   del precio con cupón y el total, que se redondea hacia arriba a la centena, subía $100. Ejemplo: un producto de
   $11.450 con cupón de 4 % vale $11.000 en la tienda y la venta salía en $11.100. Pasaba en 8.440 de 3,6 millones de
   combinaciones de precio y porcentaje (0,23 %). Lo encontró una spec de Karma y la base lo confirmó con la misma
   cuenta. Arreglo en código (PR #59): el porcentaje se calcula en enteros, igual que la base.

### Baja

4. **En caja, el uso del cupón se anota en un paso aparte, después de registrar la venta** (`canjear_cupon_venta`). Si
   ese paso falla (se cae la red o el mismo cupón se usa a la vez en la tienda), la venta queda con el descuento y el uso
   sin anotar, y el cliente podría usar el cupón otra vez. La caja avisa al vendedor cuando pasa. No permite cobrar menos
   de lo que ya puede descontar un vendedor (los cupones van de 1 a 10 % y el tope de descuento es 10 %). Propuesta: que
   `registrar_venta` y `registrar_venta_credito` reciban el código y anoten el uso en la misma transacción. Arreglado en
   el PR #60 (aplicado y unido el 17-dic) con dos funciones nuevas, `registrar_venta_con_cupon` y `registrar_venta_credito_con_cupon`, que llaman a las
   de siempre sin cambiarlas y anotan el uso en la misma transacción (`sql/cupones_caja_y_devoluciones.sql`).
5. **Cupón por compra grande y devoluciones.** El cupón se entrega según el total de la venta, y una devolución parcial
   o un cambio que baja el total no lo anulan (una devolución completa sí, porque deja la venta anulada). Un cliente podría comprar por encima del valor,
   recibir el cupón y devolver la compra. El riesgo es bajo: el cupón da de 1 a 10 % y pide una compra mínima.
   Arreglado en el PR #60 (aplicado y unido el 17-dic): el cupón se entrega según el total neto y se anula el que no se ha usado si una devolución
   parcial o un cambio deja la venta por debajo del valor de la regla.
6. **Once claves foráneas sin índice** en las tablas nuevas (aviso de Supabase). Hoy casi todas están vacías, pero
   `venta_items` crece con cada venta. Arreglo en `sql/indices_claves_foraneas_17dic.sql` (solo crea índices; probado
   con su bloque para deshacer), aplicado en la base real el 17-dic con el sí de Luis: el aviso de Supabase ya no sale.
7. **El piso de costo suma el IVA aunque el producto no tenga IVA.** La cuenta multiplica por 1 + porcentaje de IVA sin
   mirar `tiene_iva`. Hoy no cambia nada: los 715 productos sin IVA tienen el porcentaje en 0. Si algún día uno quedara
   sin IVA y con porcentaje, el piso sería más alto, nunca más bajo, así que no se cobra de menos. Sin arreglo.
8. **Orden de unión y pruebas locales.** `sql/kits.sql` (#56) usa funciones de `sql/catalogo_al_instante.sql` (#54),
   que no está en su rama; el orden de unión ya pone el #54 antes. `sql/pruebas_web/08_kits.sql` prueba los kits antes
   del descuento: falla si se corre después de `kits_descuento.sql`, y la que vale desde entonces es la 09.
9. **Avisos de Supabase ya conocidos:** `pg_trgm` y `pg_net` en el esquema public, protección de contraseñas filtradas
   apagada (pide plan Pro), dos políticas de lectura en `pedidos_web` (a propósito: una del administrador y otra del
   empleado), 43 índices sin uso y tablas de respaldo sin clave principal.
10. **El precio de kit del formulario de Kits podía mostrar $50 de más.** En 13 de 3,6 millones de casos la coma
    flotante redondeaba hacia arriba de más ($70.000 con 6,5 % mostraba $65.500 y la base cobra $65.450). Solo se
    mostraba en el formulario del administrador: el cobro lo calcula la base. Arreglado en el PR #59 con la cuenta en
    enteros.

## Comprobación con Karma y Jasmine

Specs de la lógica de cobros y cálculos que corren en un Chromium real, sin ventana (`npm run specs`), y en GitHub en
cada PR. Usan los mismos productos de las pruebas SQL de la base (lámpara de $25.000 con costo $15.000, cable con precio
por cantidad desde 10 metros, caja que con 10 % quedaría bajo el costo y pegante), así que cada spec repite un caso que
la base ya cobra.

- Sistema, 188 specs: precios por cantidad, promociones, listas, kits, cupones, IVA y margen, escala de precios, costo de
  lo vendido, devoluciones, cambios y reparto en créditos, recepción, peso, conteo, pedido sugerido, fechas de Bogotá,
  festivos de 2026 y 2027, pago del día, periodos, cartera y bonos.
- Tienda, 51 specs: precios por cantidad, promociones, la lista de pedido con kits (los pedidos de la prueba SQL dan el
  mismo subtotal), cupones (el pedido de la prueba SQL da el mismo subtotal y descuento), domicilio por distancia,
  horario del local con festivos y días especiales, y formato.
- Redondeos contra la cuenta exacta de la base en todos los precios múltiplos de $50 hasta $2.000.000 y todos los
  porcentajes de 1 % a 10 % con un decimal (3.640.000 casos por regla): promoción, lista y cupón de la tienda ya eran
  exactos; el porcentaje de cupón por línea y el precio de kit del sistema no lo eran (hallazgos 3 y 10), y ya lo son.
- Las 100 pruebas de Playwright de la tienda y las de Node del sistema siguen pasando, y el sistema compila.

## Cortes de lo que es de pago

- Lectura de facturas con IA (#52): la ruta responde siempre "no disponible todavía" y no tiene el código que llamaría
  al servicio, así que ni con variables nuevas se puede activar sin escribirlo.
- WhatsApp (#50): no hay código de envío. El estado dice "no disponible" mientras `WHATSAPP_AVISOS_ACTIVO` no sea "si",
  y aun así no envía nada. Los avisos al celular (Web Push) son gratis.
- Pago en línea y factura electrónica DIAN: no hay código (detenidos por Luis).
- Cupones por registrarse en la tienda o por instalar la app: las funciones existen, pero nadie las puede ejecutar.

## Seguridad revisada sin problemas

- Aviso de pedidos nuevos: la ruta que llama la base exige la clave compartida guardada en Vault. Las funciones que
  leen las claves de los avisos o comparan esa clave no las puede ejecutar ni la clave pública ni un usuario con sesión.
- Bucket privado `facturas`: ve y sube quien tiene sesión activa; borra el administrador o quien lo subió; hasta 5 MB y
  solo imágenes y PDF.
- La ruta `/api/catalogo-cambio` de la tienda no pide clave a propósito: ignora lo que recibe y como mucho provoca una
  lectura cada 2 segundos.
- Ninguna función nueva la ejecuta la clave pública; las de la copia a la tienda solo las usa la base.
- Cobros: `registrar_venta` y `registrar_venta_credito` tienen el mismo bloque de precios, y la tienda repite en el
  navegador las reglas de `web_copia.recibir_pedido` (precio por cantidad desde 2 unidades, como exige la base;
  promoción, lista, kit y cupón nunca se suman; el cupón solo baja productos a precio normal; nunca bajo el costo).

## Skills

El registro de skills (skills.sh) está bloqueado en la red de esta sesión, pero las skills oficiales de Supabase se
pueden traer de GitHub: quedan en el PR #59 `supabase` y `supabase-postgres-best-practices` (solo documentos, sin
scripts), para trabajar la base con las recomendaciones de Supabase. Ya estaban `find-skills`, `frontend-design`,
`web-design-guidelines` y las de Remotion.

## Qué sigue

1. Hecho el 17-dic con el sí de Luis: `sql/cupones_arreglos.sql` aplicado en la base real (migración
   `cupones_arreglos`), con prueba de fugas 100 de 100 y los mismos avisos de Supabase de antes; anotado en
   `DATABASE.md` (los tipos de `database.types.ts` no cambian: son un índice y un trigger). Falta unir el PR #59.
2. Hecho el 17-dic con el sí de Luis: `sql/indices_claves_foraneas_17dic.sql` aplicado (migración
   `indices_claves_foraneas_17dic`), con prueba de fugas 100 de 100 y el aviso de claves foráneas sin índice resuelto.
3. Unir en el orden de `docs/pendientes-pagina-web.md`; el #59 va después del #58.
4. Decidir si se hace el punto 4 (cupón de caja en la misma transacción de la venta) y el 5 (devoluciones).
