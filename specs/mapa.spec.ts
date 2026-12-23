// Mapa del local: rutas legibles, geometría heredada, búsqueda y camino a pie desde la entrada.

import {
  alturaEnPalabras, anchoFrente, buscarUbicaciones, cajaCasilla, cajaUbicacion, caminoHasta, codigosDeFoto, codigoValido, cuelga, entradas,
  extremosEscalera, filtrosPorPalabra, huella, indexar, largoCamino, lugarCorto, mueblesDelTexto, pasosDelCamino, puntoFrente, puntoPartida, rutaUbicacion,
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
  rotacion: 0, orden: 0, frente: null, cuerpo: null, color: null, forma: null, columnas: 1, descripcion: null, foto: null, es_partida: false, activo: true, ...o,
})
const ubicaciones: Ubicacion[] = [
  ub({ id: 'z1', codigo: 'ALM-A', nombre: 'Almacén pasillo A', tipo: 'zona', x: 0, y: 1, ancho: 3, fondo: 5 }),
  ub({ id: 'm1', codigo: 'ALM-A-E01', nombre: 'Estante 1', tipo: 'estante', padre_id: 'z1', x: 0.1, y: 2, ancho: 0.5, fondo: 2, alto: 2.2, frente: 'derecha' }),
  ub({ id: 'n2', codigo: 'ALM-A-E01-N2', nombre: 'Nivel 2', tipo: 'nivel', padre_id: 'm1', z: 0.5, alto: 0.4, columnas: 4, forma: 'gavetas', orden: 2 }),
  ub({ id: 'c1', codigo: 'ALM-A-E01-N2-C1', nombre: 'Gaveta 1', tipo: 'casilla', padre_id: 'n2', orden: 1 }),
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
    expect(textoUbicaciones(['r1', 'n2'], porId)).toBe('ALM-A-E01-N2 Estante 1, nivel 2 / B2-R01 Rack 1')
    expect(textoUbicaciones(['c1'], porId)).toBe('ALM-A-E01-N2-C1 Estante 1, nivel 2, gaveta 1')
    expect(lugarCorto(porId.get('z1')!, porId)).toBe('Almacén pasillo A')
    expect(textoUbicaciones([], porId)).toBeNull()
  })

  it('busca por código o por palabras de la ruta, sin tildes', () => {
    expect(buscarUbicaciones('alm-a-e01', ubicaciones, porId).map(u => u.id)).toEqual(['m1', 'n2', 'c1'])
    expect(buscarUbicaciones('almacen pasillo gaveta', ubicaciones, porId).map(u => u.id)).toEqual(['c1'])
    expect(buscarUbicaciones('ALM-A-E01-N2-C1', ubicaciones, porId)[0].id).toBe('c1')
    expect(buscarUbicaciones('bodega rack', ubicaciones, porId).map(u => u.id)).toEqual(['r1'])
    expect(buscarUbicaciones('  ', ubicaciones, porId)).toEqual([])
  })

  it('del texto del producto saca los muebles, para filtrar el conteo', () => {
    expect(mueblesDelTexto(textoUbicaciones(['r1', 'c1'], porId))).toEqual(['ALM-A-E01 Estante 1', 'B2-R01 Rack 1'])
    expect(mueblesDelTexto('ALM-E-E01-N3 Estante 1 - Tornillos, tuercas y nivel, nivel 3')).toEqual(['ALM-E-E01 Estante 1 - Tornillos, tuercas y nivel'])
    expect(mueblesDelTexto('Vitrina de la entrada')).toEqual(['Vitrina de la entrada'])
    expect(mueblesDelTexto(null)).toEqual([])
  })

  it('dice la altura en palabras', () => {
    expect(alturaEnPalabras(0.05, 0.2)).toContain('junto al piso')
    expect(alturaEnPalabras(1.25, 0.2)).toContain('pecho')
    expect(alturaEnPalabras(2, 0.4)).toContain('escalera')
  })
})

