// Arma el video vertical: node componer.js <carpeta de la grabación> <salida.mp4>
// Une las tomas y les pone encima el encabezado (título, capítulo y quién puede hacerlo), los subtítulos y las portadas.
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const { partir } = require('./texto')
const dir = path.resolve(process.argv[2]), salida = path.resolve(process.argv[3]), D = JSON.parse(fs.readFileSync(path.join(dir, 'linea.json')))
const PUB = path.resolve(__dirname, '../../promo-app/public'), dirVoz = path.join(dir, '..', 'voz')
const b64 = f => fs.readFileSync(path.join(PUB, f)).toString('base64')
const VISTA = { celular: { x: 111, y: 164, w: 858, h: 1540, r: 46 }, pc: { x: 20, y: 470, w: 1040, h: 650, r: 18 } }
const PILDORA = { todos: ['Todo el equipo', '#1E7BC8', '#fff'], admin: ['Solo administrador', '#FFD900', '#10212E'] }
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const pildora = r => `<span class="p" style="background:${PILDORA[r][1]};color:${PILDORA[r][2]}">${PILDORA[r][0]}</span>`
const BASE = `<style>
${[['Barlow', 500, 'Barlow-500'], ['Barlow', 600, 'Barlow-600'], ['Barlow', 700, 'Barlow-700'], ['BC', 700, 'BarlowCondensed-700']].map(([f, w, a]) => { const n = fs.readdirSync(path.join(PUB, 'fuentes')).find(x => x.toLowerCase().includes(a.toLowerCase())); if (!n) throw new Error('falta la fuente ' + a); return `@font-face{font-family:${f};font-weight:${w};src:url(data:font/woff2;base64,${b64('fuentes/' + n)})}` }).join('')}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;font-family:Barlow,sans-serif;color:#fff;overflow:hidden;position:relative}
.p{font-size:27px;font-weight:700;border-radius:99px;padding:7px 22px 9px;white-space:nowrap}
.n{position:absolute;inset:0;background:#0C1C28}</style>`

