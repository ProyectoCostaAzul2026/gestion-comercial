/**
 * Pantalla "Página web" del sistema (etapa 2 del plan de la web): qué grupos de medidas salen en la web, con qué nombre
 * y con qué foto. La regla de qué se publica y cómo se escribe el nombre vive en la base (web_copia); aquí solo se
 * agrupa lo que ya está en productos y en web.catalogo para mostrarlo y cambiarlo.
 */

export type PestanaWeb = 'resumen' | 'productos' | 'portada' | 'tienda' | 'demanda' | 'ofertas'

export const PESTANAS: { id: PestanaWeb; etiqueta: string }[] = [
  { id: 'resumen', etiqueta: 'Resumen' },
  { id: 'productos', etiqueta: 'Productos' },
  { id: 'portada', etiqueta: 'Portada' },
  { id: 'ofertas', etiqueta: 'Ofertas' },
  { id: 'tienda', etiqueta: 'Horario y domicilios' },
  { id: 'demanda', etiqueta: 'Lo que buscan' },
]

/** De dónde viene la foto del grupo. Antes de abrir la web al público todas deben ser `propia`. */
export type OrigenFoto = 'propia' | 'libre' | 'proveedor' | 'tienda' | 'otra' | 'sin_foto'

export const ORIGEN_FOTO: Record<OrigenFoto, { etiqueta: string; detalle: string; tono: string }> = {
  propia: {
    etiqueta: 'Foto propia',
    detalle: 'Subida al sistema desde el celular o el computador.',
    tono: 'border-transparent bg-entra/15 text-entra',
  },
  libre: {
    etiqueta: 'Wikimedia',
    detalle: 'Foto de uso libre que pide citar al autor; sirve mientras se toma la propia.',
    tono: 'border-linea bg-realce text-suave',
  },
  proveedor: {
    etiqueta: 'Del proveedor',
    detalle: 'Enlace a la web del fabricante o distribuidor; hay que pedirle permiso o reemplazarla.',
    tono: 'border-transparent bg-aviso/15 text-aviso',
  },
  tienda: {
    etiqueta: 'Tienda de terceros',
    detalle: 'Enlace a otra tienda (Falabella, Easy y similares): no se puede usar en la web pública.',
    tono: 'border-transparent bg-brand-red/15 text-sale',
  },
  otra: {
    etiqueta: 'Otro sitio',
    detalle: 'Enlace a un sitio que no está clasificado; revisar antes de publicar.',
    tono: 'border-transparent bg-aviso/15 text-aviso',
  },
  sin_foto: {
    etiqueta: 'Sin foto',
    detalle: 'El grupo no tiene foto.',
    tono: 'border-linea bg-realce text-suave',
  },
}

const DOMINIOS_TIENDA = ['falabella.com', 'easycolombia.vteximg.com.br', 'easycolombia.vtexassets.com', 'ferremakros.com', 'gstatic.com']
const DOMINIOS_LIBRES = ['wikimedia.org']
const DOMINIOS_PROVEEDOR = [
  'importadorasuperior.com', 'sumatec.co', 'plastgrifos.com', 'boccherinicol.vteximg.com.br', 'electriclight.com.co',
  'induma.com.co', 'uyustools.com', 'normaplas.com', 'texsa.com.co', 'tuvalrep.com.co',
]

const esDe = (host: string, dominios: string[]) => dominios.some(d => host === d || host.endsWith('.' + d))

/** Clasifica la foto por su dirección. Una foto subida a Storage del propio proyecto es propia. */
export function origenFoto(url: string | null | undefined, subida: boolean, hostPropio?: string | null): OrigenFoto {
  if (subida) return 'propia'
  if (!url) return 'sin_foto'
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return 'otra'
  }
  if (hostPropio && host === hostPropio.toLowerCase()) return 'propia'
  if (esDe(host, DOMINIOS_TIENDA)) return 'tienda'
  if (esDe(host, DOMINIOS_LIBRES)) return 'libre'
  if (esDe(host, DOMINIOS_PROVEEDOR)) return 'proveedor'
  return 'otra'
}

export interface ProductoWeb {
  id: string
  nombre: string
  codigo: string | null
  unidad_medida: string | null
  familia_id: string | null
  categoria_id: string | null
  caracteristica: string | null
  marca: string | null
  imagen_url: string | null
  imagen_subida: string | null
  web_publicar: boolean
  web_nombre: string | null
  web_destacado: boolean
}

export interface FilaCatalogoWeb {
  producto_id: string
  nombre: string
}

