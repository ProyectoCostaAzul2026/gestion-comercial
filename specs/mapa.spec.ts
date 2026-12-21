// Mapa del local: rutas legibles, geometría heredada, búsqueda y camino a pie desde la entrada.

import {
  buscarUbicaciones, cajaUbicacion, caminoHasta, codigoValido, huella, indexar, largoCamino, puntoEntrada, rutaUbicacion,
  textoUbicaciones, type Estructura, type Planta, type Ubicacion,
} from '../src/lib/mapa.ts'

const plantas: Planta[] = [
  { id: 'P1', nombre: 'Piso 1', nivel: 0, ancho_m: 10.5, fondo_m: 12, altura_m: 3 },
  { id: 'P2', nombre: 'Piso 2', nivel: 1, ancho_m: 10.5, fondo_m: 12, altura_m: 2.6 },
]
const est = (o: Partial<Estructura> & Pick<Estructura, 'id' | 'planta_id' | 'tipo' | 'x' | 'y' | 'ancho' | 'fondo'>): Estructura =>
  ({ nombre: null, alto: 3, rotacion: 0, destino_planta_id: null, ...o })
const estructura: Estructura[] = [
  est({ id: 'e1', planta_id: 'P1', tipo: 'puerta', nombre: 'Entrada principal', x: 4, y: 0, ancho: 2, fondo: 0.2 }),
  est({ id: 'e2', planta_id: 'P1', tipo: 'escalera', nombre: 'Escalera', x: 9, y: 8, ancho: 1, fondo: 3, destino_planta_id: 'P2' }),
  // Un muro de lado a lado en el piso 1 con un paso de 1,5 m a la derecha
  est({ id: 'e3', planta_id: 'P1', tipo: 'muro', x: 0, y: 6, ancho: 7.5, fondo: 0.2 }),
]
const ub = (o: Partial<Ubicacion> & Pick<Ubicacion, 'id' | 'codigo' | 'nombre' | 'tipo'>): Ubicacion => ({
  area: 'almacen', planta_id: 'P1', padre_id: null, x: null, y: null, z: 0, ancho: null, fondo: null, alto: null,
  rotacion: 0, orden: 0, descripcion: null, activo: true, ...o,
})
const ubicaciones: Ubicacion[] = [
  ub({ id: 'z1', codigo: 'ALM-A', nombre: 'Almacén pasillo A', tipo: 'zona', x: 0, y: 1, ancho: 3, fondo: 5 }),
  ub({ id: 'm1', codigo: 'ALM-A-E01', nombre: 'Estante 1', tipo: 'estante', padre_id: 'z1', x: 0.1, y: 2, ancho: 0.5, fondo: 2, alto: 2.2 }),
  ub({ id: 'n2', codigo: 'ALM-A-E01-N2', nombre: 'Nivel 2', tipo: 'nivel', padre_id: 'm1', z: 0.5, alto: 0.4 }),
  ub({ id: 'z2', codigo: 'ALM-F', nombre: 'Almacén fondo', tipo: 'zona', x: 0, y: 6.2, ancho: 10.5, fondo: 5.8 }),
  ub({ id: 'm2', codigo: 'ALM-F-E01', nombre: 'Estante 1', tipo: 'estante', padre_id: 'z2', x: 2, y: 10, ancho: 2, fondo: 0.5, alto: 2 }),
  ub({ id: 'z3', codigo: 'B2', nombre: 'Bodega piso 2', tipo: 'zona', area: 'bodega', planta_id: 'P2', x: 0, y: 0, ancho: 10.5, fondo: 12 }),
  ub({ id: 'r1', codigo: 'B2-R01', nombre: 'Rack 1', tipo: 'rack', area: 'bodega', planta_id: 'P2', padre_id: 'z3', x: 1, y: 1, ancho: 2, fondo: 0.6, alto: 2 }),
]
const porId = indexar(ubicaciones)

