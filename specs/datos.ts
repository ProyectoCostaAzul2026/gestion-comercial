// Datos compartidos por las specs. Son los productos de las pruebas SQL de la base (sql/pruebas_web/09_kits_descuento.sql
// y 10_cupones.sql), con IVA 19 % sobre el costo: si aquí un caso da distinto que allá, caja y base no cobran igual.

export interface ProductoPrueba {
  precioVenta: number
  costo: number
  tieneIva: boolean
  ivaIncluido: boolean
  porcentajeIva: number
}

const conIva = (precioVenta: number, costo: number): ProductoPrueba =>
  ({ precioVenta, costo, tieneIva: true, ivaIncluido: false, porcentajeIva: 19 })

/** Lámpara $25.000, costo $15.000: piso $17.850 */
export const LAMPARA = conIva(25000, 15000)
/** Cable $2.000 el metro, costo $1.200: piso $1.428; desde 10 metros, $1.700 */
export const CABLE = conIva(2000, 1200)
/** Caja octogonal $1.500, costo $1.150: piso $1.368,50 (con 10 % quedaría en $1.350, bajo el costo) */
export const CAJA = conIva(1500, 1150)
/** Pegante $9.000, costo $5.000: piso $5.950 */
export const PEGANTE = conIva(9000, 5000)

export const PISO = { lampara: 17850, cable: 1428, caja: 1368.5, pegante: 5950 }

export const TRAMOS_CABLE = [{ cantidad_minima: 10, precio_unitario: 1700 }]

/**
 * Cuenta exacta en enteros, como numeric de Postgres: precio × (1 − décimas / 1000), llevado a $50 hacia arriba o hacia
 * abajo. `decimas` es el porcentaje por 10 (8,5 % → 85). Sirve para comparar los redondeos del navegador con los de la
 * base sin el error de la coma flotante.
 */
export function aCincuentaExacto(precio: number, decimas: number, hacia: 'arriba' | 'abajo'): number {
  const numerador = BigInt(precio) * BigInt(1000 - decimas)
  const divisor = 50000n
  const cociente = hacia === 'arriba' ? (numerador + divisor - 1n) / divisor : numerador / divisor
  return Number(cociente) * 50
}