export interface GrupoWeb {
  clave: string
  ids: string[]
  /** id de categorias_producto, o null si el producto no tiene */
  categoriaId: string | null
  categoria: string
  marca: string | null
  /** Nombre del sistema (el del primer producto del grupo) */
  nombreSistema: string
  /** Nombre que hoy muestra la web; null si ninguna medida está en el catálogo web */
  nombreWeb: string | null
  /** Nombre escrito a mano por el administrador (productos.web_nombre), si todas las medidas lo comparten */
  nombrePropio: string | null
  medidas: number
  /** Medidas marcadas para publicar */
  publicadas: number
  /** Medidas que de verdad están en web.catalogo (las marcadas menos las que no cumplen: sin precio, por completar...) */
  enWeb: number
  destacado: boolean
  imagenUrl: string | null
  origen: OrigenFoto
  /** Texto para buscar: nombres, marca, códigos y medidas sin tildes */
  busqueda: string
}

export const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Misma clave que web_copia.clave_grupo: familia, característica y marca, sin distinguir mayúsculas. */
export const claveGrupo = (familiaId: string, caracteristica: string | null, marca: string | null) =>
  `${familiaId}|${(caracteristica ?? '').trim().toLowerCase()}|${(marca ?? '').trim().toLowerCase()}`

export function agruparParaWeb(
  productos: ProductoWeb[],
  familias: Map<string, string>,
  categorias: Map<string, string>,
  catalogo: FilaCatalogoWeb[],
  hostPropio?: string | null,
): GrupoWeb[] {
  const enCatalogo = new Map(catalogo.map(f => [f.producto_id, f]))
  const grupos = new Map<string, ProductoWeb[]>()
  for (const p of productos) {
    if (!p.familia_id) continue
    const clave = claveGrupo(p.familia_id, p.caracteristica, p.marca)
    const lista = grupos.get(clave)
    if (lista) lista.push(p)
    else grupos.set(clave, [p])
  }

  return [...grupos.entries()].map(([clave, lista]) => {
    const primero = lista[0]
    const conFoto = lista.find(p => p.imagen_subida) ?? lista.find(p => p.imagen_url) ?? primero
    const filasWeb = lista.map(p => enCatalogo.get(p.id)).filter((f): f is FilaCatalogoWeb => !!f)
    const propios = new Set(lista.map(p => p.web_nombre?.trim() || ''))
    const nombrePropio = propios.size === 1 ? [...propios][0] || null : null
    const busqueda = sinTildes([...new Set([
      filasWeb[0]?.nombre, nombrePropio, primero.nombre, primero.marca, primero.caracteristica,
      familias.get(primero.familia_id!),
      ...lista.map(p => p.codigo), ...lista.map(p => p.unidad_medida),
    ].filter(Boolean))].join(' '))
    return {
      clave,
      ids: lista.map(p => p.id),
      categoriaId: primero.categoria_id,
      categoria: (primero.categoria_id && categorias.get(primero.categoria_id)) || 'Sin categoría',
      marca: primero.marca,
      nombreSistema: primero.nombre,
      nombreWeb: filasWeb[0]?.nombre ?? null,
      nombrePropio,
      medidas: lista.length,
      publicadas: lista.filter(p => p.web_publicar).length,
      enWeb: filasWeb.length,
      destacado: lista.some(p => p.web_destacado),
      imagenUrl: conFoto.imagen_url,
      origen: origenFoto(conFoto.imagen_url, !!conFoto.imagen_subida, hostPropio),
      busqueda,
    }
  }).sort((a, b) => a.categoria.localeCompare(b.categoria, 'es') || (a.nombreWeb ?? a.nombreSistema).localeCompare(b.nombreWeb ?? b.nombreSistema, 'es'))
}

export interface ResumenWeb {
  grupos: number
  gruposEnWeb: number
  medidasEnWeb: number
  destacados: number
  porOrigen: Record<OrigenFoto, number>
}

/** Cifras de la cabecera. Las fotos se cuentan solo en los grupos que salen en la web. */
export function resumirWeb(grupos: GrupoWeb[]): ResumenWeb {
  const porOrigen: Record<OrigenFoto, number> = { propia: 0, libre: 0, proveedor: 0, tienda: 0, otra: 0, sin_foto: 0 }
  let gruposEnWeb = 0
  let medidasEnWeb = 0
  let destacados = 0
  for (const g of grupos) {
    if (g.enWeb > 0) {
      gruposEnWeb++
      porOrigen[g.origen]++
    }
    medidasEnWeb += g.enWeb
    if (g.destacado) destacados++
  }
  return { grupos: grupos.length, gruposEnWeb, medidasEnWeb, destacados, porOrigen }
}

/** Medidas en la web por categoría: la misma cuenta que usa la tienda para ordenar sus categorías. */
export function medidasPorCategoria(grupos: GrupoWeb[]): Map<string, number> {
  const cuenta = new Map<string, number>()
  for (const g of grupos) {
    if (!g.categoriaId || g.enWeb === 0) continue
    cuenta.set(g.categoriaId, (cuenta.get(g.categoriaId) ?? 0) + g.enWeb)
  }
  return cuenta
}