describe('Mapa: códigos y rutas', () => {
  it('acepta el formato de la base y rechaza lo demás', () => {
    expect(codigoValido('ALM-A-E03-N2')).toBeTrue()
    expect(codigoValido('B2')).toBeTrue()
    expect(codigoValido('alm-a')).toBeFalse()
    expect(codigoValido('ALMACEN-A')).toBeFalse()
    expect(codigoValido('ALM--A')).toBeFalse()
  })

  it('la ruta va de la zona al nivel, como en la base', () => {
    expect(rutaUbicacion(porId.get('n2')!, porId)).toBe('Almacén pasillo A › Estante 1 › Nivel 2')
  })

  it('el texto del producto pone primero el almacén y separa con barra', () => {
    expect(textoUbicaciones(['r1', 'n2'], porId)).toBe('Almacén pasillo A › Estante 1 › Nivel 2 / Bodega piso 2 › Rack 1')
    expect(textoUbicaciones([], porId)).toBeNull()
  })

  it('busca por código o por palabras de la ruta, sin tildes', () => {
    expect(buscarUbicaciones('alm-a-e01', ubicaciones, porId).map(u => u.id)).toEqual(['m1', 'n2'])
    expect(buscarUbicaciones('almacen pasillo nivel 2', ubicaciones, porId).map(u => u.id)).toEqual(['n2'])
    expect(buscarUbicaciones('bodega rack', ubicaciones, porId).map(u => u.id)).toEqual(['r1'])
    expect(buscarUbicaciones('  ', ubicaciones, porId)).toEqual([])
  })
})

describe('Mapa: geometría', () => {
  it('un nivel toma el rectángulo de su mueble y su propia altura', () => {
    expect(cajaUbicacion(porId.get('n2')!, porId)).toEqual({ x: 0.1, y: 2, ancho: 0.5, fondo: 2, rotacion: 0, z: 0.5, alto: 0.4 })
  })

  it('girar 90° intercambia ancho y fondo sobre el centro', () => {
    expect(huella({ x: 0, y: 0, ancho: 2, fondo: 0.5, rotacion: 90 })).toEqual({ x1: 0.75, y1: -0.75, x2: 1.25, y2: 1.25 })
    expect(huella({ x: 0, y: 0, ancho: 2, fondo: 0.5, rotacion: 180 })).toEqual({ x1: 0, y1: 0, x2: 2, y2: 0.5 })
  })
})

describe('Mapa: camino a pie', () => {
  it('sale de la puerta de entrada', () => {
    expect(puntoEntrada(plantas, estructura)).toEqual({ planta_id: 'P1', punto: { x: 5, y: 0.1 } })
  })

  it('llega al lado del mueble sin atravesarlo', () => {
    const camino = caminoHasta(porId.get('n2')!, plantas, estructura, ubicaciones, porId)!
    expect(camino.length).toBe(1)
    const ultimo = camino[0].puntos.at(-1)!
    const h = huella({ x: 0.1, y: 2, ancho: 0.5, fondo: 2, rotacion: 0 })
    const dentro = ultimo.x > h.x1 && ultimo.x < h.x2 && ultimo.y > h.y1 && ultimo.y < h.y2
    expect(dentro).toBeFalse()
    expect(Math.hypot(ultimo.x - 0.35, ultimo.y - 3)).toBeLessThan(0.8)
  })

  it('rodea el muro por el paso', () => {
    const camino = caminoHasta(porId.get('m2')!, plantas, estructura, ubicaciones, porId)!
    const puntos = camino[0].puntos
    // Cruza la línea del muro (y = 6) solo por el paso de la derecha (x > 7.5)
    for (let i = 1; i < puntos.length; i++) {
      const a = puntos[i - 1], b = puntos[i]
      if ((a.y - 6.1) * (b.y - 6.1) < 0) {
        const x = a.x + (b.x - a.x) * ((6.1 - a.y) / (b.y - a.y))
        expect(x).toBeGreaterThan(7.5)
      }
    }
    expect(largoCamino(puntos)).toBeGreaterThan(10)
  })

  it('a otra planta pasa por la escalera', () => {
    const camino = caminoHasta(porId.get('r1')!, plantas, estructura, ubicaciones, porId)!
    expect(camino.map(t => t.planta_id)).toEqual(['P1', 'P2'])
    const pie = camino[0].puntos.at(-1)!
    expect(pie.x).toBeGreaterThan(8.5)
    expect(pie.y).toBeGreaterThan(7.5)
  })

  it('sin escalera hacia esa planta no inventa camino', () => {
    const sinEscalera = estructura.filter(e => e.tipo !== 'escalera')
    expect(caminoHasta(porId.get('r1')!, plantas, sinEscalera, ubicaciones, porId)).toBeNull()
  })
})