describe('Mapa: geometría', () => {
  it('la casilla 1 queda a la izquierda de quien mira el mueble, mire a donde mire', () => {
    const m = { x: 1, y: 2, ancho: 2, fondo: 0.4 }
    expect(cajaCasilla({ ...m, frente: 'fachada' }, 1, 4)).toEqual({ x: 1, y: 2, ancho: 0.5, fondo: 0.4 })
    expect(cajaCasilla({ ...m, frente: 'fondo' }, 1, 4)).toEqual({ x: 2.5, y: 2, ancho: 0.5, fondo: 0.4 })
    const l = { x: 0, y: 2, ancho: 0.4, fondo: 2 }
    expect(cajaCasilla({ ...l, frente: 'derecha' }, 1, 4)).toEqual({ x: 0, y: 2, ancho: 0.4, fondo: 0.5 })
    expect(cajaCasilla({ ...l, frente: 'izquierda' }, 1, 4)).toEqual({ x: 0, y: 3.5, ancho: 0.4, fondo: 0.5 })
    expect(anchoFrente({ ancho: 0.4, fondo: 2, frente: 'izquierda' })).toBe(2)
  })

  it('una casilla toma su parte del mueble y la altura de su nivel', () => {
    expect(cajaUbicacion(porId.get('c1')!, porId)).toEqual({ x: 0.1, y: 2, ancho: 0.5, fondo: 0.5, rotacion: 0, z: 0.5, alto: 0.4 })
  })

  it('un nivel toma el rectángulo de su mueble y su propia altura', () => {
    expect(cajaUbicacion(porId.get('n2')!, porId)).toEqual({ x: 0.1, y: 2, ancho: 0.5, fondo: 2, rotacion: 0, z: 0.5, alto: 0.4 })
  })

  it('girar 90° intercambia ancho y fondo sobre el centro', () => {
    expect(huella({ x: 0, y: 0, ancho: 2, fondo: 0.5, rotacion: 90 })).toEqual({ x1: 0.75, y1: -0.75, x2: 1.25, y2: 1.25 })
    expect(huella({ x: 0, y: 0, ancho: 2, fondo: 0.5, rotacion: 180 })).toEqual({ x1: 0, y1: 0, x2: 2, y2: 0.5 })
  })
})

