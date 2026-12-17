// Lector de XML pequeño y sin dependencias, suficiente para la factura electrónica (UBL 2.1). Arma un árbol con el
// nombre de cada etiqueta sin su prefijo (cbc:ID queda como ID), sus atributos y su texto. No resuelve DTD ni
// entidades externas (no las necesita y así no se pueden usar para atacar).

export interface NodoXml {
  nombre: string
  atributos: Record<string, string>
  hijos: NodoXml[]
  texto: string
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodificarEntidades(texto: string): string {
  return texto.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (todo, e: string) => {
    if (e[0] === '#') {
      const codigo = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(codigo) && codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : todo
    }
    return ENTIDADES[e] ?? todo
  })
}

const sinPrefijo = (nombre: string) => nombre.slice(nombre.indexOf(':') + 1)

/** Convierte el texto de un XML en un árbol. Lanza un error si el XML está mal formado. */
export function leerXml(xml: string, limiteNodos = 200_000): NodoXml {
  const raiz: NodoXml = { nombre: '#documento', atributos: {}, hijos: [], texto: '' }
  const pila: NodoXml[] = [raiz]
  let i = 0
  let nodos = 0
  const n = xml.length
  while (i < n) {
    const abre = xml.indexOf('<', i)
    if (abre < 0) { pila[pila.length - 1].texto += decodificarEntidades(xml.slice(i)); break }
    if (abre > i) pila[pila.length - 1].texto += decodificarEntidades(xml.slice(i, abre))
    if (xml.startsWith('<!--', abre)) {
      const cierra = xml.indexOf('-->', abre + 4)
      if (cierra < 0) throw new Error('XML mal formado: comentario sin cerrar')
      i = cierra + 3
    } else if (xml.startsWith('<![CDATA[', abre)) {
      const cierra = xml.indexOf(']]>', abre + 9)
      if (cierra < 0) throw new Error('XML mal formado: CDATA sin cerrar')
      pila[pila.length - 1].texto += xml.slice(abre + 9, cierra)
      i = cierra + 3
    } else if (xml.startsWith('<?', abre)) {
      const cierra = xml.indexOf('?>', abre + 2)
      if (cierra < 0) throw new Error('XML mal formado')
      i = cierra + 2
    } else if (xml.startsWith('<!', abre)) {
      // DOCTYPE u otra declaración: se salta sin interpretarla
      const cierra = xml.indexOf('>', abre + 2)
      if (cierra < 0) throw new Error('XML mal formado')
      i = cierra + 1
    } else if (xml[abre + 1] === '/') {
      const cierra = xml.indexOf('>', abre + 2)
      if (cierra < 0) throw new Error('XML mal formado')
      const nombre = sinPrefijo(xml.slice(abre + 2, cierra).trim())
      const actual = pila.pop()
      if (!actual || actual === raiz || actual.nombre !== nombre) throw new Error(`XML mal formado: cierre inesperado de ${nombre}`)
      i = cierra + 1
    } else {
      // Etiqueta de apertura: busca el > que no esté dentro de comillas
      let j = abre + 1
      let comilla = ''
      while (j < n) {
        const c = xml[j]
        if (comilla) { if (c === comilla) comilla = '' }
        else if (c === '"' || c === "'") comilla = c
        else if (c === '>') break
        j++
      }
      if (j >= n) throw new Error('XML mal formado: etiqueta sin cerrar')
      let cuerpo = xml.slice(abre + 1, j)
      const vacia = cuerpo.endsWith('/')
      if (vacia) cuerpo = cuerpo.slice(0, -1)
      const m = /^\s*([^\s/>]+)/.exec(cuerpo)
      if (!m) throw new Error('XML mal formado: etiqueta sin nombre')
      const atributos: Record<string, string> = {}
      const reAtributo = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g
      const resto = cuerpo.slice(m[0].length)
      let a: RegExpExecArray | null
      while ((a = reAtributo.exec(resto))) atributos[sinPrefijo(a[1])] = decodificarEntidades(a[3] ?? a[4] ?? '')
      const nodo: NodoXml = { nombre: sinPrefijo(m[1]), atributos, hijos: [], texto: '' }
      if (++nodos > limiteNodos) throw new Error('El XML es demasiado grande')
      pila[pila.length - 1].hijos.push(nodo)
      if (!vacia) pila.push(nodo)
      i = j + 1
    }
  }
  if (pila.length !== 1) throw new Error('XML mal formado: faltan etiquetas por cerrar')
  const documento = raiz.hijos[0]
  if (!documento) throw new Error('El archivo no tiene contenido XML')
  return documento
}

/** Primer hijo que sigue la ruta de nombres (sin prefijo): hijo(nodo, 'Party', 'PartyName', 'Name') */
export function hijo(nodo: NodoXml | undefined, ...ruta: string[]): NodoXml | undefined {
  let actual = nodo
  for (const nombre of ruta) {
    actual = actual?.hijos.find(h => h.nombre === nombre)
    if (!actual) return undefined
  }
  return actual
}

/** Todos los hijos directos con ese nombre */
export function hijos(nodo: NodoXml | undefined, nombre: string): NodoXml[] {
  return nodo ? nodo.hijos.filter(h => h.nombre === nombre) : []
}

/** Texto recortado del nodo en la ruta, o '' si no está */
export function texto(nodo: NodoXml | undefined, ...ruta: string[]): string {
  return (hijo(nodo, ...ruta)?.texto ?? '').trim()
}

/** Busca en todo el árbol el primer nodo con ese nombre */
export function buscar(nodo: NodoXml, nombre: string): NodoXml | undefined {
  if (nodo.nombre === nombre) return nodo
  for (const h of nodo.hijos) {
    const r = buscar(h, nombre)
    if (r) return r
  }
  return undefined
}
