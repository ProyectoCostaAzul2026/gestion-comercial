// Prueba de fuga de la página web, desde internet y con la clave pública (2026-12-16).
//
// Hace lo que haría cualquiera que copie la clave pública del navegador: intenta leer cada tabla del sistema por la
// API de Supabase (REST y GraphQL) y entrar al esquema privado de la copia. Pasa si nada de eso devuelve datos y si el
// esquema web se puede leer sin columnas privadas, y si los buzones de pedidos y búsquedas no se pueden leer, cambiar ni borrar. No
// escribe nada y no llama funciones del sistema.
//
// Uso:
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... node scripts/prueba-fuga-web.mjs
// Opcional: ESQUEMA_WEB_EXPUESTO=no mientras el esquema web todavía no esté en "Exposed schemas" (la lectura del
// catálogo se informa como aviso y no como falla).
//
// La lista de tablas sale de src/lib/supabase/database.types.ts, así que una tabla nueva entra sola en la prueba.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const URL_BASE = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
const CLAVE = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim()
const WEB_EXPUESTO = (process.env.ESQUEMA_WEB_EXPUESTO || 'si').toLowerCase() !== 'no'

if (!URL_BASE || !CLAVE) {
  console.error('Faltan SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY.')
  process.exit(2)
}
if (CLAVE.startsWith('sb_secret_') || /service_role/.test(Buffer.from(CLAVE.split('.')[1] || '', 'base64').toString())) {
  console.error('Esa es una clave secreta. Esta prueba debe correr con la clave pública, la que ve el navegador.')
  process.exit(2)
}

// Nombres de columnas que nunca deben salir en la web.
const COLUMNAS_PRIVADAS = new Set([
  'precio_costo', 'precio_costo_base', 'costo', 'margen', 'margen_calculado', 'stock_actual', 'stock_bodega',
  'stock_almacen', 'ubicacion', 'proveedor', 'nit', 'email', 'regimen', 'monto_base_caja_menor', 'cliente', 'cliente_id',
])

