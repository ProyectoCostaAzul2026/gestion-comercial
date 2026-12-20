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
// El bombillo de 9 W tiene proveedor y costo, pero sin la referencia: la revisión pide la foto y la referencia
const p13 = datos.productos.find((p) => p.id === 'p13')
p13.producto_proveedores = [{ id: 'pp-p13', proveedor_id: 'pr1', precio_costo: p13.precio_costo_base, referencia_proveedor: '', notas: null, es_costo_base_manual: true }]

// Revisión del catálogo: unos revisados hoy, otros hace días y la mayoría sin revisar. El bombillo de 9 W (p13) se revisó
// hace 45 días: sale «Por revisar», que es lo que el video enseña a resolver.
const perfil = (id) => datos.tablas.profiles().find((x) => x.id === id)
const hace = (dias, hora = 15) => new Date(Date.now() - dias * 86400e3).toISOString().slice(0, 10) + `T${String(hora).padStart(2, '0')}:20:00Z`
const REVISIONES = { p11: [0, datos.USER.id], p12: [0, datos.USER.id], p13: [45, 'e2'], p14: [3, 'e2'], p15: [3, 'e2'], p21: [12, 'e3'], p25: [62, 'e3'], p31: [1, datos.USER.id] }
for (const p of datos.productos) {
  const r = REVISIONES[p.id]
  p.revisado_en = r ? hace(r[0]) : null
  p.revisado_por = r ? r[1] : null
  p.revisor = r ? { nombre_completo: perfil(r[1]).nombre_completo } : null
}
require(DEMO + 'supabase-demo.js')
