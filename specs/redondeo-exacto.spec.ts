// Los redondeos del navegador contra la cuenta exacta de la base (numeric de Postgres), en todos los precios múltiplos
// de $50 hasta $2.000.000 y todos los porcentajes de 1 % a 10 % con un decimal: 3.640.000 casos por regla. Una
// diferencia aquí es un precio que la pantalla muestra distinto de lo que cobra la base.
import { precioKit } from '@/lib/kits'
import { precioConPorcentaje } from '@/lib/promociones-precio'
import { precioListaConPorcentaje } from '@/lib/listas-precios'
import { porcentajeLinea } from '@/lib/cupones'
import { aCincuentaExacto } from './datos'

const PRECIO_MAXIMO = 2_000_000

/** Recorre todos los casos y devuelve los primeros que no coinciden */
function diferencias(regla: (precio: number, pct: number) => number, esperado: (precio: number, decimas: number) => number) {
  const fallas: string[] = []
  let total = 0
  for (let precio = 50; precio <= PRECIO_MAXIMO; precio += 50) {
    for (let decimas = 10; decimas <= 100; decimas++) {
      total++
      const a = regla(precio, decimas / 10)
      const e = esperado(precio, decimas)
      if (a !== e && fallas.length < 5) fallas.push(`$${precio} con ${decimas / 10} %: pantalla ${a}, base ${e}`)
    }
  }
  return { total, fallas }
}

describe('Redondeos iguales a los de la base', () => {
  it('promoción con porcentaje: hacia abajo a $50 (precio_promocion)', () => {
    const r = diferencias(precioConPorcentaje, (p, d) => aCincuentaExacto(p, d, 'abajo'))
    expect(r.total).toBe(3_640_000)
    expect(r.fallas).toEqual([])
  })

  it('lista con porcentaje: hacia abajo a $50 (precio_lista)', () => {
    expect(diferencias(precioListaConPorcentaje, (p, d) => aCincuentaExacto(p, d, 'abajo')).fallas).toEqual([])
  })

  it('kit completo y cupón: hacia arriba a $50 (precio_kit)', () => {
    const r = diferencias((p, pct) => precioKit(p, pct), (p, d) => {
      const exacto = aCincuentaExacto(p, d, 'arriba')
      return exacto >= p ? p : exacto
    })
    expect(r.fallas).toEqual([])
  })

  it('el porcentaje de una línea con cupón es el de validar_cupon_caja y nunca cobra más que el precio con cupón', () => {
    const fallas: string[] = []
    for (let precio = 50; precio <= PRECIO_MAXIMO; precio += 50) {
      for (let decimas = 10; decimas <= 100; decimas++) {
        const conCupon = aCincuentaExacto(precio, decimas, 'arriba')
        if (conCupon >= precio) continue
        const pct = porcentajeLinea(precio, conCupon, decimas / 10)
        // validar_cupon_caja: least(ceil((1 − cupón / precio) × 10^8) / 10^6, pct del cupón), exacto en enteros
        const p = BigInt(precio)
        const base = Math.min(Number((BigInt(precio - conCupon) * 100000000n + p - 1n) / p) / 1e6, decimas / 10)
        // registrar_venta: subtotal = precio − precio × pct / 100, contado en cienmillonésimas de peso para no perder nada
        const cobrado = BigInt(precio) * 100000000n - BigInt(precio) * BigInt(Math.round(pct * 1e6))
        const precioCupon = BigInt(conCupon) * 100000000n
        if ((pct !== base || cobrado > precioCupon) && fallas.length < 5) {
          fallas.push(`$${precio} con ${decimas / 10} %: pantalla ${pct} %, base ${base} %`)
        }
      }
    }
    expect(fallas).toEqual([])
  })
})
