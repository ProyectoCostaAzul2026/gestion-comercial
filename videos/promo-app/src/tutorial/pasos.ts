// Guion del tutorial "Completar un producto": cada paso es una captura de la app (demo/capturar-tutorial.js, con datos
// ficticios), el texto que se lee en pantalla y la narración. "marca" solo se escribe aquí cuando la captura no la pudo
// calcular sola.
//
// Narración (demo/narrar.mjs la convierte en voz con Piper): `voz` tiene una frase para el título, una por cada punto y,
// si hay ejemplo, una más. Cada punto aparece en pantalla cuando la voz empieza a decirlo. Se escribe como se dice: con
// tildes, números en palabras cuando se leen raro y siglas deletreadas (te, hache, hache, ene), sin comillas ni flechas.

export interface Paso {
  id: string
  seccion: string
  titulo: string
  puntos: string[]
  ejemplo?: string
  admin?: boolean
  marca?: { x: number; y: number; w: number; h: number }
  voz: string[]
}

export const PASOS: Paso[] = [
  // A. Encontrar el producto
  { id: 'inventario', seccion: 'Encontrar el producto', titulo: 'Entra a Inventario', puntos: [
    'Busca por nombre, código o marca en la barra de arriba.',
    'O entra por las tarjetas: categoría, familia, grupo y medida.',
    'Arriba tienes Contar, Agotados, Garantías y Desactivados.',
  ], voz: [
    'Entra a Inventario.',
    'Arriba está el buscador: busca por nombre, código o marca.',
    'También puedes entrar por las tarjetas: categoría, familia, grupo y medida.',
    'Y arriba tienes los accesos a Contar, Agotados, Garantías y Desactivados.',
  ] },
  { id: 'revision-acceso', seccion: 'Encontrar el producto', titulo: 'Revisión del catálogo', puntos: [
    'El botón azul «Revisión del catálogo» es tu lista de trabajo.',
    'Muestra qué porcentaje del catálogo está al día: revisado en los últimos 30 días.',
  ], voz: [
    'Revisión del catálogo.',
    'El botón azul, Revisión del catálogo, es tu lista de trabajo.',
    'Muestra qué porcentaje del catálogo está al día, es decir, revisado en los últimos treinta días.',
  ] },
  { id: 'revision', seccion: 'Encontrar el producto', titulo: 'Filtrar por la última revisión', puntos: [
    'El círculo muestra el avance. «Por antigüedad» dice cuántos hay en cada tiempo: hoy, de 1 a 7 días, de 8 a 30, de 31 a 90, más de 90 y sin revisar.',
    'El selector «Última revisión» filtra por esos tiempos. Empieza por «Sin revisar» y toca un producto: se abre su revisión.',
  ], voz: [
    'Filtra por la última revisión.',
    'El círculo muestra el avance. Al tocar Por antigüedad ves cuántos productos hay en cada tiempo: revisados hoy, de uno a siete días, de ocho a treinta, de treinta y uno a noventa, más de noventa días, y sin revisar.',
    'El selector Última revisión filtra por esos tiempos. Empieza siempre por Sin revisar, y toca un producto: se abre su revisión.',
  ] },
  { id: 'revision-orden', seccion: 'Encontrar el producto', titulo: 'Filtros y orden', puntos: [
    '«Más antiguos primero» pone arriba lo que lleva más tiempo sin revisar.',
    'Filtra por categoría para trabajar una zona del local, o por persona para ver lo que revisó cada quien.',
  ], voz: [
    'Filtros y orden.',
    'Deja Más antiguos primero: así arriba queda lo que lleva más tiempo sin revisar.',
    'Puedes filtrar por categoría, para trabajar una zona del local, o por persona, para ver lo que revisó cada quien.',
  ] },
  { id: 'categorias', seccion: 'Encontrar el producto', titulo: 'Categorías', puntos: [
    'Cada tarjeta es una categoría grande del local: Iluminación, Plomería, Herramientas...',
    'Muestra cuántas familias y productos tiene, el stock y el rango de precios.',
  ], voz: [
    'Categorías.',
    'Cada tarjeta es una categoría grande del local: iluminación, plomería, herramientas, y así.',
    'Muestra cuántas familias y productos tiene, el stock y el rango de precios.',
  ] },
  { id: 'familias', seccion: 'Encontrar el producto', titulo: 'Familias', puntos: [
    'La familia es el tipo de producto: Bombillo LED, Codo, Tubo, Tornillo.',
    'Toca la familia para ver sus grupos.',
  ], voz: [
    'Familias.',
    'La familia es el tipo de producto: bombillo led, codo, tubo, tornillo.',
    'Toca la familia para ver sus grupos.',
  ] },
  { id: 'grupos', seccion: 'Encontrar el producto', titulo: 'Grupos de medidas', puntos: [
    'Un grupo son los productos de la misma familia, característica y marca que solo cambian de medida.',
    'Ejemplo: Bombillo LED - Luz Blanca, en 5, 7, 9, 12, 15 y 18 W.',
  ], voz: [
    'Grupos de medidas.',
    'Un grupo son los productos de la misma familia, característica y marca, que solo cambian de medida.',
    'Por ejemplo: bombillo led, luz blanca, en cinco, siete, nueve, doce, quince y dieciocho vatios.',
  ] },
  { id: 'medidas', seccion: 'Encontrar el producto', titulo: 'Medidas del grupo', puntos: [
    'Cada medida es un producto con su propio stock, código y precio.',
    'Toca la medida que vas a revisar.',
  ], voz: [
    'Medidas del grupo.',
    'Cada medida es un producto con su propio stock, código y precio.',
    'Toca la medida que vas a revisar.',
  ] },
  { id: 'detalle', seccion: 'Encontrar el producto', titulo: 'Detalle del producto', puntos: [
    'Aquí ves precio, existencias, costo, precios por cantidad y datos.',
    '«Editar» cambia un dato suelto; para dejar el producto al día usa «Revisar producto», más abajo.',
    '«Familia» y «Medidas» abren las otras variantes; «Mover...» lo cambia de sitio.',
  ], voz: [
    'El detalle del producto.',
    'Aquí ves el precio, las existencias, el costo, los precios por cantidad y los datos.',
    'Editar sirve para cambiar un dato suelto. Para dejar el producto al día, usa Revisar producto, que está más abajo.',
    'Familia y Medidas abren las otras variantes, y Mover lo cambia de sitio.',
  ] },
  { id: 'estado', seccion: 'Encontrar el producto', titulo: 'Última revisión', puntos: [
    'Dice cuándo se revisó el producto y quién lo hizo. Verde hasta 30 días, ámbar hasta 3 meses y rojo después.',
    'Toca «Revisar producto»: se abren todos sus datos.',
  ], voz: [
    'Última revisión.',
    'Este bloque dice cuándo se revisó el producto y quién lo hizo. Se ve en verde hasta treinta días, en ámbar hasta tres meses, y en rojo después.',
    'Toca Revisar producto, y se abren todos sus datos.',
  ] },
  { id: 'revisar', seccion: 'Encontrar el producto', titulo: 'Revisar el producto', puntos: [
    'Es el formulario completo del producto. Arriba, «datos pendientes» despliega lo que le falta.',
    'Recorre cada sección de arriba abajo, compara con el producto real y corrige. Así se ve cada campo:',
  ], voz: [
    'Revisar el producto.',
    'Es el formulario completo del producto. Arriba, datos pendientes te muestra lo que le falta.',
    'Recorre cada sección de arriba hacia abajo, compárala con el producto real y corrige. Veamos cada campo.',
  ] },

  // B. Datos del producto
  { id: 'foto', seccion: 'Datos del producto', titulo: 'Foto', puntos: [
    'Foto propia del producto, nunca de otras tiendas: fondo claro, buena luz y el producto centrado.',
    '«Tomar foto» abre la cámara; «Subir foto» la toma de la galería. La app la recorta cuadrada.',
    'Una sola foto por grupo: se pone en «Editar datos del grupo» y queda en todas sus medidas.',
  ], voz: [
    'La foto.',
    'Usa una foto propia del producto, nunca de otras tiendas: fondo claro, buena luz y el producto centrado.',
    'Tomar foto abre la cámara, y Subir foto la toma de la galería. La app la recorta cuadrada.',
    'Va una sola foto por grupo: se pone en Editar datos del grupo y queda en todas sus medidas.',
  ] },
  { id: 'nombre', seccion: 'Datos del producto', titulo: 'Nombre: Familia - Característica', puntos: [
    'Familia = tipo de producto. Característica = sistema o variante.',
    'Guion corto con un espacio a cada lado. Mayúscula inicial en cada palabra.',
    'Sin tildes (Electrico, no Eléctrico); la ñ sí se usa. Ni la medida ni la marca van en el nombre.',
  ], ejemplo: 'Codo - PVC Presion   ·   Cable Electrico - THHN   ·   Bombillo LED - Luz Blanca', voz: [
    'El nombre: familia, guion, característica.',
    'La familia es el tipo de producto, y la característica es el sistema o la variante.',
    'Entre las dos va un guion corto, con un espacio a cada lado, y cada palabra empieza con mayúscula.',
    'Se escribe sin tildes; la eñe sí se usa. Ni la medida ni la marca van en el nombre.',
    'Por ejemplo: codo, guion, PVC presión. Cable eléctrico, guion, te, hache, hache, ene. Y bombillo led, guion, luz blanca.',
  ] },
  { id: 'codigo', seccion: 'Datos del producto', titulo: 'Código', puntos: [
    'Se pone solo: 3 letras de la familia y un número (BOM-0013).',
    'No lo cambies. Si está vacío, el sistema lo crea al guardar.',
  ], voz: [
    'El código.',
    'Se pone solo: tres letras de la familia y un número.',
    'No lo cambies. Si está vacío, el sistema lo crea al guardar.',
  ] },
  { id: 'marca', seccion: 'Datos del producto', titulo: 'Marca', puntos: [
    'Como la escribe el fabricante, con mayúscula inicial y siempre igual: Pavco, Truper, Centelsa.',
    'Si el producto no tiene marca, escribe Generica (sin tilde).',
  ], voz: [
    'La marca.',
    'Escríbela como la escribe el fabricante, con mayúscula inicial y siempre igual: Pavco, Truper, Centelsa.',
    'Si el producto no tiene marca, escribe Genérica, sin tilde.',
  ] },
  { id: 'ubicacion', seccion: 'Datos del producto', titulo: 'Ubicación', puntos: [
    'Dónde está guardado en el local: lugar y número, con mayúscula inicial.',
    'Usa siempre los mismos nombres: así luego se pasan al mapa de la ferretería.',
  ], ejemplo: 'Estante 3   ·   Cajón 12   ·   Rack cables   ·   Bodega fondo', voz: [
    'La ubicación.',
    'Es dónde está guardado en el local: el lugar y el número, con mayúscula inicial.',
    'Usa siempre los mismos nombres; así después se pasan al mapa de la ferretería.',
    'Por ejemplo: estante tres, cajón doce, rak de cables, o bodega fondo.',
  ] },
  { id: 'categoria', seccion: 'Datos del producto', titulo: 'Categoría', puntos: [
    'Elige la sección del local a la que pertenece.',
    'Si ninguna sirve, avisa al administrador antes de crear una nueva.',
  ], voz: [
    'La categoría.',
    'Elige la sección del local a la que pertenece.',
    'Si ninguna sirve, avisa al administrador antes de crear una nueva.',
  ] },
  { id: 'medida', seccion: 'Datos del producto', titulo: 'Medida y unidad', puntos: [
    'Escribe la medida y elige la unidad de la lista (Pulgada, mm, W, Metro, Calibre...).',
    'Fracciones con barra y enteros con guion: 1/2, 1-1/4. Dos medidas con x, sin espacios: 3/8x2. Decimales con punto.',
    'Para referencias de tamaño usa la unidad Ref (4-2 Ref, RG6 Ref).',
  ], ejemplo: '1/2 Pulgada   ·   1-1/4 Pulgada   ·   3/8x2 Pulgada   ·   9 W   ·   12 Calibre   ·   M8x15 mm', voz: [
    'Medida y unidad.',
    'Escribe la medida y elige la unidad de la lista: pulgada, milímetros, vatios, metro, calibre.',
    'Las fracciones se escriben con barra, y los números enteros con un guion. Cuando son dos medidas, van separadas por la letra equis, sin espacios. Y los decimales llevan punto.',
    'Para las referencias de tamaño usa la unidad Ref.',
    'Por ejemplo: media pulgada, una y un cuarto de pulgada, tres octavos por dos pulgadas, nueve vatios, o calibre doce.',
  ] },
  { id: 'descripcion', seccion: 'Datos del producto', titulo: 'Descripción', puntos: [
    'Una a tres frases: para qué sirve y cómo es (material, uso, medidas típicas).',
    'Sin precios ni datos del proveedor.',
    'Agrega «También se conoce como ...» con los otros nombres que usan los clientes.',
  ], ejemplo: 'Tornillo punta fina para fijar láminas de drywall a perfiles metálicos. También se conoce como tornillo para yeso.', voz: [
    'La descripción.',
    'Escribe de una a tres frases: para qué sirve y cómo es, con su material, su uso y sus medidas típicas.',
    'No pongas precios ni datos del proveedor.',
    'Al final agrega: también se conoce como, y los otros nombres que usan los clientes.',
    'Por ejemplo: tornillo punta fina para fijar láminas de draiwol a perfiles metálicos. También se conoce como tornillo para yeso.',
  ] },

  // C. IVA, proveedores y precio
  { id: 'iva', seccion: 'IVA, costo y precio', titulo: 'IVA', puntos: [
    '¿Aplica IVA? y el porcentaje como dice la factura del proveedor: 19 %, 5 % o 0 %.',
    'Enciende «IVA incluido en el costo» solo si el costo que escribes ya trae el IVA.',
  ], voz: [
    'El iva.',
    'Indica si aplica iva, y el porcentaje como dice la factura del proveedor: diecinueve, cinco o cero por ciento.',
    'Enciende iva incluido en el costo solo si el costo que escribes ya trae el iva.',
  ] },
  { id: 'proveedor', seccion: 'IVA, costo y precio', titulo: 'Proveedores y costo', puntos: [
    'Proveedor de la última compra y el costo por unidad (no por caja ni por paquete).',
    'Referencia del proveedor: copia el código tal como sale en su factura. Así la factura electrónica se reconoce sola en Recepción.',
    '«Agregar proveedor» si se lo compras a varios. Si dice «Costo estimado», confírmalo con la primera compra.',
  ], voz: [
    'Proveedores y costo.',
    'Pon el proveedor de la última compra y el costo por unidad, no por caja ni por paquete.',
    'En referencia del proveedor, copia el código tal como sale en su factura. Así su factura electrónica se reconoce sola en Recepción.',
    'Usa Agregar proveedor si se lo compras a varios. Y si dice costo estimado, confírmalo con la primera compra.',
  ] },
  { id: 'precio', seccion: 'IVA, costo y precio', titulo: 'Margen y precio de venta', admin: true, puntos: [
    'El administrador pone el margen y toca «Calcular precio sugerido».',
    'Si eres empleado, el precio aparece bloqueado: avisa si lo ves mal.',
  ], voz: [
    'Margen y precio de venta. Esto lo hace el administrador.',
    'El administrador pone el margen y toca Calcular precio sugerido.',
    'Si eres empleado, el precio aparece bloqueado. Si lo ves mal, avísale.',
  ] },

  // D. Existencias
  { id: 'stock', seccion: 'Existencias', titulo: 'Stock en bodega y almacén', puntos: [
    'Almacén: lo que está a la vista para vender. Bodega: lo guardado atrás.',
    'Escribe lo que contaste de verdad. El cambio queda registrado como ajuste.',
    'Para contar muchos productos seguidos usa «Contar» en Inventario.',
  ], voz: [
    'Stock en bodega y almacén.',
    'Almacén es lo que está a la vista para vender, y bodega lo que está guardado atrás.',
    'Escribe lo que contaste de verdad. El cambio queda registrado como ajuste.',
    'Para contar muchos productos seguidos, usa Contar, en Inventario.',
  ] },
  { id: 'contar-peso', seccion: 'Existencias', titulo: 'Contar por peso', puntos: [
    'Para tornillos, chazos y todo lo pequeño: pesa el recipiente con el producto y resta el recipiente.',
    'La app divide entre el peso de una unidad y te da cuántas hay.',
    'Aparece cuando el producto tiene «Peso por unidad».',
  ], voz: [
    'Contar por peso.',
    'Para tornillos, chazos y todo lo pequeño: pesa el recipiente con el producto, y resta el recipiente.',
    'La app divide entre el peso de una unidad y te dice cuántas hay.',
    'Esta opción aparece cuando el producto tiene peso por unidad.',
  ] },
  { id: 'minimo', seccion: 'Existencias', titulo: 'Stock mínimo y mover stock', puntos: [
    'Stock mínimo: con cuántas unidades hay que volver a pedir.',
    'Mover stock: pasa unidades de bodega a almacén (o al revés) sin cambiar el total.',
  ], voz: [
    'Stock mínimo y mover stock.',
    'El stock mínimo es con cuántas unidades hay que volver a pedir.',
    'Mover stock pasa unidades de bodega a almacén, o al revés, sin cambiar el total.',
  ] },
  { id: 'prioridad', seccion: 'Existencias', titulo: 'Prioridad de pedido', puntos: [
    '1 Crítico: no puede faltar nunca. 2 Alta. 3 Media. 4 Baja. 5 Mínima.',
    'Ordena el pedido sugerido de Agotados.',
  ], voz: [
    'Prioridad de pedido.',
    'Uno es crítico: no puede faltar nunca. Dos, alta. Tres, media. Cuatro, baja. Y cinco, mínima.',
    'La prioridad ordena el pedido sugerido de Agotados.',
  ] },

  // E. Formas de vender
  { id: 'fraccion', seccion: 'Formas de vender', titulo: 'Venta por fracción', puntos: [
    'Para lo que llega en rollo o bulto y se vende por metro o kilo: cable, manguera, cadena, alambre, angeo, soldadura.',
    'Unidad de venta (Metro, Kg), cuánto trae una unidad completa (un rollo = 100), la mínima que se vende y el precio de cada metro o kilo.',
    'No se combina con los precios por cantidad.',
  ], ejemplo: 'Cable THHN 12: Metro · 100 por rollo · mínimo 0.5 · $2.800 el metro', voz: [
    'Venta por fracción.',
    'Es para lo que llega en rollo o bulto y se vende por metro o por kilo: cable, manguera, cadena, alambre, angeo y soldadura.',
    'Escribe la unidad de venta, cuánto trae una unidad completa, por ejemplo cien metros por rollo, la cantidad mínima que se vende, y el precio de cada metro o kilo.',
    'La venta por fracción no se combina con los precios por cantidad.',
    'Por ejemplo, el cable calibre doce: se vende por metro, cien metros por rollo, mínimo medio metro, a dos mil ochocientos pesos el metro.',
  ] },
  { id: 'cantidad', seccion: 'Formas de vender', titulo: 'Precios por cantidad', admin: true, puntos: [
    'Desde cierta cantidad, cada unidad vale menos. Hasta 5 tramos por producto.',
    'Se escribe el precio del paquete y la app muestra el precio por unidad y el margen.',
  ], ejemplo: 'Desde 10 unidades: paquete $57.500 ($5.750 c/u)', voz: [
    'Precios por cantidad. Esto también lo hace el administrador.',
    'Desde cierta cantidad, cada unidad vale menos. Se pueden poner hasta cinco tramos por producto.',
    'Se escribe el precio del paquete, y la app muestra el precio por unidad y el margen.',
    'Por ejemplo: desde diez unidades, el paquete a cincuenta y siete mil quinientos pesos, o sea, cinco mil setecientos cincuenta cada una.',
  ] },
  { id: 'peso', seccion: 'Formas de vender', titulo: 'Peso por unidad', puntos: [
    'Pesa 10 o 20 unidades en la gramera y divide: escribe los gramos de una, con punto decimal.',
    'Sirve para contar por peso y para que en la venta se sepa cuánto deben pesar N unidades.',
  ], ejemplo: '20 tornillos pesan 36 g  →  1.8 g por unidad', voz: [
    'Peso por unidad.',
    'Pesa diez o veinte unidades en la gramera y divide. Escribe los gramos de una sola, con punto decimal.',
    'Sirve para contar por peso, y para que en la venta se sepa cuánto deben pesar varias unidades.',
    'Por ejemplo: si veinte tornillos pesan treinta y seis gramos, cada uno pesa uno punto ocho gramos.',
  ] },

  // F. Guardar
  { id: 'revisado', seccion: 'Guardar', titulo: 'Revisado', puntos: [
    'El botón está al final: solo llegas a él después de pasar por todas las secciones.',
    'Dice si aún falta algo. Al tocarlo guarda los cambios y el producto queda revisado hoy, a tu nombre.',
    'Si dice que ya existe uno con el mismo nombre, marca y medida, no lo dupliques: busca el otro y deja uno solo.',
  ], voz: [
    'El botón Revisado.',
    'El botón está al final: solo llegas a él después de pasar por todas las secciones.',
    'Te dice si aún falta algo. Al tocarlo, guarda los cambios y el producto queda revisado hoy, a tu nombre.',
    'Si te dice que ya existe uno con el mismo nombre, marca y medida, no lo dupliques: busca el otro y deja uno solo.',
  ] },

  // G. Grupo de medidas
  { id: 'grupo', seccion: 'Grupo de medidas', titulo: 'El grupo', puntos: [
    'Desde «Medidas» del detalle. Muestra todas las medidas con su stock y precio.',
    'Aquí se ordenan las medidas, se ponen los pesos y los datos del grupo.',
  ], voz: [
    'El grupo de medidas.',
    'Se abre desde Medidas, en el detalle. Muestra todas las medidas con su stock y su precio.',
    'Aquí se ordenan las medidas, y se ponen los pesos y los datos del grupo.',
  ] },
  { id: 'ordenar', seccion: 'Grupo de medidas', titulo: 'Ordenar medidas', puntos: [
    'De la más pequeña a la más grande, con las flechas.',
    '«Volver al orden por tamaño» las ordena solas. Toca «Guardar orden».',
  ], voz: [
    'Ordenar medidas.',
    'Ordénalas de la más pequeña a la más grande, con las flechas.',
    'Volver al orden por tamaño las ordena solas. Al terminar, toca Guardar orden.',
  ] },
  { id: 'pesos-medida', seccion: 'Grupo de medidas', titulo: 'Pesos por unidad de todo el grupo', puntos: [
    'El peso de cada medida en una sola pantalla.',
    '«Pesar varias» divide el peso de varias unidades por ti.',
  ], voz: [
    'Pesos por unidad de todo el grupo.',
    'Aquí pones el peso de cada medida en una sola pantalla.',
    'Pesar varias divide por ti el peso de varias unidades.',
  ] },
  { id: 'editar-grupo', seccion: 'Grupo de medidas', titulo: 'Editar datos del grupo', puntos: [
    'Cambia la característica de las medidas que marques y la foto del grupo.',
    'La foto que pongas aquí queda en todas las medidas.',
  ], voz: [
    'Editar datos del grupo.',
    'Cambia la característica de las medidas que marques, y la foto del grupo.',
    'La foto que pongas aquí queda en todas las medidas.',
  ] },
  { id: 'precios-grupo', seccion: 'Grupo de medidas', titulo: 'Escala de precios del grupo', admin: true, puntos: [
    'Margen y redondeo para todo el grupo: la app sugiere cada precio según su costo.',
    'Revisa las alertas (un precio menor que el de una medida más pequeña) antes de guardar.',
  ], voz: [
    'Escala de precios del grupo. Es del administrador.',
    'Con un margen y un redondeo para todo el grupo, la app sugiere cada precio según su costo.',
    'Antes de guardar, revisa las alertas, por ejemplo un precio menor que el de una medida más pequeña.',
  ] },
  { id: 'agregar-medida', seccion: 'Grupo de medidas', titulo: 'Agregar medida y más', marca: { x: 0.03, y: 0.655, w: 0.94, h: 0.245 }, puntos: [
    '«Agregar medida» crea la medida que falta en el grupo: hereda los datos y solo escribes la medida, el costo y el stock.',
    'También: Editar, Precios, Orden y pesos, Contar el grupo y Mover grupo.',
  ], voz: [
    'Agregar medida, y más.',
    'Agregar medida crea la medida que falta en el grupo: hereda los datos, y solo escribes la medida, el costo y el stock.',
    'También tienes: editar, precios, orden y pesos, contar el grupo, y mover el grupo.',
  ] },
  { id: 'revision-grupo', seccion: 'Grupo de medidas', titulo: 'Revisión del grupo', puntos: [
    'Al final de la página del grupo: cada medida con su última revisión, la más atrasada arriba.',
    'Toca una medida para revisarla. Repite hasta que todo el grupo quede en verde.',
  ], voz: [
    'Revisión del grupo.',
    'Al final de la página del grupo aparece cada medida con su última revisión, y la más atrasada va arriba.',
    'Toca una medida para revisarla, y repite hasta que todo el grupo quede en verde.',
  ] },

  // H. Familias y tarjetas
  { id: 'familia', seccion: 'Familias y tarjetas', titulo: 'La familia', puntos: [
    'Todas las variantes de la familia: característica, medida y marca.',
    '«Añadir miembro» crea una variante nueva desde aquí.',
  ], voz: [
    'La familia.',
    'Aquí ves todas las variantes de la familia: característica, medida y marca.',
    'Con Añadir miembro creas una variante nueva desde aquí.',
  ] },
  { id: 'editar-tarjeta', seccion: 'Familias y tarjetas', titulo: 'Editar tarjetas', puntos: [
    'El lápiz de cada tarjeta cambia su nombre y su imagen.',
    'Si renombras una familia, cambia el nombre de todos sus productos.',
  ], voz: [
    'Editar tarjetas.',
    'El lápiz de cada tarjeta cambia su nombre y su imagen.',
    'Si renombras una familia, cambia el nombre de todos sus productos.',
  ] },
  { id: 'nueva-tarjeta', seccion: 'Familias y tarjetas', titulo: 'Crear categoría, familia o grupo', puntos: [
    'Con la tarjeta del + en cada nivel: Nueva categoría, Nueva familia, Nuevo grupo de medidas.',
    'Un producto nuevo siempre se crea dentro de su categoría, familia y grupo.',
  ], voz: [
    'Crear categoría, familia o grupo.',
    'Usa la tarjeta con el signo más en cada nivel: nueva categoría, nueva familia o nuevo grupo de medidas.',
    'Un producto nuevo siempre se crea dentro de su categoría, su familia y su grupo.',
  ] },
  { id: 'unir-grupos', seccion: 'Familias y tarjetas', titulo: 'Unir grupos arrastrando', puntos: [
    'Si dos grupos son el mismo con distinto nombre, mantén presionado uno y suéltalo sobre el otro.',
    'Las medidas pasan al grupo de destino. Se puede deshacer.',
  ], voz: [
    'Unir grupos arrastrando.',
    'Si dos grupos son el mismo con distinto nombre, mantén presionado uno y suéltalo sobre el otro.',
    'Las medidas pasan al grupo de destino, y se puede deshacer.',
  ] },
  { id: 'mover-menu', seccion: 'Familias y tarjetas', titulo: 'Mover, sacar del grupo o desactivar', puntos: [
    'Mover a otra categoría, a otra familia o grupo, o sacarlo de su grupo. Conserva código, stock y precios.',
    'Desactivar: para repetidos o lo que ya no se vende.',
  ], voz: [
    'Mover, sacar del grupo o desactivar.',
    'Puedes moverlo a otra categoría, a otra familia o grupo, o sacarlo de su grupo. Conserva el código, el stock y los precios.',
    'Desactivar es para los repetidos o lo que ya no se vende.',
  ] },
  { id: 'desactivados', seccion: 'Familias y tarjetas', titulo: 'Desactivados', puntos: [
    'Aquí se reactivan. Los que no tienen ventas ni registros se pueden eliminar.',
    'Los desactivados sin registros se borran solos a los 3 meses.',
  ], voz: [
    'Desactivados.',
    'Aquí se reactivan los productos. Los que no tienen ventas ni registros se pueden eliminar.',
    'Los desactivados sin registros se borran solos a los tres meses.',
  ] },

  // I. Listas de trabajo
  { id: 'por-completar', seccion: 'Listas de trabajo', titulo: 'Por completar', puntos: [
    'Productos creados rápido en una venta. Complétalos: categoría, familia y proveedor con costo.',
    'Salen de la lista solos cuando están completos.',
  ], voz: [
    'Por completar.',
    'Son productos creados rápido durante una venta. Complétalos con categoría, familia y proveedor con costo.',
    'Salen solos de la lista cuando están completos.',
  ] },
  { id: 'agotados', seccion: 'Listas de trabajo', titulo: 'Agotados y pedido sugerido', puntos: [
    'Lo que está en el mínimo o agotado, con filtros por estado, prioridad y proveedor.',
    'Arma el pedido sugerido por proveedor y lo envía en PDF o por WhatsApp.',
  ], voz: [
    'Agotados y pedido sugerido.',
    'Aquí está lo que llegó al mínimo o se agotó, con filtros por estado, prioridad y proveedor.',
    'Desde aquí se arma el pedido sugerido por proveedor, y se envía en pe de efe o por uatsap.',
  ] },
  { id: 'conteo', seccion: 'Listas de trabajo', titulo: 'Conteo de inventario', puntos: [
    'Filtra por ubicación o categoría y escribe lo contado en almacén y bodega.',
    'Queda guardado en el celular hasta que toques Guardar: se registra todo junto.',
  ], voz: [
    'Conteo de inventario.',
    'Filtra por ubicación o por categoría, y escribe lo contado en almacén y en bodega.',
    'Lo contado queda guardado en el celular hasta que toques Guardar, y ahí se registra todo junto.',
  ] },
  { id: 'garantias', seccion: 'Listas de trabajo', titulo: 'Garantías', puntos: [
    'Productos enviados al proveedor por garantía.',
    'Al volver, marca «Garantía recibida» y a dónde entran (almacén o bodega).',
  ], voz: [
    'Garantías.',
    'Son los productos enviados al proveedor por garantía.',
    'Cuando vuelvan, marca Garantía recibida y elige a dónde entran: almacén o bodega.',
  ] },

  // J. Tienda y precios especiales
  { id: 'pagina-web', seccion: 'Tienda y precios especiales', titulo: 'Página web', admin: true, puntos: [
    'Qué grupos salen en la tienda, cuáles son destacados y el nombre para el público.',
    'Muestra de dónde viene cada foto: cambia las de otras tiendas por fotos propias.',
  ], voz: [
    'Página web. Esta parte es del administrador.',
    'Aquí se elige qué grupos salen en la tienda, cuáles son destacados, y el nombre para el público.',
    'Muestra de dónde viene cada foto, para cambiar las de otras tiendas por fotos propias.',
  ] },
  { id: 'promociones', seccion: 'Tienda y precios especiales', titulo: 'Promociones', admin: true, puntos: [
    'Descuento por tiempo para productos o medidas. Aplica en caja, en la tienda y en cotizaciones.',
  ], voz: [
    'Promociones.',
    'Son descuentos por tiempo para productos o medidas. Aplican en caja, en la tienda y en las cotizaciones.',
  ] },
  { id: 'listas-precios', seccion: 'Tienda y precios especiales', titulo: 'Listas de precios', admin: true, puntos: [
    'Precios para clientes frecuentes: se cobran en caja cuando eliges al cliente.',
  ], voz: [
    'Listas de precios.',
    'Son precios para clientes frecuentes, y se cobran en caja cuando eliges al cliente.',
  ] },
  { id: 'kits', seccion: 'Tienda y precios especiales', titulo: 'Kits', admin: true, puntos: [
    'Combina productos, define el ahorro por llevarlos juntos y cuáles se destacan en la portada.',
  ], voz: [
    'Kits.',
    'Combinan productos, definen el ahorro por llevarlos juntos, y cuáles se destacan en la portada.',
  ] },
]

