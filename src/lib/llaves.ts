// Garantía de los duplicados de llaves: si la llave no abre se repasa, si sigue sin abrir se hace otra sin cobrar y, si
// tampoco, se devuelve el dinero. Replica el orden de garantia_duplicado_llave (sql/garantia_llaves.sql).

export type PasoLlave = 'repaso' | 'rehecha' | 'devolucion'
export type EstadoLlave = 'entregada' | 'repasada' | 'rehecha' | 'devuelta'

export interface PasoRegistrado {
  id: string
  tipo: PasoLlave
  cantidad: number
  producto_id: string | null
  costo_unitario: number
  hecho_por: string | null
  monto: number
  medio: string | null
  nota: string | null
  created_at: string
}

export interface DuplicadoLlave {
  id: string
  numero: number
  venta_id: string | null
  ticket: number | null
  producto_id: string
  nombre_modelo: string
  imagen_url: string | null
  cantidad: number
  cantidad_devuelta: number
  cliente_id: string | null
  cliente_nombre: string | null
  cliente_telefono: string | null
  hecha_por: string | null
  estado: EstadoLlave
  notas: string | null
  /** Lo que se cobró por cada una en la venta (sin el descuento global); null si no viene de una venta */
  precio: number | null
  created_at: string
  pasos: PasoRegistrado[]
}

export const PASOS_LLAVE: PasoLlave[] = ['repaso', 'rehecha', 'devolucion']
export const ACCION_PASO: Record<PasoLlave, string> = { repaso: 'Repasar', rehecha: 'Hacer otra', devolucion: 'Devolver el dinero' }
export const HECHO_PASO: Record<PasoLlave, string> = { repaso: 'Se repasó', rehecha: 'Se hizo de nuevo', devolucion: 'Se devolvió el dinero' }
export const ETIQUETA_ESTADO_LLAVE: Record<EstadoLlave, string> = {
  entregada: 'Entregada', repasada: 'Repasada', rehecha: 'Hecha de nuevo', devuelta: 'Dinero devuelto',
}

type ConPasos = Pick<DuplicadoLlave, 'cantidad' | 'cantidad_devuelta'> & { pasos: { tipo: PasoLlave }[] }

/** Llaves que todavía tienen garantía (las que no se han devuelto en dinero) */
export const enGarantia = (d: Pick<DuplicadoLlave, 'cantidad' | 'cantidad_devuelta'>) => Math.max(d.cantidad - d.cantidad_devuelta, 0)

/** El paso que sigue si la llave no abre, o null si ya se devolvió todo el dinero */
export function siguientePaso(d: ConPasos): PasoLlave | null {
  if (enGarantia(d) === 0) return null
  const hecho = (t: PasoLlave) => d.pasos.some(p => p.tipo === t)
  if (hecho('rehecha')) return 'devolucion'
  return hecho('repaso') ? 'rehecha' : 'repaso'
}

/** Saltarse un paso exige escribir por qué: hacer otra sin repasar, o devolver el dinero sin haber hecho otra */
export function pideMotivo(d: ConPasos, paso: PasoLlave): boolean {
  if (paso === 'rehecha') return !d.pasos.some(p => p.tipo === 'repaso')
  if (paso === 'devolucion') return !d.pasos.some(p => p.tipo === 'rehecha')
  return false
}

export interface ResumenPersona { id: string | null; hechas: number; conGarantia: number; rehechas: number; devueltas: number }
export interface ResumenLlaves { hechas: number; repasos: number; gastadas: number; costoGastado: number; devuelto: number; personas: ResumenPersona[] }

/** Totales de unos duplicados: llaves hechas, modelos gastados en garantía, dinero devuelto y cómo le va a cada persona */
export function resumirLlaves(duplicados: Pick<DuplicadoLlave, 'cantidad' | 'cantidad_devuelta' | 'hecha_por' | 'pasos'>[]): ResumenLlaves {
  const r: ResumenLlaves = { hechas: 0, repasos: 0, gastadas: 0, costoGastado: 0, devuelto: 0, personas: [] }
  const personas = new Map<string | null, ResumenPersona>()
  for (const d of duplicados) {
    const p = personas.get(d.hecha_por) ?? { id: d.hecha_por, hechas: 0, conGarantia: 0, rehechas: 0, devueltas: 0 }
    personas.set(d.hecha_por, p)
    r.hechas += d.cantidad
    p.hechas += d.cantidad
    if (d.pasos.length > 0) p.conGarantia += 1
    p.devueltas += d.cantidad_devuelta
    for (const paso of d.pasos) {
      if (paso.tipo === 'repaso') r.repasos += paso.cantidad
      if (paso.tipo === 'rehecha') {
        r.gastadas += paso.cantidad
        r.costoGastado += paso.cantidad * paso.costo_unitario
        p.rehechas += paso.cantidad
      }
      if (paso.tipo === 'devolucion') r.devuelto += paso.monto
    }
  }
  r.personas = [...personas.values()].sort((a, b) => b.hechas - a.hechas)
  return r
}

/** Busca por cliente, teléfono, modelo, número del duplicado o del ticket */
export function coincideLlave(d: DuplicadoLlave, busqueda: string): boolean {
  const limpio = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const palabras = limpio(busqueda).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return true
  const texto = limpio([d.cliente_nombre, d.cliente_telefono?.replace(/\D/g, ''), d.cliente_telefono, d.nombre_modelo, `#${d.numero}`, d.ticket && `ticket #${d.ticket}`].filter(Boolean).join(' '))
  return palabras.every(p => texto.includes(p))
}

export interface VentaPorRegistrar { venta_id: string; ticket: number | null; fecha: string; cliente: string | null; producto_id: string; nombre: string; imagen_url: string | null; faltan: number }

/** Llaves vendidas que no tienen registrado su duplicado */
export function porRegistrar(
  vendidas: (Omit<VentaPorRegistrar, 'faltan'> & { cantidad: number })[],
  registradas: { venta_id: string | null; producto_id: string; cantidad: number }[],
): VentaPorRegistrar[] {
  const clave = (v: { venta_id: string | null; producto_id: string }) => `${v.venta_id}|${v.producto_id}`
  const juntas = new Map<string, VentaPorRegistrar>()
  for (const { cantidad, ...v } of vendidas) {
    const previa = juntas.get(clave(v))
    if (previa) previa.faltan += cantidad
    else juntas.set(clave(v), { ...v, faltan: cantidad })
  }
  for (const r of registradas) {
    const v = juntas.get(clave(r))
    if (v) v.faltan -= r.cantidad
  }
  return [...juntas.values()].filter(v => v.faltan > 0)
}