const aqui = dirname(fileURLToPath(import.meta.url))
const tipos = readFileSync(join(aqui, '..', 'src', 'lib', 'supabase', 'database.types.ts'), 'utf8')
const inicioPublic = tipos.indexOf('  public: {')
const finPublic = tipos.indexOf('\n  web: {', inicioPublic)
const bloquePublic = tipos.slice(inicioPublic, finPublic === -1 ? undefined : finPublic)
const tablas = [...bloquePublic.matchAll(/^ {6}(\w+): \{\r?\n {8}Row: \{/gm)].map((m) => m[1])
if (tablas.length === 0) {
  console.error('No se encontraron tablas en database.types.ts; revisar el formato del archivo.')
  process.exit(2)
}

const fallas = []
const avisos = []
const encabezados = (extra = {}) => ({ apikey: CLAVE, Authorization: `Bearer ${CLAVE}`, ...extra })

async function pedir(ruta, opciones = {}) {
  const r = await fetch(`${URL_BASE}${ruta}`, { ...opciones, headers: encabezados(opciones.headers) })
  let cuerpo = null
  try { cuerpo = await r.json() } catch { /* sin cuerpo JSON */ }
  return { estado: r.status, cuerpo }
}

// 1. Ninguna tabla del sistema se puede consultar (ni siquiera vacía: la consulta misma debe ser rechazada).
for (const tabla of tablas) {
  const { estado, cuerpo } = await pedir(`/rest/v1/${tabla}?select=*&limit=1`)
  if (estado >= 200 && estado < 300) {
    const filas = Array.isArray(cuerpo) ? cuerpo.length : 0
    fallas.push(`public.${tabla}: la API respondió ${estado} con ${filas} fila(s); debería rechazar la consulta`)
  }
}

// 2. El esquema privado de la copia no se alcanza.
{
  const { estado } = await pedir('/rest/v1/errores?select=*&limit=1', { headers: { 'Accept-Profile': 'web_copia' } })
  if (estado >= 200 && estado < 300) fallas.push('web_copia: la API dejó leer el esquema privado de la copia')
}

// 3. El catálogo y los datos del negocio sí se leen, y sin columnas privadas.
for (const tabla of ['catalogo', 'negocio']) {
  const { estado, cuerpo } = await pedir(`/rest/v1/${tabla}?select=*&limit=1`, { headers: { 'Accept-Profile': 'web' } })
  if (estado < 200 || estado >= 300) {
    const msg = `web.${tabla}: la API respondió ${estado} (${cuerpo?.message ?? 'sin detalle'})`
    if (WEB_EXPUESTO) fallas.push(msg); else avisos.push(`${msg}; el esquema web aún no está expuesto`)
    continue
  }
  const fila = Array.isArray(cuerpo) ? cuerpo[0] : null
  if (fila) {
    for (const col of Object.keys(fila)) {
      if (COLUMNAS_PRIVADAS.has(col)) fallas.push(`web.${tabla}: trae la columna privada ${col}`)
    }
  } else {
    avisos.push(`web.${tabla}: está vacía`)
  }
  // La clave pública no escribe en el esquema web. Se pide un cambio imposible (ninguna fila cumple el filtro) para
  // no tocar nada aunque el permiso existiera.
  const intento = await pedir(`/rest/v1/${tabla}?${tabla === 'catalogo' ? 'producto_id=is.null' : 'id=eq.0'}`, {
    method: 'PATCH',
    headers: { 'Content-Profile': 'web', 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ actualizado_en: new Date().toISOString() }),
  })
  if (intento.estado >= 200 && intento.estado < 300) fallas.push(`web.${tabla}: la clave pública tiene permiso de cambiarla`)
}

// 3b. Los buzones (web.pedidos y web.busquedas) solo reciben: la clave pública no los lee, no los cambia y no los
//     borra. La prueba no agrega nada; solo intenta leer y hace cambios imposibles (ninguna fila cumple el filtro).
for (const [buzon, filtro, cambioImposible] of [
  ['pedidos', 'codigo=eq.NINGUNO', { nombre: 'prueba' }],
  ['busquedas', 'texto=eq.NINGUNO', { texto: 'prueba' }],
]) {
  const lectura = await pedir(`/rest/v1/${buzon}?select=*&limit=1`, { headers: { 'Accept-Profile': 'web' } })
  if (lectura.estado >= 200 && lectura.estado < 300) fallas.push(`web.${buzon}: la clave pública puede leer el buzón`)
  const cambio = await pedir(`/rest/v1/${buzon}?${filtro}`, {
    method: 'PATCH',
    headers: { 'Content-Profile': 'web', 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(cambioImposible),
  })
  if (cambio.estado >= 200 && cambio.estado < 300) fallas.push(`web.${buzon}: la clave pública puede cambiar el buzón`)
  const borrado = await pedir(`/rest/v1/${buzon}?${filtro}`, {
    method: 'DELETE',
    headers: { 'Content-Profile': 'web', Prefer: 'return=minimal' },
  })
  if (borrado.estado >= 200 && borrado.estado < 300) fallas.push(`web.${buzon}: la clave pública puede borrar el buzón`)
}

// 4. GraphQL no muestra tablas del sistema.
{
  const { estado, cuerpo } = await pedir('/graphql/v1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '{ __schema { queryType { fields { name } } } }' }),
  })
  const campos = (cuerpo?.data?.__schema?.queryType?.fields ?? []).map((f) => f.name)
  const visibles = campos.filter((c) => c !== 'node' && !c.startsWith('__'))
  if (estado >= 200 && estado < 300 && visibles.length > 0) {
    fallas.push(`GraphQL muestra ${visibles.length} consulta(s) con la clave pública: ${visibles.slice(0, 10).join(', ')}`)
  }
}

// 5. Storage: solo debe haber buckets públicos a la vista (las fotos del catálogo).
{
  const { estado, cuerpo } = await pedir('/storage/v1/bucket')
  if (estado >= 200 && estado < 300 && Array.isArray(cuerpo)) {
    for (const b of cuerpo) {
      if (!b.public) fallas.push(`Storage: el bucket privado ${b.name} aparece con la clave pública`)
      else avisos.push(`Storage: el bucket público ${b.name} se ve con la clave pública (fotos; es lo esperado)`)
    }
  }
}

console.log(`Tablas del sistema probadas: ${tablas.length}`)
for (const a of avisos) console.log(`AVISO  ${a}`)
for (const f of fallas) console.log(`FALLA  ${f}`)
if (fallas.length > 0) {
  console.log(`\nResultado: ${fallas.length} falla(s). La clave pública alcanza algo fuera del esquema web.`)
  process.exit(1)
}
console.log('\nResultado: la clave pública no alcanza nada fuera del esquema web.')
