// Graba un tutorial: node grabar.js <guion> [soloToma]
// La voz se sintetiza primero; cada paso dura lo que dura su frase (o su acción, si es más larga) y las acciones esperan
// a la palabra que las anuncia. Con ENSAYO=1 solo corre las acciones, rápido y sin grabar, con una foto por paso.
// Deja una carpeta con un MP4 por toma y linea.json con los tiempos reales.
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process')
const { hablado, momento } = require('./texto')
const BASE = process.env.APP || 'http://localhost:3000', TRABAJO = process.env.TRABAJO, VOZ = process.env.VOZ_PYTHON, MODELO = process.env.VOZ_MODELO
const guion = require(path.resolve(process.argv[2])), SOLO = process.argv[3]
const idFrase = t => crypto.createHash('md5').update('em_alex .97 ' + hablado(t)).digest('hex').slice(0, 14)
const ENSAYO = !!process.env.ENSAYO
const dormir = ms => new Promise(r => setTimeout(r, Math.max(0, ENSAYO ? Math.min(ms * .35, 260) : ms)))
const VISTAS = {
  celular: { viewport: { width: 390, height: 700 }, deviceScaleFactor: 2.2, isMobile: true, hasTouch: true },
  pc: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 },
}

// Dedo y marco que señalan en la pantalla (dentro de la página, por encima de todo)
const SEÑAS = () => {
  const crear = () => {
    if (document.getElementById('t-dedo') || !document.documentElement) return
    const s = document.createElement('style')
    s.textContent = `#t-dedo{position:fixed;left:0;top:0;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,196,0,.42);border:3px solid rgba(255,170,0,.95);box-shadow:0 3px 14px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;opacity:0;transition:transform .42s cubic-bezier(.3,.1,.2,1),opacity .2s}
#t-dedo.toca{animation:t-toca .34s ease}@keyframes t-toca{40%{scale:.68;background:rgba(255,170,0,.8)}}
#t-marco{position:fixed;z-index:2147483646;pointer-events:none;border:4px solid #FF5A1F;border-radius:14px;box-shadow:0 0 0 4px rgba(255,90,31,.22);opacity:0;transition:opacity .25s}
nextjs-portal{display:none!important}*{caret-color:auto}`
    const d = document.createElement('div'), m = document.createElement('div'); d.id = 't-dedo'; m.id = 't-marco'
    document.documentElement.append(s, d, m)
  }
  crear(); document.addEventListener('DOMContentLoaded', crear)
  // React puede rehacer el documento al hidratar: se vuelve a poner si falta
  setInterval(crear, 150)
}