export const SECCIONES = [...new Set(PASOS.map((p) => p.seccion))]

/** Lista final: un producto está completo cuando tiene todo esto */
export const COMPLETO = [
  'Foto propia del grupo',
  'Nombre Familia - Característica, sin tildes',
  'Marca (o Generica) y medida con su unidad',
  'Categoría, ubicación y descripción',
  'IVA como la factura del proveedor',
  'Proveedor, costo por unidad y referencia',
  'Stock contado en almacén y bodega',
  'Stock mínimo y prioridad',
  'Fracción, peso por unidad y precios por cantidad si aplican',
  'Medidas del grupo ordenadas, sin repetidos',
  'Revisión terminada con el botón «Revisado»',
]

/** Narración de la portada, de cada parte y del cierre (una frase por cada punto de la lista final) */
export const VOZ_INTRO = [
  'Hola. Este tutorial te enseña a revisar y completar cada producto del catálogo de Ferreléctricos Costa Azul.',
  'Vamos a ver, paso a paso, todos los campos y funciones de un producto, con las reglas para que el catálogo quede completo y uniforme. Los datos que verás son de ejemplo.',
]

// La sigla IVA se escribe en minúscula para que la voz la diga como palabra
const NUMEROS = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce']
export const vozSeccion = (nombre: string, indice: number) => `Parte ${NUMEROS[indice] ?? indice + 1}: ${nombre.replace(/IVA/g, 'iva')}.`

export const VOZ_CIERRE = {
  inicio: 'Antes de pasar al siguiente producto, confirma que tenga todo esto.',
  items: [
    'Foto propia del grupo.',
    'Nombre con familia, guion, característica, sin tildes.',
    'Marca, o genérica, y la medida con su unidad.',
    'Categoría, ubicación y descripción.',
    'El iva como dice la factura del proveedor.',
    'Proveedor, costo por unidad y referencia.',
    'Stock contado en almacén y en bodega.',
    'Stock mínimo y prioridad.',
    'Fracción, peso por unidad y precios por cantidad, si aplican.',
    'Las medidas del grupo ordenadas, y sin repetidos.',
    'Y la revisión terminada con el botón Revisado.',
  ],
  fin: 'Lo que dice solo administrador, pídeselo al administrador. Y ante la duda, pregunta antes de crear algo nuevo. Gracias.',
}
