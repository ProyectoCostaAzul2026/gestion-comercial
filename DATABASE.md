# DATABASE.md — Ferreléctricos Costa Azul
> Documentación de la base de datos en Supabase (PostgreSQL)
> Proyecto: `qmeegynucijohagywdcr`
> Última actualización: 2026-12-16 (esquema web aplicado; ver nota 26)

---

## Índice
1. [Tablas](#tablas)
2. [Relaciones (Claves Foráneas)](#relaciones)
3. [Índices](#índices)
4. [RPCs (Funciones)](#rpcs)
5. [Políticas RLS](#políticas-rls)
6. [Triggers](#triggers)
7. [Esquema web (página pública)](#esquema-web-página-pública)

---

## Tablas

### `profiles`
Extiende `auth.users` de Supabase. Un registro por usuario autenticado.

| Columna | Tipo | Nullable | Default | Notas |
|---|---|---|---|---|
| id | uuid | NO | — | PK, referencia a auth.users |
| nombre_completo | varchar | NO | — | |
| rol | varchar | NO | — | `administrador` o `empleado` |
| telefono | varchar | YES | — | |
| email | varchar | YES | — | |
| salario_base | numeric | YES | — | Salario diario base |
| foto_url | text | YES | — | |
| activo | boolean | NO | true | |
| created_at | timestamptz | NO | now() | |

---

### `clientes`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — |
| telefono | varchar | YES | — |
| email | varchar | YES | — |
| nit_cc | varchar | YES | — |
| direccion | text | YES | — |
| notas | text | YES | — |
| es_cliente_generico | boolean | NO | false |
| activo | boolean | NO | true |
| created_at | timestamptz | NO | CURRENT_TIMESTAMP |

---

### `proveedores`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — |
| contacto | varchar | YES | — |
| telefono | varchar | YES | — |
| email | varchar | YES | — |
| direccion | text | YES | — |
| nit_ruc | varchar | YES | — |
| notas | text | YES | — |
| activo | boolean | NO | true |
| logo_url | text | YES | — |
| sitio_web | text | YES | — |

`logo_url` es el logo de la marca del proveedor, enlazado desde su web (se muestra completo sobre fondo blanco en la
tarjeta y el detalle); `sitio_web`, su página. Migración `imagenes_categorias_familias_logos_proveedores` (2026-11-06).

---

### `categorias_producto`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — | UNIQUE |
| descripcion | text | YES | — |
| created_at | timestamptz | NO | CURRENT_TIMESTAMP |
| imagen_url | text | YES | — |

`imagen_url`: imagen de la tarjeta de la categoría en Inventario, acorde a su nombre (si falta, la tarjeta usa la de un
producto).

---

### `productos`
| Columna | Tipo | Nullable | Default | Notas |
|---|---|---|---|---|
| id | uuid | NO | gen_random_uuid() | |
| nombre | varchar | NO | — | Índice GIN trgm |
| descripcion | text | YES | — | Índice GIN trgm |
| codigo | varchar | YES | — | UNIQUE. Si llega vacío, lo asigna `trg_asignar_codigo_producto`: 3 letras y consecutivo (ej. COD-0012) |
| categoria_id | uuid | YES | — | FK → categorias_producto |
| marca | varchar | YES | — | Índice GIN trgm |
| ubicacion | varchar | YES | — | |
| precio_venta | numeric | NO | — | Precio final al público: ya trae el IVA |
| precio_costo_base | numeric | YES | — | Calculado por trigger desde producto_proveedores |
| margen_calculado | numeric | YES | — | |
| tiene_iva | boolean | NO | true | |
| iva_incluido | boolean | NO | false | Se refiere al **costo** del proveedor; no cambia el precio de venta ni el IVA de la venta |
| porcentaje_iva | numeric | NO | 19 | |
| stock_bodega | int4 | NO | 0 | |
| stock_almacen | int4 | NO | 0 | |
| stock_actual | int4 | NO | 0 | Calculado: bodega + almacen (trigger) |
| stock_minimo | int4 | NO | 0 | |
| prioridad | int4 | NO | 3 | 1=Crítico … 5=Mínima |
| unidad_medida | varchar | YES | — | Ej: "50 mm", "1 Kg" |
| imagen_url | text | YES | — | |
| activo | boolean | NO | true | |
| vender_por_fraccion | boolean | NO | false | |
| medida_venta | varchar | YES | — | Ej: "metro", "kg" |
| cantidad_total_unidad | numeric | YES | — | |
| cantidad_minima_venta | numeric | YES | — | |
| precio_por_unidad_medida | numeric | YES | — | |
| remanente_fraccion | numeric | NO | 0 | |
| familia_id | uuid | YES | — | FK → producto_familias |
| caracteristica | text | YES | — | Característica dentro de la familia (ej: "PVC Presion") |
| orden_medida | int4 | YES | — | Orden manual dentro de su grupo de medidas; null = orden automático por tamaño |
| peso_unitario_g | numeric | YES | — | Peso de una unidad en gramos, solo informativo (vender y contar pesando); null = no se maneja por peso. CHECK: null o > 0 (`productos_peso_unitario_g_check`) |
| revisado_en | timestamptz | YES | — | Última revisión del producto por una persona (no cambia con las ventas). La pone solo `marcar_productos_revisados`; null = nunca revisado. Nota 44 |
| revisado_por | uuid | YES | — | FK → profiles (on delete set null). Quién hizo la última revisión. Nota 44 |
| por_completar | boolean | NO | false | Creado con el alta rápida de Nueva venta y le faltan datos. Lo apaga `trg_revisar_por_completar` cuando tiene categoría, familia y un proveedor con costo > 0 (ver nota 19) |
| web_publicar | boolean | NO | true | Se muestra en la página web. Solo lo cambia un administrador (`trg_proteger_campos_web`). Nota 26 |
| web_nombre | text | YES | — | Nombre para el público, con tildes; null = usa `nombre`. CHECK 1 a 200 caracteres. Nota 26 |
| web_destacado | boolean | NO | false | Destacado en el inicio de la web. Solo lo cambia un administrador. Nota 26 |
| created_at / updated_at | timestamptz | NO | now() | |

**Convención de nombres:** `nombre = "<producto_familias.nombre_base> - <caracteristica>"` (guion corto con un espacio a
cada lado) y `unidad_medida = "<medida> <Unidad>"` (la unidad es la última palabra y existe en `unidades_medida`).

**Índice único parcial:** `idx_productos_unicos_nombre_marca_medida` — no puede haber dos productos **activos** con el mismo
`lower(trim(nombre))` + marca + unidad_medida.

**Triggers:**
- `fn_sync_stock_actual` — actualiza `stock_actual = stock_bodega + stock_almacen`
- `fn_actualizar_precio_costo_base` — actualiza `precio_costo_base` con el costo del proveedor marcado `es_costo_base_manual` o, si no hay, el menor de `producto_proveedores`
- `fn_proteger_precios_productos` (`trg_proteger_precios_productos`, BEFORE UPDATE de `precio_venta` y
  `precio_por_unidad_medida`) — solo un administrador cambia precios de venta desde la app (roles `authenticated`/`anon`).
  Crear un producto con su precio sigue permitido, y quitar el precio por fracción (al apagarla) no cuenta como cambio
- `fn_registrar_historial_precios` (`trg_historial_precios`, AFTER UPDATE de los mismos campos) — guarda cada cambio de
  precio en `historial_precios`
- `fn_revisar_por_completar` (`trg_revisar_por_completar`, BEFORE UPDATE cuando `por_completar`) — lo pasa a false
  cuando el producto ya tiene `categoria_id`, `familia_id` y un proveedor con `precio_costo > 0`. Agregar el proveedor
  también lo dispara, porque `fn_actualizar_precio_costo_base` actualiza el producto
- `fn_asignar_codigo_producto` (`trg_asignar_codigo_producto`, BEFORE INSERT o UPDATE de `codigo`) — si el producto llega
  sin código (null o en blanco), le asigna el siguiente de su prefijo; al editar sin código conserva el que tenía. Ver
  Notas importantes (Código corto)
- `fn_proteger_campos_web` (`trg_proteger_campos_web`, BEFORE INSERT o UPDATE de `web_publicar` y `web_destacado`) —
  solo un administrador publica, saca o destaca un producto en la web (nota 26)
- `web_copia.tg_productos` (`trg_web_productos_insert`, `_update`, `_delete`, AFTER por sentencia) — copia al esquema web
  los grupos de medidas tocados; un error de la copia queda en `web_copia.errores` y no frena la operación (nota 26)

---

### `producto_familias`
Agrupa las variantes de un mismo producto (Característica + Medida + Marca).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre_base | text | NO | — |
| created_at | timestamptz | NO | now() |
| imagen_url | text | YES | — |

`imagen_url`: imagen de la tarjeta de la familia en Inventario (si falta, la tarjeta usa la de un producto).

**Grupo de medidas:** los productos de una familia con la misma `caracteristica` y `marca`, que solo cambian de
`unidad_medida` (ej. todas las medidas de "Tornillo - Drywall Negro"). No tiene tabla propia: la app lo arma con
`familia_id` + `caracteristica` + `marca` y ordena sus medidas por tamaño (`src/lib/escala-precios.ts`) o por
`productos.orden_medida` si se guardó un orden manual.

---

### `historial_precios`
Cada cambio de precio de venta de un producto: antes, después, quién y cuándo. Lo llenan el trigger
`trg_historial_precios` (precio de venta y por unidad de medida) y `guardar_precios_cantidad` (precios por cantidad);
solo lo leen los administradores (RLS) y nadie lo escribe directamente.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| producto_id | uuid | NO | — | FK → productos (on delete cascade) |
| campo | varchar | NO | — | `precio_venta`, `precio_por_unidad_medida` o `precio_cantidad` |
| precio_anterior | numeric | YES | — | En `precio_cantidad`, null si el tramo es nuevo |
| precio_nuevo | numeric | YES | — | En `precio_cantidad`, null si el tramo se quitó |
| origen | varchar | NO | producto | `producto` (formulario o SQL), `escala` (escala de precios del grupo), `recepcion` (precios aprobados en una recepción de mercancía) o `grupo` (precios por cantidad guardados desde un grupo; la app aún no lo usa) |
| usuario_id | uuid | YES | — | FK → profiles (on delete set null); null si el cambio se hizo por SQL |
| created_at | timestamptz | NO | now() | |
| cantidad_minima | int4 | YES | — | Solo en `precio_cantidad`: la cantidad mínima del tramo que cambió |

---

### `precios_cantidad`
Precios por cantidad de un producto: desde `cantidad_minima` unidades, cada unidad vale `precio_unitario` (ej. desde 100
tornillos, $250 c/u). Hasta 5 por producto. La leen todos los usuarios con sesión y solo la escribe
`guardar_precios_cantidad` (administrador). Reglas en Notas importantes (Precios por cantidad).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| producto_id | uuid | NO | — | FK → productos (on delete cascade) |
| cantidad_minima | int4 | NO | — | Desde cuántas unidades aplica. CHECK ≥ 2 |
| precio_unitario | numeric(12,2) | NO | — | Precio de cada unidad desde esa cantidad. CHECK > 0 |
| created_at | timestamptz | NO | now() | |

UNIQUE (`producto_id`, `cantidad_minima`): `precios_cantidad_producto_cantidad_key`.

---

### `promociones`
Promociones con fecha (nota 30): un precio especial para una lista de productos entre `desde` y `hasta`. Las leen todos
los usuarios con sesión y solo las escriben `guardar_promocion` y `eliminar_promocion` (administrador).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar(80) | NO | — | Lo ve el cliente (caja, cotización y tienda). CHECK 1 a 80 letras |
| descuento_pct | numeric(5,2) | YES | — | Porcentaje para los productos sin precio fijo. CHECK > 0 y ≤ 90 |
| desde | timestamptz | NO | — | Desde cuándo vale (incluido) |
| hasta | timestamptz | NO | — | Hasta cuándo vale (excluido). CHECK `hasta > desde` |
| activa | boolean | NO | true | Pausada = no se cobra aunque esté entre las fechas |
| creado_por | uuid | YES | — | FK → profiles (on delete set null) |
| created_at, updated_at | timestamptz | NO | now() | |

### `promocion_productos`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| promocion_id | uuid | NO | — | FK → promociones (on delete cascade) |
| producto_id | uuid | NO | — | FK → productos (on delete cascade) |
| precio | numeric(14,2) | YES | — | Precio fijo en la promoción; null = usa `descuento_pct`. CHECK > 0 |

PK (`promocion_id`, `producto_id`); índice por `producto_id`.

---

### `listas_precios`
Listas de precios para clientes frecuentes (nota 31). Las leen todos los usuarios con sesión y solo las escriben
`guardar_lista_precios` y `eliminar_lista_precios` (administrador).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | text | NO | — | 1 a 80 letras |
| descuento_pct | numeric(5,2) | YES | — | Porcentaje para los productos sin precio propio; null = solo los productos con precio. CHECK > 0 y ≤ 50 |
| activa | boolean | NO | true | Pausada no se cobra ni se puede asignar |
| notas | text | YES | — | Máximo 500 letras |
| creado_por | uuid | YES | — | FK → profiles (on delete set null) |
| created_at | timestamptz | NO | now() |
| updated_at | timestamptz | NO | now() |

### `lista_precio_productos`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| lista_id | uuid | NO | — | FK → listas_precios (on delete cascade) |
| producto_id | uuid | NO | — | FK → productos (on delete cascade) |
| precio | numeric(14,2) | NO | — | Precio fijo en la lista (manda sobre el porcentaje). CHECK > 0 |

PK (`lista_id`, `producto_id`); índice por `producto_id`.

### `cliente_listas`
La lista de cada cliente (como mucho una). Solo la escribe `asignar_lista_cliente` (administrador).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| cliente_id | uuid | NO | — | PK, FK → clientes (on delete cascade) |
| lista_id | uuid | NO | — | FK → listas_precios (on delete cascade) |
| asignado_por | uuid | YES | — | FK → profiles (on delete set null) |
| asignado_en | timestamptz | NO | now() |

### `kits`
Productos que se venden juntos (nota 32). Los leen todos los usuarios con sesión y solo los escriben `guardar_kit` y
`eliminar_kit` (administrador). No tienen precio propio; pueden tener un descuento si se llevan completos (nota 33).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | text | NO | — | 1 a 80 letras |
| slug | text | NO | — | Único. Dirección en la tienda, sale del nombre (con `-2`, `-3` si se repite) |
| descripcion | text | YES | — | Máximo 1000 letras; se ve en la tienda |
| imagen_url | text | YES | — | Solo `https://`, máximo 500 |
| activo | boolean | NO | true | Pausado no aparece en caja ni en la tienda |
| publicado_web | boolean | NO | false | Se copia a `web.kits` |
| orden | integer | NO | 0 |
| descuento_pct | numeric(4,1) | NO | 0 | 0 a 10. Solo con el kit completo (nota 33, pendiente) |
| banner | boolean | NO | false | Sale como banner en la portada de la tienda (nota 33, pendiente) |
| creado_por | uuid | YES | — | FK → profiles (on delete set null) |
| created_at | timestamptz | NO | now() |
| updated_at | timestamptz | NO | now() |

### `kit_productos`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| kit_id | uuid | NO | — | FK → kits (on delete cascade) |
| producto_id | uuid | NO | — | FK → productos (on delete cascade) |
| cantidad | integer | NO | — | 1 a 999 unidades |
| orden | integer | NO | 0 |

PK (`kit_id`, `producto_id`); índice por `producto_id`.

---

### `unidades_medida`
Catálogo de unidades que se ofrecen al crear productos y familias (se administra desde Configuración).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — | UNIQUE |
| orden | int4 | NO | 0 |
| activo | boolean | NO | true |
| created_at | timestamptz | NO | now() |

---

### `producto_proveedores`
Relación muchos-a-muchos entre productos y proveedores.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| producto_id | uuid | NO | — | FK → productos |
| proveedor_id | uuid | NO | — | FK → proveedores |
| precio_costo | numeric | NO | — | |
| referencia_proveedor | varchar | YES | — | |
| notas | text | YES | — | |
| es_proveedor_principal | boolean | NO | false | |
| es_costo_base_manual | boolean | NO | false | Si está marcado, su costo es el costo base del producto |
| created_at | timestamptz | NO | now() | |

**Índices únicos:** `(producto_id, proveedor_id)` y `idx_un_costo_base_manual_por_producto` (solo un costo base manual por producto)

---

### `ventas`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| numero_ticket | int4 | NO | — | UNIQUE por fecha |
| fecha | date | NO | — | |
| hora | time | NO | — | |
| empleado_id | uuid | NO | — | FK → profiles |
| cliente_id | uuid | YES | — | FK → clientes |
| tipo_pago | varchar | NO | — | efectivo/nequi/daviplata/tarjeta/mixto/credito |
| subtotal | numeric | NO | 0 | Sin descuentos |
| descuento_global | numeric | NO | 0 | |
| descuento_habilitado | boolean | NO | false | |
| descuento_tipo | varchar | YES | — | por_producto/total/manual |
| descuento_total_porcentaje | numeric | NO | 0 | |
| total_descuentos | numeric | NO | 0 | Descuentos por producto + global (porcentaje o total editado a mano) |
| total_iva | numeric | NO | 0 | Informativo: IVA contenido en los productos vendidos; no se suma al total |
| total | numeric | NO | 0 | |
| total_redondeado | numeric | YES | — | |
| factura_electronica | boolean | NO | false | |
| observaciones | text | YES | — | |
| estado | varchar | NO | completada | completada/modificada/anulada/credito |
| motivo_anulacion | text | YES | — | |
| anulada_por | uuid | YES | — | FK → profiles |
| monto_devolucion | numeric | YES | — | |
| created_at | timestamptz | NO | now() | |

**Índices únicos:** `(numero_ticket, fecha)`, `(fecha, numero_ticket)`

---

### `venta_items`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_id | uuid | NO | — | FK → ventas |
| producto_id | uuid | YES | — | FK → productos |
| nombre_producto | varchar | NO | — | Snapshot del nombre |
| precio_unitario | numeric | NO | — | |
| iva_unitario | numeric | NO | 0 | Informativo: IVA contenido en `precio_unitario` (0 en líneas fraccionadas) |
| cantidad | int4 | NO | — | |
| descuento_linea | numeric | NO | 0 | |
| subtotal_linea | numeric | NO | — | |
| es_fraccionado | boolean | NO | false | |
| cantidad_fraccion | numeric | YES | — | |
| descuento_habilitado | boolean | NO | false | |
| descuento_porcentaje | numeric | NO | 0 | |
| costo_unitario | numeric | YES | — | Snapshot del costo al momento de venta |
| precio_cantidad_desde | int4 | YES | — | Si la línea se cobró con precio por cantidad, la cantidad mínima del tramo aplicado; null = precio normal |
| promocion_id | uuid | YES | — | FK → promociones (on delete set null). La promoción con la que se cobró la línea (nota 30) |
| lista_precio_id | uuid | YES | — | FK → listas_precios (on delete set null). La lista con la que se cobró la línea (nota 31) |
| kit_id | uuid | YES | — | FK → kits (on delete set null). Kit completo con descuento del que hizo parte la línea (nota 33, pendiente) |

---

### `venta_pagos`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_id | uuid | NO | — | FK → ventas |
| metodo | varchar | NO | — | efectivo/nequi/daviplata/tarjeta |
| monto | numeric | NO | — | |
| monto_recibido | numeric | YES | — | |
| vueltas | numeric | YES | — | |

---

### `venta_servicios`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_id | uuid | NO | — | FK → ventas |
| servicio_id | uuid | YES | — | FK → servicios |
| nombre_servicio | varchar | NO | — | |
| precio_aplicado | numeric | NO | — | |

---

### `servicios`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — | |
| descripcion | text | YES | — | |
| precio | numeric | NO | — | |
| activo | boolean | NO | true | |

---

### `ventas_credito`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_id | uuid | NO | — | FK → ventas, UNIQUE |
| cliente_id | uuid | NO | — | FK → clientes |
| monto_original | numeric | NO | — | |
| saldo_pendiente | numeric | NO | — | |
| fecha_pago_programada | date | YES | — | |
| estado | varchar | NO | pendiente | pendiente/parcial/pagado/anulado (`anulado`: la venta se anuló o se devolvió completa; saldo 0) |
| notas | text | YES | — | |
| created_at | timestamptz | NO | now() | |
| updated_at | timestamptz | NO | now() | |

---

### `abonos_credito`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_credito_id | uuid | NO | — | FK → ventas_credito |
| monto | numeric | NO | — | |
| fuentes | jsonb | NO | '[]' | Array de {fuente, monto} |
| observaciones | text | YES | — | |
| registrado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `devoluciones`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| venta_id | uuid | NO | — | FK → ventas |
| tipo | varchar | NO | — | total/parcial/cambio (`anular_venta` también registra una `total`) |
| observacion | text | YES | — | |
| monto_devuelto | numeric | NO | 0 | Dinero devuelto al cliente (en un cambio, la diferencia a su favor). Solo dinero: en una venta a crédito, lo descontado de la deuda va en `ajuste_credito` |
| monto_cobrado | numeric | NO | 0 | Diferencia cobrada al cliente en caja en un cambio |
| ajuste_credito | numeric | NO | 0 | Cambio en la deuda de una venta a crédito: negativo si la bajó, positivo si la subió |
| registrado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `devolucion_items`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| devolucion_id | uuid | NO | — | FK → devoluciones |
| venta_item_id | uuid | YES | — | FK → venta_items |
| producto_id | uuid | YES | — | FK → productos |
| nombre_producto | varchar | NO | — | |
| cantidad | int4 | NO | — | Unidades devueltas (1 en las líneas fraccionadas) |
| cantidad_fraccion | numeric | YES | — | Fracción devuelta de una línea fraccionada, en su medida de venta (null en las demás) |
| precio_unitario | numeric | NO | — | `venta_items.precio_unitario` de la línea |
| subtotal_devuelto | numeric | NO | — | Parte del total pagado que corresponde a lo devuelto (antes de redondear la devolución) |

---

### `garantias`
Productos enviados a garantía al proveedor (no regresan al inventario hasta confirmar).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| producto_id | uuid | YES | — | FK → productos |
| proveedor_id | uuid | YES | — | FK → proveedores |
| nombre_producto | text | NO | — | Snapshot |
| cantidad | int4 | NO | 1 | |
| observaciones | text | YES | — | |
| estado | text | NO | pendiente | pendiente/recibida |
| stock_destino | text | YES | almacen | almacen/bodega |
| devolucion_id | uuid | YES | — | FK → devoluciones |
| venta_id | uuid | YES | — | FK → ventas |
| fecha_registro | date | NO | hoy (Bogotá) | |
| fecha_recibida | date | YES | — | |
| registrado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | YES | now() | |

---

### `movimientos_inventario`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| producto_id | uuid | NO | — | FK → productos |
| tipo | varchar | NO | — | entrada/venta/devolucion/ajuste/traslado. La recepción de mercancía deja `entrada` (o `ajuste` si el conteo se corrige hacia abajo) con `referencia_tipo` = `recepcion` y `referencia_id` = la recepción |
| cantidad | int4 | NO | — | |
| stock_anterior | int4 | NO | — | |
| stock_nuevo | int4 | NO | — | |
| referencia_id | uuid | YES | — | |
| referencia_tipo | varchar | YES | — | |
| empleado_id | uuid | YES | — | FK → profiles |
| notas | text | YES | — | |
| created_at | timestamptz | NO | now() | |

---

### `facturas_proveedor`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| proveedor_id | uuid | NO | — | FK → proveedores |
| numero_factura | varchar | YES | — | |
| fecha_emision | date | NO | — | |
| fecha_vencimiento | date | YES | — | |
| monto_total | numeric(12,2) | NO | — | |
| monto_pagado | numeric(12,2) | NO | 0 | |
| saldo_pendiente | numeric(12,2) | NO | — | |
| estado | varchar | NO | pendiente | pendiente/parcial/pagada |
| notas | text | YES | — | |

---

### `pagos_factura_proveedor`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| factura_id | uuid | NO | — | FK → facturas_proveedor |
| monto | numeric | NO | — | |
| metodo_pago | varchar | NO | — | |
| fecha_pago | date | NO | — | |
| registrado_por | uuid | YES | — | FK → profiles |
| observaciones | text | YES | — | |

---

### `pagos_programados_proveedor`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| factura_id | uuid | NO | — | FK → facturas_proveedor |
| monto | numeric | NO | — | |
| fecha_programada | date | NO | — | |
| nota | text | YES | — | |
| pagado | boolean | NO | false | |

---

### `recepciones`
Recepción de mercancía de una factura de proveedor (una por factura). La abre un administrador con `crear_recepcion`, que
también crea la factura en `facturas_proveedor`. `numero_factura` y `fecha_factura` se copian de la factura porque los
empleados no leen `facturas_proveedor` (totales y pagos). La leen todos los usuarios con sesión y solo la escriben las RPC
de recepción.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| factura_id | uuid | NO | — | FK → facturas_proveedor (on delete restrict). UNIQUE: una recepción por factura |
| proveedor_id | uuid | NO | — | FK → proveedores (on delete restrict) |
| numero_factura | varchar(100) | YES | — | Copia de la factura |
| fecha_factura | date | NO | — | Copia de la factura |
| costos_con_iva | boolean | NO | false | Si los costos de los renglones vienen con IVA |
| estado | varchar(20) | NO | abierta | `abierta`, `reclamacion` (cerrada con diferencias, hasta marcarla resuelta) o `cerrada` |
| precios_aprobados_at | timestamptz | YES | — | Última aprobación de costos y precios |
| nota_cierre | text | YES | — | Nota de reclamación o devolución (obligatoria si hubo diferencias) |
| nota_resolucion | text | YES | — | Cómo se resolvió la reclamación |
| creada_por | uuid | YES | — | FK → profiles (on delete set null) |
| cerrada_por | uuid | YES | — | FK → profiles (on delete set null) |
| cerrada_at | timestamptz | YES | — | |
| resuelta_at | timestamptz | YES | — | |
| created_at | timestamptz | NO | now() | |
| adjuntos | jsonb | NO | '[]' | Fotos o PDF de la factura del proveedor, máximo 10: `[{ruta, nombre, tipo, peso, por, en}]`. Los archivos van en el bucket privado `facturas` (`recepciones/<id>/`). Solo los escriben `adjuntar_archivo_recepcion(p_recepcion_id, p_ruta, p_nombre, p_tipo, p_peso)` y `quitar_archivo_recepcion(p_recepcion_id, p_ruta)`: adjunta cualquiera con sesión activa mientras esté abierta (cerrada, el administrador); quita el administrador o quien subió el archivo con la recepción abierta. Migración `sql/recepcion_adjuntos_factura.sql` |
| factura_electronica | jsonb | YES | — | Lo que se leyó de la factura electrónica (XML de la DIAN) o, a futuro, de una foto con IA al abrir la recepción con `importar_factura_recepcion`: `{origen: 'xml'\|'ia', cufe, numero, nit, subtotal, iva, cargos, descuentos, total, renglones: [{linea, descripcion, referencia, codigo_estandar, marca, cantidad, unidad, costo, iva}]}`. Máximo 256 KB. Con él se llena el formulario del producto nuevo (IVA y marca). Null si se abrió a mano. Migración `sql/recepcion_factura_electronica.sql` |

---

### `recepcion_items`
Renglones de una recepción. Sin `producto_id`, el renglón queda pendiente (un producto que no existe) con la descripción
de la factura. La leen todos los usuarios con sesión y solo la escriben las RPC de recepción.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| recepcion_id | uuid | NO | — | FK → recepciones (on delete cascade) |
| producto_id | uuid | YES | — | FK → productos (on delete restrict); null = pendiente. No se repite en la misma recepción |
| descripcion | text | NO | — | Nombre y medida del producto, o la descripción de la factura si está pendiente |
| referencia | varchar(100) | YES | — | Referencia del proveedor |
| cantidad_facturada | int4 | NO | — | Mayor que 0 |
| costo_unitario | numeric(12,2) | NO | — | Como viene en la factura (con o sin IVA según `recepciones.costos_con_iva`); 0 = bonificación |
| cantidad_contada | int4 | YES | — | null = sin contar |
| cantidad_averiada | int4 | NO | 0 | De las contadas; no entran al inventario |
| cantidad_almacen | int4 | NO | 0 | De las buenas (contadas − averiadas), cuántas van al almacén; el resto, a la bodega. CHECK >= 0 |
| ingresado_bodega | int4 | NO | 0 | Lo que ya entró a la bodega. CHECK >= 0 |
| ingresado_almacen | int4 | NO | 0 | Lo que ya entró al almacén. CHECK >= 0 |
| stock_ingresado | int4 | NO | 0 | Lo que ya entró al inventario (contadas menos averiadas) = `ingresado_bodega + ingresado_almacen` |
| contado_por | uuid | YES | — | FK → profiles (on delete set null); quien contó o corrigió por última vez |
| contado_at | timestamptz | YES | — | |
| precio_aprobado | numeric(12,2) | YES | — | Precio de venta aprobado; vuelve a null si cambian el producto o el costo del renglón. Sin él, el renglón no se puede contar |
| created_at | timestamptz | NO | now() | |

---

### `gastos`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| fecha | date | NO | — | |
| concepto | varchar | NO | — | |
| categoria_gasto | varchar | YES | — | |
| monto | numeric | NO | — | |
| metodo_pago | varchar | NO | — | |
| proveedor_id | uuid | YES | — | FK → proveedores |
| notas | text | YES | — | |
| registrado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `categorias_gasto`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| nombre | varchar | NO | — | UNIQUE |
| activo | boolean | NO | true | |
| created_at | timestamptz | NO | now() | |

---

### `nominas`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| empleado_id | uuid | NO | — | FK → profiles |
| periodo_inicio | date | NO | — | |
| periodo_fin | date | NO | — | |
| salario_base | numeric | NO | — | |
| horas_trabajadas | numeric | YES | — | |
| bonificaciones | numeric | NO | 0 | |
| concepto_bonificacion | text | YES | — | |
| deducciones | numeric | NO | 0 | |
| concepto_deduccion | text | YES | — | |
| total_pago | numeric | NO | — | |
| fecha_pago | date | NO | — | |
| estado | varchar | NO | pagada | |
| notas | text | YES | — | |

---

### `horario_laboral`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| empleado_id | uuid | NO | — | FK → profiles |
| dia_semana | varchar | NO | — | lunes/martes/…/domingo |
| hora_inicio | time | NO | — | |
| hora_fin | time | NO | — | |
| activo | boolean | NO | true | |

---

### `permisos_empleado`
Días que un empleado no asiste (permiso). El empleado lo saca para sí mismo desde hoy; el administrador lo registra para
cualquiera. Los administradores ven la alerta en el Inicio (permisos de hoy a 7 días) y el día queda marcado en Horario.
Migración `mejoras_inventario_recepcion_horario` (2026-11-07).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| empleado_id | uuid | NO | — | FK → profiles (on delete cascade) |
| fecha | date | NO | — | Día que no asiste. UNIQUE (empleado_id, fecha) |
| motivo | text | YES | — | Hasta 300 caracteres |
| creado_por | uuid | YES | auth.uid() | FK → profiles (on delete set null); debe ser quien lo crea |
| created_at | timestamptz | NO | now() | |

---

### `retiros`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| fecha | date | NO | — | |
| monto | numeric | NO | — | |
| origen | varchar | NO | — | |
| observaciones | text | YES | — | |
| registrado_por | uuid | YES | — | FK → profiles |
| realizado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `movimientos_caja`
| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| fecha | date | NO | — | |
| hora | time | NO | — | |
| tipo_movimiento | varchar | NO | — | ingreso/egreso/gasto/retiro/nomina/pago_proveedor/transferencia_caja_mayor |
| origen_destino | varchar | NO | — | efectivo/caja_menor/caja_mayor/nequi/daviplata/tarjeta/credito |
| monto | numeric | NO | — | |
| referencia_id | uuid | YES | — | |
| referencia_tipo | varchar | YES | — | venta/venta_credito/devolucion/cambio/gasto/nomina/retiro/arqueo/factura_proveedor/abono_credito/transferencia (llegada)/transferencia_salida (salida) |
| empleado_id | uuid | YES | — | FK → profiles |
| observaciones | text | YES | — | |
| created_at | timestamptz | NO | now() | |

---

### `movimiento_fuentes`
Detalle de fuentes cuando un movimiento es mixto.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| movimiento_id | uuid | NO | — | FK → movimientos_caja |
| fuente | varchar | NO | — | efectivo/nequi/daviplata/tarjeta/caja_mayor |
| monto | numeric | NO | — | |

---

### `saldos_medios_pago`
Saldo acumulado por medio de pago (efectivo, nequi, daviplata, tarjeta, credito, caja_mayor).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| medio | varchar | NO | — | UNIQUE |
| saldo_acumulado | numeric | NO | 0 | |
| updated_at | timestamptz | NO | now() | |

---

### `caja_mayor`
Registro único (singleton) del saldo de caja mayor. Desde el 2026-11-18 es una copia: el saldo de verdad es
`saldos_medios_pago` medio `caja_mayor`, y el trigger `trg_sincronizar_caja_mayor` lo copia aquí.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| saldo_actual | numeric | NO | 0 | |
| updated_at | timestamptz | NO | CURRENT_TIMESTAMP | |

---

### `caja_menor`
Registro diario de apertura/cierre de caja menor.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| fecha | date | NO | — | UNIQUE |
| monto_base | numeric | NO | — | |
| ingresos_efectivo | numeric | NO | 0 | |
| egresos_efectivo | numeric | NO | 0 | |
| saldo_calculado | numeric | NO | — | |
| transferido_caja_mayor | numeric | NO | 0 | |
| saldo_real | numeric | YES | — | |
| diferencia | numeric | YES | — | |
| cerrada | boolean | NO | false | |
| registrado_por | uuid | YES | — | FK → profiles |
| notas | text | YES | — | |
| created_at | timestamptz | NO | CURRENT_TIMESTAMP | |

---

### `arqueo_caja`
Cierre diario de caja con conteo físico.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| fecha | date | NO | — | UNIQUE |
| ingresos_efectivo | numeric | NO | 0 | |
| egresos_efectivo | numeric | NO | 0 | |
| saldo_sistema | numeric | NO | 0 | |
| total_contado_base | numeric | NO | 0 | Monto fijo de caja menor |
| total_contado_sobrante | numeric | NO | 0 | |
| diferencia | numeric | NO | 0 | |
| observacion_diferencia | text | YES | — | |
| transferido_caja_mayor | numeric | NO | 0 | |
| registrado_por | uuid | YES | — | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `arqueo_detalle`
Detalle de billetes/monedas contados en el arqueo.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| arqueo_id | uuid | NO | — | FK → arqueo_caja |
| tipo | varchar | NO | — | base/sobrante |
| denominacion | int4 | NO | — | Valor del billete/moneda |
| es_moneda | boolean | NO | false | |
| cantidad | int4 | NO | 0 | |
| subtotal | numeric | NO | 0 | |

---

### `fondos_denominaciones`
Configuración de denominaciones para el arqueo.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| tipo | varchar | NO | — | billete/moneda |
| denominacion | int4 | NO | — | |
| activo | boolean | NO | true | |

**Índice único:** `(tipo, denominacion)`

---

### `conteo_billetes`
Conteo de billetes asociado a caja_menor.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| caja_menor_id | uuid | NO | — | FK → caja_menor |
| denominacion | numeric | NO | — | |
| tipo | varchar | NO | — | billete/moneda |
| cantidad | int4 | NO | 0 | |
| subtotal | numeric | NO | — | |

---

### `tareas_plantillas`
Tareas que el administrador guarda para volver a crear con un toque (no se repiten solas).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| titulo | text | NO | — | 1 a 200 caracteres |
| descripcion | text | YES | — | hasta 2000 |
| prioridad | text | NO | 'media' | alta/media/baja |
| asignado_a | uuid | YES | — | FK → profiles (null: libre) |
| veces_usada | integer | NO | 0 | |
| creado_por | uuid | NO | auth.uid() | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `busquedas_sin_resultado`
> Migración `web_busquedas_y_demanda` (SQL en `sql/web_busquedas_y_demanda.sql`), pendiente de aplicar en la base real.
> Solo la llena `web_copia.recibir_busqueda()` (buzón `web.busquedas`).

| Columna | Tipo | Nullable | Default | Notas |
|---|---|---|---|---|
| id | uuid | NO | gen_random_uuid() | |
| texto | text | NO | — | único; búsqueda normalizada (minúsculas, sin tildes, espacios simples), 2 a 80 caracteres |
| ejemplo | text | NO | — | una forma escrita tal como llegó, para mostrar |
| veces | integer | NO | 1 | |
| primera, ultima | timestamptz | NO | now() | |
| estado | text | NO | 'pendiente' | `pendiente`, `resuelta`, `ignorada` |
| nota | text | YES | — | hasta 300 caracteres |
| revisada_por | uuid | YES | — | FK → profiles (on delete set null) |
| revisada_en | timestamptz | YES | — | |

RLS: solo el administrador lee. Nadie escribe directo: `marcar_busqueda(p_id, p_estado, p_nota)` (SECURITY DEFINER,
solo administrador) cambia el estado y la nota. No guarda quién buscó, su IP ni la hora de cada búsqueda.
`agotados_mas_pedidos(p_dias)` (SECURITY INVOKER, solo administrador, 7 a 365 días, por defecto 90) devuelve hasta 60
productos activos con existencias en o por debajo del mínimo que se pidieron en la página o se vendieron en el mostrador
en ese periodo, ordenados por pedidos web y luego por unidades.

---

### `pedidos_web`
> Migración `web_etapa5_pedidos`, aplicada el 2026-12-16. Solo la llena `web_copia.recibir_pedido()` (buzón `web.pedidos`).

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| codigo | text | NO | — | único, `W-` y 5 caracteres sin 0, O, 1, I |
| tipo | text | NO | — | `pedido`, `cotizacion` |
| estado | text | NO | 'recibido' | `recibido`, `aceptado`, `alistamiento`, `listo`, `entregado`, `cancelado`, `cotizada`, `venta_anulada` |
| entrega | text | NO | 'recoger' | `recoger`, `domicilio` |
| nombre, telefono | text | NO | — | teléfono de 10 dígitos |
| empresa, correo | text | YES | — | solo cotización |
| direccion, barrio | text | YES | — | solo domicilio |
| notas | text | YES | — | |
| zona_hasta_km | numeric | YES | — | zona de domicilio (calculada si el cliente compartió su ubicación) |
| cliente_lat, cliente_lng | numeric | YES | — | ubicación que compartió el cliente, 6 decimales; solo domicilio (nota 28) |
| distancia_km | numeric | YES | — | línea recta del local al cliente, 2 decimales (nota 28) |
| zona_por | text | YES | — | `ubicacion` o `manual`; solo domicilio (nota 28) |
| costo_domicilio | numeric | NO | 0 | |
| subtotal, total | numeric | NO | — | recalculados con `web.catalogo` |
| total_cliente | numeric | YES | — | lo que vio el cliente, para avisar diferencias |
| items | jsonb | NO | — | `[{producto_id, codigo, nombre, medida, modo (unidad o fraccion), unidad, cantidad, precio, total}]` |
| autoriza_datos | boolean | NO | — | siempre true |
| texto_autorizacion | text | NO | — | texto que aceptó |
| motivo | text | YES | — | de la cancelación |
| venta_id | uuid | YES | — | FK → ventas (on delete set null) |
| historial | jsonb | NO | '[]' | `[{estado, por, en, motivo}]` |
| creado_en, actualizado_en | timestamptz | NO | now() | |

RLS: el administrador ve todo; el empleado activo ve los de tipo `pedido` en `aceptado`, `alistamiento`, `listo` y
`entregado`. Nadie escribe directo: `cambiar_estado_pedido_web(p_id, p_estado, p_motivo)` mueve el estado (recibido →
aceptado, cancelado o cotizada; cotizada → aceptado o cancelado; aceptado → alistamiento, listo o cancelado;
alistamiento → listo o cancelado; listo → entregado o cancelado; venta_anulada → aceptado, que suelta la venta
anulada, o cancelado). Aceptar, cancelar (con motivo) y marcar cotizada son
del administrador; el empleado solo alista, marca listo o entregado. `registrar_venta_pedido_web(p_id, p_venta_id)`
deja el pedido entregado y unido a una venta no anulada que no esté en otro pedido. Ambas SECURITY DEFINER, solo
`authenticated` y `service_role`. Al anular una venta, el trigger `trg_pedido_web_venta_anulada` (sobre `ventas`,
función `fn_pedido_web_venta_anulada`) pasa su pedido web a `venta_anulada` y lo anota en el historial
(`sql/pedido_web_venta_anulada.sql`).

### `tareas`
Hoja de tareas. Solo el administrador crea, edita y borra; quien puede verla la marca hecha con `marcar_tarea`.

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| id | uuid | NO | gen_random_uuid() |
| titulo | text | NO | — | 1 a 200 caracteres |
| descripcion | text | YES | — | |
| prioridad | text | NO | 'media' | alta/media/baja |
| asignado_a | uuid | YES | — | FK → profiles (null: libre para cualquiera) |
| fecha_limite | date | YES | — | |
| estado | text | NO | 'pendiente' | pendiente/hecha (hecha ⇔ hecha_en no nulo) |
| hecha_por | uuid | YES | — | FK → profiles |
| hecha_en | timestamptz | YES | — | |
| nota | text | YES | — | hasta 500 |
| plantilla_id | uuid | YES | — | FK → tareas_plantillas |
| creado_por | uuid | NO | auth.uid() | FK → profiles |
| created_at | timestamptz | NO | now() | |

---

### `configuracion_negocio`
Singleton (un solo registro).

| Columna | Tipo | Default | Notas |
|---|---|---|---|
| id | uuid | gen_random_uuid() | |
| nombre | varchar | 'Mi Negocio' | |
| nit | varchar | null | |
| direccion | text | null | |
| telefono | varchar | null | |
| email | varchar | null | |
| ciudad | varchar | null | |
| regimen | varchar | 'Régimen Simplificado' | |
| mensaje_pie | text | 'Gracias por su compra' | |
| logo_url | text | null | |
| monto_base_caja_menor | numeric | 300000 | Monto fijo de apertura |
| monto_inicial_monedas | numeric | 400000 | |
| monto_inicial_sencillo | numeric | 800000 | |
| max_descuento_porcentaje | numeric | 0.10 | 10% |
| whatsapp_negocio | varchar | null | |
| margen_default | numeric | 0.40 | 40% |
| bonos_ventas | jsonb | `{"equipo": [], "individual": []}` | Topes de bonos por ventas (nota 25) |
| horario_atencion | text | null | Horario que muestra la página web (nota 26) |
| redes_sociales | jsonb | `{}` | Enlaces a redes que muestra la web, ej. `{"facebook": "https://..."}` (nota 26) |
| web_horario | jsonb | null | Horario de la tienda por días: `{"lunes_sabado": {"abre","cierra"}, "domingo_festivo": {...} o null}` (nota 27) |
| web_domicilios | jsonb | `[]` | Zonas de domicilio `[{"hasta_km","costo","minimo"}]`; vacía = sin domicilio (nota 27) |
| web_url | text | null | Dirección de la tienda para el botón del sistema; solo `https://`. No se copia a la web (nota 27) |
| web_ubicacion | jsonb | null | Ubicación del local `{"lat","lng"}` para calcular la zona de domicilio (nota 28) |
| web_aviso | jsonb | null | Franja de aviso de la tienda `{mensaje, enlace, tono, desde, hasta, activo}` (nota 29) |
| web_banners | jsonb | `[]` | Banners de la portada, en orden, hasta 6 (nota 29) |
| web_dias_especiales | jsonb | `[]` | Días con otro horario o cerrados `[{fecha, abre, cierra, nota}]`, hasta 60 (nota 29) |
| web_categorias | jsonb | `[]` | Orden de categorías en la tienda y cuáles van en portada `[{id, portada}]` (nota 29) |
| updated_at | timestamptz | now() | |

### `ventas_en_curso`
Ventas sin registrar que se guardan: ventas paralelas (hasta 3 por vendedor), borradores y ventas pasadas a otro
vendedor (nota 25). Al registrar la venta la fila se borra.

| Columna | Tipo | Nullable | Default | Notas |
|---|---|---|---|---|
| id | uuid | NO | gen_random_uuid() | PK (lo genera la app) |
| vendedor_id | uuid | NO | — | FK → profiles (on delete cascade). Dueño actual |
| datos | jsonb | NO | '{}' | Estado de la pantalla de Nueva venta (`EstadoVenta`) |
| cliente_nombre | text | YES | — | Para mostrarla en listas y avisos |
| lineas | int4 | NO | 0 | |
| total | numeric(14,2) | NO | 0 | |
| estado | text | NO | 'abierta' | abierta / borrador / transferida |
| transferida_por | uuid | YES | — | FK → profiles (on delete set null) |
| transferida_en | timestamptz | YES | — | |
| nota | text | YES | — | "Rechazada por …" / "No la aceptó a tiempo …" (la app la limpia al avisar) |
| creado_en | timestamptz | NO | now() | |
| actualizado_en | timestamptz | NO | now() | Último cambio: cuenta para pasar a borrador |
| borrador_desde | timestamptz | YES | — | |

---

### `suscripciones_push`
> Migraciones `avisos_pedidos_web` y `avisos_claves_en_vault` (SQL en `sql/avisos_pedidos_web.sql`), aplicadas el 2026-12-17.

Aparatos con avisos de pedidos nuevos activados (Web Push, gratis). Cada usuario ve y borra solo las suyas (RLS); se
escriben con `guardar_suscripcion_push` y `quitar_suscripcion_push`. `anon` no tiene acceso.

| Columna | Tipo | Nullable | Default | Notas |
|---|---|---|---|---|
| id | uuid | NO | gen_random_uuid() | PK |
| usuario_id | uuid | NO | — | FK → profiles (on delete cascade) |
| endpoint | text | NO | — | Único. Dirección del servicio de avisos del navegador (solo https) |
| p256dh | text | NO | — | Clave pública del navegador |
| auth | text | NO | — | Secreto del navegador |
| dispositivo | text | YES | — | "Android, Chrome", para reconocerlo |
| creado_en | timestamptz | NO | now() | |
| ultimo_aviso | timestamptz | YES | — | Último aviso entregado |

---

## Relaciones

```
profiles ──────────────────────── ventas (empleado_id, anulada_por)
profiles ──────────────────────── nominas (empleado_id)
profiles ──────────────────────── horario_laboral (empleado_id)
profiles ──────────────────────── permisos_empleado (empleado_id, creado_por)
profiles ──────────────────────── movimientos_caja (empleado_id)
profiles ──────────────────────── movimientos_inventario (empleado_id)
profiles ──────────────────────── devoluciones (registrado_por)
profiles ──────────────────────── abonos_credito (registrado_por)
profiles ──────────────────────── arqueo_caja (registrado_por)
profiles ──────────────────────── gastos (registrado_por)
profiles ──────────────────────── garantias (registrado_por)
profiles ──────────────────────── pagos_factura_proveedor (registrado_por)
profiles ──────────────────────── retiros (realizado_por)
profiles ──────────────────────── caja_menor (registrado_por)
profiles ──────────────────────── historial_precios (usuario_id)
profiles ──────────────────────── recepciones (creada_por, cerrada_por)
profiles ──────────────────────── recepcion_items (contado_por)

clientes ──────────────────────── ventas (cliente_id)
clientes ──────────────────────── ventas_credito (cliente_id)

proveedores ───────────────────── producto_proveedores (proveedor_id)
proveedores ───────────────────── facturas_proveedor (proveedor_id)
proveedores ───────────────────── gastos (proveedor_id)
proveedores ───────────────────── garantias (proveedor_id)
proveedores ───────────────────── recepciones (proveedor_id)

categorias_producto ───────────── productos (categoria_id)

productos ─────────────────────── producto_proveedores (producto_id)
productos ─────────────────────── venta_items (producto_id)
productos ─────────────────────── movimientos_inventario (producto_id)
productos ─────────────────────── devolucion_items (producto_id)
productos ─────────────────────── garantias (producto_id)
productos ─────────────────────── historial_precios (producto_id)
productos ─────────────────────── precios_cantidad (producto_id)
productos ─────────────────────── recepcion_items (producto_id)

ventas ────────────────────────── venta_items (venta_id)
ventas ────────────────────────── venta_pagos (venta_id)
ventas ────────────────────────── venta_servicios (venta_id)
ventas ────────────────────────── ventas_credito (venta_id)
ventas ────────────────────────── devoluciones (venta_id)
ventas ────────────────────────── garantias (venta_id)

ventas_credito ────────────────── abonos_credito (venta_credito_id)

devoluciones ──────────────────── devolucion_items (devolucion_id)
devoluciones ──────────────────── garantias (devolucion_id)

facturas_proveedor ────────────── pagos_factura_proveedor (factura_id)
facturas_proveedor ────────────── pagos_programados_proveedor (factura_id)
facturas_proveedor ────────────── recepciones (factura_id)
recepciones ───────────────────── recepcion_items (recepcion_id)

arqueo_caja ───────────────────── arqueo_detalle (arqueo_id)
caja_menor ────────────────────── conteo_billetes (caja_menor_id)
movimientos_caja ──────────────── movimiento_fuentes (movimiento_id)
servicios ─────────────────────── venta_servicios (servicio_id)
```

---

## RPCs

### Ventas
| Función | Descripción |
|---|---|
| `registrar_venta(p_cliente_id, p_tipo_pago, p_items, p_pagos, p_descuento_habilitado, p_descuento_tipo, p_descuento_total_porcentaje, p_factura_electronica, p_observaciones, p_servicios, p_total_manual?)` | Registra venta completa, descuenta stock, actualiza saldos. `p_total_manual`: total editado a mano (ver Descuentos en Notas importantes). Aplica los precios por cantidad; cada ítem puede traer `precio_unitario` (el que mostró la pantalla) y, si no coincide con el que calcula la base, rechaza la venta (ver Precios por cantidad en Notas importantes) |
| `registrar_venta_credito(p_cliente_id, p_items, p_servicios?, p_descuento_habilitado?, p_descuento_tipo?, p_descuento_total_porcentaje?, p_fecha_pago_programada?, p_observaciones?, p_factura_electronica?, p_total_manual?)` | Registra venta a crédito; la deuda (`ventas_credito.saldo_pendiente`) es el total de la venta. Valida descuentos, fracciones y precios por cantidad igual que `registrar_venta` |
| `registrar_abono_credito(p_venta_credito_id, p_monto, p_fuentes, p_observaciones)` | Abona a crédito, actualiza saldo. Rechaza créditos `pagado` o `anulado` |
| `actualizar_fecha_pago_credito(...)` | Cambia fecha programada de pago |
| `anular_venta(p_venta_id, p_motivo, p_medio_devolucion?)` | Solo administrador. Anula una venta sin devoluciones ni cambios: reintegra el stock y revierte cada pago por su medio (o todo el total por `p_medio_devolucion`). A crédito: cancela la deuda y devuelve lo abonado (ver abajo) |
| `devolver_productos(p_venta_id, p_items_devolucion, p_observacion, p_medio_devolucion?)` | Solo administrador. Devolución parcial o total: reintegra stock y devuelve la parte pagada por el medio elegido (a crédito, baja primero la deuda). `p_items_devolucion`: `[{ venta_item_id, cantidad }]` o, en fraccionados, `[{ venta_item_id, cantidad_fraccion }]` |
| `cambiar_productos(p_venta_id, p_items_retirar, p_items_agregar, p_observacion, p_medio_pago?)` | Solo administrador. Cambia unidades de líneas por unidades (no fraccionadas) por productos nuevos y cobra o devuelve la diferencia (a crédito, primero en la deuda). Devuelve `{ devolucion_id, diferencia, cobrar_al_cliente, devolver_al_cliente, ajuste_credito, saldo_credito, total_nuevo, medio }`: `cobrar_al_cliente` y `devolver_al_cliente` son dinero por el medio; `ajuste_credito`, lo que cambió la deuda; `saldo_credito`, la deuda que queda (null si no es a crédito). Lo agregado toma el precio por cantidad, salvo en una venta con descuento global |

> **IVA informativo:** `registrar_venta`, `registrar_venta_credito` y `cambiar_productos` guardan en
> `venta_items.iva_unitario` el IVA contenido en el precio cobrado (el de venta o, si aplica, el precio por cantidad),
> `precio − precio / (1 + porcentaje_iva / 100)`
> ($11.900 al 19 % → $1.900), sin importar `iva_incluido`. `ventas.total_iva` suma `iva_unitario × cantidad` de los ítems no
> fraccionados (`cambiar_productos` lo recalcula). Se calcula sobre el precio antes de descuentos, no cuenta ventas
> fraccionadas ni servicios y nunca se suma al total. El formulario de venta usa la misma fórmula (`calcularIvaUnitario`).

> **Anulaciones, devoluciones y cambios** (migración `unificar_rpc_anular_devolver_cambiar`, 2026-11-04):
> - Cada RPC tiene una sola versión; antes había dos y PostgREST respondía 300 `PGRST203`.
> - **Medio:** si no se elige, el de la venta cuando se pagó con uno solo; si fue mixta o a crédito, `efectivo`. Solo se
>   aceptan `efectivo`, `nequi`, `daviplata` y `tarjeta` (`caja_menor` cuenta como `efectivo`).
> - **Devolución:** devuelve la parte del total pagado que corresponde a lo devuelto, redondeada hacia abajo a la centena:
>   `subtotal_linea × total × cantidad / (base × cantidad_línea)`, con `base` = suma de `subtotal_linea` + servicios. No se
>   puede devolver más de lo que queda (se descuenta lo ya devuelto en `devolucion_items`). La venta queda `anulada` (tipo
>   `total`) solo cuando no queda nada por devolver y no tiene servicios; si no, `modificada` (o sigue `credito`).
> - **Cambio:** retirar parte de una línea la reduce (el descuento de línea se reparte por unidad); solo se borra si sale
>   completa. Los productos nuevos entran a precio de venta (o al precio por cantidad si lo agregado de un producto
>   alcanza un tramo y la venta no tiene descuento global), sin descuento de línea, y guardan `costo_unitario`. El valor
>   calculado de la venta es líneas + servicios − descuento global, redondeado a la centena; se cobra o devuelve lo que
>   cambia ese valor y `total` se ajusta en esa cantidad, así que un total editado a mano conserva su descuento.
> - **Anulación:** se rechaza si la venta ya tiene devoluciones o cambios (devolvería otra vez lo ya devuelto); en ese
>   caso se devuelve lo que queda.
> - La vista previa de `venta-acciones.tsx` usa las mismas fórmulas (`src/lib/ajustes-venta.ts`): si se cambia una, hay
>   que cambiar la otra.

> **Ventas a crédito en anulaciones, devoluciones y cambios** (migración `ventas_credito_en_ajustes_de_venta`,
> 2026-11-04). Lo que el cliente no ha pagado se ajusta en la deuda, no en la caja:
> - **Modelo:** el saldo `credito` de `saldos_medios_pago` es la suma de `ventas_credito.saldo_pendiente`. La venta a
>   crédito lo sube (movimiento `ingreso` / `credito`), un abono lo baja (sin movimiento de `credito`; el dinero entra por
>   sus fuentes) y cada ajuste de deuda de estas tres RPC lo sube o baja con su movimiento `ingreso` o `egreso` / `credito`.
> - **Anulación:** cancela la deuda pendiente y devuelve lo abonado: todo por `p_medio_devolucion` o, si no se elige, cada
>   abono por la fuente con que entró. El crédito queda `anulado` con saldo 0.
> - **Devolución:** el monto devuelto baja primero la deuda; solo lo que pase de ella sale en dinero por el medio elegido.
>   Si se devuelve todo, se cancela la deuda que quede (aunque el redondeo deje lo devuelto por debajo) y el crédito
>   queda `anulado`. Si la deuda llega a 0 sin devolver todo, el crédito queda `pagado` y la venta `modificada`.
> - **Cambio:** una diferencia a favor del cliente baja primero la deuda y el resto se devuelve en dinero; si la deuda
>   llega a 0, el crédito queda `pagado` y la venta `completada`, como al pagarla con abonos. Una diferencia a cobrar se
>   suma a la deuda si el crédito sigue abierto; si ya está pagado, se cobra en caja como en una venta de contado.
> - `devoluciones.monto_devuelto` y `monto_cobrado` son solo dinero; lo que cambia la deuda queda en `ajuste_credito`.
>   `ventas.monto_devolucion` sigue sumando el valor devuelto (deuda + dinero).

### Inventario
| Función | Descripción |
|---|---|
| `buscar_productos(p_query)` | Búsqueda fuzzy con pg_trgm (Ventas, Cotización y Cambios). Ordena por cuántas palabras cumple el producto contando la medida (la medida exacta vale más que una parte: «bombillo 9» trae primero el de 9 W) y luego por similitud. Devuelve hasta 10 productos activos con sus datos de venta, `peso_unitario_g`, `precios_cantidad` (jsonb `[{ cantidad_minima, precio_unitario }]`, de menor a mayor cantidad), `promocion` (jsonb `{ id, nombre, precio, hasta }` o null, nota 30) y `similitud`. `SECURITY DEFINER` |
| `mover_stock_bodega_almacen(p_producto_id, p_cantidad, p_direccion)` | Traslado entre bodega y almacén |
| `calcular_rotacion_productos(...)` | KPIs de rotación por período |
| `guardar_producto(p_datos, p_proveedores, p_producto_id?, p_activar?, p_proveedores_eliminados?, p_empleado_id?)` | Crea o edita un producto con sus proveedores (y el movimiento de stock inicial al crear) en una sola transacción. `SECURITY INVOKER`: aplica RLS del usuario. Guarda `peso_unitario_g` si `p_datos` trae la clave; al editar sin ella, conserva el que había. Al editar, si cambia el stock de bodega o de almacén deja un movimiento `ajuste` por lugar (`referencia_tipo` = `producto_edicion`) con la nota `p_datos->>'nota_stock'` (el formulario manda "Conteo por peso" si se usó la báscula) o "Ajuste de stock al editar el producto" |
| `editar_familia(p_familia_id, p_nombre_base, p_imagen_url?)` | Cambia el nombre y la imagen (`imagen_url`, null la quita) de la tarjeta de una familia y renombra todos sus productos (activos e inactivos) a `nombre_base - caracteristica`. Rechaza `" - "` en el nombre, una URL que no sea http(s), otra familia con el mismo nombre (sin importar mayúsculas: para juntarlas se usa `mover_productos`) y nombres que choquen con el índice único. Cualquier usuario activo. `SECURITY DEFINER`. Devuelve los productos renombrados |
| `editar_grupo_medidas(p_familia_id, p_caracteristica, p_marca, p_caracteristica_nueva, p_cambiar_imagen?, p_imagen_url?)` | Edita la tarjeta de un grupo de medidas (familia + característica + marca, comparadas con `is not distinct from`): cambia la característica de todos sus productos (activos e inactivos) y su nombre a `familia - característica nueva`; con `p_cambiar_imagen`, pone `p_imagen_url` (null la quita) en todas sus medidas, y sin él cada medida conserva su imagen. Rechaza `" - "`, una URL que no sea http(s), otro grupo de la familia con esa característica y marca (para juntarlos se usa `mover_productos`) y nombres que choquen con el índice único. Cualquier usuario activo. `SECURITY DEFINER`. Devuelve los productos cambiados |
| `guardar_familia(p_nombre_base, p_base, p_operaciones, p_familia_id?, p_desactivar?)` | Guarda el árbol de una familia (actualizar / asignar padre / insertar miembros, desactivar los que salen) en una sola transacción. `SECURITY INVOKER` |
| `aplicar_escala_precios(p_precios)` | Solo administrador. Guarda los precios de la escala de un grupo de medidas en una sola transacción: `p_precios` = `[{ producto_id, precio_venta }]`. Recalcula `margen_calculado` con `precio_costo_base` (igual que `calcularMargenCalculado`) y deja los cambios en `historial_precios` con origen `escala`. Devuelve cuántos productos actualizó |
| `mover_productos(p_producto_ids, p_categoria_id?, p_familia?, p_caracteristica?)` | Mueve uno o varios productos (o un grupo de medidas completo) a otra categoría, familia o grupo. Solo categoría: no cambia el nombre. Con familia o característica: busca la familia por nombre sin importar mayúsculas (o la crea), deja `nombre = familia - característica` y borra las familias que quedan vacías. Rechaza nombres que choquen con el índice único y `" - "` dentro de la familia o la característica. No cambia código, stock, precios ni marca. Administrador y empleado (un empleado no mueve inactivos). `SECURITY DEFINER` (borra familias vacías, que no tienen política de DELETE). Ver nota 17 |
| `marcar_productos_revisados(p_ids)` | Deja `revisado_en = now()` y `revisado_por` = quien llama en 1 a 500 productos. Personal activo (administrador o empleado). `SECURITY DEFINER` (el trigger `trg_proteger_revision_productos` no deja escribir esas columnas desde la app). Devuelve cuántos marcó. Nota 44 |
| `ordenar_medidas(p_producto_ids, p_restablecer?)` | Guarda el orden manual de las medidas de un grupo (`orden_medida` = posición en el arreglo) o lo quita con `p_restablecer`. `SECURITY INVOKER` |
| `guardar_pesos_unitarios(p_pesos)` | Guarda el peso por unidad de varias medidas (panel del grupo) en una sola transacción: `p_pesos` = `[{ producto_id, peso_unitario_g }]`, null lo quita. Si un peso no es mayor que 0 o un producto no existe (o el usuario no lo ve por RLS, como un empleado con un inactivo), no guarda ninguno. `SECURITY INVOKER`. Devuelve cuántos productos actualizó |
| `guardar_promocion(p_id, p_nombre, p_descuento_pct, p_desde, p_hasta, p_activa, p_productos)` | Solo administrador. Crea (`p_id` null) o actualiza una promoción y su lista de productos `[{ producto_id, precio }]` (1 a 500, sin repetir). Cada producto necesita precio fijo o el porcentaje, debe quedar más barato que el normal y no bajo el costo (misma fórmula que los precios por cantidad). `SECURITY DEFINER`. Devuelve el id |
| `eliminar_promocion(p_id)` | Solo administrador. Si ya se vendió algo con ella la pausa (`'desactivada'`); si no, la borra (`'eliminada'`). `SECURITY DEFINER` |
| `precio_promocion(p_producto_id, p_momento?)` | Promoción vigente de un producto en un momento (por defecto ahora): `(promocion_id, nombre, precio, hasta)`, la más barata. `SECURITY INVOKER` |
| `promociones_vigentes(p_productos uuid[])` | La promoción vigente de cada producto de la lista: `(producto_id, promocion jsonb { id, nombre, precio, hasta })`. La usan Ventas y Cotización al abrir un pedido web. `SECURITY INVOKER` |
| `precio_lista(p_cliente_id, p_producto_id)` | Precio de un producto en la lista activa del cliente: `(lista_id, nombre, precio)`, o ninguna fila (sin lista, no más barato o bajo el costo con IVA). `SECURITY INVOKER` |
| `precio_especial(p_cliente_id, p_producto_id)` | La más barata entre la promoción vigente y la lista del cliente (en empate, la promoción): `(promocion_id, lista_id, nombre, precio, hasta)`, o ninguna fila (precio normal). Nunca se suman. La usan las RPC de venta y de cambios. `SECURITY INVOKER` |
| `precios_especiales(p_cliente_id, p_productos uuid[])` | `precio_especial` de varios productos: `(producto_id, especial jsonb { tipo: 'lista' o 'promocion', id, nombre, precio, hasta })`. La usa Ventas al elegir un cliente con lista. `SECURITY INVOKER` |
| `guardar_lista_precios(p_id, p_nombre, p_descuento_pct, p_activa, p_notas, p_productos)` | Solo administrador. Crea o actualiza una lista y sus precios propios `[{ producto_id, precio }]` (hasta 2000, sin repetir). Cada precio debe ser menor que el normal y no bajo el costo con IVA. Pide porcentaje o al menos un producto. `SECURITY DEFINER`. Devuelve el id |
| `eliminar_lista_precios(p_id)` | Solo administrador. Si ya se cobró en alguna venta la pausa y le quita sus clientes (`'desactivada'`); si no, la borra (`'eliminada'`). `SECURITY DEFINER` |
| `asignar_lista_cliente(p_cliente_id, p_lista_id)` | Solo administrador. Le pone una lista activa a un cliente (reemplaza la que tenía) o se la quita con `p_lista_id` null. El cliente general no puede tener lista. `SECURITY DEFINER` |
| `guardar_kit(p_id, p_nombre, p_descripcion, p_imagen_url, p_activo, p_publicado_web, p_orden, p_productos)` | Solo administrador. Crea o actualiza un kit y sus productos `[{ producto_id, cantidad }]` (1 a 30, sin repetir, cantidad entera de 1 a 999; el orden de la lista es el del kit). Un kit activo no puede llevar productos desactivados; uno pausado sí. La dirección se rehace solo si cambia el nombre. `SECURITY DEFINER`. Devuelve el id |
| `eliminar_kit(p_id)` | Solo administrador. Borra el kit y sus productos; las ventas hechas con él no cambian. `SECURITY DEFINER` |
| `guardar_precios_cantidad(p_productos, p_origen?)` | Solo administrador. Reemplaza los precios por cantidad de uno o varios productos en una sola transacción: `p_productos` = `[{ producto_id, tramos: [{ cantidad_minima, precio_unitario }] }]` (una lista vacía los quita). Valida las reglas de Notas importantes (Precios por cantidad); si un producto no cumple, no guarda ninguno. Deja cada cambio en `historial_precios` (campo `precio_cantidad`, origen `p_origen`: `producto` por defecto o `grupo`). `SECURITY DEFINER`. Devuelve cuántos productos guardó |

> **Permisos de las RPC:** ninguna función de negocio se puede ejecutar sin sesión (se revocó `EXECUTE` a `public` y `anon`).
> Al crear una RPC nueva: `revoke execute on function ... from public, anon;` y `grant execute ... to authenticated, service_role;`.
> `is_admin()` sí queda ejecutable por todos porque las políticas RLS la evalúan.

### Recepción de mercancía
| Función | Descripción |
|---|---|
| `crear_recepcion(p_proveedor_id, p_fecha_emision, p_monto_total, p_costos_con_iva, p_numero_factura?, p_fecha_vencimiento?, p_notas?)` | Solo administrador. Crea la factura del proveedor (pendiente, saldo = total) y su recepción abierta. Rechaza un número de factura que ese proveedor ya tenga. Devuelve el id de la recepción |
| `guardar_renglon_recepcion(p_recepcion_id, p_renglon)` | Cualquier usuario activo, recepción abierta. Agrega o edita un renglón: `{ id?, producto_id?, descripcion?, referencia?, cantidad_facturada, costo_unitario }`; sin producto queda pendiente. Si un renglón ya contado recibe su producto, su mercancía entra al inventario. Si cambian el producto o el costo, el precio del renglón se vuelve a aprobar |
| `emparejar_productos_factura(p_proveedor_id, p_renglones)` | Solo administrador, solo lectura. Recibe hasta 500 renglones `[{linea, descripcion, referencia?, codigo?}]` y devuelve `(linea, producto_id, nombre, como, parecido)`: primero por la referencia guardada con ese proveedor (`producto_proveedores.referencia_proveedor`, sin importar espacios, puntos ni guiones), luego por `productos.codigo` y, si no, el producto activo de nombre más parecido (trigramas, desde 0,35; `como = 'nombre'` es solo sugerencia). SECURITY INVOKER |
| `importar_factura_recepcion(p_proveedor_id, p_fecha_emision, p_monto_total, p_numero_factura?, p_fecha_vencimiento?, p_notas?, p_datos, p_renglones)` | Solo administrador. Abre la recepción desde la factura electrónica en una sola transacción: `crear_recepcion` (costos sin IVA), guarda `p_datos` en `factura_electronica` y agrega cada renglón con `guardar_renglon_recepcion` (los que no traen producto quedan pendientes). Rechaza un CUFE ya importado y más de 500 renglones. Si un renglón falla, no queda nada. Devuelve el id de la recepción |
| `quitar_renglon_recepcion(p_renglon_id)` | Cualquier usuario activo, recepción abierta y renglón sin mercancía en el inventario |
| `contar_renglon_recepcion(p_renglon_id, p_cantidad_contada, p_cantidad_averiada?, p_cantidad_almacen?)` | Cualquier usuario activo, recepción abierta o con reclamación. Exige que el renglón tenga producto y precio aprobado (se cuenta sabiendo el precio). Guarda el conteo y quién contó; de lo bueno (contadas − averiadas), `p_cantidad_almacen` entra al almacén y el resto a la bodega (sin el parámetro conserva el reparto anterior, hasta las buenas). Una corrección mueve la diferencia en cada lugar, sin dejar stock negativo. Devuelve las unidades movidas en total |
| `crear_miembro_familia_renglon(p_renglon_id, p_producto_base_id, p_caracteristica, p_marca, p_unidad_medida, p_codigo?)` | Solo administrador. Crea el producto de un renglón pendiente en la familia del producto base (otra medida del grupo, u otra característica o marca) con `guardar_familia`: nace inactivo, con los datos del base y sus proveedores en costo 0. Lo asocia al renglón (si estaba contado, entra al inventario). La app ya no envía `p_codigo`: sin código, la base de datos asigna el código corto (si llega uno, se le agrega el sufijo md5 del catálogo anterior) |
| `aprobar_precios_recepcion(p_recepcion_id, p_precios)` | Solo administrador, recepción abierta. `p_precios` = `[{ renglon_id, precio_venta }]`, uno, varios o todos los renglones con producto (los que no llegan quedan como estaban; antes de `aprobar_precios_por_partes` exigía todos). Tiene `statement_timeout` de 60 s, que PostgREST aplica a la petición. El costo del renglón, pasado a la forma del producto (con o sin IVA), y su referencia quedan como los de ese proveedor (lo agrega si no lo tenía; un costo 0 no cambia el costo); si otro proveedor del producto tiene costo 0, este queda como costo base. Guarda el precio y el margen como `aplicar_escala_precios`, con origen `recepcion` en el historial, y activa el producto |
| `cerrar_recepcion(p_recepcion_id, p_nota?)` | Solo administrador. Exige renglones con producto, con precio aprobado y contados (en ese orden). Con diferencias (contadas distintas de facturadas, o averiadas) exige la nota y queda `reclamacion`; si no, `cerrada` |
| `resolver_reclamacion_recepcion(p_recepcion_id, p_nota)` | Solo administrador. Pasa una recepción en `reclamacion` a `cerrada` con la nota de cómo se resolvió |
| `sincronizar_stock_renglon(p_renglon_id, p_usuario_id)` | Interna: no la puede ejecutar la app. Pone el inventario de un renglón al día con su conteo y su reparto (bodega y almacén por separado: `entrada`, o `ajuste` si baja) y deja un movimiento por cada lugar que cambia |

> Las reglas que usa la app (costo con o sin IVA, diferencias del conteo, lo que falta para cerrar) están en
> `src/lib/recepcion.ts`: si cambias una RPC de recepción, cambia también esa librería.

### Clientes
| Función | Descripción |
|---|---|
| `buscar_clientes(p_query)` | Búsqueda fuzzy con pg_trgm |

### Caja y Finanzas
| Función | Descripción |
|---|---|
| `registrar_gasto_caja(p_concepto, p_categoria, p_monto, p_fuentes, p_proveedor_id, p_notas)` | Registra gasto con fuentes mixtas |
| `registrar_retiro(p_monto, p_observaciones, p_fuentes)` | Registra retiro de caja |
| `registrar_pago_factura(p_factura_id, p_monto, p_fuentes, p_fecha_pago, p_observaciones)` | Pago a proveedor |
| `registrar_nomina(p_empleado_id, p_fecha, p_horas_trabajadas, p_salario_base, p_bonificaciones, p_concepto_bonificacion, p_deducciones, p_concepto_deduccion, p_metodo_pago, p_notas)` | Registra nómina diaria |
| `transferir_venta_en_curso(p_id, p_destino)` | Pasa una venta en curso (con líneas) a otro vendedor activo; queda `transferida` |
| `aceptar_venta_en_curso(p_id)` | Quien la recibe la acepta (máximo 3 abiertas); queda `abierta` |
| `rechazar_venta_en_curso(p_id)` | Vuelve a quien la pasó, con la nota "Rechazada por …" |
| `vencer_ventas_en_curso()` | Tarea `pg_cron` de cada minuto (no ejecutable desde la app); ver nota 25 |
| `cerrar_caja_arqueo(p_conteo_base, p_conteo_sobrante, p_observacion_diferencia)` | Cierre de caja con arqueo físico. Espera el saldo `efectivo` desde el último cierre (nota 21) |
| `transferir_entre_fondos(p_origen, p_destino, p_monto, p_observaciones)` | Mueve dinero entre medios: exige saldo en el origen y deja dos movimientos (salida y llegada) |
| `editar_factura_proveedor(p_factura_id, p_numero_factura, p_fecha_emision, p_fecha_vencimiento, p_monto_total, p_notas)` | Edita una factura y recalcula saldo y estado con lo pagado (administrador) |
| `abrir_caja(...)` | Apertura de caja menor (sin uso; nadie la puede ejecutar desde el 2026-11-19) |
| `actualizar_denominaciones(...)` | Actualiza configuración de denominaciones |
| `cerrar_caja(...)` | Versión vieja del cierre (sin uso; nadie la puede ejecutar desde el 2026-11-19, se usa `cerrar_caja_arqueo`) |

### Garantías
| Función | Descripción |
|---|---|
| `registrar_garantia(p_producto_id, p_proveedor_id, p_cantidad, p_observaciones, p_venta_id, p_devolucion_id)` | Envía un producto en garantía al proveedor y lo saca del stock |
| `recibir_garantia(p_garantia_id, p_stock_destino)` | Confirma garantía recibida y reintegra stock |

### Tareas
| Función | Descripción |
|---|---|
| `marcar_tarea(p_tarea_id, p_hecha, p_nota)` | Marca una tarea hecha (o la vuelve a pendiente quien la marcó o un administrador). El empleado solo las suyas y las libres |

### Utilidades
| Función | Descripción |
|---|---|
| `guardar_suscripcion_push(p_endpoint, p_p256dh, p_auth, p_dispositivo?)` | Usuario activo con sesión. Guarda o actualiza (por `endpoint`) el aparato donde activó los avisos |
| `quitar_suscripcion_push(p_endpoint)` | Borra el aparato de quien llama |
| `avisar_pedido_web()` | Trigger AFTER INSERT en `pedidos_web` (`trg_avisar_pedido_web`). Si existen `pg_net` y los secretos de Vault `avisos_url` y `avisos_clave`, llama a `POST /api/avisos/pedido-web` del sistema con `{ id }` y la cabecera `x-avisos-clave`. Cualquier falla queda como aviso en el registro: el pedido siempre se guarda |
| `avisos_clave_valida(p_clave)` | Solo `service_role`. Compara la clave que llega a `/api/avisos/pedido-web` con el secreto `avisos_clave` de Vault sin entregarlo |
| `claves_vapid()` | Solo `service_role`. Devuelve las claves de Web Push guardadas en Vault (`vapid_publica`, `vapid_privada`) |
| `guardar_claves_vapid(p_publica, p_privada)` | Solo `service_role`. Guarda las claves de Web Push en Vault si todavía no existen (el sistema las genera la primera vez) |
| `is_admin()` | Helper para políticas RLS (solo `authenticated` y `service_role`; `anon` no la ejecuta) |
| `unir_grupos_medidas(p_producto_ids, p_caracteristica, p_marca)` | Une las medidas de un grupo dentro de otro en una transacción (marca y característica); también deshace |
| `fn_sincronizar_caja_mayor()` | Trigger en `saldos_medios_pago`: copia el saldo `caja_mayor` a `caja_mayor.saldo_actual` |
| `fn_sync_stock_actual()` | Trigger: sincroniza stock_actual |
| `fn_actualizar_precio_costo_base()` | Trigger: actualiza precio_costo_base |
| `update_updated_at_column()` | Trigger: actualiza updated_at |
| `proteger_campos_sensibles_profiles()` | Trigger en `profiles`: solo un admin cambia `rol`, `salario_base` o `activo` |
| `fn_asignar_codigo_producto()` | Trigger en `productos`: asigna el código corto cuando llega vacío. `SECURITY DEFINER` (el consecutivo cuenta también los productos inactivos que un empleado no ve) |
| `prefijo_codigo_producto(p_nombre)` | Prefijo del código: las 3 primeras letras o números del nombre base de la familia (lo que va antes de " - "), sin tildes y en mayúscula; si faltan, se completa con X. La app no la puede ejecutar |
| `siguiente_codigo_producto(p_prefijo)` | Siguiente código del prefijo: el mayor número de los códigos `PRE-NNNN` más uno, con 4 cifras (desde 10000 sigue con 5). Usa un candado por prefijo para que dos productos creados a la vez no tomen el mismo número. `SECURITY DEFINER`; la app no la puede ejecutar |

---

## Índices

| Tabla | Índice | Tipo | Columnas |
|---|---|---|---|
| productos | productos_nombre_trgm | GIN trgm | nombre |
| productos | productos_descripcion_trgm | GIN trgm | descripcion |
| productos | productos_marca_trgm | GIN trgm | marca |
| productos | productos_codigo_key | UNIQUE btree | codigo |
| ventas | idx_ventas_ticket_fecha | UNIQUE btree | numero_ticket, fecha |
| ventas | ventas_fecha_numero_ticket_key | UNIQUE btree | fecha, numero_ticket |
| arqueo_caja | arqueo_caja_fecha_key | UNIQUE btree | fecha |
| caja_menor | caja_menor_fecha_key | UNIQUE btree | fecha |
| ventas_credito | ventas_credito_venta_id_key | UNIQUE btree | venta_id |
| saldos_medios_pago | saldos_medios_pago_medio_key | UNIQUE btree | medio |
| categorias_producto | categorias_producto_nombre_key | UNIQUE btree | nombre |
| categorias_gasto | categorias_gasto_nombre_key | UNIQUE btree | nombre |
| producto_proveedores | producto_proveedores_producto_id_proveedor_id_key | UNIQUE btree | producto_id, proveedor_id |
| fondos_denominaciones | fondos_denominaciones_tipo_denominacion_key | UNIQUE btree | tipo, denominacion |
| configuracion_negocio | configuracion_negocio_singleton | UNIQUE btree | (true) |
| productos | idx_productos_unicos_nombre_marca_medida | UNIQUE btree parcial (activo) | lower(trim(nombre)), marca, unidad_medida |
| productos | idx_productos_familia_id | btree parcial | familia_id |
| historial_precios | idx_historial_precios_producto | btree | producto_id, created_at desc |
| historial_precios | idx_historial_precios_usuario_id | btree | usuario_id |
| precios_cantidad | precios_cantidad_producto_cantidad_key | UNIQUE btree | producto_id, cantidad_minima |
| producto_proveedores | idx_un_costo_base_manual_por_producto | UNIQUE btree parcial | producto_id |
| recepciones | recepciones_factura_key | UNIQUE btree | factura_id |
| recepciones | recepciones_cufe_key | UNIQUE btree parcial (CUFE no nulo) | (factura_electronica ->> 'cufe') |
| recepcion_items | recepcion_items_producto_key | UNIQUE btree parcial (producto_id no nulo) | recepcion_id, producto_id |
| recepciones, recepcion_items | idx_recepciones_&lt;columna&gt;, idx_recepcion_items_&lt;columna&gt; | btree | Una por cada clave foránea |
| productos | idx_productos_por_completar | btree parcial (por_completar) | id |
| productos | idx_productos_revisado_en | btree | revisado_en |
| productos | idx_productos_revisado_por | btree | revisado_por |
| permisos_empleado | permisos_empleado_unico | UNIQUE btree | empleado_id, fecha |
| permisos_empleado | idx_permisos_empleado_fecha, idx_permisos_empleado_creado_por | btree | fecha; creado_por |
| (40 tablas) | idx_&lt;tabla&gt;_&lt;columna&gt; | btree | Una por cada clave foránea (agregados el 2026-10-29) |
| venta_items, pedidos_web, cupones_emitidos, cupones, promociones, listas_precios, cliente_listas, kits, busquedas_sin_resultado | &lt;tabla&gt;_&lt;columna&gt;_idx | btree | Las 11 claves foráneas de las tablas del 2026-12-17 (migración `indices_claves_foraneas_17dic`, SQL en `sql/indices_claves_foraneas_17dic.sql`) |
| cupones_usos | cupones_usos_cliente_idx | UNIQUE btree parcial (no anulado, emitido_id nulo) | cupon_id, telefono (migración `cupones_arreglos`) |

---

## Políticas RLS

### Solo administradores
- `caja_mayor` — ALL
- `caja_menor` — SELECT, INSERT
- `movimientos_caja` — SELECT, INSERT
- `arqueo_caja` — SELECT, INSERT
- `arqueo_detalle` — SELECT, INSERT
- `gastos` — SELECT, INSERT
- `retiros` — SELECT, INSERT
- `facturas_proveedor` — SELECT, INSERT
- `pagos_factura_proveedor` — SELECT, INSERT
- `pagos_programados_proveedor` — SELECT, INSERT, UPDATE, DELETE
- `fondos_denominaciones` — SELECT, UPDATE
- `saldos_medios_pago` — ALL
- `conteo_billetes` — ALL
- `categorias_gasto` — UPDATE
- `proveedores` — UPDATE, INSERT
- `historial_precios` — SELECT (lo escriben el trigger `trg_historial_precios` y `guardar_precios_cantidad`)

### Empleado + Administrador
- `ventas` — SELECT (propio o admin), INSERT, UPDATE (admin)
- `venta_items` — SELECT (ventas propias o admin), INSERT
- `nominas` — SELECT (propio o admin), INSERT

> Desde 2026-10-29 **ninguna tabla se puede leer sin sesión**. Las políticas usan `(select auth.uid())` y
> `(select is_admin())` para que se evalúen una vez por consulta y no por fila.

### Autenticados (cualquier usuario con sesión)
- `clientes` — SELECT, INSERT, UPDATE
- `productos` — SELECT (activos o admin), INSERT, UPDATE. Los precios de venta solo los cambia un administrador
  (trigger `trg_proteger_precios_productos`)
- `producto_proveedores` — SELECT, INSERT, UPDATE, DELETE
- `categorias_producto` — SELECT, INSERT, UPDATE (la tarjeta de Inventario edita `nombre` e `imagen_url` directo)
- `servicios` — SELECT, INSERT, UPDATE
- `venta_pagos` — SELECT, INSERT
- `venta_servicios` — SELECT, INSERT
- `movimientos_inventario` — SELECT, INSERT
- `devoluciones` — SELECT, INSERT
- `devolucion_items` — SELECT, INSERT
- `ventas_credito` — SELECT, INSERT, UPDATE
- `abonos_credito` — SELECT, INSERT
- `movimiento_fuentes` — SELECT, INSERT
- `garantias` — ALL
- `categorias_gasto` — SELECT, INSERT
- `precios_cantidad` — SELECT (solo la escribe `guardar_precios_cantidad`, administrador)
- `recepciones`, `recepcion_items` — SELECT (solo las escriben las RPC de recepción; los totales y pagos de la factura
  siguen en `facturas_proveedor`, que solo ve el administrador)
- `horario_laboral` — SELECT (todos), ALL (admin)
- `permisos_empleado` — SELECT (con sesión); INSERT del propio empleado desde hoy o del admin para cualquiera y cualquier
  día (`creado_por` = quien lo crea); DELETE del propio empleado mientras no pase el día, o del admin. Sin UPDATE
- `configuracion_negocio` — SELECT (todos), UPDATE (admin)
- `profiles` — SELECT (con sesión), UPDATE (propio + admin), INSERT/DELETE (admin). El trigger
  `trg_proteger_campos_sensibles_profiles` impide que alguien que no es admin cambie `rol`, `salario_base` o `activo`.
- `producto_familias` — SELECT, INSERT, UPDATE (rol authenticated)
- `unidades_medida` — SELECT (con sesión), INSERT/UPDATE (admin)
- `tareas` — SELECT (admin todas; el empleado las suyas y las libres), INSERT/UPDATE/DELETE (admin). Marcar hecha va por
  `marcar_tarea`
- `tareas_plantillas` — ALL (admin)
- `ventas_en_curso` — SELECT (las propias, las que pasó o admin), INSERT y UPDATE (las propias, quedan `abierta`),
  DELETE (las propias que no están esperando aceptación). Pasar, aceptar y rechazar van por RPC

Desde el 2026-11-18 ninguna política queda "para public": todas son `to authenticated` (antes exigían sesión por dentro).

**Rol anónimo (clave pública).** Desde la migración `web_etapa1_esquema_web` (2026-12-16) `anon` no tiene ningún
permiso sobre las tablas ni las secuencias de public; solo lee el esquema `web`. Antes conservaba los permisos que
Supabase da por defecto (leer, agregar, cambiar, borrar y vaciar) en 44 tablas, frenados solo por RLS. La prueba
`sql/web_prueba_fuga.sql` lo comprueba; en producción pasó el 2026-12-16 (85 de 85 tablas propias cerradas).

**Registro de usuarios.** Todas las políticas de lectura piden solo tener sesión, así que el registro de usuarios nuevos
de Supabase Auth tiene que estar cerrado (Authentication > Sign In / Providers > "Allow new users to sign up" apagado);
el dueño lo cerró el 2026-12-16. Los empleados entran por invitación. Ver `docs/seguridad-web-etapa-0.md`.

---

## Esquema web (página pública)

> Migración `web_etapa1_esquema_web`, aplicada en producción el 2026-12-16 (SQL en `sql/web_etapa1_esquema_web.sql`).
> Falta exponer el esquema en Data API para que la API lo sirva.

Lo único que lee la página web. No tiene vistas ni funciones que apunten a public, para poder moverlo a una base propia
sin tocar la web. Hay que agregarlo en Supabase a Data API > Exposed schemas; `web_copia` nunca se expone.

### `web.catalogo`
Una fila por medida publicable. Clave `producto_id`. Columnas: `codigo` (solo para la lista de pedido y WhatsApp),
`categoria_id`, `categoria`, `categoria_slug`, `categoria_imagen_url`, `familia_id`, `familia`, `familia_slug`,
`familia_imagen_url`, `grupo_slug` (identificador estable del grupo de medidas, de `web_copia.grupos`), `nombre`
(`web_nombre`; si no hay, desde la etapa 2 el nombre sugerido `web_copia.nombre_publico(familia, caracteristica)`; si
tampoco, `nombre`), `caracteristica`, `marca`, `medida` (`unidad_medida`), `medida_slug` (único dentro del grupo;
si dos medidas dan el mismo, la más antigua lo conserva y las demás le suman su código), `orden_medida`, `descripcion`,
`imagen_url`, `foto_propia` (hay `imagen_subida`), `precio` (precio final con IVA, > 0), `vender_por_fraccion`,
`medida_venta`, `precio_por_unidad_medida`, `cantidad_minima_venta`, `disponibilidad` (`disponible`, `pocas` si
`stock_actual <= greatest(stock_minimo, 2)`, `agotado` si no hay stock ni remanente de fracción), `destacado`,
`precios_cantidad` (jsonb `[{"desde", "precio"}]`), `promociones` (jsonb `[{"nombre", "precio", "desde", "hasta"}]`:
las activas que no han terminado y son más baratas, también las programadas; la tienda elige la vigente según la hora,
nota 30), `creado_en`, `actualizado_en`. Nada de costos, márgenes, proveedores,
stock exacto, bodega ni ubicación.

Entra un producto si está activo, `web_publicar`, no `por_completar`, con precio > 0, categoría y familia, y no es de
"prueba sistema".

### `web.negocio`
Registro único (`id = 1`): `nombre`, `direccion`, `ciudad`, `telefono`, `whatsapp` (de `whatsapp_negocio`),
`horario_atencion`, `redes_sociales`, `logo_url`, `horario` y `domicilios` (de `web_horario` y `web_domicilios`, nota 27),
`ubicacion_local` (de `web_ubicacion`, nota 28), `aviso`, `banners`, `dias_especiales` y `categorias` (de las columnas
`web_*` de la nota 29), `actualizado_en`. Sin NIT, correo, régimen ni montos de caja.

### `web.cambios_catalogo`
> Migración `catalogo_al_instante` (SQL en `sql/catalogo_al_instante.sql`).

Dos filas, `catalogo` y `negocio`, con `cambiado_en`: la hora del último cambio de `web.catalogo` o `web.negocio`. La
marcan los triggers `trg_tienda_*` (AFTER por sentencia, con tabla de transición; solo cuentan las sentencias que
cambiaron filas) con `web_copia.marcar_cambio_tienda()`. Una vez por transacción y por etiqueta, la función también le
pide a la tienda que mire la tabla: `net.http_post` sin datos a la dirección del secreto `tienda_aviso_url` de Vault
(si no existe, solo marca la hora). La tienda (`/api/catalogo-cambio`) lee la tabla con la clave pública y borra su
copia guardada de esa etiqueta. Si el aviso falla, la escritura sigue y la tienda vuelve a leer en máximo 5 minutos.

### `web.kits`
Una fila por kit activo y publicado cuyos productos estén todos activos (nota 32). Clave `kit_id`. Columnas: `slug`
(único), `nombre`, `descripcion`, `imagen_url`, `componentes` (jsonb `[{"producto_id", "cantidad"}]` en el orden del kit),
`orden`, `actualizado_en`. Sin precios: la tienda toma los de `web.catalogo` y oculta el kit si falta alguno.
Con la nota 33 (pendiente) suma `descuento_pct`, `banner` y `precio_kit` en cada componente.
La llenan `web_copia.refrescar_kit` y los disparadores de `kits`, `kit_productos` y `productos.activo`; sus cambios
marcan la etiqueta `catalogo` en `web.cambios_catalogo`.

### Permisos
`anon` y `authenticated`: USAGE del esquema y SELECT de `catalogo`, `negocio`, `cambios_catalogo` y `kits` (RLS con política
de lectura `using (true)`). Nadie escribe salvo las funciones de `web_copia` (dueño postgres). Las excepciones son
`web.pedidos` y `web.busquedas`: `anon` solo puede insertar, y un trigger se lleva el dato (ver abajo).
`sql/web_prueba_fuga.sql` revisa que siga así.

### `web_copia` (privado)
- `grupos` (clave `familia_id|caracteristica|marca` en minúsculas → `slug` estable), `errores`, `revisiones`
- `filas_catalogo(claves)` arma las filas esperadas; `refrescar_grupos(claves, productos)` las escribe (solo las que
  cambiaron); `refrescar_negocio()`; `reconstruir_catalogo()` compara todo, corrige y deja el resumen en `revisiones`
- Triggers AFTER por sentencia en `productos` (insert, update y delete; el update solo cuenta si cambió algo que la web
  muestra o un umbral de disponibilidad), `precios_cantidad`, `categorias_producto`, `producto_familias` (update) y
  `configuracion_negocio`. Envuelven la copia en un bloque que guarda el error y deja pasar la operación
- Tarea `pg_cron` `web-reconstruir-catalogo`, diaria a las 8:30 UTC (3:30 a. m. en Bogotá)
- Etapa 2 (migración `web_etapa2_contenido`, aplicada el 2026-12-16; SQL en `sql/web_etapa2_contenido.sql`):
  `palabras` (diccionario `palabra` sin tildes en minúscula → `forma` escrita para el público: tildes, siglas en
  mayúscula, marcas y letras sueltas), `texto_publico(texto)` (pasa cada palabra por el diccionario y deja el resto en
  minúscula; las palabras con números quedan como están) y `nombre_publico(familia, caracteristica)` (familia y
  característica, sin "estándar", primera letra en mayúscula). Solo cambian `web.catalogo.nombre` y `familia`; la
  clave de los grupos y los nombres del sistema no se tocan. Sin permisos para `anon` ni `authenticated`. Al aplicarla:
  3.325 filas reescritas en 1.700 grupos, 539 grupos con tildes, 0 errores; prueba de fuga 86 de 86 tablas cerradas.
  No cambia los tipos generados (public y web quedan igual)

### `web.pedidos` (buzón de pedidos de la tienda)
> Migración `web_etapa5_pedidos`, aplicada el 2026-12-16 (SQL en `sql/web_etapa5_pedidos.sql`).

Única tabla del esquema web en la que `anon` escribe, y siempre está vacía. `anon` tiene solo INSERT por columnas
(`codigo`, `tipo`, `entrega`, `nombre`, `telefono`, `empresa`, `correo`, `direccion`, `barrio`, `notas`,
`zona_hasta_km`, `cliente_lat`, `cliente_lng`, `total_cliente`, `items`, `autoriza_datos`, `texto_autorizacion`; no
`recibido_en`) y una política RLS
de inserción que exige `autoriza_datos`. No puede leer, cambiar ni borrar. El trigger BEFORE INSERT
`trg_recibir_pedido` llama a `web_copia.recibir_pedido()` (SECURITY DEFINER, `search_path` vacío, sin EXECUTE para
nadie): valida teléfono (celular o fijo de 10 dígitos, quita +57), nombre, largos, correo y autorización; límite de 5
pedidos por hora por teléfono y 40 cada 10 minutos en total; 1 a 80 productos sin repetir; cada producto existe en
`web.catalogo`, no está agotado (en cotización sí puede); la fracción exige venta por fracción y múltiplos de
`cantidad_minima_venta`; las unidades son enteras y llevan el precio del tramo que alcanzan. Recalcula todos los precios
con `web.catalogo` (lo que mandó la tienda no cuenta salvo `total_cliente`, que solo se guarda para comparar). La
cotización siempre es "recoger". El domicilio exige dirección, barrio y una zona de `web.negocio.domicilios` (por
`hasta_km`) con su mínimo de compra; el costo sale de la zona. Si llega la ubicación del cliente y el local tiene la
suya, la zona la calcula la base por distancia y la que mandó la tienda no cuenta (nota 28). Guarda en `public.pedidos_web` y devuelve NULL (no queda
nada en el buzón). Los errores para el cliente salen con código P0001; el código repetido da 23505 y la tienda reintenta.

### `web.busquedas` (buzón de búsquedas sin resultado)
> Migración `web_busquedas_y_demanda`, pendiente de aplicar en la base real.

Igual que `web.pedidos`: `anon` solo tiene INSERT de la columna `texto`, con política RLS de inserción; no lee, no
cambia ni borra, y el buzón queda vacío. El trigger BEFORE INSERT `trg_recibir_busqueda` llama a
`web_copia.recibir_busqueda()` (SECURITY DEFINER, `search_path` vacío, sin EXECUTE para nadie): normaliza el texto,
descarta lo que parezca un dato personal (correo, 7 o más dígitos seguidos, enlaces) o tenga menos de 2 letras, limita
a 300 búsquedas por hora en total (`web_copia.limite_busquedas`) y suma en `public.busquedas_sin_resultado`. Devuelve
NULL. La tienda lo llama después de responder, solo cuando la búsqueda no encontró nada.

---

## Notas importantes

1. **Timezone**: Todas las RPCs usan `America/Bogota` para fechas y horas.
2. **Saldos medios de pago**: `efectivo` y `caja_menor` se normalizan a `efectivo` en `saldos_medios_pago`.
3. **Stock**: `stock_actual = stock_bodega + stock_almacen` (calculado por trigger automáticamente).
4. **Precio costo base**: Se actualiza automáticamente con el costo del proveedor marcado `es_costo_base_manual` o, si
   no hay, con el menor precio de `producto_proveedores`.
5. **Descuentos**: máximo 10% por ítem y 10% global. El descuento acumulado (ítems + global) sobre el valor bruto no
   puede superar `configuracion_negocio.max_descuento_porcentaje` (0.10); lo validan el formulario y `registrar_venta` /
   `registrar_venta_credito`. Si se edita el total a mano, el formulario lo envía en `p_total_manual`: debe ser mayor que
   cero y no superar el total calculado (redondeado a la centena), y la diferencia se suma a `total_descuentos`.
6. **Ticket número**: Único por fecha, se reinicia cada día.
7. **Garantías**: Un producto en garantía NO regresa al inventario hasta confirmar `recibir_garantia()`.
8. **Arqueo**: Solo uno por día (`fecha` UNIQUE). Compara lo contado con el saldo `efectivo`, lo deja en 0 y suma lo contado a caja mayor (nota 21).
9. **Respaldo**: el esquema privado `respaldo` (no expuesto por la API) guarda copias tomadas antes de cada carga del
   catálogo. `*_20261029`: `productos`, `producto_proveedores`, `producto_familias`, `unidades_medida` y
   `movimientos_inventario`. `*_20261031` (antes de cargar el catálogo desde facturas): `productos`,
   `producto_proveedores`, `producto_familias`, `movimientos_inventario`, `proveedores`, `ventas`, `venta_items`,
   `venta_pagos`, `venta_servicios`, `movimientos_caja`, `saldos_medios_pago` y `configuracion_negocio`. Se pueden
   borrar cuando el catálogo nuevo esté validado.
10. **Facturas históricas**: las 233 facturas cargadas el 2026-10-31 desde los PDF de proveedores no tienen filas en
    `pagos_factura_proveedor` ni movimientos de caja; las vencidas se registraron directamente como `pagada`.
11. **Precios de venta** (migración `grupos_medidas_y_escala_de_precios`, 2026-11-04): solo un administrador cambia
    `precio_venta` o `precio_por_unidad_medida` de un producto existente; la base lo exige con
    `trg_proteger_precios_productos` y el formulario de producto bloquea esos campos a los empleados. Cada cambio queda en
    `historial_precios`. La escala de precios de un grupo de medidas sugiere `costo × (1 + IVA) / (1 − margen)` redondeado
    hacia arriba (por defecto a $50 bajo $1.000 y a $100 desde $1.000) y guarda con `aplicar_escala_precios`.
12. **Peso por unidad** (migración `peso_por_unidad`, 2026-11-04): `productos.peso_unitario_g` es solo informativo. Con
    él la app calcula cuánto deben pesar N unidades y cuántas unidades hay en un peso: en Nueva venta, al contar inventario
    en Editar producto ("Contar por peso": peso total menos el recipiente, dividido por el peso de una unidad) y por medida
    en el grupo. No cambia precios ni ventas; el conteo por peso llena el stock del formulario y, al guardar,
    `guardar_producto` deja el movimiento `ajuste` con la nota "Conteo por peso" (desde el 2026-11-07; antes no dejaba
    movimiento).
13. **Precios por cantidad** (migración `precios_por_cantidad`, 2026-11-04): desde cierta cantidad de un mismo producto,
    cada unidad vale menos (`precios_cantidad`). Las reglas son las mismas en la base y en `src/lib/precios-cantidad.ts`:
    - Hasta 5 por producto y solo los define un administrador (`guardar_precios_cantidad`). La cantidad es un entero
      desde 2, sin repetir; cada precio es menor que el precio normal y que el del tramo anterior, y nunca queda bajo el
      costo con su IVA (`costo neto × (1 + porcentaje_iva / 100)`). Un producto que se vende por fracción no los admite.
    - En la venta (`registrar_venta`, `registrar_venta_credito`) se suma lo que se lleva del mismo producto (líneas no
      fraccionadas) y se cobra el tramo de mayor cantidad mínima que alcance: todas las unidades a ese precio, con el IVA
      de ese precio. `venta_items.precio_cantidad_desde` guarda el tramo.
    - Una línea con precio por cantidad no admite descuento, y la venta que la tenga no admite descuento global ni total
      editado; los demás productos sí admiten descuento por línea.
    - Si un ítem trae `precio_unitario` (el precio que mostró la pantalla) y no coincide con el que calcula la base, la
      venta se rechaza con un aviso para volver a agregar el producto.
    - En un cambio (`cambiar_productos`), lo agregado toma el precio por cantidad según lo que se agrega del mismo
      producto, salvo en una venta con descuento global (porcentaje o total editado), donde va a precio normal.
    - Devoluciones y anulaciones devuelven el precio pagado, como siempre. La cotización usa la misma regla.
14. **Recepción de mercancía** (migración `recepcion_mercancia`, 2026-11-04):
    - El administrador abre la recepción de una factura (`crear_recepcion`, que también crea la factura del proveedor;
      los pagos siguen por Proveedores y se pueden hacer antes de cerrar).
    - Los empleados transcriben los renglones; el administrador aprueba los precios y después se cuenta (desde el
      2026-11-07: un renglón sin precio aprobado no se puede contar). Se cuenta a ciegas: la app muestra el precio
      aprobado pero no lo facturado. Al marcar un renglón, lo bueno entra al inventario repartido entre almacén y bodega
      (por ejemplo, 10 al almacén y 5 a la bodega) con un movimiento por lugar; las averiadas no entran. Una corrección
      del conteo o del reparto mueve la diferencia en cada lugar.
    - Un producto que no existe queda como renglón pendiente hasta asociarlo a uno existente, o hasta que el
      administrador lo cree (formulario de producto prellenado, que lo asocia al guardar) o lo agregue a una familia o
      grupo de medidas (`crear_miembro_familia_renglon`).
    - El administrador aprueba costos y precios (`aprobar_precios_recepcion`) y cierra (`cerrar_recepcion`). Con
      diferencias queda la reclamación pendiente: lo que llegue después se registra corrigiendo el conteo, y se cierra
      con `resolver_reclamacion_recepcion`.
15. **Código corto** (migración `codigo_corto_productos`, 2026-11-05): el código de un producto es un prefijo de 3 letras
    de su familia y un consecutivo (`COD-0012`). Lo asigna `trg_asignar_codigo_producto` cuando el producto llega sin
    código; un código escrito a mano se respeta y, al editar sin código, se conserva el anterior. El formulario de
    producto, el panel de familias y la recepción ya no arman el código largo de antes (`generarSKU`). Los productos del
    catálogo pasaron al código corto al corregir su familia (arreglo del catálogo, lotes 1 a 6, 2026-11-05); desde
    entonces todos los productos activos tienen código corto. Antes del arreglo se copió el catálogo completo en
    `respaldo.productos_20261105`, `respaldo.producto_proveedores_20261105` y `respaldo.producto_familias_20261105` (el
    esquema `respaldo` no está expuesto a la app).
16. **Arreglo del catálogo por lotes** (migración `catalogo_lotes_staging`, 2026-11-05): las tablas
    `respaldo.catalogo_lote_grupos`, `catalogo_lote_medidas`, `catalogo_lote_descripciones`, `catalogo_lote_nuevos`,
    `catalogo_lote_params` y `catalogo_lote_plantilla` guardan el mapa revisado de cada lote (nombre actual y marca →
    familia, característica, categoría y marca nueva; cambios de medida; descripciones; medidas nuevas) y la plantilla SQL
    que lo aplica. Solo las usan `postgres` y `service_role` (sin permisos para `anon` ni `authenticated`). La plantilla
    comprueba conteos y huellas md5 del mapa, da un nombre temporal a los productos del lote antes de renombrarlos (el
    índice único se revisa fila por fila) y verifica que no cambien stock, costos, precios, imágenes, proveedores,
    movimientos ni historial. Se pueden borrar junto con el resto del esquema `respaldo`.
17. **Mover productos e inventario por tarjetas** (migración `mover_productos`, 2026-11-06): el inventario se navega por
    categoría → familia → grupo de medidas → productos (`src/lib/inventario-arbol.ts`, `inventario-navegador.tsx`). Un
    producto nuevo solo se crea dentro de una categoría, familia y grupo elegidos en el inventario (`inventario/nuevo`
    recibe `desde` = otra medida del grupo, o `categoria` + `familia` + `caracteristica` + `marca`); al crearlo,
    `producto-form.tsx` llama a `mover_productos` con la familia y la característica del nombre para asignar `familia_id`
    (`guardar_producto` no la guarda). Las acciones de mover, sacar del grupo (misma familia, otra característica) y
    desactivar están en `acciones-inventario.tsx`.
18. **Imágenes y medidas desde las webs de los proveedores** (2026-11-06): la imagen de un producto es la de su grupo de
    medidas (familia + característica + marca), enlazada desde la web del proveedor cuando su referencia coincide
    (Sumatec por GraphQL de Magento; Importadora Superior, Ferremakros, Normaplas y Uyustools por la Store API de
    WooCommerce; Boccherini por la API de catálogo de VTEX). Las medidas intermedias que el proveedor vende dentro del
    rango del grupo se crearon activas, con stock 0 y costo estimado entre vecinas (nota "Costo estimado desde … (catálogo
    web del proveedor 2026-11-06)" en `producto_proveedores`). Las cargas quedaron en `respaldo.web_img_20261106` y
    `respaldo.web_nuevos_20261106`, y el catálogo previo en `respaldo.productos_20261106` y
    `respaldo.producto_proveedores_20261106`. Los productos repetidos se unieron: el stock pasó al que queda con un
    movimiento `ajuste`, el proveedor del repetido quedó como proveedor adicional y el repetido quedó inactivo.
19. **Tarjetas, permisos, recepción y alta rápida** (migración `mejoras_inventario_recepcion_horario`, 2026-11-07):
    - Las tarjetas de Inventario se editan (nombre e imagen): la categoría directo, la familia con `editar_familia` y el
      grupo de medidas con `editar_grupo_medidas`. La imagen de la familia y la categoría es solo de la tarjeta; la del
      grupo se copia a todas sus medidas. Cambiar la imagen de un producto en "Editar producto" solo cambia ese producto.
    - `permisos_empleado`: el día que un empleado no asiste. Alerta para administradores en el Inicio.
    - Recepción: transcribir → aprobar precios → contar (repartiendo entre almacén y bodega) → cerrar. La columna
      `recepcion_items.destino` se reemplazó por `cantidad_almacen`, `ingresado_bodega` e `ingresado_almacen`
      (`contar_renglon_recepcion` cambió `p_destino` por `p_cantidad_almacen`; se borró la firma vieja).
    - Alta rápida (Nueva venta): el producto nace con `por_completar` y aparece en Inventario › Por completar y en las
      alertas del Inicio hasta que tenga categoría, familia y proveedor con costo. "Editar producto" pone en su familia a
      un producto sin familia cuyo nombre sigue "Familia - Característica" (con `mover_productos`).
    - `guardar_producto` deja movimiento `ajuste` cuando un cambio de stock se guarda al editar.
20. **Conteo, bitácora y borrado de desactivados** (migraciones `registrar_conteo_inventario` y
    `bitacora_y_borrado_productos`, 2026-11-13; SQL completo en `sql/`):
    - `registrar_conteo_inventario(p_conteos jsonb)`: ajusta almacén y bodega de varios productos en una transacción.
      Rechaza el conteo si el stock cambió desde que se cargó la pantalla. Administrador y empleado. `SECURITY DEFINER`.
    - `bitacora` (solo SELECT para administradores; la escriben triggers `trg_bitacora_*` en 26 tablas) y
      `bitacora_borrados` (rastro de borrados de la bitácora; rechaza UPDATE, DELETE y TRUNCATE).
    - `productos.desactivado_en` (trigger `trg_marcar_desactivado`), `producto_tiene_registros(uuid)`,
      `eliminar_producto_desactivado(uuid)` (administrador) y `purgar_productos_desactivados()` (tarea `pg_cron`
      `purgar-productos-desactivados`, diaria a las 8:15 UTC; solo la ejecuta la base).
21. **Dinero: cuadre de caja y medios** (migraciones del 2026-11-18 y 2026-11-19; SQL en `sql/`):
    - `cierre_caja_saldo_efectivo`: `cerrar_caja_arqueo` espera el saldo `efectivo` de `saldos_medios_pago` desde el último
      cierre (lo mueven todas las RPC de dinero); entradas y salidas del día salen de `movimientos_caja` y la diferencia es
      el "arrastre" de días sin cerrar. Antes no contaba los abonos en efectivo y restaba dos veces las anulaciones.
    - `cuadre_caja_mayor`: un solo saldo de caja mayor (`saldos_medios_pago` medio `caja_mayor`, copiado a `caja_mayor` por
      trigger). Antes los gastos, retiros, pagos y nómina "desde caja mayor" no la descontaban. `transferir_entre_fondos`
      deja salida y llegada. Se creó `retiros.registrado_por` (antes todo retiro fallaba).
    - `validar_pagos_venta`: `registrar_venta` rechaza pagos negativos y pagos que no suman el total (tolerancia $1).
    - Cuadre: cada medio (`nequi`, `daviplata`, `tarjeta`, `caja_mayor`) es la suma de sus movimientos (ingresos más
      llegadas, menos egresos y salidas); `credito` es la suma de `ventas_credito.saldo_pendiente` pendientes; `efectivo` es
      lo movido desde el último arqueo.
    - **Devoluciones**: `devolver_productos` no baja `ventas.total`; anota lo devuelto en `ventas.monto_devolucion` y las
      unidades en `devolucion_items`. Toda cifra de ventas debe restarlo (`totalNetoVenta` y `costoLineaVenta` en
      `src/lib/costo-venta.ts`). `cambiar_productos` sí actualiza el total.
    - Otras del 2026-11-18: `hoja_de_tareas` (tablas `tareas` y `tareas_plantillas`, `marcar_tarea`), `garantias_y_fraccion`
      (`registrar_garantia`), `iva_fraccion_y_editar_factura` (`editar_factura_proveedor`) y
      `unir_grupos_y_politicas_con_sesion` (`unir_grupos_medidas`; políticas `to authenticated`).
22. **Funciones sin uso cerradas** (migración `cerrar_funciones_sin_uso`, 2026-11-19; SQL en `sql/`): `abrir_caja`, `cerrar_caja`
    y `rls_auto_enable` ya no se pueden ejecutar con sesión (la app no las usa). Revisión del mismo día: ninguna función
    `SECURITY DEFINER` se ejecuta sin sesión y todas las de administrador validan el rol por dentro; los tipos de
    `database.types.ts` coinciden con el esquema.
23. **Categorías con la referencia de Ranger** (2026-11-19, solo datos; SQL en `sql/catalogo_categorias_referencia_ranger.sql`):
    se crearon 6 categorías (Llaves y Copas, Accesorios para Herramienta Eléctrica, Seguridad Industrial, Herramientas de
    Medición, Gas y Automotriz) y se movieron 450 productos de familias enteras siguiendo cómo agrupa sus productos la
    tienda de Ranger. Solo cambió `productos.categoria_id`: nombres, marcas, medidas, códigos, stock y precios quedaron
    igual. Quedan 27 categorías, todas con imagen. Una familia puede estar en dos categorías cuando son productos distintos
    (pistola de silicona eléctrica y de calafateo, sonda para cable y para cañería, buje de PVC y de caucho, válvula de gas
    y de agua).
    Lote 2 (`sql/catalogo_referencia_ranger_lote2.sql`): familias nuevas Volvedor y Mango En T con 4 productos que
    estaban en Rache (mismo código), la pinza de masa a Accesorios para Herramienta Eléctrica y el soplete a Herramientas
    Manuales. Lote 3 (`sql/catalogo_referencia_ranger_lote3.sql`): registros de gas a Gas, guaya a Herrajes y acople
    rápido a Accesorios para Herramienta Eléctrica. En los dos lotes, 257 productos llevan al final de la descripción
    "También se conoce como ..." con otros nombres de la herramienta (llave combinada, Stillson, ratchet, broquero,
    garrucha...), porque `buscar_productos` también busca en la descripción. Ranger no vende eléctricos, tornillería,
    sanitarios ni PVC, así que no hay más lotes con esa referencia.
    Lote 4 (`sql/catalogo_categorias_lote4.sql`, inferido del propio catálogo): categorías nuevas Iluminación (bombillos,
    paneles y demás LED, rosetas, portalámparas, fotoceldas, sensores de movimiento, linternas), Electrónica, Audio y Video
    (antenas, cables y conectores, convertidores, soportes para TV, pilas, componentes) y Empaque y Amarre (amarres
    plásticos, cuerdas, piolas, hilos, pulpos, zunchos, vinipel, cartón); el pegante y la trampa para ratas van a Jardín y
    Agropecuario. Quedan 30 categorías; Eléctrico queda con la instalación eléctrica.

24. **Imágenes subidas** (migración `imagenes_subidas`, 2026-11-19; SQL en `sql/imagenes_subidas.sql`): bucket público
    `imagenes` de Supabase Storage (máximo 1 MB, solo WebP, JPEG o PNG; subir pide sesión, borrar archivos pide ser
    administrador). Productos, categorías y familias tienen `imagen_subida` e `imagen_enlace`; proveedores y
    `configuracion_negocio`, `logo_subido` y `logo_enlace`; `profiles`, `foto_subida` y `foto_enlace`. La columna de
    siempre (`imagen_url`, `logo_url`, `foto_url`) es la que lee toda la app y la llena el trigger
    `trg_sincronizar_imagen` (función `sincronizar_imagen`): la foto subida si hay, si no el enlace. Quien escribe
    directo esa columna (guardar_producto, guardar_familia, editar_familia, editar_grupo_medidas,
    crear_miembro_familia_renglon) sigue funcionando: una URL del bucket queda como foto subida y el enlace se conserva
    de respaldo; otro enlace reemplaza la foto subida; vacío quita las dos. Las imágenes que había quedaron como enlace.
    Al cambiar una foto, el archivo anterior se queda en el bucket (no se borra solo).

25. **Ventas paralelas, borradores, transferencias y bonos por ventas** (migración `ventas_en_curso_y_bonos_ventas`,
    2026-11-21; SQL en `sql/ventas_en_curso_y_bonos_ventas.sql`). Tabla `ventas_en_curso`: la app guarda ahí las ventas
    paralelas con productos (una venta normal, sola, no se guarda). El trigger `trg_limitar_ventas_en_curso` impide más de
    3 abiertas o en borrador por vendedor. La tarea `pg_cron` `vencer-ventas-en-curso` (cada minuto, función
    `vencer_ventas_en_curso`) devuelve a quien la pasó una venta no aceptada en 15 minutos, pasa a borrador las que llevan
    15 minutos sin cambios y elimina los borradores con más de 15 minutos, dejando cada eliminación en la bitácora
    (origen automático). La app (vigilante en `src/components/layout/vigilante-ventas.tsx`) revisa cada 15 segundos y
    avisa en ventana. `configuracion_negocio.bonos_ventas`: `{"equipo": [{tope, bono}], "individual": [{tope, bono}]}`,
    hasta 3 de cada uno; la nómina los sugiere (`src/lib/bonos-ventas.ts`) y el administrador los aprueba antes de
    pagar; se guardan dentro de `nominas.bonificaciones` con su motivo.

26. **Página web: esquema `web` aislado** (migración `web_etapa1_esquema_web`, aplicada el 2026-12-16; SQL en `sql/web_etapa1_esquema_web.sql`). La web lee solo el esquema `web` (ver la sección Esquema web),
    que llenan en un solo sentido los triggers de `web_copia` y una reconstrucción nocturna. `anon` pierde todo permiso
    sobre las tablas y secuencias de public (y los privilegios por defecto de `postgres` en public dejan de dárselos); los
    de `supabase_admin` no los puede cambiar el dueño del proyecto y la prueba de fuga los informa como aviso. Columnas
    nuevas: `productos.web_publicar`, `web_nombre`, `web_destacado` y `configuracion_negocio.horario_atencion`,
    `redes_sociales`. Prueba de fuga: `sql/web_prueba_fuga.sql` (desde la base) y `scripts/prueba-fuga-web.mjs` (desde
    internet con la clave pública; workflow `.github/workflows/prueba-fuga-web.yml`). La bitácora (`trg_bitacora_cambio`)
    no registra los cambios de `web_*`. Con un catálogo de unos miles de productos, un cambio de precio tarda unos 5 ms más por la copia y la
    reconstrucción completa menos de medio segundo (medido en una base local de prueba).
27. **Página web: configuración de la tienda** (migración `web_etapa4_configuracion`, aplicada el 16 dic 2026; SQL en
    `sql/web_etapa4_configuracion.sql`). `configuracion_negocio` gana `web_horario`, `web_domicilios` y `web_url`, que se
    editan en Sistema > Página web > Configuración de la tienda (solo administrador). La copia pasa horario y domicilios
    a `web.negocio`; la dirección de la tienda no se publica. La tienda muestra horario y domicilio solo si están
    guardados aquí; los precios de los productos ya salen solo del sistema (`web.catalogo`).
28. **Página web: domicilio por ubicación** (migración `web_etapa5_ubicacion`, aplicada el 2026-12-16; SQL en
    `sql/web_etapa5_ubicacion.sql`). El administrador guarda la ubicación del local en Página web > Configuración de la
    tienda (`configuracion_negocio.web_ubicacion`, copiada a `web.negocio.ubicacion_local`). En la tienda, el cliente
    puede tocar "Usar mi ubicación" (permiso del navegador, sin servicios pagos); manda `cliente_lat` y `cliente_lng` al
    buzón y `web_copia.recibir_pedido()` mide la distancia en línea recta (haversine, radio 6371 km, 2 decimales) y
    elige la zona más cercana que la cubra; más allá de la última zona rechaza el domicilio. Sin ubicación del cliente o
    del local, vale la zona elegida a mano (`zona_por = 'manual'`). Las coordenadas son dato personal: solo se guardan en
    domicilios y el texto de autorización lo dice. La bandeja muestra la distancia y un enlace a Google Maps.
29. **Página web: portada y avisos** (migración `web_portada_avisos`, aplicada el 17 dic 2026; SQL en
    `sql/web_portada_avisos.sql`). `configuracion_negocio` gana `web_aviso`, `web_banners`, `web_dias_especiales` y
    `web_categorias`, con revisiones de forma (aviso con mensaje de 1 a 160 letras, hasta 6 banners, 60 días y 200
    categorías). Se editan en Sistema > Página web > Portada y Tienda (solo administrador) y la copia las pasa a
    `web.negocio`. Sin tablas nuevas ni cambios de permisos; la tienda revisa cada valor antes de mostrarlo.

30. **Promociones con fecha** (SQL en `sql/promociones.sql`; pendiente de aplicar en la base real): un precio especial
    por producto entre dos momentos, que se cobra igual en caja, en cotización, en cambios y en la tienda web. Las
    reglas son las mismas en la base, en `src/lib/promociones-precio.ts` y en `src/lib/precios.ts` de la tienda:
    - El precio fijo del producto manda; si no tiene, el porcentaje de la promoción redondeado hacia abajo a $50. Vale
      desde `desde` (incluido) hasta `hasta` (excluido) y solo si está activa. Si hay varias, gana la más barata, y
      solo si es más barata que el precio normal. Aplica a la venta por unidades, no a la venta por fracción.
    - El precio de la promoción reemplaza al normal como base: un precio por cantidad aplica solo si es más barato que
      esa base. En ese caso la línea lleva el tramo y no la promoción (`promocion_id` null).
    - Una línea en promoción no admite descuento, y la venta que la tenga no admite descuento global ni total editado.
      `registrar_venta` y `registrar_venta_credito` rechazan la venta si el precio que mostró la pantalla no coincide.
    - En un cambio, lo agregado toma la promoción vigente, salvo en una venta con descuento global (va a precio normal).
    - `recibir_pedido` calcula el precio de la web con la promoción vigente en el momento del pedido;
      `web.catalogo.promociones` lleva las activas y programadas para que la tienda muestre el precio sin esperar.
      Los disparadores de `promociones` y `promocion_productos` refrescan el catálogo de los productos tocados.

31. **Listas de precios para clientes frecuentes** (SQL en `sql/listas_precios.sql`, prueba en
    `sql/pruebas_web/07_listas_precios.sql`; aplicada en la base real el 2026-12-17): un precio menor que el normal para
    los clientes que tienen la lista. Las reglas son las mismas en la base y en `src/lib/listas-precios.ts`:
    - El precio propio del producto en la lista manda; si no tiene, el porcentaje de la lista redondeado hacia abajo a
      $50. Solo cuenta si es menor que el precio normal y no queda bajo el costo con IVA: si el costo sube, ese producto
      vuelve al precio normal para esos clientes. Una lista pausada no se cobra.
    - Nunca se suma a una promoción: `precio_especial` toma la más barata de las dos (en empate, la promoción). Un
      precio por cantidad aplica solo si es más barato que esa base, y entonces la línea lleva el tramo y no la lista.
    - Una línea con precio de lista no admite descuento, y la venta que la tenga no admite descuento global ni total
      editado. `registrar_venta`, `registrar_venta_credito` y los cambios cobran con `precio_especial` del cliente de la
      venta y rechazan la venta si el precio de la pantalla no coincide.
    - Un cliente sin lista paga exactamente lo mismo que antes (las mismas funciones dan los mismos precios). La tienda
      web no usa listas: sus pedidos no tienen cliente identificado.

32. **Kits** (SQL en `sql/kits.sql`, prueba en `sql/pruebas_web/08_kits.sql`; aplicado en la base real el 17-dic-2026):
    productos que se venden juntos, como todo lo de instalar una lámpara.
    - Un kit no tiene precio ni descuento. En caja (botón Kit de Nueva venta) cada producto entra como una línea normal
      por unidades, con su promoción, precio por cantidad y lista del cliente, igual que si se agregara uno por uno. Las
      RPC de venta no cambian. El kit entra completo o no entra: si un producto está desactivado o no alcanza en el
      almacén, se avisa y no se agrega nada (`src/lib/kits.ts`).
    - En la tienda, `web.kits` solo lleva kits activos, publicados y con todos sus productos activos; la tienda los
      muestra con los precios de `web.catalogo` y los oculta si alguno de sus productos no está en el catálogo. El
      botón agrega cada producto a la lista de pedido, y el pedido se cobra como siempre en `recibir_pedido`.
    - `web_copia.marcar_cambio_tienda` trata `web.kits` como parte del catálogo (etiqueta `catalogo`).

33. **Descuento de kit completo y banner** (SQL en `sql/kits_descuento.sql`, prueba en
    `sql/pruebas_web/09_kits_descuento.sql`; aplicada en la base real el 2026-12-17 con apply_migration kits_descuento):
    - `kits.descuento_pct` (0 a 10, un decimal) lo fija el administrador. Solo vale con el kit completo: todos sus
      productos, cada uno en una sola línea por unidades marcada con `kit_id`, sin descuento por línea y en la misma
      cantidad de kits (`kits_completos`). `guardar_kit` no deja guardar un descuento que ponga un producto bajo su costo
      con IVA y dice el máximo.
    - `precio_kit(producto, pct)`: precio normal menos el descuento, redondeado hacia arriba a $50; si queda bajo el
      costo con IVA o no baja, el normal.
    - `registrar_venta` y `registrar_venta_credito` cobran cada línea del kit al menor entre su precio de kit y el que ya
      tendría (promoción, lista o precio por cantidad, que cuenta todo el producto de la venta); nunca los dos. Una
      venta con kits no admite descuento global ni total editado. Guardan `venta_items.kit_id`. Una línea marcada con un
      kit incompleto se rechaza (`validar_kits_venta`).
    - `web_copia.recibir_pedido` hace lo mismo con los pedidos de la tienda, pero un kit incompleto no se rechaza: sus
      líneas se cobran a su precio normal. El pedido guarda `kit_id` y el nombre del kit en cada línea.
    - `kits_venta()` da a caja los kits activos con su descuento y el precio de kit de cada producto.
    - `web.kits` suma `descuento_pct`, `banner` y `precio_kit` por componente; se recalcula cuando cambia el precio o el
      costo de un producto del kit, y no se reescribe si nada cambió.
    - Lo que no va en un kit con descuento se cobra exactamente igual que antes.

34. **Cupones** (migraciones `cupones_1_tablas_y_copia`, `cupones_2_funciones` y `cupones_3_pedidos_web`, aplicadas
    el 2026-12-17; SQL en `sql/cupones.sql`, prueba en `sql/pruebas_web/10_cupones.sql`; el bloque comentado al final
    del archivo la deshace):
    - `cupones`: los crea, pausa, cambia y borra solo un administrador (`guardar_cupon`, `eliminar_cupon`; página
      `/dashboard/cupones`). Dos tipos: `codigo` (el administrador escribe el código, de 5 a 20 letras y números, y lo
      reparte por fuera, por ejemplo en un evento) y `automatico` (se entrega solo cuando el cliente hace algo:
      `compra_mayor` desde `monto_disparo`, `primera_compra`, y `registro` e `instalar_app`, que quedan listos pero no
      se entregan mientras no existan la cuenta de cliente ni la app). Porcentaje de 1 a 10 con un decimal, compra
      mínima, categorías, fechas, usos máximos y días de vigencia para los automáticos.
    - `cupones_emitidos`: cada cupón automático entregado tiene su propio código `CA-XXXX-XXXX`, atado al celular del
      cliente y de un solo uso (`emitir_cupones_venta` después de cada venta; `anular_cupon_emitido`).
    - `cupones_usos`: un uso por cliente (celular) y cupón con código (`cupones_usos_cliente_idx`, solo filas con
      `emitido_id` nulo) y un uso por código automático (`cupones_usos_emitido_idx`); así un cliente puede usar un
      segundo código de la misma regla automática. Si la venta de caja se anula, el uso se libera (`tg_cupones_venta`);
      el de un pedido web solo se libera al cancelar el pedido (`tg_cupones_pedido`): con la venta anulada el pedido
      puede volver a aceptarse y venderse con el cupón. Migración `cupones_arreglos` (2026-12-17, auditoría; SQL en
      `sql/cupones_arreglos.sql`, con el bloque para deshacer).
    - Qué se descuenta: solo las líneas por unidades, fuera de un kit y a precio normal (sin promoción, precio por
      cantidad ni lista), de las categorías del cupón. Cada una se cobra a `precio_kit(producto, pct)`: menos el
      porcentaje, hacia arriba a $50 y nunca bajo el costo con IVA. No se suma con ningún otro descuento. Lo que no
      entra se cobra exactamente igual que antes.
    - Caja: `validar_cupon_caja(codigo, cliente, líneas)` da el porcentaje de cada línea (redondeado hacia arriba a 6
      decimales y con tope en el del cupón, para que el total nunca suba) y la venta se registra con
      `registrar_venta_con_cupon` o `registrar_venta_credito_con_cupon` (`SECURITY INVOKER`): llaman a las de siempre y
      guardan el uso con `canjear_cupon_venta` en la misma transacción, así que si el cupón ya no sirve no queda venta;
      no admiten descuento global ni total editado. Si cambian las líneas o el cliente, caja quita el cupón.
    - El cupón de compra grande se entrega según el total neto (total menos lo devuelto) y `tg_cupones_venta` (sobre
      `estado`, `total` y `monto_devolucion` de `ventas`) anula el que no se ha usado si una devolución parcial o un cambio
      deja la venta por debajo de `monto_disparo`; una devolución completa anula la venta y con ella sus cupones.
      Migración `cupones_caja_y_devoluciones` (aplicada el 17-dic; SQL en `sql/cupones_caja_y_devoluciones.sql`, prueba en
      `sql/pruebas_web/11_cupones_caja.sql`).
    - Tienda: `web.cupones` no guarda el código: solo una pista (2 caracteres del sha256), sal y un hash PBKDF2-SHA256
      de 100000 vueltas, con los campos del cupón; `web.cupones_excluidos` dice qué productos no puede tocar cada
      porcentaje. `web.pedidos.cupon` lleva el código y `recibir_pedido` lo vuelve a validar y cobra; cada línea queda
      con `cupon` y `precio_sin_cupon`, y `pedidos_web` guarda `cupon_codigo`, `cupon_id` y `descuento_cupon`.
35. **Factura electrónica de venta** (migración `factura_electronica_emision`, SQL en `sql/factura_electronica_emision.sql`,
    prueba en `sql/pruebas_web/12_factura_electronica.sql`; aplicada el 18-dic con el sí de Luis):
    - `clientes` suma `tipo_documento` (tabla 13.2.1 de la DIAN, por defecto 13 cédula), `dv`, `tipo_persona`,
      `responsabilidad_fiscal` (R-99-PN por defecto), `responsable_iva` y `municipio_codigo` (DANE).
    - `facturacion_config` (un registro, `id = true`): `conector` (`simulado`, `dian`, `siigo`), `ambiente` (`pruebas`,
      `produccion`), `emisor` (jsonb con razón social, NIT, DV, dirección, municipio, correo...), `software_id`,
      `test_set_id`, `siigo` (jsonb con los identificadores de comprobante, vendedor y formas de pago) y
      `emitir_al_vender` (apagado: la caja solo factura sola si el administrador lo enciende). La leen todos con sesión;
      la cambia el administrador. Sin secretos.
    - `facturacion_resoluciones`: numeración por ambiente y tipo (`factura` con resolución, prefijo de hasta 4, rango y
      vigencia; `nota_credito` con su consecutivo). Una sola activa por ambiente y tipo; `siguiente` lo avanza la base.
    - `facturas_electronicas`: una fila por factura o nota (`numero_completo` = prefijo + número, único por ambiente),
      con la foto de la venta en `documento`, `estado` (`pendiente`, `aceptada`, `rechazada`, `error`,
      `no_disponible`), `cufe`, `xml` firmado, `respuesta`, `mensajes`, `intentos` y `externo_id` (Siigo). Una factura por
      venta, ambiente y conector; una nota por devolución y una por anulación. La leen todos; nadie la escribe directo.
    - RPC: `preparar_factura_electronica(venta)` (vendedor o administrador: valida cliente con documento, venta no
      anulada y resolución vigente con números; reserva el número con bloqueo y guarda la foto; si ya existe devuelve la
      misma), `preparar_nota_credito(factura, devolucion?)` (administrador; sin devolución es la anulación, concepto 2;
      no deja acreditar más que la factura), `registrar_resultado_factura` (solo `service_role`: el servidor anota estado,
      CUFE y XML; una aceptada ya no cambia), `borrar_facturas_simuladas()` (administrador; reinicia la numeración de
      pruebas), `guardar_secreto_facturacion(nombre, valor)` (administrador; guarda o borra en Vault
      `fe_certificado`, `fe_certificado_clave`, `fe_software_pin`, `fe_clave_tecnica_pruebas`,
      `fe_clave_tecnica_produccion`, `siigo_usuario`, `siigo_llave`), `secretos_facturacion_guardados()` (administrador:
      solo nombres y fecha) y `secretos_facturacion()` (solo `service_role`).
    - El XML, el CUFE, la firma XAdES y los envíos viven en `src/lib/facturacion/` y `src/app/api/facturacion/` (ver
      `docs/factura-electronica.md`).
36. **Asistente de WhatsApp** (migración `asistente_whatsapp`, SQL en `sql/asistente_whatsapp.sql`, prueba en
    `sql/pruebas_web/13_asistente_whatsapp.sql`; aplicada el 18-dic con el sí de Luis):
    - `asistente_conversaciones` (clave `telefono` con indicativo): `nombre` de WhatsApp, `estado` (jsonb del motor:
      paso, carrito, resultados...), `consentimiento` con `consentimiento_en` y el texto aceptado (Ley 1581), `baja`,
      `humano_hasta` (atiende una persona), `mensajes_dia`/`dia` (límite diario) y `ultimo_mensaje_en`.
    - `asistente_mensajes`: lo que entra (con `whatsapp_id` único, así un reintento de Meta no se procesa dos veces) y lo
      que sale. Se borran solos a los 180 días (pg_cron `purgar-mensajes-asistente`, 8:20 UTC).
    - Solo el administrador lee las dos tablas. Escriben `abrir_turno_asistente` y `cerrar_turno_asistente`, solo
      `service_role` (el webhook). `borrar_conversacion_asistente(telefono)` (administrador) borra los datos de un número;
      si pidió la baja queda solo esa marca.
    - Los pedidos del asistente entran por el buzón `web.pedidos` con la clave pública, igual que los de la tienda (código
      `W-XXXXX`, nota "Pedido por el asistente de WhatsApp"). El estado de un pedido se consulta con la clave de servicio
      y solo si el código es del mismo teléfono.
37. **Pago en línea con Wompi** (migración `pagos_en_linea`, SQL en `sql/pagos_en_linea.sql`, prueba en
    `sql/pruebas_web/14_pagos_en_linea.sql`; aplicada el 18-dic con el sí de Luis):
    - `pedidos_web` suma `pago_estado` (`sin_pago`, `pendiente`, `aprobado`, `rechazado`, `anulado`, `error`),
      `pago_referencia` (única; una por intento: código + fecha y hora), `pago_transaccion`, `pago_monto`, `pago_metodo`,
      `pago_ambiente` y `pago_actualizado_en`.
    - `pagos_config` (un registro): `llave_publica` (`pub_test_` o `pub_prod_`, no es secreta) y `activo`. La leen todos
      con sesión; la cambia el administrador. `pagos_eventos`: cada evento o consulta de Wompi con su resultado; solo la
      lee el administrador.
    - Vault: `wompi_integridad` y `wompi_eventos` (los guarda el administrador con `guardar_secreto_pagos`) y
      `pagos_enlaces` (la firma de los enlaces, generada por la migración; nadie la ve). `secretos_pagos()` solo
      `service_role`; `secretos_pagos_guardados()` muestra al administrador nombres y fechas.
    - `preparar_pago_pedido(codigo, ambiente)` (solo `service_role`): solo pedidos (no cotizaciones) en `aceptado`,
      `alistamiento` o `listo`, sin pago aprobado y con total; pone la referencia y devuelve el monto en centavos de la
      base. `registrar_evento_pago(...)` (solo `service_role`): anota todo; cambia el pago solo si el checksum es válido,
      la referencia existe y el monto es igual al total; un aprobado solo cambia con una anulación.
    - La venta del pedido pagado se registra con el medio Tarjeta y la referencia en las observaciones (no se tocaron
      las funciones de venta ni de caja; un medio propio "En línea" queda como decisión de Luis).
38. **Parte legal** (migración `legal_tienda_y_sistema`, SQL en `sql/legal_tienda_y_sistema.sql`, prueba en
    `sql/pruebas_web/15_legal.sql`; aplicada el 18-dic con el sí de Luis):
    - `configuracion_negocio` suma `razon_social`, `matricula_mercantil` y `correo_pqr`; `web_copia.refrescar_negocio`
      copia a `web.negocio.legal` (jsonb) la razón social, el NIT, la dirección, la ciudad, el teléfono, el correo y la
      matrícula: la Ley 1480 (artículo 50) exige mostrarlos en la tienda. Excepción aprobada por Luis el 18-dic a "sin NIT
      ni correo en la web" (`docs/acta-decisiones-web.md`).
    - `clientes` suma `autoriza_datos_en`, `autoriza_datos_por` y `autoriza_datos_canal` (Ley 1581). El trigger
      `trg_autorizacion_datos_cliente` pone la hora y el autor al autorizar, no deja reescribirlos y los borra al revocar.
    - `profiles` suma `politicas_aceptadas_en` y `politicas_version`; `aceptar_politicas_sistema(version)` (cada persona,
      solo la suya y si está activa). El sistema pide aceptar la versión de `src/lib/legal.ts` (`/dashboard/legal`).
39. **Cobro con QR en el mostrador y doble factor** (migración `cobros_mostrador`, SQL en `sql/cobros_mostrador.sql`,
    prueba en `sql/pruebas_web/16_cobros_mostrador.sql`; aplicada el 18-dic con el sí de Luis, con la política de
    `pagos_config` reescrita en `cobros_mostrador_politica_aal2` para que `auth.jwt()` se evalúe una vez):
    - `cobros_mostrador`: cada cobro con QR desde Nueva venta. `tipo` `wompi` (QR del Web Checkout por el total exacto)
      o `qr_fijo` (foto del QR de Nequi Negocios o DaviPlata, con `medio`), `monto`, `referencia` única (`M-` + 12
      hexadecimales al azar), `estado` (`pendiente`, `aprobado`, `rechazado`, `anulado`, `error`, `vencido`, `cancelado`,
      `confirmado_manual`), `venta_id`, `creado_por`, `confirmado_por` y `confirmado_en`, `vence_en` (10 min Wompi, 30
      min QR fijo) y `nota`. La leen los perfiles activos; nadie la escribe directo (sin permisos de INSERT, UPDATE ni
      DELETE para `authenticated`): solo las funciones.
    - `crear_cobro_mostrador(tipo, monto, medio)` (personal activo; Wompi exige `pagos_config` activo con llave; QR fijo
      exige que esté cargado; máximo 5 abiertos por persona), `cancelar_cobro_mostrador(id)` (quien lo creó o un
      administrador), `confirmar_cobro_manual(id, nota)` (solo QR fijo pendiente y sin vencer; queda a nombre de quien
      confirma) y `vincular_venta_cobro(id, venta)` (cobro aprobado o confirmado, una sola venta, mismo total).
    - `registrar_evento_pago` atiende también las referencias `M-`: con checksum válido y el monto igual aprueba el cobro;
      un pago que llega después de cancelado o vencido queda aprobado con nota "Pagado después de ...: revisar" (el
      vigilante avisa a los administradores). Los pedidos web siguen igual.
    - `pagos_config.qr_fijos` (jsonb, máximo uno por medio): `qr_fijos_validos` solo acepta imágenes del bucket
      `imagenes` del propio proyecto, con `medio`, `nombre` e `imagen_url` y nada más.
    - Doble factor: `guardar_secreto_pagos` y la política `pagos_config_editar` exigen sesión `aal2` (verificación en dos
      pasos con app autenticadora, en Mi perfil). La tarea `pg_cron` `vencer-cobros-mostrador` (cada 5 min) vence los
      pendientes.
    - El pago se da por recibido solo con el evento firmado de Wompi o con la confirmación manual auditada del QR fijo;
      nunca con un pantallazo, un SMS ni la lectura de notificaciones.
40. **Bandeja de WhatsApp y configuración del asistente** (migración `bandeja_whatsapp`, SQL en
    `sql/bandeja_whatsapp.sql`, prueba en `sql/pruebas_web/17_bandeja_whatsapp.sql`; aplicada el 18-dic con el sí de
    Luis):
    - `asistente_config` (un registro): `activo` (apagado, después de la autorización todo pasa a una persona), `saludo`,
      `mensaje_fuera_horario`, `atencion_desde`/`atencion_hasta` (hora de Bogotá), `dias_atencion` (1 = lunes), `palabras_asesor`
      (minúscula, sin tildes), `horas_con_persona` (1 a 72), `limite_dia` (10 a 1000) y `opciones` del menú. La lee el
      personal activo; la cambia el administrador (trigger que anota `actualizado_por`). El webhook y el simulador la usan
      con `leerConfigAsistente` (`src/lib/asistente/motor.ts`).
    - `asistente_conversaciones` suma `atendida_por` y `atendida_desde` (quién la tomó), `pide_asesor_en` (para el aviso) y
      `ultimo_entrante_en` (último mensaje del cliente: ventana de 24 horas). `asistente_mensajes` suma `enviado_por` y
      `envio` (`pendiente`, `enviado`, `fallido`).
    - Ahora todo el personal activo lee conversaciones y mensajes (antes solo el administrador); nadie las escribe directo.
    - `tomar_conversacion(telefono)` (personal activo; no la de otro mientras dure, salvo el administrador; no si pidió
      la baja), `devolver_conversacion(telefono)` (quien la tiene o el administrador), `preparar_respuesta_asesor(telefono,
      texto)` (la tomó esa persona, autorizó datos, sin baja, dentro de 24 horas, hasta 2000 letras y 30 mensajes en 10
      minutos; deja el mensaje `pendiente`) y `marcar_envio_asesor(id, ok, wamid)` (solo el pendiente propio, 5 minutos).
      La ruta `src/app/api/whatsapp/responder` envía con las credenciales de Meta del servidor. pg_cron
      `vencer-mensajes-asesor` deja `fallido` lo pendiente de más de 10 minutos.
    - `abrir_turno_asistente` usa el límite configurado y anota `ultimo_entrante_en`; `cerrar_turno_asistente` marca
      `pide_asesor_en` al pedir asesor y libera la conversación cuando el cliente vuelve al menú o pide la baja.
41. **Clave del cliente y pago al enviar el pedido** (migración `pedidos_clave_cliente`, SQL en
    `sql/pedidos_clave_cliente.sql`, prueba en `sql/pruebas_web/18_pedidos_clave_cliente.sql`; aplicada el 18-dic con
    el sí de Luis):
    - La tienda crea para cada pedido una clave aleatoria de 256 bits que solo tiene el cliente (su navegador o su
      cuenta, en otro proyecto de Supabase). `web.pedidos.clave_hash` (anon puede insertarla) lleva su SHA-256; el
      disparador `trg_a_clave_pedido` la guarda en la variable de la transacción `costa.clave_pedido` antes de
      `trg_recibir_pedido` (orden alfabético) y `trg_pedidos_web_clave` la pone en `pedidos_web.clave_hash`. La función
      del buzón no se tocó.
    - `pedido_pagable(pedido)`: `si` si está aceptado, en alistamiento o listo (como antes) o si es un pedido `recibido`
      con clave, de menos de 2 horas, sin productos por fracción, con cada producto activo y con existencias, y con costo
      de domicilio cuando aplica; si no `esperar`, `pagado`, `cerrado` o `sin_total`. `preparar_pago_pedido` usa esa regla.
    - `estado_pedidos_cliente(lista)` y `verificar_pago_cliente(codigo, clave)` (solo `service_role`): comparan la huella
      y devuelven estado, entrega, total, pago y si se puede pagar, sin datos personales. Los llama la ruta
      `src/app/api/tienda/pedidos` (acciones `estado` y `pagar`; `pagar` firma el enlace de siempre a `/pagar/[codigo]`).
42. **Integraciones configurables desde el sistema** (migración `integraciones_configurables`, SQL en
    `sql/integraciones_configurables.sql`, prueba en `sql/pruebas_web/19_integraciones_configurables.sql`; aplicada el
    19-dic con el sí de Luis):
    - `whatsapp_conexion` (un registro): `conectado`, `avisos_activo`, `telefono_id`, `actualizado_en/por`. La lee el
      administrador; la cambia el administrador con sesión `aal2`. Secretos en Vault (`whatsapp_token`,
      `whatsapp_secreto_app`, `whatsapp_token_verificacion`) con `guardar_secreto_whatsapp` (administrador, `aal2`);
      `secretos_whatsapp()` solo `service_role`; `secretos_whatsapp_guardados()` nombres y fechas para el administrador.
      El webhook, las respuestas y los avisos leen esto primero y las variables `WHATSAPP_*` de Vercel de respaldo.
    - `facturacion_config` suma `dian_activa` y `siigo_activa` (envío real); el trigger `trg_facturacion_envio_real` exige
      `aal2` para cambiarlos.
    - `configuracion_negocio.cuentas_clientes` (jsonb: `url`, `clave_publicable`, `google`, `turnstile_sitio`, revisado
      por `cuentas_clientes_validas`) y `web.negocio.cuentas` (lo lee la tienda; `refrescar_negocio` lo copia).
    - Perfiles: `asistente_config` solo la lee el administrador; `cobros_mostrador`: el empleado ve solo los suyos.


43. **Correo de las facturas y asistente con inteligencia artificial** (migración `correo_y_asistente_ia`, SQL en
    `sql/correo_y_asistente_ia.sql`, prueba en `sql/pruebas_web/20_correo_y_asistente_ia.sql`, 32 casos; aplicada el 20-dic
    con el sí de Luis):
    - `correo_config` (un registro): `activo`, `servidor` (por defecto `smtp.gmail.com`), `puerto` (465 o 587),
      `usuario`, `remitente_nombre`, `responder_a`, `enviar_facturas`, `actualizado_en/por`. La lee el administrador; la
      cambia el administrador con sesión `aal2`; un trigger pone minúsculas y el autor. La contraseña (de aplicación de
      Gmail) va en Vault como `correo_clave` con `guardar_secreto_correo` (administrador, `aal2`; se guarda sin espacios);
      `secretos_correo()` solo `service_role`; `secretos_correo_guardados()` nombre y fecha para el administrador.
    - `facturas_electronicas` suma `correo_enviado_a`, `correo_enviado_en` y `correo_error`: los escribe el servidor con la
      clave de servicio (`src/lib/correo/servidor.ts`) al enviar la factura aceptada con su PDF y su XML.
    - `asistente_config` suma `ia_activa` (apagada) e `ia_presupuesto_usd` (5 por defecto, 0 a 500); el trigger
      `trg_asistente_ia_dos_pasos` exige `aal2` para cambiarlos. La llave de Anthropic va con los secretos de WhatsApp
      (`anthropic_api_key`, debe empezar por `sk-ant-`; `guardar_secreto_whatsapp`, `secretos_whatsapp` y
      `secretos_whatsapp_guardados` la incluyen).
    - `asistente_ia_uso`: una fila por respuesta de la IA (origen `whatsapp` o `simulador`, modelo, llamadas, tokens de
      entrada, caché y salida, `costo_usd` y resultado). Sin teléfono, nombre ni texto del cliente. La lee el
      administrador; la escribe solo el servidor. `gasto_asistente_ia_mes()` (invocador) suma el mes en curso en hora de
      Bogotá: el servidor no llama a la IA si llegó al presupuesto.
44. **Revisión del catálogo** (migración `revision_productos`, SQL en `sql/revision_productos.sql`, prueba en
    `sql/pruebas_web/21_revision_productos.sql`, 19 casos; aplicada el 20-dic con el sí de Luis):
    - `productos.revisado_en` y `productos.revisado_por` (FK a `profiles`, on delete set null), con índice cada una. No es
      `updated_at`, que se mueve con cada venta: esta fecha la pone una persona.
    - `marcar_productos_revisados(p_ids uuid[])` (`SECURITY DEFINER`, personal activo, 1 a 500 ids). La app la llama solo
      desde la revisión: Editar producto en modo revisión (`?revisar=1`), cuyo botón «Revisado» está al final del
      formulario y guarda el producto antes de marcarlo (`src/lib/supabase/marcar-revisados.ts`; si falla, lo guardado
      sigue guardado). Editar sin revisar, el grupo, la escala y el conteo no la llaman.
    - `trg_proteger_revision_productos` (BEFORE INSERT o UPDATE de esas columnas): si quien escribe es `authenticated` o
      `anon`, rechaza cualquier cambio de la fecha o del revisor; así nadie se pone una fecha a mano desde la app. La
      función de arriba corre como dueño y pasa; la base y las tareas automáticas también.
    - Tiempos (`src/lib/revision.ts`, días de calendario de Bogotá): revisado hoy, últimos 7 días, últimos 30 días,
      últimos 3 meses (90 días), más de 3 meses y sin revisar (null); cada producto cae en uno. Al día = últimos 30 días.
      Vista Inventario › Revisión (`/dashboard/inventario/revision`).

45. **Mapa del local** (migración `mapa_local`, SQL en `sql/mapa_local.sql`, prueba en `sql/pruebas_web/22_mapa_local.sql`,
    45 casos; aplicada el 2026-12-23):
    - `mapa_plantas` (Piso 1, Piso 2: medidas y, si la planta no cubre todo el edificio, su área con piso `piso_*`),
      `mapa_estructura` (muros, puertas, escaleras con `destino_planta_id`, columnas, ventanas, barandas) y `ubicaciones`
      (zona › mueble › nivel › casilla; `codigo` único tipo `ALM-A-E03-N2-C1`, N1 abajo y C1 la primera de la izquierda de
      frente; `nombre`, `tipo`, `area` almacén o bodega, `planta_id`, `padre_id`, posición en metros `x`, `y` (desde la
      esquina izquierda de la fachada), `z`, `ancho`, `fondo`, `alto`). Un nivel o casilla no guarda posición: sale del mueble,
      de su `frente` y de `columnas`. `cuerpo`, `color` y `forma` dicen cómo se dibuja. Con sesión se leen; las cambia el
      administrador.
    - `ubicaciones.es_partida`: de dónde salen los recorridos. Solo una (índice único parcial; el trigger
      `trg_ubicaciones_partida` desmarca la anterior). Sin ninguna, se sale de la puerta de entrada.
    - `producto_ubicaciones` (producto, ubicación, `estado` por_confirmar o confirmada, `origen` manual, video o inferida,
      quién y cuándo): un producto puede estar en varias. Se escribe con `asignar_ubicaciones_producto(producto,
      ubicaciones, confirmar)` y, desde el mapa para varios productos a la vez, con `gestionar_productos_ubicacion`
      (confirmar, mover, quitar, agregar); las dos `SECURITY DEFINER`, personal activo, máximo 10 por producto. Lo que elige
      una persona queda confirmado; con `p_confirmar` (al terminar la revisión) también lo que estaba por confirmar.
    - `productos.ubicacion` (el texto que muestran Ventas y Conteo) se llena solo con `texto_ubicaciones_producto`
      (rutas de `ruta_ubicacion`, primero el almacén) por triggers de sentencia en `producto_ubicaciones` y al renombrar
      o mover ubicaciones.
    - Bucket **privado** `mapa` para las fotos de los muebles (`ubicaciones.foto` guarda la ruta; se abren con enlace
      firmado). Lee el personal activo, sube y borra el administrador.
    - Los permisos por defecto de Supabase se quitan explícitamente (incluido TRUNCATE, que no pasa por RLS). Bitácora de
      borrados en ubicaciones, asignaciones y estructura.
    - El mapa se llena desde el levantamiento del video con `scripts/mapa/levantamiento-a-sql.mjs` (valida códigos,
      padres, límites y cruces; actualiza por código sin borrar asignaciones; reemplaza la estructura). El levantamiento real,
      sus fotos y las asignaciones no van en el repositorio porque es público: viven en la base.

46. **Precios por cantidad de la fracción** (migración `precios_por_fraccion`, SQL en `sql/precios_por_fraccion.sql`, prueba en
    `sql/pruebas_web/23_precios_por_fraccion.sql`; aplicada el 2026-12-23):
    - `precios_fraccion` (producto, `cantidad_minima` entera desde 1, `precio_unitario` de cada metro o kilo). La guarda
      `guardar_precios_cantidad` (clave `tramos_fraccion`), con las reglas de los precios por cantidad: menor que el precio
      normal, más barato a mayor cantidad y no bajo el costo (el del rollo repartido entre lo que trae).
    - `registrar_venta` y `registrar_venta_credito` eligen el tramo con la suma de todo lo que se lleva por fracción del
      producto en la venta. `web.catalogo.precios_fraccion` y `web_copia.recibir_pedido` hacen lo mismo en la tienda.
47. **Borrar una recepción** (migración `eliminar_recepcion`, SQL en `sql/eliminar_recepcion.sql`, prueba en
    `24_eliminar_recepcion.sql`; aplicada el 2026-12-23): `eliminar_recepcion(p_recepcion_id)`, solo administrador. Terminada:
    borra solo la recepción y pasa los adjuntos a `facturas_proveedor.adjuntos`. Abierta: saca el stock marcado (se detiene si
    algo ya se vendió), devuelve precios, costos y estado con `recepcion_items.antes` (la foto que toma
    `aprobar_precios_recepcion`) si nadie los cambió después, y borra la factura salvo que tenga pagos.
48. **Garantía de duplicados de llaves** (migración `garantia_llaves`, SQL en `sql/garantia_llaves.sql`, prueba en
    `25_garantia_llaves.sql`; aplicada el 2026-12-23): `producto_familias.es_llave`, `duplicados_llaves` y
    `duplicados_llaves_pasos`. `registrar_duplicados_llave` los anota y `garantia_duplicado_llave` registra el paso: repaso,
    rehecha (saca un modelo del inventario con movimiento `ajuste` y su costo) o devolución (por `devolver_productos` si hay
    venta; si no, gasto de caja). Con sesión se leen; solo las RPC escriben.
49. **Carga del mapa** (migración `mapa_carga`, SQL en `sql/mapa_carga.sql`, prueba en `26_mapa_carga.sql`; aplicada el
    2026-12-23): `mapa_completo()` (plantas, estructura, ubicaciones y conteos en una respuesta, sin los campos vacíos) y
    `mapa_conteos()` (por ubicación, total y por confirmar). `SECURITY INVOKER`: mandan las políticas de cada tabla.
50. **Guardar precios de una recepción grande** (migraciones `tiempo_aprobar_precios`, aplicada el 2026-12-28, y
    `aprobar_precios_por_partes`, del mismo día; SQL en `sql/` con esos nombres, prueba en `28_aprobar_precios_por_partes.sql`): la API cancela
    toda petición de más de 8 s (error 57014, rol `authenticated`) y aprobar 681 renglones juntos tardaba más, así que no
    quedaba ninguno. La función tiene 60 s y acepta parte de los renglones; la app manda uno o tandas de 40. Toda RPC que
    recorra una lista sin tope debe recibirla por partes.
