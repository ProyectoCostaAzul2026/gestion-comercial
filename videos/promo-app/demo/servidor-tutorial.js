// Servidor de demostración para el tutorial de productos: los datos ficticios del video más un cable que se vende por
// metro y un tornillo con peso por unidad. No toca la base real.
const DEMO = __dirname + '/'
const datos = require(DEMO + 'datos.js')
const base = datos.productos.find((p) => p.id === 'p13')
const fam = (id, nombre) => { let f = datos.tablas.producto_familias().find((x) => x.id === id); if (!f) { f = { id, nombre_base: nombre, imagen_url: null, created_at: base.created_at }; datos.tablas.producto_familias().push(f) } return f }
const cable = fam('f-cable', 'Cable Electrico')
const tornillo = fam('f-torn', 'Tornillo')
datos.productos.push(
  { ...base, id: 'p90', codigo: 'CAB-0090', nombre: 'Cable Electrico - THHN', caracteristica: 'THHN', marca: 'Centelsa', unidad_medida: '12 Calibre',
    precio_venta: 260000, precio_costo_base: 156000, stock_actual: 3, stock_almacen: 2, stock_bodega: 1, familia_id: cable.id, ubicacion: 'Rack cables',
    vender_por_fraccion: false, medida_venta: null, cantidad_total_unidad: null, cantidad_minima_venta: null, precio_por_unidad_medida: null,
    descripcion: 'Cable de cobre con aislamiento THHN para instalaciones eléctricas residenciales. Rollo de 100 metros.', imagen_url: null, tramos: [],
    producto_familias: { id: cable.id, nombre_base: cable.nombre_base, imagen_url: null } },
  { ...base, id: 'p91', codigo: 'TOR-0091', nombre: 'Tornillo - Drywall', caracteristica: 'Drywall', marca: 'Generica', unidad_medida: '6x1 Pulgada',
    precio_venta: 100, precio_costo_base: 45, stock_actual: 800, stock_almacen: 500, stock_bodega: 300, familia_id: tornillo.id, ubicacion: 'Cajón 12',
    peso_unitario_g: null, descripcion: 'Tornillo punta fina para fijar láminas de drywall a perfiles metálicos. También se conoce como tornillo para yeso.', imagen_url: null, tramos: [],
    producto_familias: { id: tornillo.id, nombre_base: tornillo.nombre_base, imagen_url: null } },
)
require(DEMO + 'supabase-demo.js')
