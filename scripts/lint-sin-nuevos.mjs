// Lint sin errores nuevos: el proyecto arrastra errores viejos de lint (sobre todo `any`). Este script corre eslint y
// solo falla si un archivo tiene más errores de una regla que los anotados en scripts/lint-base.json.
//
//   node scripts/lint-sin-nuevos.mjs              compara con la base
//   node scripts/lint-sin-nuevos.mjs --actualizar reescribe la base (cuando se arreglan errores viejos)
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'

const RUTA_BASE = new URL('./lint-base.json', import.meta.url)
const actualizar = process.argv.includes('--actualizar')

let salida
try {
  salida = execFileSync('npx', ['eslint', '-f', 'json', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
} catch (e) {
  // eslint sale con código 1 cuando hay errores; el JSON viene igual en stdout
  salida = e.stdout
  if (!salida) throw e
}

const conteo = {}
for (const archivo of JSON.parse(salida)) {
  const ruta = relative(process.cwd(), archivo.filePath)
  for (const m of archivo.messages) {
    if (m.severity !== 2) continue
    const clave = `${ruta} | ${m.ruleId ?? 'sintaxis'}`
    conteo[clave] = (conteo[clave] ?? 0) + 1
  }
}

if (actualizar) {
  const ordenado = Object.fromEntries(Object.entries(conteo).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(RUTA_BASE, JSON.stringify(ordenado, null, 2) + '\n')
  console.log(`Base de lint actualizada: ${Object.values(conteo).reduce((a, b) => a + b, 0)} errores viejos.`)
  process.exit(0)
}

const base = JSON.parse(readFileSync(RUTA_BASE, 'utf8'))
const nuevos = Object.entries(conteo).filter(([clave, n]) => n > (base[clave] ?? 0))
const arreglados = Object.entries(base).filter(([clave, n]) => (conteo[clave] ?? 0) < n)

if (arreglados.length > 0) {
  console.log(`Bien: hay menos errores viejos en ${arreglados.length} archivo(s). Corre "node scripts/lint-sin-nuevos.mjs --actualizar".`)
}
if (nuevos.length > 0) {
  console.error('Errores de lint nuevos (archivo | regla: ahora / antes):')
  for (const [clave, n] of nuevos) console.error(`  ${clave}: ${n} / ${base[clave] ?? 0}`)
  console.error('Para verlos: npx eslint <archivo>')
  process.exit(1)
}
console.log('Lint: sin errores nuevos.')
