// Narración del tutorial: arma la lista de frases de src/tutorial/pasos.ts (portada, partes, pasos y cierre), las
// convierte en voz con Piper (demo/sintetizar.py) y anota cuánto dura cada una para que el video se acomode a la voz.
//
//   PIPER_PY=/ruta/venv/bin/python PIPER_MODELO=/ruta/es_MX-claude-high.onnx node demo/narrar.mjs
//
// Deja public/tutorial/voz/<clave>.wav y public/tutorial/voz/duraciones.json (segundos por clave). Solo vuelve a
// sintetizar las frases que cambiaron. Piper y la voz (rhasspy/piper-voices, es_MX-claude-high) no van al repositorio.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { PASOS, SECCIONES, VOZ_CIERRE, VOZ_INTRO, vozSeccion } from '../src/tutorial/pasos.ts'

const PY = process.env.PIPER_PY
const MODELO = process.env.PIPER_MODELO
if (!PY || !MODELO) { console.error('Faltan PIPER_PY y PIPER_MODELO (ver README)'); process.exit(1) }

const DIR = path.resolve('public/tutorial/voz')
fs.mkdirSync(DIR, { recursive: true })

// Todas las frases con su clave
const frases = []
const poner = (clave, texto) => frases.push({ clave, texto: texto.trim() })
VOZ_INTRO.forEach((t, i) => poner(`intro-${i}`, t))
SECCIONES.forEach((s, i) => poner(`seccion-${i}`, vozSeccion(s, i)))
for (const p of PASOS) {
  const esperadas = 1 + p.puntos.length + (p.ejemplo ? 1 : 0)
  if (p.voz.length !== esperadas) { console.error(`El paso ${p.id} tiene ${p.voz.length} frases y necesita ${esperadas}`); process.exit(1) }
  p.voz.forEach((t, i) => poner(`${p.id}-${i}`, t))
}
poner('cierre-inicio', VOZ_CIERRE.inicio)
VOZ_CIERRE.items.forEach((t, i) => poner(`cierre-item-${i}`, t))
poner('cierre-fin', VOZ_CIERRE.fin)

// Solo las que cambiaron desde la última vez (o no tienen audio)
const archivoTextos = path.join(DIR, 'textos.json')
const antes = fs.existsSync(archivoTextos) ? JSON.parse(fs.readFileSync(archivoTextos, 'utf8')) : {}
const wav = (clave) => path.join(DIR, `${clave}.wav`)
const pendientes = frases.filter((f) => antes[f.clave] !== f.texto || !fs.existsSync(wav(f.clave)))
console.log(`${frases.length} frases, ${pendientes.length} por sintetizar`)
if (pendientes.length) {
  const lista = path.join(DIR, 'pendientes.json')
  fs.writeFileSync(lista, JSON.stringify(pendientes.map((f) => ({ archivo: wav(f.clave), texto: f.texto }))))
  const r = spawnSync(PY, [path.resolve('demo/sintetizar.py'), MODELO, lista], { stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
  fs.rmSync(lista)
}
fs.writeFileSync(archivoTextos, JSON.stringify(Object.fromEntries(frases.map((f) => [f.clave, f.texto])), null, 1))

// Duración de cada WAV (PCM): tamaño del bloque de datos entre bytes por segundo
function segundos(archivo) {
  const b = fs.readFileSync(archivo)
  let i = 12, porSegundo = 0
  while (i < b.length - 8) {
    const id = b.toString('ascii', i, i + 4), tam = b.readUInt32LE(i + 4)
    if (id === 'fmt ') porSegundo = b.readUInt32LE(i + 16)
    if (id === 'data') return Math.round((tam / porSegundo) * 1000) / 1000
    i += 8 + tam + (tam % 2)
  }
  throw new Error(`WAV sin datos: ${archivo}`)
}
const duraciones = Object.fromEntries(frases.map((f) => [f.clave, segundos(wav(f.clave))]))
fs.writeFileSync(path.join(DIR, 'duraciones.json'), JSON.stringify(duraciones, null, 1))
const total = Object.values(duraciones).reduce((s, d) => s + d, 0)
console.log(`Listo: ${Math.round(total / 60)} minutos de voz en ${frases.length} frases`)
