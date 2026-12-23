// Atajos que comparten los guiones
const buscar = p => p.getByLabel('Buscar producto')
const resultado = (p, texto) => p.locator('li').filter({ hasText: texto }).locator('button').filter({ hasText: texto }).first()
const cobrar = p => p.getByRole('button', { name: 'Cobrar', exact: true }).last()
const registrar = p => p.getByRole('button', { name: 'Registrar', exact: true }).last()
const boton = (p, name, exact = true) => p.getByRole('button', { name, exact })
const texto = (p, t, exact = false) => p.getByText(t, { exact }).first()
/** Agrega un producto a la venta sin que se vea (dentro de h.corte o de preparar) */
async function poner(p, que, codigo) { await buscar(p).fill(que); await resultado(p, codigo).click(); await p.waitForTimeout(350) }
/** Va al menú Más y toca una entrada, señalándola */
async function menu(p, h, nombre, palabra) {
  await h.tocar(p.getByRole('button', { name: 'Más' }).last(), { fijo: true }); await h.esperar(.4)
  const l = p.getByRole('link', { name: nombre, exact: true }).last(); if (palabra) await h.palabra(palabra, .2)
  await h.tocar(l); await p.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
}
const ir = async (p, base, ruta) => { await p.goto(base + ruta); await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {}) }
module.exports = { buscar, resultado, cobrar, registrar, boton, texto, poner, menu, ir }

/** Cambia algo en la base local de prueba (nunca la real: usa el socket y el nombre de base del puesto) */
const sql = q => require('child_process').execFileSync('psql', ['-h', process.env.PGHOST, '-p', process.env.PGPORT, '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', process.env.PGDATABASE, '-c', q]).toString().trim()
/** Lámina con texto sobre la pantalla, para explicar lo que no pasa dentro de la app. Los renglones entran con mostrar(n) */
async function lamina(p, titulo, renglones) {
  await p.evaluate(([titulo, renglones]) => {
    document.getElementById('t-lamina')?.remove()
    const l = document.createElement('div'); l.id = 't-lamina'
    l.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#0B2A4A;color:#fff;padding:64px 26px;display:flex;flex-direction:column;gap:18px;justify-content:center;font-family:Barlow,sans-serif;opacity:0;transition:opacity .3s'
    const t = document.createElement('div'); t.textContent = titulo; t.style.cssText = 'font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:33px;line-height:1.1;color:#FFD400;margin-bottom:8px'; l.append(t)
    renglones.forEach((r, i) => { const d = document.createElement('div'); d.className = 't-r'; d.style.cssText = 'display:flex;gap:14px;align-items:flex-start;font-size:20px;line-height:1.3;font-weight:600;opacity:0;transform:translateY(10px);transition:all .35s'; const n = document.createElement('b'); n.textContent = i + 1; n.style.cssText = 'flex:none;width:32px;height:32px;border-radius:50%;background:#FFD400;color:#0B2A4A;display:grid;place-items:center'; const s = document.createElement('span'); s.textContent = r; d.append(n, s); l.append(d) })
    document.documentElement.append(l); requestAnimationFrame(() => { l.style.opacity = 1 })
  }, [titulo, renglones])
  await p.waitForTimeout(350)
}
const renglon = (p, n) => p.evaluate(n => { const d = document.querySelectorAll('#t-lamina .t-r')[n - 1]; d.style.opacity = 1; d.style.transform = 'none' }, n)
const quitarLamina = async p => { await p.evaluate(() => { const l = document.getElementById('t-lamina'); if (l) { l.style.opacity = 0; setTimeout(() => l.remove(), 320) } }); await p.waitForTimeout(350) }
Object.assign(module.exports, { sql, lamina, renglon, quitarLamina })
/** Lista desplegable de la app: abre y elige una opción */
async function elegir(p, h, disparador, opcion) { await h.tocar(disparador, { despues: .5 }); const o = p.getByRole('option', { name: opcion }).first(); await o.scrollIntoViewIfNeeded().catch(() => {}); await h.esperar(.3); await h.tocar(o, { fijo: true }) }
Object.assign(module.exports, { elegir })

/** Botón de la barra de abajo del celular */
const barra = (p, n) => p.locator('nav a:visible, nav button:visible').filter({ hasText: new RegExp(`^${n}$`) }).last()
Object.assign(module.exports, { barra })
