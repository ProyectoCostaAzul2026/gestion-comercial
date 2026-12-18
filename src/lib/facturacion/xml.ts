// Árbol XML mínimo para los documentos de la factura electrónica (UBL 2.1, XAdES y SOAP de la DIAN).
//
// Los documentos se arman como árbol y se escriben en forma canónica (C14N 1.0 inclusiva, o exclusiva para el sobre
// SOAP): atributos ordenados, sin espacios entre elementos y con los escapes de la norma. Así el texto que se firma es
// exactamente el que viaja, sin depender de una librería de XML. Las cuentas de la firma usan las mismas funciones.

export interface ElementoXml {
  nombre: string
  atributos: [string, string][]
  hijos: NodoXml[]
}

export type NodoXml = ElementoXml | string

/** Crea un elemento. Los atributos con valor null o undefined se omiten; los hijos null, undefined o false también. */
export function el(
  nombre: string,
  atributos?: Record<string, string | number | null | undefined> | null,
  ...hijos: (NodoXml | number | null | undefined | false | (NodoXml | null | undefined | false)[])[]
): ElementoXml {
  const attrs: [string, string][] = []
  for (const [k, v] of Object.entries(atributos ?? {})) {
    if (v !== null && v !== undefined) attrs.push([k, String(v)])
  }
  const lista: NodoXml[] = []
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue
    lista.push(typeof h === 'number' ? String(h) : h)
  }
  return { nombre, atributos: attrs, hijos: lista }
}

export function esElemento(n: NodoXml): n is ElementoXml {
  return typeof n !== 'string'
}

function prefijo(nombre: string): string {
  const i = nombre.indexOf(':')
  return i < 0 ? '' : nombre.slice(0, i)
}

function escaparTexto(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;')
}

function escaparAtributo(t: string): string {
  return t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/\t/g, '&#x9;')
    .replace(/\n/g, '&#xA;')
    .replace(/\r/g, '&#xD;')
}

/** Declaraciones de espacio de nombres de un elemento: prefijo ('' para el de por defecto) → URI */
function declaraciones(e: ElementoXml): Map<string, string> {
  const m = new Map<string, string>()
  for (const [k, v] of e.atributos) {
    if (k === 'xmlns') m.set('', v)
    else if (k.startsWith('xmlns:')) m.set(k.slice(6), v)
  }
  return m
}

/** Espacios de nombres vigentes en un elemento, sumando los de sus antepasados */
function enAlcance(ancestros: ElementoXml[], e: ElementoXml): Map<string, string> {
  const m = new Map<string, string>()
  for (const a of [...ancestros, e]) for (const [p, u] of declaraciones(a)) m.set(p, u)
  return m
}

export interface OpcionesCanonicas {
  /** C14N exclusiva (http://www.w3.org/2001/10/xml-exc-c14n#); por defecto, la inclusiva de 2001 */
  exclusiva?: boolean
  /** En la exclusiva, prefijos que se tratan como en la inclusiva (InclusiveNamespaces PrefixList) */
  prefijosInclusivos?: string[]
  /** Elementos que se dejan por fuera (la transformación enveloped-signature quita la firma) */
  omitir?: (e: ElementoXml) => boolean
}

/**
 * Forma canónica de un elemento y su contenido, como la calcula quien verifica la firma: el elemento recibe las
 * declaraciones de espacio de nombres que hereda de sus antepasados (en la inclusiva, todas; en la exclusiva, las que
 * usa).
 */
export function canonico(e: ElementoXml, ancestros: ElementoXml[] = [], opciones: OpcionesCanonicas = {}): string {
  const salida: string[] = []
  // Lo que ya quedó escrito en el elemento padre de la salida: prefijo → URI
  const escrito = new Map<string, string>()
  escribir(e, enAlcance(ancestros, e), escrito, salida, opciones)
  return salida.join('')
}

function usados(e: ElementoXml): Set<string> {
  const s = new Set<string>([prefijo(e.nombre)])
  for (const [k] of e.atributos) {
    if (k === 'xmlns' || k.startsWith('xmlns:')) continue
    const p = prefijo(k)
    if (p) s.add(p)
  }
  return s
}

function escribir(
  e: ElementoXml,
  alcance: Map<string, string>,
  escritoPadre: Map<string, string>,
  salida: string[],
  op: OpcionesCanonicas,
) {
  if (op.omitir?.(e)) return
  const escrito = new Map(escritoPadre)
  const nuevos: [string, string][] = []
  const candidatos = op.exclusiva
    ? new Set([...usados(e), ...(op.prefijosInclusivos ?? []).filter((p) => alcance.has(p))])
    : new Set(alcance.keys())
  for (const p of candidatos) {
    const uri = alcance.get(p)
    if (uri === undefined) {
      if (p === '' && escrito.has('') && escrito.get('') !== '') {
        nuevos.push(['', ''])
        escrito.set('', '')
      }
      continue
    }
    if (p === '' && uri === '' && !escrito.has('')) continue
    if (escrito.get(p) === uri) continue
    nuevos.push([p, uri])
    escrito.set(p, uri)
  }
  nuevos.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const attrs = e.atributos
    .filter(([k]) => k !== 'xmlns' && !k.startsWith('xmlns:'))
    .map(([k, v]) => {
      const p = prefijo(k)
      return { k, v, uri: p ? (alcance.get(p) ?? '') : '', local: p ? k.slice(p.length + 1) : k }
    })
    .sort((a, b) => (a.uri !== b.uri ? (a.uri < b.uri ? -1 : 1) : a.local < b.local ? -1 : a.local > b.local ? 1 : 0))

  salida.push('<', e.nombre)
  for (const [p, uri] of nuevos) salida.push(p ? ` xmlns:${p}="` : ' xmlns="', escaparAtributo(uri), '"')
  for (const a of attrs) salida.push(' ', a.k, '="', escaparAtributo(a.v), '"')
  salida.push('>')
  for (const h of e.hijos) {
    if (typeof h === 'string') salida.push(escaparTexto(h))
    else {
      const alcanceHijo = new Map(alcance)
      for (const [p, u] of declaraciones(h)) alcanceHijo.set(p, u)
      escribir(h, alcanceHijo, escrito, salida, op)
    }
  }
  salida.push('</', e.nombre, '>')
}

/** Documento completo: declaración XML y el árbol en forma canónica */
export function documentoXml(raiz: ElementoXml): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>' + canonico(raiz)
}

/** Busca el primer elemento que cumple la condición y devuelve la cadena de antepasados hasta él */
export function buscar(
  raiz: ElementoXml,
  condicion: (e: ElementoXml) => boolean,
): { elemento: ElementoXml; ancestros: ElementoXml[] } | null {
  const pila: { e: ElementoXml; ancestros: ElementoXml[] }[] = [{ e: raiz, ancestros: [] }]
  while (pila.length) {
    const { e, ancestros } = pila.shift()!
    if (condicion(e)) return { elemento: e, ancestros }
    for (const h of e.hijos) if (esElemento(h)) pila.push({ e: h, ancestros: [...ancestros, e] })
  }
  return null
}

/** Texto directo de un elemento */
export function textoDe(e: ElementoXml | null | undefined): string {
  return e ? e.hijos.filter((h): h is string => typeof h === 'string').join('') : ''
}
