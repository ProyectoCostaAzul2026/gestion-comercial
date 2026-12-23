// Texto de la narración. «{lo que se lee|lo que se dice}» separa el subtítulo de la voz; el diccionario corrige siglas y
// marcas que la voz lee mal en todos los videos.
const DICE = [
  [/\bQR\b/g, 'cu erre'], [/\bPVC\b/g, 'pe ve ce'], [/\bNIT\b/g, 'nit'], [/\bPDF\b/g, 'pe de efe'], [/\bDIAN\b/g, 'dian'], [/\bIVA\b/g, 'iva'], [/\bLED\b/g, 'led'],
  [/\bWhatsApp\b/g, 'guátsap'], [/\bNequi\b/g, 'nequi'], [/\bDaviPlata\b/g, 'daviplata'], [/\bWompi\b/g, 'guompi'], [/\bExcel\b/g, 'éxel'], [/\bweb\b/g, 'güeb'],
  [/\bGoogle\b/g, 'gúgol'], [/\bstock\b/g, 'estók'], [/\bGmail\b/g, 'yimeil'], [/\bkits\b/g, 'quits'], [/\bkit\b/g, 'quit'],
]
const subtitulo = t => t.replace(/\{([^|}]*)\|([^}]*)\}/g, '$1')
const hablado = t => DICE.reduce((s, [a, b]) => s.replace(a, b), t.replace(/\{([^|}]*)\|([^}]*)\}/g, '$2'))
// Peso de cada letra en el tiempo: una coma o un punto son una pausa
const peso = c => (/[.:;?!]/.test(c) ? 5 : c === ',' ? 3 : /\s/.test(c) ? .6 : 1)
const largo = s => [...s].reduce((a, c) => a + peso(c), 0)

/** Parte el texto en subtítulos de hasta `max` letras, con el momento (0 a 1) en que empieza cada uno. Primero por
 * frases; una frase larga se reparte en trozos parecidos, cortando de preferencia después de una coma. */
function partir(texto, max = 76) {
  const total = largo(hablado(texto)), n = s => subtitulo(s).length
  const libre = s => s.replace(/\u0001/g, ' ')
  const frases = texto.replace(/\{[^}]*\}/g, m => m.replace(/ /g, '\u0001')).split(/(?<=[.?!])\s+/)
  const trozos = []
  for (const f of frases) {
    const pal = f.split(' '), k = Math.ceil(n(f) / max), meta = n(f) / k; let act = []
    pal.forEach((p, i) => {
      act.push(p); const l = n(act.join(' ')), quedan = n(pal.slice(i + 1).join(' ')), hechos = trozos.filter(t => t.f === f).length
      if (hechos >= k - 1 || !quedan) return
      const coma = /[,;:]$/.test(p), corta = /^(a|de|del|al|la|el|los|las|un|una|y|o|en|por|con|que|se|lo|su|si|no|más)$/i.test(p)
      if ((coma && l > meta * .55 && quedan <= max * (k - hechos - 1)) || (l >= meta && !corta) || l + n(pal[i + 1]) + 1 > max) { trozos.push({ f, t: act.join(' ') }); act = [] }
    })
    if (act.length) trozos.push({ f, t: act.join(' ') })
  }
  // Una frase muy corta va junto a la que sigue
  const unidos = []
  for (const { t } of trozos) { const u = unidos.at(-1); if (u && (n(u) < 16 || n(t) < 16) && n(u) + n(t) < max) unidos[unidos.length - 1] = u + ' ' + t; else unidos.push(t) }
  let antes = 0
  return unidos.map(t => { const x = { texto: subtitulo(libre(t)), desde: antes / total }; antes += largo(hablado(libre(t)) + ' '); return x })
}
/** Momento (0 a 1) en que se dice una palabra o frase */
function momento(texto, busca) {
  const h = hablado(texto).toLowerCase(), i = h.indexOf(hablado(busca).toLowerCase())
  if (i < 0) throw new Error(`«${busca}» no está en «${texto}»`)
  return largo(h.slice(0, i)) / largo(h)
}
module.exports = { subtitulo, hablado, partir, momento }
