// Conversión del levantamiento del local (mapa.json, formato de las instrucciones a Cowork) a filas del mapa: plantas,
// estructura y ubicaciones, con los entrepaños (N1 abajo) y los cajones (F1C1 arriba a la izquierda) generados, y la
// validación (códigos, padres, tipos, límites y cruces). La usan levantamiento-a-sql.mjs y el servidor de demostración.

const CODIGO = /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$/
const TIPOS_ESTRUCTURA = ['muro', 'puerta', 'escalera', 'columna', 'ventana', 'baranda']
const TIPOS_UBICACION = ['zona', 'estante', 'gondola', 'vitrina', 'mostrador', 'rack', 'cajonera', 'exhibidor', 'pared', 'piso', 'canasta']
export const MUEBLES = TIPOS_UBICACION.filter(t => t !== 'zona' && t !== 'piso')
const GIRO = { fondo: 0, fachada: 180, izquierda: 90, derecha: 270 } // hacia dónde sube la escalera

export function convertirLevantamiento(mapa) {
  const errores = [], avisos = []
  const num = (v, que) => { const n = Number(v); if (!Number.isFinite(n)) errores.push(`${que}: no es un número (${v})`); return Math.round(n * 100) / 100 }
  const q = v => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)

  // Plantas
  const plantas = new Map()
  for (const p of mapa.plantas ?? []) {
    if (!/^P[0-9]$/.test(p.id)) errores.push(`Planta con id raro: ${p.id}`)
    plantas.set(p.id, { ...p, ancho_m: num(p.ancho_m, `${p.id}.ancho_m`), fondo_m: num(p.fondo_m, `${p.id}.fondo_m`), altura_m: num(p.altura_m ?? 3, `${p.id}.altura_m`) })
  }
  if (plantas.size === 0) errores.push('No hay plantas')
  const dentro = (planta, x, y, ancho, fondo, que) => {
    const p = plantas.get(planta)
    if (!p) { errores.push(`${que}: la planta ${planta} no existe`); return }
    const t = 0.05
    if (x < -t || y < -t || x + ancho > p.ancho_m + t || y + fondo > p.fondo_m + t) errores.push(`${que}: se sale de ${planta} (${x}, ${y}, ${ancho} x ${fondo})`)
  }

  // Estructura
  const estructura = []
  for (const [i, e] of (mapa.estructura ?? []).entries()) {
    const que = `estructura ${i + 1} (${e.nombre ?? e.tipo})`
    if (!TIPOS_ESTRUCTURA.includes(e.tipo)) errores.push(`${que}: tipo ${e.tipo}`)
    let x = num(e.x, que), y = num(e.y, que), ancho = num(e.ancho, que), fondo = num(e.fondo, que), rotacion = 0
    dentro(e.planta_id, x, y, ancho, fondo, que)
    if (e.tipo === 'escalera') {
      if (!plantas.has(e.destino_planta_id)) errores.push(`${que}: la escalera no dice a qué planta lleva`)
      const hacia = e.sube_hacia ?? 'fondo'
      if (!(hacia in GIRO)) errores.push(`${que}: sube_hacia debe ser fondo, fachada, izquierda o derecha`)
      rotacion = GIRO[hacia] ?? 0
      // El visor dibuja la escalera subiendo a lo largo de su «fondo»: si sube hacia un lado, se intercambian las medidas
      // sobre el mismo centro
      if (rotacion === 90 || rotacion === 270) {
        const cx = x + ancho / 2, cy = y + fondo / 2;
        [ancho, fondo] = [fondo, ancho]
        x = Math.round((cx - ancho / 2) * 100) / 100
        y = Math.round((cy - fondo / 2) * 100) / 100
      }
    }
    estructura.push({ ...e, x, y, ancho, fondo, rotacion, alto: num(e.alto ?? (e.tipo === 'muro' ? 3 : 0.1), que) })
  }

  // Ubicaciones (más los entrepaños y cajones que se generan)
  const porCodigo = new Map()
  const lista = []
  const poner = u => {
    if (!CODIGO.test(u.codigo)) errores.push(`Código no válido: ${u.codigo}`)
    if (porCodigo.has(u.codigo)) errores.push(`Código repetido: ${u.codigo}`)
    porCodigo.set(u.codigo, u)
    lista.push(u)
  }
  for (const u of mapa.ubicaciones ?? []) {
    const que = `ubicación ${u.codigo}`
    if (!TIPOS_UBICACION.includes(u.tipo)) errores.push(`${que}: tipo ${u.tipo}`)
    if (!['almacen', 'bodega'].includes(u.area)) errores.push(`${que}: área ${u.area}`)
    const v = { ...u, x: num(u.x, que), y: num(u.y, que), ancho: num(u.ancho, que), fondo: num(u.fondo, que), alto: num(u.alto ?? 0, que), z: 0 }
    dentro(u.planta_id, v.x, v.y, v.ancho, v.fondo, que)
    poner(v)
    if (MUEBLES.includes(u.tipo) && u.niveles) {
      const n = Number(u.niveles)
      const alturas = u.alturas_niveles?.length === n ? u.alturas_niveles.map(Number) : Array.from({ length: n }, (_, k) => Math.round((0.1 + k * Math.max(v.alto - 0.4, 0.3) / Math.max(n - 1, 1)) * 100) / 100)
      alturas.forEach((z, k) => poner({
        codigo: `${u.codigo}-N${k + 1}`, nombre: `Nivel ${k + 1}`, tipo: 'nivel', area: u.area, planta_id: u.planta_id, padre: u.codigo,
        z, alto: Math.round(((alturas[k + 1] ?? v.alto) - z) * 100) / 100, orden: k + 1, generado: true,
      }))
    }
    if (u.tipo === 'cajonera' && u.filas && u.columnas) {
      const filas = Number(u.filas), columnas = Number(u.columnas)
      const aLoLargo = v.ancho >= v.fondo
      for (let f = 1; f <= filas; f++) for (let c = 1; c <= columnas; c++) {
        const paso = (aLoLargo ? v.ancho : v.fondo) / columnas
        poner({
          codigo: `${u.codigo}-F${f}C${c}`, nombre: `Cajón fila ${f}, columna ${c}`, tipo: 'cajon', area: u.area, planta_id: u.planta_id, padre: u.codigo,
          x: Math.round((aLoLargo ? v.x + (c - 1) * paso : v.x) * 100) / 100, y: Math.round((aLoLargo ? v.y : v.y + (c - 1) * paso) * 100) / 100,
          ancho: Math.round((aLoLargo ? paso : v.ancho) * 100) / 100, fondo: Math.round((aLoLargo ? v.fondo : paso) * 100) / 100,
          z: Math.round((v.alto - (f * v.alto) / filas) * 100) / 100, alto: Math.round((v.alto / filas) * 100) / 100, orden: (f - 1) * columnas + c, generado: true,
        })
      }
    }
  }
  for (const u of lista) {
    if (u.padre && !porCodigo.has(u.padre)) errores.push(`${u.codigo}: su padre ${u.padre} no existe`)
    const padre = porCodigo.get(u.padre)
    if (padre && padre.planta_id !== u.planta_id) errores.push(`${u.codigo}: está en otra planta que su padre`)
  }

  // Muebles que se cruzan (aviso, no error: puede ser un mueble pegado a otro)
  const muebles = lista.filter(u => MUEBLES.includes(u.tipo))
  for (let i = 0; i < muebles.length; i++) for (let j = i + 1; j < muebles.length; j++) {
    const a = muebles[i], b = muebles[j]
    if (a.planta_id !== b.planta_id) continue
    const cruce = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.fondo, b.y + b.fondo) - Math.max(a.y, b.y) > 0.05
    if (cruce) avisos.push(`Se cruzan ${a.codigo} y ${b.codigo}`)
  }
  return { plantas: [...plantas.values()], estructura, ubicaciones: lista, porCodigo, errores, avisos }
}
