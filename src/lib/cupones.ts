// Cupones de descuento: reglas compartidas por la página de administración, caja y las pruebas.
// Las reglas de cobro las aplica la base (sql/cupones.sql); aquí solo se muestran y se revisan antes de enviar.

export type TipoCupon = 'codigo' | 'automatico'
export type DisparadorCupon = 'compra_mayor' | 'primera_compra' | 'registro' | 'instalar_app'

export const DISPARADORES: { valor: DisparadorCupon; texto: string; ayuda: string; disponible: boolean }[] = [
  { valor: 'compra_mayor', texto: 'Compra desde un valor', ayuda: 'Al terminar una venta desde el valor que escribas, caja le entrega un código para su próxima compra.', disponible: true },
  { valor: 'primera_compra', texto: 'Primera compra', ayuda: 'Al terminar la primera compra de un celular, caja le entrega un código para la siguiente.', disponible: true },
  { valor: 'registro', texto: 'Registrarse en la tienda', ayuda: 'No se entrega todavía: la tienda aún no tiene registro de clientes.', disponible: false },
  { valor: 'instalar_app', texto: 'Instalar la app', ayuda: 'No se entrega todavía: aún no hay app.', disponible: false },
]

export const textoDisparador = (d: string | null) => DISPARADORES.find(x => x.valor === d)?.texto ?? 'Automático'

/** Como lo guarda la base: mayúsculas, solo letras y números (quita espacios y guiones) */
export function normalizarCodigo(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Los códigos que entrega un cupón automático: CA y 8 letras o números, sin I ni O ni 0 ni 1 */
export const FORMA_EMITIDO = /^CA[2-9A-HJ-NP-Z]{8}$/

export function errorCodigo(codigo: string): string | null {
  const c = normalizarCodigo(codigo)
  if (c.length < 5 || c.length > 20) return 'El código debe tener de 5 a 20 letras o números'
  if (FORMA_EMITIDO.test(c)) return 'Ese código tiene la forma de los que se entregan solos. Usa otro'
  return null
}

/** CA2345ABCD → CA-2345-ABCD, para leerlo o dictarlo sin confundirse */
export function formatoEmitido(codigo: string): string {
  const c = normalizarCodigo(codigo)
  return FORMA_EMITIDO.test(c) ? `CA-${c.slice(2, 6)}-${c.slice(6)}` : c
}

/**
 * Porcentaje de descuento de una línea para que cobre el precio con cupón (o un poco menos, nunca más). Se redondea
 * hacia arriba en la sexta cifra decimal para que el total de la venta no suba $100 por un error de redondeo, y nunca
 * pasa del porcentaje del cupón ni del 10 %. Es la misma cuenta de validar_cupon_caja: ceil((1 − cupón / precio) × 10^8)
 * / 10^6, hecha en enteros (centavos) como numeric de Postgres. En coma flotante a veces quedaba una millonésima por
 * debajo (un producto de $11.450 con cupón de 4 %, $11.000, se cobraba $11.000,0000005 y la venta subía a $11.100).
 */
export function porcentajeLinea(precio: number, precioCupon: number, tope = 10): number {
  if (!(precio > 0) || !(precioCupon < precio)) return 0
  const p = BigInt(Math.round(precio * 100))
  const pc = BigInt(Math.round(Math.max(precioCupon, 0) * 100))
  const millonesimas = ((p - pc) * BigInt(100_000_000) + p - BigInt(1)) / p
  return Math.min(Number(millonesimas) / 1e6, tope, 10)
}

export type EstadoCupon = 'vigente' | 'programado' | 'vencido' | 'pausado' | 'agotado'

export function estadoCupon(c: { activo: boolean; desde: string | null; hasta: string | null; usos_max?: number | null },
  usos = 0, ahora = new Date()): EstadoCupon {
  if (!c.activo) return 'pausado'
  if (c.hasta && new Date(c.hasta) <= ahora) return 'vencido'
  if (c.desde && new Date(c.desde) > ahora) return 'programado'
  if (c.usos_max != null && usos >= c.usos_max) return 'agotado'
  return 'vigente'
}

export interface BorradorCupon {
  tipo: TipoCupon
  nombre: string
  codigo: string
  disparador: DisparadorCupon
  pct: string
  minimo: string
  monto: string
  dias: string
  usosMax: string
}

const numero = (s: string): number | null => {
  const t = s.trim().replace(/\./g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}
export { numero as numeroCupon }

/** Lo mismo que revisa guardar_cupon, para avisar antes de guardar */
export function erroresCupon(b: BorradorCupon, desde: string | null, hasta: string | null): string[] {
  const e: string[] = []
  if (!b.nombre.trim()) e.push('Escribe el nombre del cupón')
  const pct = numero(b.pct)
  if (pct == null || Number.isNaN(pct) || pct < 1 || pct > 10 || Math.round(pct * 10) !== pct * 10) e.push('El descuento va de 1 % a 10 %, con un decimal como máximo')
  const minimo = numero(b.minimo)
  if (minimo != null && (Number.isNaN(minimo) || minimo < 0)) e.push('Revisa la compra mínima')
  if (desde && hasta && new Date(hasta) <= new Date(desde)) e.push('La fecha final debe ser después de la inicial')
  if (b.tipo === 'codigo') {
    const ec = errorCodigo(b.codigo)
    if (ec) e.push(ec)
    const usos = numero(b.usosMax)
    if (usos != null && (Number.isNaN(usos) || usos < 1 || !Number.isInteger(usos))) e.push('Los usos deben ser un número entero desde 1, o vacío para no limitarlos')
  } else {
    if (b.disparador === 'compra_mayor') {
      const monto = numero(b.monto)
      if (monto == null || Number.isNaN(monto) || monto <= 0) e.push('Escribe desde qué valor de compra se entrega')
    }
    const dias = numero(b.dias)
    if (dias == null || Number.isNaN(dias) || dias < 1 || dias > 365 || !Number.isInteger(dias)) e.push('Escribe por cuántos días sirve cada cupón entregado (1 a 365)')
  }
  return e
}

export interface CuponEntregado {
  codigo: string
  nombre: string
  descripcion: string | null
  descuento_pct: number
  minimo_compra: number
  vence: string
  telefono: string
}

const pesosTexto = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

/** Mensaje para mandarle al cliente su cupón por WhatsApp (lo envía quien atiende, desde su teléfono) */
export function textoCuponWhatsApp(negocio: string, c: CuponEntregado): string {
  const vence = new Date(c.vence).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })
  return [
    `Hola, gracias por tu compra en ${negocio}.`,
    `Te regalamos un cupón de ${c.descuento_pct} % para tu próxima compra: ${c.codigo}`,
    c.minimo_compra > 0 ? `Sirve en compras desde ${pesosTexto(c.minimo_compra)}, hasta el ${vence}.` : `Sirve hasta el ${vence}.`,
    'Es solo para tu número de celular y se usa una vez. No aplica a productos en promoción, kits ni precios especiales.',
    c.descripcion ?? '',
  ].filter(Boolean).join('\n')
}

/** Lo que identifica las líneas a las que se aplicó un cupón: si cambia, el cupón se quita y se vuelve a aplicar */
export function firmaCupon(lineas: { producto_id: string; cantidad: number; es_fraccionado: boolean; precio_unitario: number }[], clienteId: string): string {
  return clienteId + '|' + lineas.map(l => `${l.producto_id}:${l.es_fraccionado ? 'f' : l.cantidad}:${l.precio_unitario}`).join(',')
}
