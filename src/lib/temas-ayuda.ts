export interface TemaAyuda {
  id: string
  categoria: string
  titulo: string
  soloAdmin: boolean
  secciones: { subtitulo?: string; pasos: string[] }[]
}

export const TEMAS_AYUDA: TemaAyuda[] = [
  // ============ GENERAL ============
  {
    id: 'actualizar-app',
    categoria: 'Cuenta',
    titulo: 'Actualizar la app',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Cuando hay una versión nueva del sistema, aparece el aviso «Hay una versión nueva de la app» y un punto rojo sobre «Más».',
          'Toca «Actualizar» en el aviso, o abre «Más» (en el computador, el menú de la izquierda) y toca «Actualizar la app».',
          'Si estás vendiendo, cotizando o en una vista de Caja, la app pregunta antes: termina primero lo que no hayas guardado.',
          'Actualizar no borra los borradores de conteo ni las ventas abiertas. La tienda web tiene su propio botón al final de la página.',
        ],
      },
    ],
  },
  {
    id: 'cobrar-con-qr',
    categoria: 'Ventas',
    titulo: 'Cobrar con QR desde el celular',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'En Nueva venta, con un solo medio de pago (no crédito ni varios), toca «Cobrar con QR».',
          'QR de Wompi: muestra un código por el total exacto. El cliente lo escanea y paga con Nequi, Bancolombia, PSE, tarjeta o DaviPlata. La venta se da por pagada sola cuando Wompi lo confirma; no hay que revisar nada.',
          'QR fijo del negocio (Nequi o DaviPlata): el cliente escanea el QR del negocio y escribe el valor. Revisa en la app del negocio que el dinero llegó y toca «Recibido»: la confirmación queda a tu nombre.',
          'Nunca des un pago por recibido por un pantallazo o un mensaje del cliente: pueden ser falsos.',
          'Con «Activar avisos por voz» el celular dice en voz alta cada pago confirmado. Queda activado en ese celular: al abrir la app, la voz arranca con el primer toque en la pantalla (el navegador no deja hablar antes). Se apaga con el mismo botón.',
          'Después del pago, registra la venta sin cambiar el total ni el medio: el cobro queda unido a la venta.',
        ],
      },
    ],
  },
  {
    id: 'atender-whatsapp',
    categoria: 'Clientes',
    titulo: 'Atender clientes por WhatsApp',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a WhatsApp. En «Por atender» están los clientes que pidieron un asesor (el que más espera, arriba) y las conversaciones que atiendes tú.',
          'Abre la conversación y toca «Tomar conversación»: el asistente deja de responder y queda a tu nombre. Nadie más la puede tomar mientras tanto (solo un administrador).',
          'Responde desde el cuadro de abajo. WhatsApp solo deja escribir dentro de las 24 horas siguientes al último mensaje del cliente; la app muestra cuánto tiempo queda.',
          'No pidas claves, códigos ni datos de tarjetas. Para cobrar, manda el enlace de pago de la tienda o cobra en la tienda.',
          'Cuando termines, toca «Devolver al asistente». Si el cliente escribe «menú», también vuelve al asistente.',
          'La app avisa cuando un cliente pide un asesor y cuando te escribe un cliente que atiendes, aunque estés en otra pantalla.',
        ],
      },
    ],
  },
  {
    id: 'registrar-venta',
    categoria: 'Ventas',
    titulo: 'Registrar una venta',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Ventas → Nueva Venta.',
          'Busca cada producto por nombre, código o marca y haz clic en el resultado para agregarlo al carrito. Si el producto se vende fraccionado (por metro, kg, etc.), indica la cantidad fraccionada.',
          'Ajusta la cantidad, el precio o el descuento de cada línea si lo necesitas (el descuento por producto no puede superar el 10%).',
          'Si el cliente ya existe, búscalo; si no, puedes crearlo rápido desde el mismo formulario, o dejarlo como "Cliente General".',
          'Agrega servicios adicionales si aplica (instalación, cambio de guardas, etc.).',
          'Elige el o los medios de pago (puedes combinar varios) e ingresa el monto recibido para calcular el vuelto.',
          'Si vas a fiar la venta, marca "Crédito" en vez de completar el pago — esto la manda a Ventas a Crédito con una fecha de pago programada.',
          'Confirma la venta. Se descuenta el stock automáticamente y se genera el número de ticket.',
        ],
      },
    ],
  },
  {
    id: 'cotizacion',
    categoria: 'Ventas',
    titulo: 'Crear una cotización',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Ventas → Cotización.',
          'Agrega productos y/o servicios al carrito igual que en una venta normal.',
          'Aplica descuento si aplica (respeta el máximo configurado en el negocio).',
          'Elige el formato de impresión: recibo (POS, angosto) o carta.',
          'Genera la cotización — se abre en una ventana lista para imprimir o guardar como PDF desde el navegador.',
        ],
      },
      {
        subtitulo: 'Importante',
        pasos: [
          'La cotización NO descuenta stock ni queda guardada como venta — es solo un documento informativo para el cliente. Si el cliente acepta, la venta se debe registrar por separado en Nueva Venta.',
        ],
      },
    ],
  },
  {
    id: 'ventas-credito',
    categoria: 'Ventas',
    titulo: 'Vender a crédito y registrar abonos',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Registrar la venta a crédito',
        pasos: [
          'En Nueva Venta, arma el carrito normalmente.',
          'En el paso de pago, elige la opción de Crédito en vez de un medio de pago.',
          'Define la fecha programada de pago.',
          'Confirma — el saldo pendiente queda asociado al cliente.',
        ],
      },
      {
        subtitulo: 'Registrar un abono',
        pasos: [
          'Ve al perfil del cliente (Clientes → selecciona el cliente) y busca sus créditos activos.',
          'En el crédito correspondiente, abre "Registrar abono".',
          'Ingresa el monto (puedes dividirlo en más de una fuente de pago) y confirma.',
          'El saldo pendiente se reduce automáticamente; cuando llega a $0, el crédito pasa a "Pagado".',
          'Si necesitas mover la fecha de pago programada, también se puede editar desde ahí.',
        ],
      },
      {
        subtitulo: 'Anular, devolver o cambiar una venta a crédito',
        pasos: [
          'Al devolver productos o hacer un cambio a favor del cliente, el valor se descuenta primero de la deuda; solo lo que pase de ella se le devuelve en dinero.',
          'Si el cambio sube el total y el crédito sigue abierto, la diferencia se suma a la deuda; si ya estaba pagado, se cobra en caja.',
          'Al anular la venta se cancela la deuda pendiente y se le devuelve al cliente lo que había abonado. El crédito queda "Anulado".',
          'Antes de confirmar, la pantalla muestra cuánto va a la deuda y cuánto en dinero.',
        ],
      },
    ],
  },
  {
    id: 'historial-ventas',
    categoria: 'Ventas',
    titulo: 'Buscar y consultar el historial de ventas',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Ventas — verás el listado con filtros de fecha (desde/hasta), medio de pago, estado y (si eres admin) empleado.',
          'Haz clic en cualquier venta para ver el detalle completo: productos, precios, pagos y posibles devoluciones.',
          'El nombre, precio y costo que aparecen en una venta pasada son los que tenía el producto EN ESE MOMENTO — no cambian aunque después edites el producto.',
        ],
      },
    ],
  },
  {
    id: 'inventario-editar-tarjetas',
    categoria: 'Inventario',
    titulo: 'Cambiar el nombre o la imagen de una categoría, familia o grupo',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'En Inventario toca el lápiz de la tarjeta (o el botón "Editar" dentro de la categoría, la familia o el grupo).',
          'Escribe el nombre nuevo y pega la dirección web (URL) de la imagen. La vista previa muestra cómo queda.',
          'Categoría: cambian solo su nombre y su imagen. Familia: sus productos pasan a llamarse "Familia nueva - Característica"; la imagen es solo la de la tarjeta.',
          'Grupo de medidas: su nombre es la característica, y sus productos pasan a llamarse "Familia - Característica nueva". La imagen nueva queda en todas las medidas del grupo.',
          'Para cambiar la imagen de una sola medida, hazlo en "Editar producto": solo ese producto cambia.',
        ],
      },
    ],
  },
  {
    id: 'mapa-local',
    categoria: 'Inventario',
    titulo: 'Mapa del local: dónde está cada producto',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'En el menú, "Mapa del local" muestra la ferretería en 3D (se gira con un dedo y se acerca con dos) o "Por plantas", desde arriba, piso por piso.',
          'Busca un producto (nombre, medida, marca o código) o una ubicación arriba del panel. Al elegir un producto se resaltan en amarillo el mueble y el entrepaño donde está, y una línea verde marca el recorrido desde el centro del almacén (si está en el piso 2, sube por la escalera).',
          'Para salir de otro lugar, toca "Cambiar" en "Desde" y elige la ubicación; el recorrido se marca desde ahí. También puedes tocar un mueble y usar "Salir desde aquí a buscar algo".',
          'Toca un mueble y se abre solo, de frente, con sus cubículos. Toca un cubículo para ver lo que tiene y usa "Agregar un producto aquí" para asignarle uno, o "Organizar" para confirmar, mover o quitar varios a la vez. El número del nivel (N1 es el de abajo) sirve para todo el nivel.',
          'El recorrido sale al buscar un producto. Si abriste un mueble, "Cómo llegar" lo marca hasta ese mueble.',
          'El administrador puede editar el mueble con el lápiz (nombre, medidas, posición y si los recorridos salen de ahí) y subir fotos de los muebles.',
          'En el detalle de un producto, "¿Dónde está?" lista sus ubicaciones y abre el mapa. En una venta, toca "Ver ubicación" en el producto para ver el estante, el nivel y la casilla, y "Ver en el mapa" para abrir el mapa en una ventana sin salir de la venta.',
          'La ubicación se elige en Editar o Revisar producto, con "Agregar ubicación": se busca por código (por ejemplo ALM-A-E03-N2-C1) o se entra por zona, mueble, nivel y casilla. Un producto puede estar en el almacén y en la bodega.',
          'Las ubicaciones marcadas "Por confirmar" se pusieron por lo que se vio en el video o por inferencia. Al terminar la revisión del producto quedan confirmadas.',
        ],
      },
    ],
  },
  {
    id: 'revision-catalogo',
    categoria: 'Inventario',
    titulo: 'Revisión del catálogo: cuándo se revisó cada producto',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Cada producto guarda la fecha de su última revisión y quién la hizo. Se ve en el detalle del producto, en el bloque "Estado": Revisado hoy, Últimos 7 días, Últimos 30 días, Últimos 3 meses, Más de 3 meses o Sin revisar.',
          'Toca "Revisar" (en el detalle, en la página del grupo o en la lista de revisión): se abren todos los datos del producto. Arriba dice lo que le falta.',
          'Recorre cada sección, compara con el producto real y corrige. El botón "Revisado" está al final del formulario: guarda los cambios y deja el producto al día con la fecha de hoy y tu nombre. Si aún le falta algo, la app lo dice antes de marcarlo.',
          'Editar el producto sin entrar por "Revisar", las ventas, el grupo y los conteos no cambian la fecha de revisión.',
          'En Inventario › "Revisión del catálogo" están todos los productos por tiempo: filtra Sin revisar, Revisado hoy, Últimos 7 días, Últimos 30 días, Últimos 3 meses o Más de 3 meses; ordena por los más antiguos o los más recientes; y filtra por categoría o por quién revisó. Empieza por "Sin revisar".',
        ],
      },
    ],
  },
  {
    id: 'productos-por-completar',
    categoria: 'Inventario',
    titulo: 'Productos de alta rápida por completar',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'En Nueva venta, "Alta rápida" crea un producto solo con nombre, precio y las unidades que hay (contando las que vas a vender) para venderlo de una vez. Queda marcado "por completar".',
          'Esos productos aparecen en Inventario › "Por completar" y como alerta en el Inicio del administrador.',
          'Toca "Completar": escribe el nombre como "Familia - Característica", elige la categoría y agrega el proveedor con su costo. Al guardar, sale de la lista.',
        ],
      },
    ],
  },
  {
    id: 'buscar-producto',
    categoria: 'Inventario',
    titulo: 'Buscar un producto y ver su ficha',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Inventario y usa el buscador (funciona por nombre, código, marca, medida o ubicación).',
          'Haz clic en un producto para ver su ficha completa: precio, stock por almacén y bodega, proveedores y costos.',
          'Desde la ficha puedes ir a "Familia de productos" si el producto tiene variantes de medida, marca o característica.',
        ],
      },
    ],
  },
  {
    id: 'familia-anadir-miembro',
    categoria: 'Inventario',
    titulo: 'Familia de productos — Añadir Miembro',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Qué es una familia',
        pasos: [
          'Una familia agrupa productos que son la misma referencia pero varían en Característica (ej. CPVC vs Presión), Medida (ej. 1/2", 3/4") y Marca (ej. Pavco, Gerfor).',
          'Cada combinación distinta de Característica + Medida + Marca es un producto independiente en el inventario, con su propio stock y precio.',
        ],
      },
      {
        subtitulo: 'Crear una familia por primera vez',
        pasos: [
          'Entra a la ficha del producto y haz clic en "Familia de productos".',
          'Haz clic en "Añadir Miembro".',
          'Haz clic en "+ Característica" y escribe el nombre (ej. "CPVC").',
          'Junto a esa característica, haz clic en "Medida" para agregar una fila de medida — escribe el valor (acepta números, fracciones, decimales o texto libre) y elige la unidad.',
          'Truco: si necesitas varias medidas iguales en características, sepáralas con punto y coma en el mismo campo (ej. "1/2;3/4;1") — cada una se convierte en un producto distinto.',
          'Dentro de cada medida, haz clic en "Marca" para agregar una o más marcas. Si dejas la marca vacía, se guarda como "Generica".',
          'Repite con "+ Característica" para agregar más ramas si las necesitas.',
          'Haz clic en "Crear Familia De Producto". El producto desde el que entraste se convierte en la primera combinación; el resto se crean como productos nuevos.',
        ],
      },
      {
        subtitulo: 'Importante sobre los productos nuevos',
        pasos: [
          'Los productos nuevos de la familia nacen con Stock $0 y Costo $0, y quedan INACTIVOS (no aparecen para vender) hasta que entres a "Editar producto" y los actualices con datos reales — ahí se activan solos.',
          'Heredan del producto de origen: categoría, proveedor(es) (con costo en $0), IVA, y demás datos generales.',
          'Si escribes la misma combinación de Característica + Medida + Marca dos veces, el sistema te avisa antes de guardar y te señala en rojo dónde está el error.',
        ],
      },
      {
        subtitulo: 'Editar una familia ya creada',
        pasos: [
          'Vuelve a hacer clic en "Añadir Miembro" — esta vez carga automáticamente el árbol con todo lo que ya existe.',
          'Si agregas una característica, medida o marca nueva (vacía), se crea un producto nuevo al guardar.',
          'Si borras (papelera) una fila que ya existía, ese producto se desactiva al guardar.',
          'Si solo editas el texto de una medida o marca que ya existía, se actualiza el mismo producto (no se crea uno nuevo ni se borra el anterior).',
        ],
      },
    ],
  },
  {
    id: 'familia-editar-datos',
    categoria: 'Inventario',
    titulo: 'Familia de productos — Editar Datos',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Desde "Familia de productos", haz clic en "Editar Datos" (junto a "Añadir Miembro").',
          'Marca con el check una o más ramas de la lista (puedes usar "Todas"/"Ninguna" para ir rápido).',
          'Llena SOLO los campos que quieras aplicar — todo es opcional: Categoría, Descripción, URL de imagen, IVA incluido en el costo, Vender por fracción (y su configuración), y Proveedores asociados (con su código de referencia).',
          'Haz clic en "Aplicar a X seleccionados".',
          'Esto llena esos datos en todos los productos marcados de una sola vez, para no editarlos uno por uno.',
        ],
      },
      {
        subtitulo: 'Importante',
        pasos: [
          'Esta función NO activa los productos ni les asigna stock o precio — eso sigue siendo exclusivo de "Editar producto".',
          'Los proveedores que asignes aquí quedan con costo $0 hasta que los ajustes individualmente.',
          'El precio por unidad de medida (venta por fracción) solo lo puede poner un administrador.',
        ],
      },
    ],
  },
  {
    id: 'grupo-medidas',
    categoria: 'Inventario',
    titulo: 'Grupo de medidas y escala de precios',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Qué es un grupo de medidas',
        pasos: [
          'Reúne los productos de la misma familia, característica y marca que solo cambian de medida. Por ejemplo, todas las medidas de "Tornillo - Drywall Negro".',
          'Se arma solo: no hay que crearlo. Entra desde la ficha de cualquiera de sus productos con el botón "Grupo de medidas".',
          'En Inventario, activa "Ver por grupos de medidas" para ver una fila por grupo; tócala para desplegar sus medidas.',
        ],
      },
      {
        subtitulo: 'Orden y datos del grupo',
        pasos: [
          'Las medidas se ordenan solas por tamaño: primero el calibre o diámetro y después el largo (6x1/2, 6x3/4, 6x1… 8x1/2…).',
          'Con "Ordenar medidas" puedes moverlas con las flechas y guardar ese orden. "Volver al orden por tamaño" lo quita.',
          'Con "Editar datos del grupo" cambias en bloque categoría, descripción, imagen, IVA incluido en el costo, ubicación, stock mínimo y proveedores. Lo que dejes vacío no cambia.',
        ],
      },
      {
        subtitulo: 'Escala de precios (administradores)',
        pasos: [
          'Pon un margen y elige el redondeo. El sistema sugiere un precio por medida a partir de su costo; si una medida no tiene costo, lo estima con las medidas vecinas y lo marca como estimado.',
          'El redondeo automático lleva a $50 los precios menores de $1.000 y a $100 los demás.',
          'Puedes usar todos los sugeridos, tocar el sugerido de una medida para usarlo, o escribir tu propio precio. También puedes poner un margen distinto en una fila.',
          'Las alertas avisan si una medida queda más barata que la anterior, con el mismo precio, con más del doble o por debajo del costo.',
          'Al guardar, los precios nuevos quedan como precios de venta. Cada cambio de precio queda registrado con quién y cuándo lo hizo; los últimos se ven en la ficha del producto.',
          'Solo un administrador puede cambiar precios de venta, aquí o en "Editar producto". Al crear un producto, quien lo crea pone su precio.',
        ],
      },
    ],
  },
  {
    id: 'peso-por-unidad',
    categoria: 'Inventario',
    titulo: 'Peso por unidad: vender y contar pesando',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Activarlo en un producto',
        pasos: [
          'Sirve para productos pequeños que se venden por unidad pero es más fácil pesarlos que contarlos (tornillos, puntillas, arandelas). El precio sigue siendo por unidad.',
          'En "Editar producto", activa "Peso por unidad" y escribe cuánto pesa una unidad, en gramos.',
          'Para que sea preciso, usa "Pesa varias unidades": pesa por ejemplo 50 juntas, escribe cuántas son y cuánto pesaron, y toca "Usar este peso".',
          'En un grupo de medidas, "Pesos por unidad" permite escribir el peso de todas las medidas en una sola pantalla.',
        ],
      },
      {
        subtitulo: 'Al vender',
        pasos: [
          'En el carrito, debajo de la cantidad aparece cuánto pesar y entre qué pesos la báscula marca exactamente esa cantidad.',
          'También puedes pesar primero: escribe lo que marca la báscula y toca "Son N" para poner esa cantidad.',
          'Pon la báscula en cero con la bolsa o el recipiente antes de pesar.',
        ],
      },
      {
        subtitulo: 'Contar el inventario por peso',
        pasos: [
          'En "Editar producto", debajo del stock de bodega y del de almacén, toca "Contar por peso".',
          'Escribe el peso total y, si lo pesaste dentro de un recipiente, el peso del recipiente. El sistema calcula las unidades y muestra la diferencia con el stock actual.',
          'Toca "Usar como stock" y guarda el producto para que quede el nuevo stock. El cambio queda en los movimientos de inventario como "Conteo por peso".',
        ],
      },
    ],
  },
  {
    id: 'precios-por-cantidad',
    categoria: 'Inventario',
    titulo: 'Precios por cantidad: precio por paquete',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Cómo funcionan',
        pasos: [
          'Desde cierta cantidad de un mismo producto, cada unidad vale menos. Por ejemplo, un tornillo vale $300, pero desde 100 se cobran a $250 cada uno ($25.000 el paquete).',
          'Desde esa cantidad, todas las unidades se cobran al precio del tramo: 150 tornillos son 150 × $250.',
          'Un producto puede tener hasta 5 precios por cantidad. Cada uno debe ser más barato que el normal y que el anterior, y nunca bajo el costo.',
          'Lo que se vende por fracción puede tener dos listas: la del rollo completo (desde 3 rollos) y la de la fracción. Ejemplo: el metro de alambre vale $1.400, pero desde 50 metros se cobra a $1.200, así que 50 metros valen $60.000.',
        ],
      },
      {
        subtitulo: 'Definirlos (administrador)',
        pasos: [
          'En "Editar producto", activa "Precios por cantidad", toca "Agregar precio por cantidad" y escribe desde cuántas unidades (o metros, en la lista de la fracción) y el precio del paquete. El sistema muestra el precio por unidad y el margen.',
          'Con "Sugerido con margen" escribes un margen menor que el normal y "Usar" pone el precio que sale del costo.',
          'Cada cambio queda en "Últimos cambios de precio" del producto.',
        ],
      },
      {
        subtitulo: 'Al vender',
        pasos: [
          'Al llegar a la cantidad, el carrito cambia solo al precio por cantidad y avisa cuánto falta para el siguiente: "Lleve 100 y paga $250 c/u".',
          'Esa línea no admite descuento. Una venta que tenga precio por cantidad no admite descuento sobre el total ni total editado; a los demás productos sí les puedes poner descuento en su línea.',
          'También aplica en las ventas a crédito, en las cotizaciones y en lo que se agrega en un cambio (si la venta tenía descuento global, lo agregado va a precio normal).',
          'Si se devuelve parte de una compra con precio por cantidad, se devuelve el precio que se pagó.',
        ],
      },
    ],
  },
  {
    id: 'recepcion-mercancia',
    categoria: 'Recepción',
    titulo: 'Recibir mercancía: transcribir y contar',
    soloAdmin: false,
    secciones: [
      {
        subtitulo: 'Transcribir la factura',
        pasos: [
          'Entra a Recepción y abre la recepción de la factura que llegó (el administrador la abre).',
          'En la pestaña Factura busca cada producto por nombre, código o la referencia que trae la factura, y escribe la cantidad y el costo de cada unidad.',
          'Si la factura trae cajas o paquetes, activa "Viene por empaque": escribes cuántos empaques, cuántas unidades trae cada uno y su costo, y la app lo pasa a unidades.',
          'Si un producto no está en el sistema, toca "No está en el sistema" y escribe la descripción como viene en la factura. Queda pendiente hasta que el administrador lo cree o lo asocie.',
        ],
      },
      {
        subtitulo: 'Contar',
        pasos: [
          'Cada producto se cuenta cuando el administrador ya aprobó su precio: en la pestaña Conteo ves el precio de venta de cada renglón. Los que esperan el precio aparecen aparte.',
          'Para no recorrer toda la lista, usa el buscador de arriba: escribe el nombre, la medida o la referencia del producto que tienes en la mano y sale listo para contar y marcar. Si espera precio o ya está contado, también te lo dice.',
          'Toca «Ver ubicación» en la tarjeta del producto para saber en qué estante va; «Ver en el mapa» te muestra el lugar y el camino.',
          'Cuenta cada producto sin mirar la factura: escribe cuántas unidades llegaron, cuántas de esas vienen averiadas y cuántas van al almacén. Las demás entran a la bodega (por ejemplo, 15 buenas con 10 al almacén: 5 van a la bodega).',
          'Al marcar el renglón, lo que llegó bueno entra de una vez al inventario y queda tu nombre. Las averiadas no entran.',
          'Si un renglón aparece en Diferencias, vuélvelo a contar y corrige el número: el inventario se ajusta solo.',
          'Varias personas pueden contar la misma factura a la vez; toca el botón de actualizar para ver lo que contaron los demás.',
        ],
      },
    ],
  },
  {
    id: 'productos-agotados',
    categoria: 'Inventario',
    titulo: 'Consultar productos agotados',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Inventario → Ver agotados.',
          'Verás el listado de productos con stock en $0, para priorizar el reabastecimiento.',
        ],
      },
    ],
  },
  {
    id: 'clientes',
    categoria: 'Clientes',
    titulo: 'Crear y buscar un cliente',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Clientes.',
          'Usa el buscador para encontrar uno existente, o haz clic en "Nuevo cliente".',
          'Llena nombre y, si los tienes, NIT/cédula, teléfono, correo y dirección — solo el nombre es obligatorio.',
          'Guarda. El cliente queda disponible para elegir en Nueva Venta.',
        ],
      },
    ],
  },
  {
    id: 'clientes-creditos',
    categoria: 'Clientes',
    titulo: 'Ver los créditos de un cliente',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra al perfil del cliente desde el listado de Clientes.',
          'Verás sus créditos activos, pagados y anulados, con saldo pendiente y fecha programada de pago.',
          'Desde ahí mismo puedes registrar abonos (ver el tema "Vender a crédito y registrar abonos").',
        ],
      },
    ],
  },
  {
    id: 'garantias-registrar',
    categoria: 'Garantías',
    titulo: 'Registrar una garantía',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'La garantía se registra al devolver o cambiar un producto de una venta, y eso lo hace un administrador: abre la venta, toca "Devolver" o "Cambiar" y marca el producto como defectuoso.',
          'Escribe qué falla tiene. El producto sale del inventario y queda en Inventario › Garantías como pendiente.',
          'Desde ahí se le envía el aviso al vendedor por WhatsApp o correo.',
        ],
      },
    ],
  },
  {
    id: 'garantia-llaves',
    categoria: 'Garantías',
    titulo: 'Duplicados de llaves: garantía del 100 %',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Al vender una llave para duplicar, la venta ofrece anotar el cliente y quién la hizo. Si no lo hiciste en ese momento, la llave queda en Llaves, en "Vendidas sin registrar".',
          'Si el cliente vuelve porque no abre, búscalo en Llaves por su nombre, celular, modelo o ticket y toca "Repasar". No gasta modelo ni cobra nada.',
          'Si sigue sin abrir, toca "Hacer otra": sale un modelo del inventario y no se cobra.',
          'Si tampoco funciona, un administrador toca "Devolver el dinero" y elige el medio. Cada paso queda con su fecha y quién lo hizo.',
        ],
      },
    ],
  },
  {
    id: 'garantias-recibir',
    categoria: 'Garantías',
    titulo: 'Recibir una garantía pendiente',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Inventario → Garantías.',
          'En la lista de "Pendientes", elige la garantía y haz clic en "Recibir".',
          'Indica a qué stock vuelve el producto (almacén o bodega) si aplica.',
          'Confirma — la garantía pasa a "Recibida" y, si corresponde, el stock se ajusta.',
        ],
      },
    ],
  },
  {
    id: 'horario-ver',
    categoria: 'Horario',
    titulo: 'Ver mi horario semanal',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Horario para ver los turnos asignados de lunes a domingo.',
          'Solo un administrador puede crear o modificar turnos — como empleado, esta vista es de solo consulta.',
        ],
      },
      {
        subtitulo: 'Sacar un permiso',
        pasos: [
          'En Horario, en la sección Permisos, elige el día que no vas a asistir y, si quieres, el motivo. Toca "Sacar permiso".',
          'Los administradores ven la alerta en el Inicio y el día queda marcado en la vista semanal.',
          'Puedes quitar tu permiso mientras no haya pasado el día.',
        ],
      },
    ],
  },
  {
    id: 'mi-perfil',
    categoria: 'Cuenta',
    titulo: 'Editar mi perfil',
    soloAdmin: false,
    secciones: [
      {
        pasos: [
          'Entra a Mi Perfil desde el menú.',
          'Ahí puedes actualizar tu foto, teléfono y otros datos personales.',
        ],
      },
    ],
  },

  // ============ SOLO ADMINISTRADOR ============
  {
    id: 'crear-producto',
    categoria: 'Inventario (Admin)',
    titulo: 'Crear o editar un producto',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Inventario → Agregar producto (o "Editar" desde la ficha de uno existente).',
          'Llena nombre, categoría, marca, medida y unidad si aplica.',
          'Define el precio de venta.',
          'Agrega al menos un proveedor con su precio de costo — es obligatorio; sin esto no se puede guardar.',
          'Si hay más de un proveedor, el costo base se toma automáticamente del más bajo, salvo que marques manualmente el check "Usar el precio de este proveedor como costo base" en otro.',
          'Configura IVA, stock por almacén/bodega, y si se vende por fracción (metro, kg, etc.), activa esa opción y define sus datos.',
          'Guarda. Si dejas el código vacío, el sistema le asigna uno corto: 3 letras y un número (ej. COD-0012).',
        ],
      },
    ],
  },
  {
    id: 'productos-desactivados',
    categoria: 'Inventario (Admin)',
    titulo: 'Productos Desactivados: activar o eliminar',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Inventario → Desactivados.',
          'Verás dos listas: "Con Registros" (ya se vendieron alguna vez) y "Sin Registros" (nunca se han vendido) — cada una con su buscador.',
          '"Activar producto" pide confirmación y te lleva a "Editar producto" — cualquier guardado ahí lo reactiva.',
          '"Eliminar" (solo disponible en la lista "Sin Registros") borra el producto de la base de datos de forma permanente, junto con su historial de movimientos de inventario. Pide confirmación antes de ejecutar.',
          'Un producto con ventas registradas nunca se puede eliminar de verdad — solo desactivar — para no perder el historial contable.',
        ],
      },
    ],
  },
  {
    id: 'proveedores-pedido',
    categoria: 'Proveedores (Admin)',
    titulo: 'Ver ficha de un proveedor y hacer un pedido sugerido',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Proveedores y elige uno del listado.',
          'En su ficha verás los productos asociados — si hay muchos, usa el buscador de familia con autocompletado para filtrar por familia de producto.',
          'Haz clic en "Hacer pedido" para que el sistema calcule cantidades sugeridas según la rotación de cada producto en los días que definas.',
          'Ajusta las cantidades sugeridas si lo necesitas y genera o exporta el pedido.',
        ],
      },
    ],
  },
  {
    id: 'proveedores-facturas',
    categoria: 'Proveedores (Admin)',
    titulo: 'Registrar y pagar facturas de proveedor',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Desde la ficha del proveedor, registra una nueva factura con su número, fecha de emisión y monto total.',
          'Para pagarla (total o parcialmente), abre la factura y registra el pago indicando fecha, medio de pago y monto.',
          'El saldo pendiente de la factura se actualiza solo; cuando llega a $0 queda marcada como pagada.',
          'También puedes programar pagos futuros para una factura sin registrarlos como pagados todavía.',
        ],
      },
    ],
  },
  {
    id: 'recepcion-administrar',
    categoria: 'Recepción (Admin)',
    titulo: 'Abrir, aprobar y cerrar una recepción',
    soloAdmin: true,
    secciones: [
      {
        subtitulo: 'Abrir',
        pasos: [
          'En Recepción toca "Nueva recepción": elige el proveedor y escribe el número, la fecha, el vencimiento y el total de la factura, y si sus costos vienen con IVA.',
          'La factura queda en Proveedores, donde se paga como siempre. Se puede pagar antes de cerrar la recepción.',
        ],
      },
      {
        subtitulo: 'Productos que no están en el sistema',
        pasos: [
          'Los renglones pendientes se resuelven en la pestaña Factura. "Ya existe: asociar" sirve si el producto sí estaba en el sistema.',
          '"Crear producto" abre el formulario con el nombre, el proveedor, el costo y la referencia del renglón. Al guardarlo queda asociado y lo contado entra al inventario.',
          '"Agregar a una familia o grupo" lo crea como otra medida de un grupo (misma característica y marca) o como otra variante de una familia: busca un producto de esa familia, escribe la medida nueva y, si cambian, la característica o la marca. Hereda la categoría, el IVA, la imagen y los proveedores, y queda activo al aprobar los precios.',
          'Si el producto que elegiste todavía no tiene familia, créala primero desde su página de familia (Añadir miembro).',
        ],
      },
      {
        subtitulo: 'Aprobar costos y precios (antes del conteo)',
        pasos: [
          'Aprueba los precios apenas estén transcritos los renglones: los empleados solo pueden contar un renglón cuando su precio está aprobado, para contar sabiendo el precio.',
          'En la pestaña Precios pon el margen y toca "Proponer precios". Se propone el mayor entre el precio actual y el sugerido, para no bajar precios sin querer; en un producto nuevo, el sugerido.',
          'Cada producto tiene además su propio margen: escríbelo y el precio se calcula solo, o escribe el precio y verás el margen que deja.',
          'Revisa cada precio, el costo nuevo y el margen que deja. Toca "Guardar" en cada producto a medida que lo revisas. El botón de abajo guarda juntos solo los precios que escribiste; un precio sugerido que no has tocado se guarda únicamente con el botón de su producto. Se guardan el costo y la referencia del proveedor y el precio de venta, y el cambio queda en el historial de precios.',
          'Con el buscador de arriba encuentras un producto por nombre, medida, marca, código o referencia. "Solo los que faltan" esconde los que ya tienen el precio guardado.',
          'Lo que escribes y no has guardado queda como borrador en ese equipo: no se pierde al cambiar de pestaña, recargar o actualizar la app. En otro equipo no aparece hasta que lo guardes.',
          'Si después se agregan renglones o cambias el costo o el producto de uno, vuelve a aprobar: hasta entonces ese renglón no se puede contar.',
        ],
      },
      {
        subtitulo: 'Cerrar',
        pasos: [
          'En la pestaña Cierre revisa que la suma de los renglones cuadre con el total de la factura.',
          'Para cerrar, todos los renglones deben tener producto, tener el precio aprobado y estar contados.',
          'Si hubo faltantes, sobrantes o averiadas, escribe la nota de reclamación o devolución. La recepción queda con la reclamación pendiente: lo que llegue después se registra corrigiendo el conteo, y cuando el proveedor responda la marcas resuelta.',
          'Con "Enviar al vendedor" le mandas la devolución y sus observaciones por WhatsApp o por correo. El mismo botón está en las devoluciones de venta y en las garantías.',
        ],
      },
      {
        subtitulo: 'Borrar',
        pasos: [
          'Al final de la recepción está el botón para borrarla. Si la recepción ya terminó, se borra solo la recepción: el stock, los precios, los costos y la factura quedan como están.',
          'Si está incompleta, pide confirmación y no se guarda ningún cambio: sale el stock que se había marcado, vuelven los precios y costos de antes y se borra la factura, salvo que ya tenga pagos.',
        ],
      },
    ],
  },
  {
    id: 'caja-dia',
    categoria: 'Caja (Admin)',
    titulo: 'Entradas del día, saldos y transferencias entre fondos',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Caja para ver "Entradas del día" (Efectivo, Nequi, Daviplata, Tarjeta, Crédito y el Gran Total) y "Saldos acumulados por fondo".',
          'Puedes transferir montos entre fondos (ej. de efectivo a Caja Mayor) indicando origen, destino y monto.',
          'También puedes registrar gastos y retiros directamente desde este panel, indicando de qué fondo salen.',
          'Al cerrar el día, el sistema arma el conteo de denominaciones para que cuadres el efectivo físico contra el sistema.',
        ],
      },
    ],
  },
  {
    id: 'empleados-crear',
    categoria: 'Empleados (Admin)',
    titulo: 'Crear un empleado y asignar turnos',
    soloAdmin: true,
    secciones: [
      {
        subtitulo: 'Crear un empleado',
        pasos: [
          'Entra a Empleados → Nuevo empleado.',
          'Llena nombre, rol (empleado o administrador), teléfono y salario base si aplica.',
          'Guarda y mándale el enlace por WhatsApp. El empleado lo abre, escribe su contraseña y queda dentro del sistema. El enlace sirve 7 días.',
          'Si lo pierde u olvida la contraseña, en su ficha toca "Generar enlace para crear o cambiar la contraseña" y mándale el nuevo; el anterior deja de servir.',
          'Desde ese momento ya le puedes asignar turnos y, más adelante, nómina.',
        ],
      },
      {
        subtitulo: 'Asignar turnos',
        pasos: [
          'Entra a Horario.',
          'Haz clic en el día y empleado correspondiente para asignar hora de inicio y fin.',
          'El sistema calcula automáticamente las horas trabajadas, y aplica el recargo si el día es domingo o festivo colombiano.',
          'Puedes eliminar un turno ya asignado con la papelera.',
        ],
      },
    ],
  },
  {
    id: 'nomina-pagar',
    categoria: 'Nómina (Admin)',
    titulo: 'Pagar nómina',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Nómina — verás cada empleado con su salario base, horas trabajadas y estado (pendiente/pagado).',
          'Puedes agregar bonificaciones o deducciones puntuales antes de pagar, con su concepto.',
          'Usa "Pagar" en un empleado puntual, o "Pagar Todos" para liquidar a todo el equipo del período de una vez.',
          'El pago queda registrado con el medio de pago usado y afecta los saldos de caja correspondientes.',
        ],
      },
    ],
  },
  {
    id: 'contabilidad-gastos',
    categoria: 'Contabilidad (Admin)',
    titulo: 'Registrar un gasto',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Contabilidad.',
          'Registra el gasto indicando categoría (de las configuradas en Configuración → Categorías de gastos), concepto, monto y medio de pago.',
          'Si el gasto es a un proveedor específico, puedes asociarlo para llevar su historial.',
          'El gasto se descuenta automáticamente del fondo elegido, igual que un retiro.',
        ],
      },
    ],
  },
  {
    id: 'reportes',
    categoria: 'Reportes (Admin)',
    titulo: 'Leer el panel de Reportes',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Reportes y elige el período de análisis (o un rango de fechas personalizado).',
          'Ingresos por medio de pago: ve el detalle de Efectivo, Nequi, Daviplata, Tarjeta, Crédito y el Gran Total.',
          'Ventas por hora del día y Ventas promedio por día de la semana: usa los chips "Valor / Ticket / Valor·Ticket" para cambiar entre ver el dinero total, la cantidad de tickets, o el valor promedio por venta.',
          'Top de productos: cambia entre "más vendidos por cantidad", "mayor ingreso" y "mayor rotación" para priorizar reabastecimiento o promociones.',
          'Ventas por empleado: compara el desempeño del equipo en el período.',
          'Puedes exportar los listados de productos top a PDF desde el botón de descarga.',
        ],
      },
    ],
  },
  {
    id: 'configuracion',
    categoria: 'Configuración (Admin)',
    titulo: 'Categorías, unidades de medida, servicios y datos del negocio',
    soloAdmin: true,
    secciones: [
      {
        pasos: [
          'Entra a Configuración.',
          'Datos del negocio: nombre, NIT, dirección y montos base de caja menor.',
          'Categorías de gastos: agrega o desactiva las categorías disponibles al registrar un gasto.',
          'Servicios: crea o edita los servicios adicionales que se pueden agregar a una venta (instalación, cambio de guardas, etc.).',
          'Unidades de medida: agrega o desactiva las unidades disponibles al crear productos y familias — no necesitas tocar código para esto.',
        ],
      },
    ],
  },
]