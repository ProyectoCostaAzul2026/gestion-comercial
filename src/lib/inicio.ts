// Contrato de web.negocio.inicio, compartido entre Gestión y Tienda.
export const secciones = {
  ofertas: 'Ofertas del día',
  portada: 'Bienvenida y banners',
  categorias: 'Categorías',
  kits: 'Kits',
  destacados: 'Destacados',
  guia: 'Así pides',
  visita: 'Visítanos',
}
export type Seccion = keyof typeof secciones
export type Bloque = { id: Seccion; visible: boolean; titulo: string; limite: number }
export const temas = ['azul', 'sol', 'noche'] as const
const predeterminados: Partial<Record<Seccion, number>> = { ofertas: 4, kits: 3, destacados: 8 }
function cadena(v: unknown, max: number) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export function leerInicio(valor: unknown) {
  const o = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : {}
  const bloques: Bloque[] = []
  const ids = Object.keys(secciones) as Seccion[]
  for (const b of [...(Array.isArray(o.bloques) ? o.bloques : []), ...ids.map((id) => ({ id }))]) {
    if (!b || !ids.includes(b.id) || bloques.some((x) => x.id === b.id)) continue
    const id: Seccion = b.id
    bloques.push({
      id,
      visible: b.visible !== false,
      titulo: cadena(b.titulo, 64),
      limite: Number.isInteger(b.limite) && b.limite > 0 && b.limite <= 12 ? b.limite : (predeterminados[id] ?? 0),
    })
  }
  const ruta = cadena(o.ruta, 300)
  const imagen = cadena(o.imagen, 500)
  let foto = ''
  try {
    const url = new URL(imagen)
    if (url.protocol === 'https:' && !url.username && !url.password) foto = url.href
  } catch {
    /* La foto propia es opcional. */
  }
  return {
    imagen: foto,
    bloques,
    tema: temas.find((t) => o.tema === t) ?? 'azul',
    texto: cadena(o.texto, 150),
    boton: cadena(o.boton, 32),
    ruta: /^\/(?!\/)[^\s\\]*$/.test(ruta) ? ruta : '/catalogo',
    bienvenida: o.bienvenida !== false,
    contacto: o.contacto !== false,
    accion: o.accion !== false,
    anuncios: o.anuncios !== false,
    kitsBanner: o.kitsBanner !== false,
    kitsPrimero: o.kitsPrimero === true,
    etiqueta: cadena(o.etiqueta, 32),
    temaOferta: temas.find((t) => o.temaOferta === t) ?? 'sol',
  }
}
export type InicioWeb = ReturnType<typeof leerInicio>
