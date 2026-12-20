// Capturas del tutorial "Completar un producto" (src/tutorial/): recorre la app con los datos de demostración, llena
// valores de ejemplo (sin guardar) y anota en qué parte de la pantalla está cada campo, para marcarlo en el video.
// Uso: node demo/servidor-tutorial.js (datos de demostración con un cable y un tornillo más) y la app en el puerto 3000;
// luego
//   node demo/capturar-tutorial.js public/tutorial
const fs = require('fs')
const path = require('path')
const { chromium, devices } = require('playwright')

const SALIDA = path.resolve(process.argv[2] || 'public/tutorial')
const APP = 'http://localhost:3000'
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'admin@demo.co' }
const exp = Math.floor(Date.now() / 1000) + 3600 * 12
const sesion = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated' })}.firma`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }
const cookies = [
  { name: 'sb-localhost-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(sesion)).toString('base64url'), domain: 'localhost', path: '/' },
  { name: 'tema', value: 'claro', domain: 'localhost', path: '/' },
]

const porId = (id) => (p) => p.locator(`#${id}`)
const porTexto = (t, exacto = true) => (p) => p.getByText(t, { exact: exacto }).first()
const seccion = (titulo) => (p) => p.getByRole('heading', { name: titulo, exact: true }).first().locator('xpath=ancestor::*[contains(@class,"rounded-2xl")][1]')
const caja = (texto) => (p) => p.getByText(texto, { exact: true }).first().locator('xpath=..')

// Cada captura: ruta, lo que se hace antes y qué se marca (uno o varios elementos: se marca el rectángulo que los cubre)
const CAPTURAS = [
  { id: 'inventario', ruta: '/dashboard/inventario', marcar: [(p) => p.getByPlaceholder('Nombre, código o marca')] },
  { id: 'revision-acceso', ruta: '/dashboard/inventario', marcar: [(p) => p.getByRole('link', { name: /Revisión del catálogo/ })] },
  { id: 'revision', ruta: '/dashboard/inventario/revision?filtro=sin_revisar', antes: async (p) => { await p.getByText('Por antigüedad').first().click() }, marcar: [(p) => p.getByRole('heading', { name: 'Avance del catálogo' }).locator('xpath=ancestor::section[1]'), (p) => p.getByRole('combobox', { name: 'Última revisión' })], arriba: 120 },
  { id: 'revision-orden', ruta: '/dashboard/inventario/revision', antes: async (p) => { await p.getByText('Filtros y orden').click() }, marcar: [(p) => p.getByRole('combobox', { name: 'Orden' }), (p) => p.getByRole('combobox', { name: 'Revisado por' })] },
  { id: 'estado', ruta: '/dashboard/inventario/p13', marcar: [seccion('Última revisión')] },
  { id: 'revisar', ruta: '/dashboard/inventario/p13/editar?revisar=1', antes: async (p) => { await p.getByText(/datos? pendientes?/).first().click() }, marcar: [seccion('Revisión del producto')], arriba: 140 },
  { id: 'revisado', ruta: '/dashboard/inventario/p13/editar?revisar=1', antes: async (p) => { await p.getByText(/datos? pendientes?/).last().click() }, marcar: [seccion('Terminar la revisión')] },
  { id: 'revision-grupo', ruta: '/dashboard/inventario/p13/grupo', marcar: [(p) => p.getByRole('heading', { name: 'Revisión del grupo', exact: true }).locator('xpath=ancestor::section[1]')], arriba: 140 },
  { id: 'categorias', ruta: '/dashboard/inventario', marcar: [porTexto('Iluminación')], arriba: 120 },
  { id: 'familias', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click() }, marcar: [porTexto('Bombillo LED')] },
  { id: 'grupos', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click(); await p.waitForTimeout(600); await porTexto('Bombillo LED')(p).click() }, marcar: [porTexto('Luz Blanca')] },
  { id: 'medidas', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click(); await p.waitForTimeout(600); await porTexto('Bombillo LED')(p).click(); await p.waitForTimeout(600); await porTexto('Luz Blanca')(p).click() }, marcar: [porTexto('9 W', false)] },
  { id: 'detalle', ruta: '/dashboard/inventario/p13', marcar: [(p) => p.getByRole('link', { name: 'Editar' }).first()] },
  { id: 'foto', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [(p) => p.getByRole('button', { name: /Tomar foto/ }).first(), (p) => p.getByRole('button', { name: /Subir foto/ }).first(), (p) => p.getByText(/Tómala con la cámara/).first()] },
  { id: 'nombre', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Nombre del producto *'), porId('nombre')] },
  { id: 'codigo', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Código'), porId('codigo')] },
  { id: 'marca', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Marca'), porId('marca')] },
  { id: 'ubicacion', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Ubicación'), porId('ubicacion')] },
  { id: 'categoria', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [(p) => p.getByText('Categoría', { exact: true }).first().locator('xpath=ancestor::div[contains(@class,"space-y-2")][1]')] },
  { id: 'medida', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [caja('Medida')] },
  { id: 'descripcion', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Descripción'), porId('descripcion')] },
  { id: 'iva', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [seccion('Configuración de IVA')] },
  { id: 'proveedor', ruta: '/dashboard/inventario/p13/editar?revisar=1', antes: async (p) => { await p.getByPlaceholder('Código interno del proveedor').first().fill('BL9W-6500') }, marcar: [porTexto('Proveedor'), porTexto('Precio de costo'), (p) => p.getByPlaceholder('Código interno del proveedor').first()] },
  { id: 'precio', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Margen deseado %'), porId('precio_venta'), (p) => p.getByRole('button', { name: 'Calcular precio sugerido' })] },
  { id: 'stock', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Stock Bodega'), porId('stock_almacen')] },
  { id: 'minimo', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [porTexto('Stock mínimo *'), porTexto('Mover stock entre Bodega y Almacén'), (p) => p.getByRole('button', { name: 'Mover' })] },
  { id: 'prioridad', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [seccion('Prioridad de pedido')] },
  { id: 'fraccion', ruta: '/dashboard/inventario/p90/editar?revisar=1', antes: async (p) => {
    await seccion('Venta por fracción')(p).getByRole('switch').first().click(); await p.waitForTimeout(500)
    for (const [id, v] of [['medida_venta', 'Metro'], ['cantidad_total_unidad', '100'], ['cantidad_minima_venta', '0.5'], ['precio_por_unidad_medida', '2800']]) { const c = p.locator(`#${id}`); if (await c.count()) await c.fill(v) }
  }, marcar: [seccion('Venta por fracción')] },
  { id: 'cantidad', ruta: '/dashboard/inventario/p13/editar?revisar=1', marcar: [seccion('Precios por cantidad')] },
  { id: 'peso', ruta: '/dashboard/inventario/p91/editar?revisar=1', antes: async (p) => { await seccion('Peso por unidad')(p).getByRole('switch').first().click(); await p.waitForTimeout(500); const c = p.locator('#peso_unitario_g'); if (await c.count()) await c.fill('1.8') }, marcar: [seccion('Peso por unidad')] },
  { id: 'grupo', ruta: '/dashboard/inventario/p13/grupo', marcar: [(p) => p.getByRole('button', { name: /Ordenar medidas/ }), (p) => p.getByRole('button', { name: /Pesos por unidad/ })] },
  { id: 'mover', ruta: '/dashboard/inventario/p13', marcar: [(p) => p.getByRole('button', { name: /Mover, sacar del grupo o desactivar/ })] },
  { id: 'por-completar', ruta: '/dashboard/inventario/por-completar', marcar: [] },
  { id: 'conteo', ruta: '/dashboard/inventario/conteo', marcar: [] },
  { id: 'pagina-web', ruta: '/dashboard/pagina-web', marcar: [] },
  { id: 'familia', ruta: '/dashboard/inventario/p13/familia', marcar: [] },
  { id: 'precios-grupo', ruta: '/dashboard/inventario/p13/grupo/precios', marcar: [] },
  { id: 'ordenar', ruta: '/dashboard/inventario/p13/grupo', antes: async (p) => { await p.getByRole('button', { name: /Ordenar medidas/ }).click() }, marcar: [] },
  { id: 'pesos-medida', ruta: '/dashboard/inventario/p13/grupo', antes: async (p) => { await p.getByRole('button', { name: /Pesos por unidad/ }).click() }, marcar: [] },
  { id: 'editar-grupo', ruta: '/dashboard/inventario/p13/grupo', antes: async (p) => { await p.getByRole('button', { name: /Editar datos del grupo/ }).click() }, marcar: [] },
  { id: 'nueva-tarjeta', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click() }, marcar: [(p) => p.getByText(/^Nueva familia/).first()], arriba: 400 },
  { id: 'editar-tarjeta', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click(); await p.waitForTimeout(600); await p.getByRole('button', { name: /Editar/ }).first().click() }, marcar: [] },
  { id: 'unir-grupos', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click(); await p.waitForTimeout(600); await porTexto('Bombillo LED')(p).click() }, marcar: [porTexto('Luz Blanca'), porTexto('Luz Calida')], arriba: 160 },
  { id: 'agregar-medida', ruta: '/dashboard/inventario', antes: async (p) => { await porTexto('Iluminación')(p).click(); await p.waitForTimeout(600); await porTexto('Bombillo LED')(p).click(); await p.waitForTimeout(600); await porTexto('Luz Blanca')(p).click() }, marcar: [(p) => p.getByRole('button', { name: /Agregar medida/ }).first(), (p) => p.getByRole('button', { name: /Mover grupo/ }).first()], arriba: 300 },
  { id: 'mover-menu', ruta: '/dashboard/inventario/p13', antes: async (p) => { await p.getByRole('button', { name: /Mover, sacar del grupo o desactivar/ }).click() }, marcar: [] },
  { id: 'contar-peso', ruta: '/dashboard/inventario/p91/editar?revisar=1', antes: async (p) => { await seccion('Peso por unidad')(p).getByRole('switch').first().click(); await p.waitForTimeout(500); const c = p.locator('#peso_unitario_g'); if (await c.count()) await c.fill('1.8') }, marcar: [(p) => p.getByRole('button', { name: /Contar por peso/ }).first()] },
  { id: 'desactivados', ruta: '/dashboard/inventario/desactivados', marcar: [] },
  { id: 'agotados', ruta: '/dashboard/inventario/agotados', marcar: [] },
  { id: 'garantias', ruta: '/dashboard/inventario/garantias', marcar: [] },
  { id: 'promociones', ruta: '/dashboard/promociones', marcar: [] },
  { id: 'listas-precios', ruta: '/dashboard/listas-precios', marcar: [] },
  { id: 'kits', ruta: '/dashboard/kits', marcar: [] },
]

;(async () => {
  fs.mkdirSync(SALIDA, { recursive: true })
  const b = await chromium.launch()
  const c = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2 })
  await c.addCookies(cookies)
  const p = await c.newPage()
  p.on('pageerror', (e) => console.log('ERROR', e.message))
  const vp = p.viewportSize()
  const solo = process.argv[3] ? new Set(process.argv[3].split(',')) : null
  const archivo = path.join(SALIDA, 'capturas.json')
  const previas = solo && fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : []
  const resultado = previas.filter((r) => !solo.has(r.id))
  for (const cap of CAPTURAS.filter((k) => !solo || solo.has(k.id))) {
    await p.goto(APP + cap.ruta, { waitUntil: 'networkidle', timeout: 90000 })
    await p.waitForTimeout(900)
    const aceptar = p.getByRole('button', { name: 'Leí y acepto' })
    if (await aceptar.count()) { await aceptar.click(); await p.waitForTimeout(600) }
    if (cap.antes) { try { await cap.antes(p) } catch (e) { console.log('ANTES FALLÓ', cap.id, e.message.split('\n')[0]) } await p.waitForTimeout(900) }
    let marca = null
    try {
      const objetivos = cap.marcar.map((f) => f(p))
      if (objetivos.length) {
        if (!cap.sinCentrar) {
          await objetivos[0].evaluate((el, arriba) => {
            const r = el.getBoundingClientRect()
            window.scrollBy(0, r.top - (arriba ?? window.innerHeight * 0.32))
          }, cap.arriba ?? null)
          await p.waitForTimeout(500)
        }
        const cajas = (await Promise.all(objetivos.map((o) => o.boundingBox()))).filter(Boolean)
        if (cajas.length) {
          const x = Math.min(...cajas.map((k) => k.x)), y = Math.min(...cajas.map((k) => k.y))
          const x2 = Math.max(...cajas.map((k) => k.x + k.width)), y2 = Math.max(...cajas.map((k) => k.y + k.height))
          const m = 6
          marca = { x: (x - m) / vp.width, y: (y - m) / vp.height, w: (x2 - x + 2 * m) / vp.width, h: (y2 - y + 2 * m) / vp.height }
        }
      }
    } catch (e) {
      console.log('SIN MARCA', cap.id, e.message.split('\n')[0])
    }
    await p.screenshot({ path: path.join(SALIDA, `${cap.id}.png`) })
    resultado.push({ id: cap.id, imagen: `tutorial/${cap.id}.png`, marca })
    console.log('ok', cap.id, marca ? 'con marca' : 'sin marca')
  }
  const orden = CAPTURAS.map((k) => k.id)
  resultado.sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id))
  fs.writeFileSync(archivo, JSON.stringify(resultado, null, 1))
  await b.close()
})()
