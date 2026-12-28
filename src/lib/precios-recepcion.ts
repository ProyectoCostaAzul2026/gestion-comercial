// Precios de una recepción mientras se escriben: el borrador que queda en el navegador y el guardado por tandas
// (aprobar_precios_recepcion recibe uno, varios o todos los renglones). Una lista de cientos de productos no cabe en una
// sola petición: la base la cancela a los pocos segundos.

/** Lo que el administrador lleva escrito y no ha guardado */
export interface BorradorPrecios {
  /** Precio escrito, por renglón */
  editados: Record<string, string>
  /** Margen propio escrito, por renglón */
  margenes: Record<string, string>
  /** Margen general de la casilla y el que ya se aplicó con «Proponer precios» */
  margen: string
  margenAplicado: number
  /** Se pidió proponer otra vez: lo ya aprobado también toma la propuesta, salvo lo guardado después */
  reproponer: boolean
  guardadosDespues: string[]
}

export const claveBorradorPrecios = (recepcionId: string, usuarioId: string) => `precios-recepcion:${recepcionId}:${usuarioId}`

const textos = (x: unknown, ids: Set<string>): Record<string, string> =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).filter(([id, v]) => ids.has(id) && typeof v === 'string')) as Record<string, string>
    : {}

/** Lee un borrador guardado y deja solo los renglones que siguen en la recepción. null si no hay o está dañado. */
export function leerBorradorPrecios(texto: string | null, renglones: string[]): BorradorPrecios | null {
  if (!texto) return null
  try {
    const b = JSON.parse(texto) as Partial<BorradorPrecios> | null
    if (!b || typeof b !== 'object' || typeof b.margen !== 'string' || !Number.isFinite(b.margenAplicado)) return null
    const ids = new Set(renglones)
    return {
      editados: textos(b.editados, ids),
      margenes: textos(b.margenes, ids),
      margen: b.margen,
      margenAplicado: b.margenAplicado!,
      reproponer: b.reproponer === true,
      guardadosDespues: Array.isArray(b.guardadosDespues) ? b.guardadosDespues.filter(id => ids.has(id)) : [],
    }
  } catch {
    return null
  }
}

/** Si no hay nada escrito ni una propuesta con otro margen, no hace falta guardar el borrador */
export function borradorVacio(b: BorradorPrecios, margenDefault: number): boolean {
  return !b.reproponer && b.margenAplicado === margenDefault && Object.keys(b.editados).length === 0
    && Object.keys(b.margenes).length === 0
}

export interface PrecioPorGuardar {
  renglon_id: string
  precio_venta: number
}

export interface ErrorGuardado {
  message: string
  code?: string
}

export interface ResultadoTandas {
  guardados: PrecioPorGuardar[]
  /** Renglones que la base rechazó, con su motivo */
  rechazados: { renglon_id: string; mensaje: string }[]
  /** Motivo por el que se dejó de guardar antes de terminar (sin conexión, sesión vencida, recepción cerrada) */
  corte: string | null
}

/** El motivo de un error, en palabras de la persona que guarda */
export function motivoGuardado(mensaje: string): string {
  if (/fetch|network|load failed|conexi/i.test(mensaje)) return 'No hay conexión a internet'
  if (/jwt|autenticad/i.test(mensaje)) return 'La sesión venció: entra de nuevo en otra pestaña'
  if (/timeout/i.test(mensaje)) return 'La base tardó demasiado en responder'
  return mensaje
}

/** Renglones por petición: menos de un segundo cada una */
export const RENGLONES_POR_TANDA = 40

// Errores del dato (P0001 es raise exception; 22 y 23, valores y restricciones): se busca cuál renglón es
const esDelDato = (e: ErrorGuardado) => /^(P0001|22|23)/.test(e.code ?? '')

/**
 * Guarda los precios por tandas. Cada tanda queda guardada al terminar, así que un problema más adelante no la pierde. Si
 * la base rechaza una, prueba sus renglones de a uno para guardar los buenos y decir cuál falla; si todos fallan por lo
 * mismo (recepción cerrada, sin permiso) o la petición no llega, se detiene.
 */
export async function guardarPorTandas(
  lista: PrecioPorGuardar[],
  enviar: (tanda: PrecioPorGuardar[]) => Promise<ErrorGuardado | null>,
  alGuardar: (tanda: PrecioPorGuardar[], van: number) => void = () => {},
  tamano = RENGLONES_POR_TANDA,
): Promise<ResultadoTandas> {
  const r: ResultadoTandas = { guardados: [], rechazados: [], corte: null }
  const intentar = async (tanda: PrecioPorGuardar[]): Promise<ErrorGuardado | null> => {
    try {
      const error = await enviar(tanda)
      if (error) return error
    } catch (e) {
      return { message: e instanceof Error ? e.message : String(e) }
    }
    r.guardados.push(...tanda)
    alGuardar(tanda, r.guardados.length)
    return null
  }
  for (let i = 0; i < lista.length; i += tamano) {
    const tanda = lista.slice(i, i + tamano)
    const error = await intentar(tanda)
    if (!error) continue
    if (!esDelDato(error)) { r.corte = error.message; return r }
    if (tanda.length === 1) { r.rechazados.push({ renglon_id: tanda[0].renglon_id, mensaje: error.message }); continue }
    // Tres seguidos con el mismo motivo que la tanda: es de la recepción, no de un producto
    const iguales: string[] = []
    let otroMotivo = false
    for (const linea of tanda) {
      const e = await intentar([linea])
      if (!e) { otroMotivo = true; continue }
      if (!esDelDato(e)) { r.corte = e.message; return r }
      if (e.message !== error.message) otroMotivo = true
      r.rechazados.push({ renglon_id: linea.renglon_id, mensaje: e.message })
      iguales.push(linea.renglon_id)
      if (!otroMotivo && iguales.length === 3) {
        r.rechazados = r.rechazados.filter(x => !iguales.includes(x.renglon_id))
        r.corte = e.message
        return r
      }
    }
  }
  return r
}
