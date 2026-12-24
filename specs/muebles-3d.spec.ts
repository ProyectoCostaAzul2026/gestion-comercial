import { armarMueble, coloresDescritos } from '@/lib/muebles-3d'
import { claseDe } from '@/lib/mercancia-3d'
import type { Cuerpo, FormaNivel, Ubicacion } from '@/lib/mapa'

const base = { area: 'almacen', planta_id: 'P1', x: 2, y: 3, z: 0, rotacion: 0, descripcion: null, foto: null, es_partida: false, activo: true, color: '#E3B505' }
const mueble = (cuerpo: Cuerpo, mas: Partial<Ubicacion> = {}) => ({ ...base, id: 'm', codigo: 'ALM-A-E01', nombre: 'Estante 1 - Tornillos', tipo: 'estante', padre_id: 'z', ancho: 1.2, fondo: 0.4, alto: 2, orden: 1, frente: 'fachada', cuerpo, forma: null, columnas: 1, ...mas }) as Ubicacion
const nivel = (orden: number, forma: FormaNivel, columnas = 4) => ({ ...base, id: `n${orden}`, codigo: `ALM-A-E01-N${orden}`, nombre: `Nivel ${orden}`, tipo: 'nivel', padre_id: 'm', ancho: null, fondo: null, z: 0.2 + (orden - 1) * 0.5, alto: 0.45, orden, frente: null, cuerpo: null, forma, columnas }) as Ubicacion

describe('Muebles en 3D', () => {
  it('lee de la descripción el color de los niveles y de los entrepaños', () => {
    const gavetas = coloresDescritos('Estantería negra; en el centro, tres filas de gavetas azules (N3 a N5)')
    expect([...gavetas.nivel.keys()]).toEqual([3, 4, 5])
    expect(gavetas.nivel.get(3)).toBe('#2456a6')
    expect(gavetas.entrepanos).toBeNull()
    expect(coloresDescritos('Estantería de ángulo gris con entrepaños rojos').entrepanos).toBe('#b9302a')
    const bandejas = coloresDescritos('Casillero verde oscuro (N1 a N5) con dos bandejas de madera encima (N6 y N7)')
    expect(bandejas.nivel.get(1)).toBe('#2c6b45')
    expect(bandejas.nivel.get(7)).toBe('#b98a5e')
    expect(coloresDescritos(null).nivel.size).toBe(0)
  })

  it('dibuja lo que guarda cada mueble y reparte las varias cosas por niveles', () => {
    expect(claseDe({ nombre: 'Estante 7 - Pinturas' }, 'entrepano')).toBe('latas')
    expect(claseDe({ nombre: 'Estante 1 - Pernos de 5/16 y milimétricos' }, 'casillas')).toBe('tornillos')
    expect([1, 2, 3].map(n => claseDe({ nombre: 'Estante 2 - Cerraduras, adhesivos y lubricantes' }, 'entrepano', n))).toEqual(['cajas', 'aerosoles', 'aerosoles'])
  })

  it('arma todos los cuerpos y formas sin salirse del sitio del mueble', () => {
    const cuerpos: Cuerpo[] = ['abierto', 'cerrado', 'vitrina', 'cajonera', 'gondola', 'mesa', 'panel', 'repisa', 'tubos', 'carretes', 'canasta', 'colgado', 'piso']
    const formas: FormaNivel[] = ['entrepano', 'casillas', 'gavetas', 'bandeja', 'cajones', 'vidrio', 'ganchos', 'tubos', 'carretes', 'canasta']
    for (const cuerpo of cuerpos) for (const forma of formas) for (const fino of [false, true]) {
      const { opaco } = armarMueble(mueble(cuerpo), [1, 2, 3].map(n => nivel(n, forma)), { fino })
      expect(opaco).withContext(`${cuerpo} ${forma}`).not.toBeNull()
      opaco!.computeBoundingBox()
      const { min, max } = opaco!.boundingBox!
      expect([min.x, min.y, min.z, max.x, max.y, max.z].every(Number.isFinite)).withContext(`${cuerpo} ${forma}`).toBeTrue()
      expect(min.x).withContext(`${cuerpo} ${forma}`).toBeGreaterThan(2 - 0.3)
      expect(max.x).withContext(`${cuerpo} ${forma}`).toBeLessThan(3.2 + 0.3)
      opaco!.dispose()
    }
  })

  it('siempre dibuja igual el mismo mueble y deja vacías las casillas sin productos', () => {
    const niveles = [1, 2, 3].map(n => nivel(n, 'casillas'))
    const puntos = (sinNada?: () => boolean) => Array.from(armarMueble(mueble('cerrado'), niveles, { sinNada }).opaco!.attributes.position.array)
    expect(puntos()).toEqual(puntos())
    expect(puntos(() => true).length).toBeLessThan(puntos().length)
  })
})
