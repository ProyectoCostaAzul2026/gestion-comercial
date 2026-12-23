// Convierte el levantamiento del local (mapa.json) en el SQL que llena el mapa:
//
//   node scripts/mapa/levantamiento-a-sql.mjs ruta/mapa.json > mapa_semilla.sql
//
// Si hay errores (códigos, padres, tipos, límites), no escribe SQL y los lista. Se puede volver a correr sin perder las
// asignaciones de productos: las ubicaciones se actualizan por código (no se borran); la estructura se reemplaza entera.
// Los datos van como JSON compacto y la base genera los niveles y las casillas, así el SQL cabe en una sola consulta.
//
// El mapa real no se guarda en este repositorio (es público): vive en la base y en el equipo del dueño.
import fs from 'node:fs'
import { convertirLevantamiento } from './levantamiento.mjs'

const archivo = process.argv[2]
if (!archivo) { console.error('Uso: node scripts/mapa/levantamiento-a-sql.mjs mapa.json'); process.exit(1) }
const { plantas, estructura, ubicaciones, partida, errores, avisos } = convertirLevantamiento(JSON.parse(fs.readFileSync(archivo, 'utf8')))
if (errores.length) { console.error(`No se generó SQL. ${errores.length} errores:\n- ${errores.join('\n- ')}`); process.exit(1) }

const json = v => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`
const lineas = v => `'[\n${v.map(f => JSON.stringify(f).replace(/'/g, "''")).join(',\n')}\n]'::jsonb`
const propias = ubicaciones.filter(u => !u.generado)
const nivelesDe = u => ubicaciones.filter(n => n.padre === u.codigo && n.tipo === 'nivel').map(n => [n.z, n.alto, n.forma, n.columnas])
const niveles = ubicaciones.filter(u => u.tipo === 'nivel').length