describe('Mapa: camino a pie', () => {
  it('sale de las puertas a la calle', () => {
    expect(entradas(plantas, estructura)).toEqual([{ planta_id: 'P1', punto: { x: 5, y: 0.1 }, nombre: 'Entrada principal' }])
    expect(entradas(plantas, []).length).toBe(1)
  })

  it('termina frente al mueble, no detrás', () => {
    const camino = caminoHasta(porId.get('c1')!, plantas, estructura, ubicaciones, porId)!
    const fin = camino[0].puntos.at(-1)!, frente = puntoFrente(porId.get('c1')!, porId)!
    expect(frente.x).toBeCloseTo(1.05, 5)
    expect(Math.hypot(fin.x - frente.x, fin.y - frente.y)).toBeLessThan(0.15)
  })

  it('una puerta abre el muro y el paso se nombra', () => {
    const conPuerta = [...estructura, est({ id: 'p2', planta_id: 'P1', tipo: 'puerta', nombre: 'Puerta de la mitad', x: 3, y: 6, ancho: 0.8, fondo: 0.2 })]
    const camino = caminoHasta(porId.get('m2')!, plantas, conPuerta, ubicaciones, porId)!
    expect(pasosDelCamino(camino, conPuerta)).toEqual(['Entrada principal', 'Puerta de la mitad'])
    expect(largoCamino(camino[0].puntos)).toBeLessThan(largoCamino(caminoHasta(porId.get('m2')!, plantas, estructura, ubicaciones, porId)![0].puntos))
  })

  it('sale del punto de partida del mapa, o de la ubicación que se elija', () => {
    const lista = ubicaciones.map(u => (u.id === 'm1' ? { ...u, es_partida: true } : u)), ids = indexar(lista)
    expect(puntoPartida(lista)?.id).toBe('m1')
    expect(puntoPartida(ubicaciones)).toBeNull()
    const cerca = (p: { x: number; y: number }, u: Ubicacion) => { const f = puntoFrente(u, ids)!; return Math.hypot(p.x - f.x, p.y - f.y) }
    const deFabrica = caminoHasta(ids.get('m2')!, plantas, estructura, lista, ids)!
    expect(cerca(deFabrica[0].puntos[0], ids.get('m1')!)).toBeLessThan(0.15)
    const alReves = caminoHasta(ids.get('m1')!, plantas, estructura, lista, ids, ids.get('m2'))!
    expect(cerca(alReves[0].puntos[0], ids.get('m2')!)).toBeLessThan(0.8)
    expect(cerca(alReves[0].puntos.at(-1)!, ids.get('m1')!)).toBeLessThan(0.15)
  })

  it('desde el piso 2 baja la escalera, y para cruzar el piso 2 dividido baja y vuelve a subir', () => {
    const baja = caminoHasta(porId.get('m1')!, plantas, estructura, ubicaciones, porId, porId.get('r1'))!
    expect(baja.map(t => [t.planta_id, t.sube])).toEqual([['P2', false], ['P1', undefined]])
    expect(pasosDelCamino(baja, estructura)).toEqual(['baja por escalera'])
    const dos = [...estructura,
      est({ id: 'e4', planta_id: 'P1', tipo: 'escalera', nombre: 'Escalera de servicio', x: 0.5, y: 3.5, ancho: 0.9, fondo: 2, destino_planta_id: 'P2' }),
      est({ id: 'e5', planta_id: 'P2', tipo: 'muro', x: 5, y: 0, ancho: 0.2, fondo: 12 })]
    const otro = ub({ id: 'r2', codigo: 'B2-R02', nombre: 'Rack 2', tipo: 'rack', planta_id: 'P2', x: 7, y: 2, ancho: 1, fondo: 0.5, alto: 2, frente: 'fondo' })
    const lista = [...ubicaciones, otro]
    const cruza = caminoHasta(otro, plantas, dos, lista, indexar(lista), porId.get('r1'))!
    expect(cruza.map(t => t.planta_id)).toEqual(['P2', 'P1', 'P2'])
    expect(pasosDelCamino(cruza, dos)).toEqual(['baja por escalera de servicio', 'sube por escalera'])
  })

  it('por debajo de lo que cuelga sí se pasa', () => {
    const panel = ub({ id: 'k1', codigo: 'ALM-A-K01', nombre: 'Canasta', tipo: 'canasta', x: 0, y: 3, ancho: 10.5, fondo: 0.4, alto: 2.6, frente: 'fachada' })
    const alto = ub({ id: 'k1n', codigo: 'ALM-A-K01-N1', nombre: 'Nivel 1', tipo: 'nivel', padre_id: 'k1', z: 2, alto: 0.4 })
    expect(cuelga(panel, [alto])).toBeTrue()
    const con = (z: number) => { const l = [...ubicaciones, panel, { ...alto, z }]; return caminoHasta(porId.get('m2')!, plantas, estructura, l, indexar(l)) }
    expect(con(2)).not.toBeNull()
    expect(con(0.1)).toBeNull()
  })

  it('con dos escaleras toma la que llega al lado correcto', () => {
    const dos = [...estructura,
      est({ id: 'e4', planta_id: 'P1', tipo: 'escalera', nombre: 'Escalera de servicio', x: 0.5, y: 3.5, ancho: 0.9, fondo: 2, destino_planta_id: 'P2' }),
      // En el piso 2 un muro separa las dos llegadas
      est({ id: 'e5', planta_id: 'P2', tipo: 'muro', x: 5, y: 0, ancho: 0.2, fondo: 12 })]
    const camino = caminoHasta(porId.get('r1')!, plantas, dos, ubicaciones, porId)!
    expect(camino[0].escalera).toBe('Escalera de servicio')
    expect(extremosEscalera(dos[3]).cima).toEqual({ x: 0.95, y: 5.75 })
    expect(caminoHasta(porId.get('r1')!, plantas, dos.filter(e => e.id !== 'e4'), ubicaciones, porId)).toBeNull()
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

  it('saca los códigos del nombre de una foto', () => {
    expect(codigosDeFoto('0157_ALM-B-E01_ALM-B-E02.jpg')).toEqual(['ALM-B-E01', 'ALM-B-E02'])
    expect(codigosDeFoto('alm-e-e03 alm-e-e03.jpeg')).toEqual(['ALM-E-E03'])
    expect(codigosDeFoto('IMG_20261221_101500.jpg')).toEqual([])
  })

  it('sin escalera hacia esa planta no inventa camino', () => {
    const sinEscalera = estructura.filter(e => e.tipo !== 'escalera')
    expect(caminoHasta(porId.get('r1')!, plantas, sinEscalera, ubicaciones, porId)).toBeNull()
  })

  it('busca productos palabra por palabra, también en la medida', () => {
    const f = filtrosPorPalabra('candado  40')
    expect(f.length).toBe(2)
    expect(f[1]).toContain('unidad_medida.ilike.%40%')
    expect(filtrosPorPalabra(' "\\ ')).toEqual([])
  })
})