;(async () => {
  const seg = path.join(dir, 'capas'); fs.rmSync(seg, { recursive: true, force: true }); fs.mkdirSync(seg)
  const br = await chromium.launch(), page = await br.newPage({ viewport: { width: 1080, height: 1920 } })
  await page.setContent(BASE + '<div id="r"></div>'); await page.evaluate(() => Promise.all([...document.fonts].map(f => f.load())))
  let k = 0
  const foto = async html => { const f = path.join(seg, `${String(k++).padStart(4, '0')}.png`); await page.evaluate(h => { document.getElementById('r').innerHTML = h }, html); await page.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {})))); await page.screenshot({ path: f, omitBackground: true }); return f }
  const LOGO = `data:image/webp;base64,${b64('logo.webp')}`
  const caps = [...new Map(D.tomas.flatMap(t => t.pasos.map(p => [p.capitulo, p.rol]))).keys()]
  const dur = id => D.duraciones[id] || 0
  const portada = await foto(`<div class="n" style="padding:210px 84px 0"><img src="${LOGO}" style="height:150px"><div style="margin-top:120px;font-size:38px;font-weight:600;color:#8FB8D6">${esc(D.serie)} · Video ${D.numero}</div>
    <h1 style="font-size:${D.titulo.length > 34 ? 92 : 108}px;line-height:1.02;font-weight:700;margin:22px 0 40px;text-wrap:balance">${esc(D.titulo)}</h1><div style="zoom:1.35">${pildora(D.rol)}</div>
    <ol style="margin-top:80px;padding:0;list-style:none;font-size:${caps.length > 9 ? 36 : 41}px;font-weight:500;color:#C9DAE6;line-height:${caps.length > 9 ? 1.6 : 1.7}">${caps.map((c, i) => `<li style="display:flex;gap:26px"><span style="color:#FFD900;font-weight:700;min-width:50px;text-align:right">${i + 1}</span>${esc(c)}</li>`).join('')}</ol></div>`)
  const cierre = await foto(`<div class="n" style="padding:560px 84px 0"><img src="${LOGO}" style="height:150px"><div style="margin-top:90px;font-size:40px;font-weight:600;color:#8FB8D6">${D.siguiente ? 'Siguiente video' : 'Fin de la serie'}</div><h1 style="font-size:88px;line-height:1.05;font-weight:700;margin-top:18px;text-wrap:balance">${esc(D.siguiente || 'Costa Azul Gestión')}</h1></div>`)
  const marco = (v, cap, i, rol, avance, sub) => {
    const c = VISTA[v]
    return `<div style="position:absolute;left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;border-radius:${c.r}px;box-shadow:0 0 0 3000px #0C1C28;outline:3px solid #2A4457;outline-offset:-1px"></div>
    <div style="position:absolute;left:0;top:0;width:1080px;height:8px;background:#1C3344"><div style="width:${(avance * 100).toFixed(1)}%;height:8px;background:#FFD900"></div></div>
    <div style="position:absolute;left:${VISTA.celular.x}px;right:${VISTA.celular.x}px;top:34px;height:112px;display:flex;align-items:center;gap:20px"><div style="flex:1;min-width:0"><div style="font-size:27px;font-weight:500;color:#8FB8D6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(D.titulo)}</div><div style="font-size:${cap.length > 30 ? 34 : 40}px;font-weight:700;line-height:1.15;margin-top:2px;white-space:nowrap">${i}. ${esc(cap)}</div></div>${pildora(rol)}</div>
    ${sub ? `<div style="position:absolute;left:60px;right:60px;top:${v === 'pc' ? 1200 : 1716}px;height:${v === 'pc' ? 260 : 190}px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:46px;font-weight:600;line-height:1.2;text-wrap:balance">${esc(sub)}</div>` : ''}`
  }
  const PRE = dur(D.audios.presentacion) + 1.3, FIN = (D.audios.cierre ? dur(D.audios.cierre) : 1.5) + 1.6
  const voces = [[.5, D.audios.presentacion]], toques = [], capitulos = []; let t0 = PRE; const partes = []
  const total = D.tomas.reduce((s, t) => s + t.dur, 0); let hecho = 0
  for (const [n, t] of D.tomas.entries()) {
    const lista = []; let punto = 0, visto = null
    const agregar = async (hasta, ...a) => { if (hasta - punto < .02) return; lista.push(`file '${await foto(marco(t.vista, ...a))}'\nduration ${(hasta - punto).toFixed(4)}`); punto = hasta }
    for (const [i, p] of t.pasos.entries()) {
      const fin = t.pasos[i + 1]?.t ?? t.dur, num = caps.indexOf(p.capitulo) + 1, av = x => (hecho + x) / total
      if (p.capitulo !== visto) { capitulos.push([t0 + (i ? p.t : 0), p.capitulo]); visto = p.capitulo }
      if (i === 0 && p.t > .02) await agregar(p.t, p.capitulo, num, p.rol, av(0), '')
      if (p.audio) {
        voces.push([t0 + p.t, p.audio]); const tr = partir(p.voz)
        for (const [j, s] of tr.entries()) await agregar(p.t + (tr[j + 1] ? tr[j + 1].desde * p.dur : Math.min(p.dur + .25, fin - p.t)), p.capitulo, num, p.rol, av(p.t + s.desde * p.dur), s.texto)
      }
      await agregar(fin, p.capitulo, num, p.rol, av(fin), '')
    }
    lista.push(lista.at(-1).split('\n')[0]); fs.writeFileSync(path.join(seg, `toma${n}.txt`), lista.join('\n'))
    toques.push(...t.toques.map(x => x + t0)); t0 += t.dur; hecho += t.dur; partes.push(n)
  }
  await br.close()
  if (D.audios.cierre) voces.push([t0 + .5, D.audios.cierre])
  const todo = t0 + FIN
  fs.writeFileSync(path.join(seg, 'pista.json'), JSON.stringify({ dur: todo, toques, voces: voces.map(([t, id]) => [t, path.join(dirVoz, id + '.wav')]) }))
  execFileSync(process.env.VOZ_PYTHON, [path.join(__dirname, 'audio.py'), path.join(seg, 'pista.json'), path.join(seg, 'pista.wav')], { stdio: 'inherit' })
  fs.writeFileSync(path.join(seg, 'meta.txt'), ';FFMETADATA1\ntitle=' + D.titulo + '\n' + capitulos.map(([t, c], i) => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(t * 1000)}\nEND=${Math.round((capitulos[i + 1]?.[0] ?? todo) * 1000)}\ntitle=${c}`).join('\n'))
  const ent = ['-loop', '1', '-framerate', '30', '-t', PRE.toFixed(3), '-i', portada, '-loop', '1', '-framerate', '30', '-t', FIN.toFixed(3), '-i', cierre]
  let f = `[0:v]fade=t=in:d=0.35,fade=t=out:st=${(PRE - .3).toFixed(2)}:d=0.3,format=yuv420p,setsar=1[a];[1:v]fade=t=in:d=0.35,format=yuv420p,setsar=1[z];`
  partes.forEach((n, i) => {
    const c = VISTA[D.tomas[n].vista], a = 2 + i * 2; ent.push('-i', D.tomas[n].archivo, '-f', 'concat', '-safe', '0', '-i', path.join(seg, `toma${n}.txt`))
    f += `[${a}:v]scale=${c.w}:${c.h},pad=1080:1920:${c.x}:${c.y}:0x0C1C28,setsar=1[v${i}];[${a + 1}:v]fps=30,format=rgba[c${i}];[v${i}][c${i}]overlay=0:0:eof_action=repeat,trim=duration=${D.tomas[n].dur.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p,setsar=1[t${i}];`
  })
  f += `[a]${partes.map((_, i) => `[t${i}]`).join('')}[z]concat=n=${partes.length + 2}:v=1:a=0[v];[${2 + partes.length * 2}:a]highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[s]`
  ent.push('-i', path.join(seg, 'pista.wav'), '-i', path.join(seg, 'meta.txt'))
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...ent, '-filter_complex', f, '-map', '[v]', '-map', '[s]', '-map_metadata', String(3 + partes.length * 2), '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ac', '1', '-movflags', '+faststart', salida], { stdio: 'inherit' })
  console.log(path.basename(salida), `${Math.floor(todo / 60)}:${String(Math.round(todo % 60)).padStart(2, '0')}`, (fs.statSync(salida).size / 1e6).toFixed(1) + ' MB')
})()