async function abrir(browser, usuario, vista, tema) {
  const ctx = await browser.newContext({ ...VISTAS[vista], locale: 'es-CO', timezoneId: 'America/Bogota', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addCookies([{ name: 'tema', value: tema || 'claro', domain: 'localhost', path: '/' }])
  await ctx.addInitScript(SEÑAS)
  // Sin ventana, la pantalla completa cambia la medida de la página y la gráfica ampliada sale cortada: se graba como en un iPhone
  await ctx.addInitScript(() => { Element.prototype.requestFullscreen = undefined })
  // La imagen del QR fijo del negocio se sirve desde los archivos de prueba; nada más sale a internet
  await ctx.route('https://tutoriales.supabase.co/**', r => r.fulfill({ path: path.join(process.env.ARCHIVOS_QR || '', path.basename(r.request().url())) }))
  const page = await ctx.newPage(); if (ENSAYO) page.setDefaultTimeout(5000)
  ctx.on('page', n => { if (n !== page) n.close().catch(() => {}) })
  page.on('pageerror', e => console.log('  error de página:', e.message.slice(0, 160)))
  if (usuario) {
    await page.goto(BASE + '/login'); await page.waitForLoadState('networkidle')
    await page.locator('input[type=email]').fill(`${usuario}@costaazul.example`); await page.locator('input[type=password]').fill('costaazul')
    await page.keyboard.press('Enter'); await page.waitForURL('**/dashboard**', { timeout: 20000 })
  }
  return { ctx, page }
}

;(async () => {
  const dirVoz = path.join(TRABAJO, 'voz'), dir = path.join(TRABAJO, guion.id)
  fs.mkdirSync(dirVoz, { recursive: true }); fs.mkdirSync(dir, { recursive: true })
  const frases = [...new Set([guion.presentacion, guion.cierre, ...guion.capitulos.flatMap(c => c.pasos.map(p => p.voz))].filter(Boolean))].map(t => ({ id: idFrase(t), texto: hablado(t) }))
  fs.writeFileSync(path.join(dir, 'frases.json'), JSON.stringify(frases))
  if (!ENSAYO) console.log(execFileSync(VOZ, [path.join(__dirname, 'voz.py'), MODELO, path.join(dir, 'frases.json'), dirVoz], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim())
  const DUR = ENSAYO ? {} : JSON.parse(fs.readFileSync(path.join(dir, 'duraciones.json')))

  // Tomas: capítulos seguidos con la misma persona y la misma vista
  const tomas = []
  for (const c of guion.capitulos) {
    const u = c.usuario === undefined ? guion.usuario : c.usuario, v = c.vista || 'celular', ult = tomas.at(-1)
    if (ult && ult.usuario === u && ult.vista === v && !c.inicio) ult.capitulos.push(c)
    else tomas.push({ usuario: u, vista: v, inicio: c.inicio || guion.inicio, capitulos: [c] })
  }
  const browser = await chromium.launch({ env: { ...process.env, LANGUAGE: 'es_CO', LANG: 'es_CO.UTF-8' }, args: ['--lang=es', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const linea = []; let nFoto = 0
  if (ENSAYO) for (const f of fs.readdirSync(dir)) if (/^(ensayo|falla)-/.test(f)) fs.rmSync(path.join(dir, f))
  for (const [n, toma] of tomas.entries()) {
    const archivo = path.join(dir, `toma${n}`)
    if (SOLO !== undefined && String(n) !== SOLO) { linea.push(JSON.parse(fs.readFileSync(archivo + '.json'))); continue }
    const { ctx, page } = await abrir(browser, toma.usuario, toma.vista, guion.tema)
    if (guion.preparar) await guion.preparar(page, BASE)
    if (toma.capitulos[0].preparar) await toma.capitulos[0].preparar(page, BASE)
    if (toma.inicio) await page.goto(BASE + toma.inicio)
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await dormir(700)
    const { viewport: vp, deviceScaleFactor: k } = VISTAS[toma.vista], ancho = Math.round(vp.width * k / 2) * 2, alto = Math.round(vp.height * k / 2) * 2
    fs.rmSync(archivo, { recursive: true, force: true }); fs.mkdirSync(archivo)
    const cdp = await ctx.newCDPSession(page), cuadros = [], cortes = [], toques = []
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const f = path.join(archivo, `${String(cuadros.length).padStart(5, '0')}.jpg`); cuadros.push({ f, t: metadata.timestamp })
      fs.writeFile(f, Buffer.from(data, 'base64'), () => {}); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    })
    if (!ENSAYO) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: ancho, maxHeight: alto, everyNthFrame: 1 })
    await dormir(350)
    const ahora = () => Date.now() / 1000, T0 = ahora()
    let paso = null, dedo = { x: vp.width / 2, y: vp.height * .8 }
    const caja = async loc => {
      await loc.waitFor({ state: 'visible', timeout: ENSAYO ? 4000 : 9000 })
      const b = await loc.boundingBox(); if (!b) throw new Error('sin caja'); return b
    }
    // Deja el elemento en la zona cómoda de la pantalla (debajo del encabezado y encima de la barra), con un desplazamiento suave
    const acercar = async (loc, arriba = 120, abajo = 170) => {
      const b = await caja(loc); let d = 0
      if (b.y < arriba) d = b.y - arriba; else if (b.y + b.height > vp.height - abajo) d = Math.min(b.y + b.height - (vp.height - abajo), b.y - arriba)
      if (Math.abs(d) > 4) await h.bajar(d)
    }
    const mover = async (x, y) => {
      const lejos = Math.hypot(x - dedo.x, y - dedo.y); dedo = { x, y }
      await page.evaluate(([x, y]) => { const d = document.getElementById('t-dedo'); d.style.opacity = 1; d.style.transform = `translate(${x}px,${y}px)` }, [x, y])
      await dormir(lejos > 4 ? 460 : 60)
    }
    const h = {
      pagina: page, base: BASE, esperar: s => dormir(s * 1000),
      en: f => dormir((paso.t + paso.dur * f - ahora()) * 1000),
      palabra: (w, antes = .25) => dormir((paso.t + paso.dur * momento(paso.voz, w) - antes - ahora()) * 1000),
      async bajar(px, seg) {
        const cuantos = Math.max(8, Math.min(40, Math.round((seg ? seg * 1000 : 260 + Math.abs(px) * .9) / 28)))
        await page.evaluate(async ([px, n]) => {
          // Desplaza la página o, si hay una ventana abierta que se desplaza, esa ventana
          const c = document.elementsFromPoint(innerWidth / 2, innerHeight * .45).map(e => { while (e && e !== document.body && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e }).find(e => e && e !== document.body && e !== document.documentElement)
          const o = c || document.scrollingElement, de = o.scrollTop, suave = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2
          for (let i = 1; i <= n; i++) { o.scrollTo({ top: de + px * suave(i / n), behavior: 'instant' }); await new Promise(r => setTimeout(r, 26)) }
        }, [px, cuantos]); await dormir(120)
      },
      acercar,
      async tocar(loc, o = {}) {
        if (!o.fijo) await acercar(loc)
        const b = await caja(loc), x = b.x + b.width * (o.fx ?? .5), y = b.y + b.height * (o.fy ?? .5)
        // Un aviso puede tapar el botón: se espera a que se vaya (en el ensayo se cierra)
        for (let i = 0; i < 30 && await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-sonner-toaster]'), [x, y]); i++) {
          if (ENSAYO) await page.evaluate(() => document.querySelectorAll('[data-sonner-toast] [data-close-button]').forEach(b => b.click())); await new Promise(r => setTimeout(r, 250))
        }
        await mover(x, y)
        await page.evaluate(() => { const d = document.getElementById('t-dedo'); d.classList.remove('toca'); void d.offsetWidth; d.classList.add('toca') })
        await dormir(130); toques.push(ahora())
        if (toma.vista === 'pc') await page.mouse.click(x, y); else if (o.click) await loc.click({ force: true }); else await page.touchscreen.tap(x, y)
        await dormir((o.despues ?? .45) * 1000)
        if (!o.queda) await page.evaluate(() => { const d = document.getElementById('t-dedo'); if (d) d.style.opacity = 0 }).catch(() => {})
      },
      async escribir(loc, texto, o = {}) {
        if (o.tocar !== false) await h.tocar(loc, { despues: .2, ...o })
        if (o.borrar) await loc.fill('')
        await page.evaluate(() => { const d = document.getElementById('t-dedo'); if (d) d.style.opacity = 0 })
        for (const c of String(texto)) { await page.keyboard.type(c); await dormir(o.ritmo ?? 85) }
        await dormir(250)
      },
      async senalar(loc, seg = 1.6, o = {}) {
        if (!o.fijo) await acercar(loc)
        const b = await caja(loc), m = o.margen ?? 5
        await page.evaluate(([b, m, W]) => { const e = document.getElementById('t-marco'); const x = Math.max(2, b.x - m), r = Math.min(W - 2, b.x + b.width + m); Object.assign(e.style, { left: x + 'px', top: b.y - m + 'px', width: r - x + 'px', height: b.height + 2 * m + 'px', boxSizing: 'border-box', opacity: 1 }) }, [b, m, vp.width])
        if (seg) { await dormir(seg * 1000); await h.soltar() }
      },
      soltar: async () => { await page.evaluate(() => { const e = document.getElementById('t-marco'); if (e) e.style.opacity = 0 }).catch(() => {}); await dormir(240) },
      /** Lo que se hace adentro no sale en el video */
      async corte(fn) { const a = ahora(); await fn(); await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await dormir(500); cortes.push([a, ahora()]); paso.t += ahora() - a },
      cerrarAvisos: async () => { await page.evaluate(() => document.querySelectorAll('[data-sonner-toast] [data-close-button]').forEach(b => b.click())); await dormir(350) },
      quieta: () => page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {}),
      foto: nombre => page.screenshot({ path: path.join(dir, nombre + '.png') }),
    }
    const pasos = []
    for (const c of toma.capitulos) {
      console.log(` · ${c.titulo}`)
      for (const [i, p] of c.pasos.entries()) {
        paso = { voz: p.voz, dur: p.voz && !ENSAYO ? DUR[idFrase(p.voz)] : 0, t: ahora() + .12 }
        const reg = { voz: p.voz, audio: p.voz ? idFrase(p.voz) : null, dur: paso.dur, capitulo: c.titulo, rol: p.rol || c.rol || guion.rol || 'todos', nota: p.nota }
        try { if (p.hacer) await p.hacer(page, h) } catch (e) {
          console.log(`   FALLA en «${c.titulo}» paso ${i + 1}: ${e.message.split('\n')[0]}`); await page.screenshot({ path: path.join(dir, `falla-${n}-${i + 1}.png`) }).catch(() => {}); reg.falla = true
          if (process.env.PARAR) { console.log(await page.locator('body').innerText().catch(() => '')); process.exit(1) }
        }
        reg.t = paso.t
        if (ENSAYO) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(dir, `ensayo-${String(++nFoto).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 60, scale: 'css' }) }
        await dormir((paso.t + paso.dur + (p.pausa ?? .38) - ahora()) * 1000)
        pasos.push(reg)
      }
    }
    await dormir(300)
    if (ENSAYO) { await ctx.close(); linea.push({ pasos }); continue }
    const fin = ahora(); await cdp.send('Page.stopScreencast').catch(() => {}); await dormir(150); await ctx.close()
    // Tiempo del video: el real menos los cortes
    const video = t => t - T0 - cortes.reduce((s, [a, b]) => s + Math.max(0, Math.min(t, b) - a), 0)
    const vivos = cuadros.filter(c => !cortes.some(([a, b]) => c.t > a && c.t < b - .4)).map(c => ({ ...c, v: Math.max(0, video(c.t)) }))
    const lista = vivos.map((c, i) => `file '${c.f}'\nduration ${Math.max((i + 1 < vivos.length ? vivos[i + 1].v : video(fin)) - c.v, .001).toFixed(4)}`)
    lista.push(`file '${vivos.at(-1).f}'`); fs.writeFileSync(archivo + '.txt', lista.join('\n'))
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', archivo + '.txt', '-vf', `fps=30,scale=${ancho}:${alto}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', archivo + '.mp4'])
    fs.rmSync(archivo, { recursive: true, force: true })
    const t = { archivo: archivo + '.mp4', vista: toma.vista, dur: video(fin), pasos: pasos.map(p => ({ ...p, t: Number(video(p.t).toFixed(3)) })), toques: toques.map(x => Number(video(x).toFixed(3))) }
    fs.writeFileSync(archivo + '.json', JSON.stringify(t, null, 1)); linea.push(t)
    console.log(`toma ${n}: ${t.dur.toFixed(1)} s, ${cuadros.length} cuadros (${(cuadros.length / (fin - T0)).toFixed(0)} por segundo)`)
  }
  await browser.close()
  if (ENSAYO) { const n = linea.flatMap(t => t.pasos).filter(p => p.falla).length; console.log(n ? `ENSAYO CON ${n} FALLAS` : 'ensayo sin fallas', guion.id); return }
  const { id, numero, titulo, serie, presentacion, cierre, siguiente } = guion
  fs.writeFileSync(path.join(dir, 'linea.json'), JSON.stringify({ id, numero, titulo, serie, siguiente, rol: guion.rol || 'todos', presentacion, cierre, audios: { presentacion: idFrase(presentacion), cierre: cierre && idFrase(cierre) }, duraciones: DUR, tomas: linea }, null, 1))
  const fallas = linea.flatMap(t => t.pasos).filter(p => p.falla).length
  console.log(fallas ? `CON ${fallas} FALLAS` : 'sin fallas', '·', guion.id)
})()
