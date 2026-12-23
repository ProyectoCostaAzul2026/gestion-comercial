// Conversión del levantamiento del local (mapa.json) a filas del mapa: plantas, estructura y ubicaciones, con los niveles
// y las casillas generados a partir del «armazón» de cada mueble, y la validación (códigos, padres, tipos, límites y
// cruces). La usan levantamiento-a-sql.mjs y el servidor de demostración.
//
// Convenciones: N1 es el nivel de abajo; C1, la primera casilla de la izquierda parado de frente al mueble. El frente dice
// hacia dónde mira: fachada (a la calle), fondo, derecha (x mayor) o izquierda.

const CODIGO = /^[A-Z0-9]{1,4}(-[A-Z0-9]{1,4}){0,4}$/
const TIPOS_ESTRUCTURA = ['muro', 'puerta', 'escalera', 'columna', 'ventana', 'baranda']
const TIPOS_UBICACION = ['zona', 'estante', 'gondola', 'vitrina', 'mostrador', 'rack', 'cajonera', 'exhibidor', 'pared', 'piso', 'canasta']
const FRENTES = ['fachada', 'fondo', 'izquierda', 'derecha']
const CUERPOS = ['abierto', 'cerrado', 'vitrina', 'cajonera', 'gondola', 'mesa', 'panel', 'repisa', 'tubos', 'carretes', 'canasta', 'colgado', 'piso']
const FORMAS = ['entrepano', 'casillas', 'gavetas', 'bandeja', 'cajones', 'vidrio', 'ganchos', 'tubos', 'carretes', 'canasta']
export const MUEBLES = TIPOS_UBICACION.filter(t => t !== 'zona')
const GIRO = { fondo: 0, fachada: 180, izquierda: 90, derecha: 270 } // hacia dónde sube la escalera
const CADA_UNA = { gavetas: 'Gaveta', cajones: 'Cajón' }

/** Nombre corto (máximo 60): sin lo que va entre paréntesis y, si aún no cabe, cortado en una palabra */
function recortar(nombre) {
  if (nombre == null || nombre.length <= 60) return nombre ?? null
  const corto = nombre.replace(/\s*\([^)]*\)/g, '').trim()
  return corto.length <= 60 ? corto : corto.slice(0, 60).replace(/\s+\S*$/, '')
}

export function convertirLevantamiento(mapa) {
  const errores = [], avisos = []
  const r2 = n => Math.round(n * 100) / 100
  const num = (v, que) => { const n = Number(v); if (!Number.isFinite(n)) errores.push(`${que}: no es un número (${v})`); return r2(n) }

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
        x = r2(cx - ancho / 2)
        y = r2(cy - fondo / 2)
      }
    }
    estructura.push({
      planta_id: e.planta_id, tipo: e.tipo, nombre: recortar(e.nombre), x, y, ancho, fondo, rotacion,
      alto: num(e.alto ?? (e.tipo === 'muro' ? 3 : 0.1), que), destino_planta_id: e.destino_planta_id ?? null,
    })
  }

  // Ubicaciones y, de cada mueble, sus niveles y casillas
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
    if ((u.nombre ?? '').length > 60) avisos.push(`${que}: el nombre pasa de 60 letras y se recorta`)
    const cuerpo = u.armazon?.cuerpo ?? null
    if (u.tipo !== 'zona' && !FRENTES.includes(u.frente)) errores.push(`${que}: le falta el frente (${FRENTES.join(', ')})`)
    if (cuerpo && !CUERPOS.includes(cuerpo)) errores.push(`${que}: cuerpo ${cuerpo}`)
    const v = {
      codigo: u.codigo, nombre: recortar(u.nombre), tipo: u.tipo, area: u.area, planta_id: u.planta_id, padre: u.padre ?? null,
      x: num(u.x, que), y: num(u.y, que), ancho: num(u.ancho, que), fondo: num(u.fondo, que), alto: num(u.alto ?? 0, que), z: 0,
      frente: u.tipo === 'zona' ? null : u.frente, cuerpo, color: u.armazon?.color ?? null, descripcion: u.descripcion ?? null,
    }
    dentro(u.planta_id, v.x, v.y, v.ancho, v.fondo, que)
    poner(v)
    const comun = { area: u.area, planta_id: u.planta_id, generado: true }
    let anterior = -1
    for (const n of u.armazon?.niveles ?? []) {
      const codigo = `${u.codigo}-N${n.nivel}`, columnas = Number(n.casillas ?? 1)
      if (!FORMAS.includes(n.tipo)) errores.push(`${codigo}: tipo ${n.tipo}`)
      if (!(columnas >= 1 && columnas <= 40)) errores.push(`${codigo}: ${n.casillas} casillas`)
      if (Number(n.base) <= anterior) errores.push(`${codigo}: no está por encima del anterior`)
      if (Number(n.base) + Number(n.alto) > v.alto + 0.06) avisos.push(`${codigo}: pasa del alto del mueble`)
      anterior = Number(n.base)
      poner({ ...comun, codigo, nombre: `Nivel ${n.nivel}`, tipo: 'nivel', padre: u.codigo, z: num(n.base, codigo), alto: num(n.alto, codigo), forma: n.tipo, columnas, orden: Number(n.nivel) })
      if (columnas > 1) for (let c = 1; c <= columnas; c++) {
        poner({ ...comun, codigo: `${codigo}-C${c}`, nombre: `${CADA_UNA[n.tipo] ?? 'Casilla'} ${c}`, tipo: 'casilla', padre: codigo, orden: c })
      }
    }
  }
  for (const u of lista) {
    if (u.padre && !porCodigo.has(u.padre)) errores.push(`${u.codigo}: su padre ${u.padre} no existe`)
    const padre = porCodigo.get(u.padre)
    if (padre && padre.planta_id !== u.planta_id) errores.push(`${u.codigo}: está en otra planta que su padre`)
  }

  if (mapa.partida && !porCodigo.has(mapa.partida)) errores.push(`La partida ${mapa.partida} no existe`)

  // Muebles que se cruzan (aviso, no error: puede ser un panel encima de otro mueble)
  const muebles = lista.filter(u => MUEBLES.includes(u.tipo))
  const desde = u => Math.min(...lista.filter(x => x.padre === u.codigo).map(x => x.z), u.alto)
  for (let i = 0; i < muebles.length; i++) for (let j = i + 1; j < muebles.length; j++) {
    const a = muebles[i], b = muebles[j]
    if (a.planta_id !== b.planta_id) continue
    const cruce = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.fondo, b.y + b.fondo) - Math.max(a.y, b.y) > 0.05
    if (cruce && Math.min(a.alto, b.alto) - Math.max(desde(a), desde(b)) > 0.05) avisos.push(`Se cruzan ${a.codigo} y ${b.codigo}`)
  }
  return { plantas: [...plantas.values()], estructura, ubicaciones: lista, partida: mapa.partida ?? null, porCodigo, errores, avisos }
}
