// Convierte el levantamiento del local (mapa.json) en el SQL que llena el mapa:
//
//   node scripts/mapa/levantamiento-a-sql.mjs ruta/mapa.json > mapa_semilla.sql
//
// Si hay errores (códigos, padres, tipos, límites), no escribe SQL y los lista. Se puede volver a correr sin perder las
// asignaciones de productos: las ubicaciones se actualizan por código (no se borran); la estructura se reemplaza entera.
import fs from 'node:fs'
import { convertirLevantamiento } from './levantamiento.mjs'

const archivo = process.argv[2]
if (!archivo) { console.error('Uso: node scripts/mapa/levantamiento-a-sql.mjs mapa.json'); process.exit(1) }
const { plantas, estructura, ubicaciones: lista, porCodigo, errores, avisos } = convertirLevantamiento(JSON.parse(fs.readFileSync(archivo, 'utf8')))
const q = v => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)

if (errores.length) { console.error(`No se generó SQL. ${errores.length} errores:\n- ${errores.join('\n- ')}`); process.exit(1) }

// SQL: padres antes que hijos
const profundidad = u => { let d = 0, x = u; while (x.padre && porCodigo.get(x.padre) && d < 10) { x = porCodigo.get(x.padre); d++ } return d }
lista.sort((a, b) => profundidad(a) - profundidad(b))
const salida = []
salida.push(`-- Mapa del local generado desde ${archivo.split('/').pop()} con scripts/mapa/levantamiento-a-sql.mjs`)
salida.push(`-- ${plantas.length} plantas, ${estructura.length} elementos de estructura, ${lista.length} ubicaciones (${lista.filter(u => u.generado).length} entrepaños y cajones generados)`)
salida.push('begin;')
for (const p of plantas) {
  const piso = p.piso ?? null
  salida.push(`insert into public.mapa_plantas (id, nombre, nivel, ancho_m, fondo_m, altura_m, piso_x, piso_y, piso_ancho, piso_fondo) values (${q(p.id)}, ${q(p.nombre)}, ${Number(p.nivel)}, ${p.ancho_m}, ${p.fondo_m}, ${p.altura_m}, ${piso ? Number(piso.x) : 'null'}, ${piso ? Number(piso.y) : 'null'}, ${piso ? Number(piso.ancho) : 'null'}, ${piso ? Number(piso.fondo) : 'null'})
  on conflict (id) do update set nombre = excluded.nombre, nivel = excluded.nivel, ancho_m = excluded.ancho_m, fondo_m = excluded.fondo_m, altura_m = excluded.altura_m, piso_x = excluded.piso_x, piso_y = excluded.piso_y, piso_ancho = excluded.piso_ancho, piso_fondo = excluded.piso_fondo;`)
}
salida.push('delete from public.mapa_estructura;')
for (const e of estructura) {
  salida.push(`insert into public.mapa_estructura (planta_id, tipo, nombre, x, y, ancho, fondo, alto, rotacion, destino_planta_id) values (${q(e.planta_id)}, ${q(e.tipo)}, ${q(e.nombre)}, ${e.x}, ${e.y}, ${e.ancho}, ${e.fondo}, ${e.alto}, ${e.rotacion}, ${q(e.destino_planta_id ?? null)});`)
}
for (const u of lista) {
  const padre = u.padre ? `(select id from public.ubicaciones where codigo = ${q(u.padre)})` : 'null'
  const geo = u.x == null || Number.isNaN(u.x) ? 'null, null, null, null' : `${u.x}, ${u.y}, ${u.ancho}, ${u.fondo}`
  salida.push(`insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id, padre_id, x, y, ancho, fondo, z, alto, orden, descripcion) values (${q(u.codigo)}, ${q(u.nombre)}, ${q(u.tipo)}, ${q(u.area)}, ${q(u.planta_id)}, ${padre}, ${geo}, ${u.z ?? 0}, ${u.alto ?? 'null'}, ${u.orden ?? 0}, ${q(u.descripcion ?? null)})
  on conflict (codigo) do update set nombre = excluded.nombre, tipo = excluded.tipo, area = excluded.area, planta_id = excluded.planta_id, padre_id = excluded.padre_id, x = excluded.x, y = excluded.y, ancho = excluded.ancho, fondo = excluded.fondo, z = excluded.z, alto = excluded.alto, orden = excluded.orden, descripcion = excluded.descripcion, activo = true;`)
}
salida.push('commit;')
console.log(salida.join('\n'))
console.error(`Listo: ${lista.length} ubicaciones, ${estructura.length} de estructura.${avisos.length ? `\nAvisos:\n- ${avisos.join('\n- ')}` : ''}`)