console.log(`-- Mapa del local: ${plantas.length} plantas, ${estructura.length} elementos de estructura, ${propias.length} zonas y muebles,
-- ${niveles} niveles y ${ubicaciones.length - propias.length - niveles} casillas (${ubicaciones.length} ubicaciones). Generado con scripts/mapa/levantamiento-a-sql.mjs.
begin;
insert into public.mapa_plantas (id, nombre, nivel, ancho_m, fondo_m, altura_m, piso_x, piso_y, piso_ancho, piso_fondo)
select d->>0, d->>1, (d->>2)::int, (d->>3)::numeric, (d->>4)::numeric, (d->>5)::numeric, (d->>6)::numeric, (d->>7)::numeric, (d->>8)::numeric, (d->>9)::numeric
from jsonb_array_elements(${json(plantas.map(p => [p.id, p.nombre, Number(p.nivel), p.ancho_m, p.fondo_m, p.altura_m, p.piso?.x ?? null, p.piso?.y ?? null, p.piso?.ancho ?? null, p.piso?.fondo ?? null]))}) d
on conflict (id) do update set nombre = excluded.nombre, nivel = excluded.nivel, ancho_m = excluded.ancho_m, fondo_m = excluded.fondo_m,
  altura_m = excluded.altura_m, piso_x = excluded.piso_x, piso_y = excluded.piso_y, piso_ancho = excluded.piso_ancho, piso_fondo = excluded.piso_fondo;

delete from public.mapa_estructura;
insert into public.mapa_estructura (planta_id, tipo, nombre, x, y, ancho, fondo, alto, rotacion, destino_planta_id)
select d->>0, d->>1, d->>2, (d->>3)::numeric, (d->>4)::numeric, (d->>5)::numeric, (d->>6)::numeric, (d->>7)::numeric, (d->>8)::numeric, d->>9
from jsonb_array_elements(${lineas(estructura.map(e => [e.planta_id, e.tipo, e.nombre, e.x, e.y, e.ancho, e.fondo, e.alto, e.rotacion, e.destino_planta_id]))}) d;

create temporary table _mapa on commit drop as
select d->>0 as codigo, d->>1 as nombre, d->>2 as tipo, d->>3 as area, d->>4 as planta_id,
       (d->>5)::numeric as x, (d->>6)::numeric as y, (d->>7)::numeric as ancho, (d->>8)::numeric as fondo, (d->>9)::numeric as alto,
       d->>10 as frente, d->>11 as cuerpo, d->>12 as color, d->>13 as descripcion, d->14 as niveles
from jsonb_array_elements(${lineas(propias.map(u => [u.codigo, u.nombre, u.tipo, u.area, u.planta_id, u.x, u.y, u.ancho, u.fondo, u.alto, u.frente, u.cuerpo, u.color, u.descripcion, nivelesDe(u)]))}) d;

-- Zonas y muebles: el padre es el código sin su último tramo. De arriba hacia abajo, para que el padre ya exista.
do $$
declare v_tramos int;
begin
  for v_tramos in 1..3 loop
    insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id, padre_id, x, y, ancho, fondo, alto, frente, cuerpo, color, descripcion)
    select m.codigo, m.nombre, m.tipo, m.area, m.planta_id, p.id, m.x, m.y, m.ancho, m.fondo, m.alto, m.frente, m.cuerpo, m.color, m.descripcion
    from _mapa m left join public.ubicaciones p on p.codigo = nullif(regexp_replace(m.codigo, '-?[^-]+$', ''), '')
    where cardinality(string_to_array(m.codigo, '-')) = v_tramos
    on conflict (codigo) do update set nombre = excluded.nombre, tipo = excluded.tipo, area = excluded.area, planta_id = excluded.planta_id,
      padre_id = excluded.padre_id, x = excluded.x, y = excluded.y, ancho = excluded.ancho, fondo = excluded.fondo, alto = excluded.alto,
      frente = excluded.frente, cuerpo = excluded.cuerpo, color = excluded.color, descripcion = excluded.descripcion, activo = true;
  end loop;
end;
$$;

-- Niveles
insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id, padre_id, z, alto, forma, columnas, orden)
select m.codigo || '-N' || n.i, 'Nivel ' || n.i, 'nivel', m.area, m.planta_id, u.id, (n.d->>0)::numeric, (n.d->>1)::numeric, n.d->>2, (n.d->>3)::int, n.i
from _mapa m join public.ubicaciones u on u.codigo = m.codigo, jsonb_array_elements(m.niveles) with ordinality n(d, i)
on conflict (codigo) do update set nombre = excluded.nombre, area = excluded.area, planta_id = excluded.planta_id, padre_id = excluded.padre_id,
  z = excluded.z, alto = excluded.alto, forma = excluded.forma, columnas = excluded.columnas, orden = excluded.orden, activo = true;

-- Casillas de los niveles divididos
insert into public.ubicaciones (codigo, nombre, tipo, area, planta_id, padre_id, orden)
select n.codigo || '-C' || c, case n.forma when 'gavetas' then 'Gaveta ' when 'cajones' then 'Cajón ' else 'Casilla ' end || c,
       'casilla', n.area, n.planta_id, n.id, c
from public.ubicaciones n join public.ubicaciones u on u.id = n.padre_id join _mapa m on m.codigo = u.codigo, generate_series(1, n.columnas) c
where n.tipo = 'nivel' and n.columnas > 1
on conflict (codigo) do update set nombre = excluded.nombre, area = excluded.area, planta_id = excluded.planta_id, padre_id = excluded.padre_id,
  orden = excluded.orden, activo = true;
${partida ? `
-- De aquí sale el recorrido
update public.ubicaciones set es_partida = true where codigo = '${partida}';
` : ''}commit;`)
console.error(`Listo: ${ubicaciones.length} ubicaciones, ${estructura.length} de estructura.${avisos.length ? `\nAvisos:\n- ${avisos.join('\n- ')}` : ''}`)
