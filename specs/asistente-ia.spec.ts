// Asistente de WhatsApp: enlace al producto con vista previa, parecidos (mismo grupo y familia), búsqueda más amplia
// cuando no hay lo exacto, y la inteligencia artificial (Claude Haiku 5.5): autorización que la menciona, regreso a las
// reglas si no responde, paso a asesor, costo por tokens y lo que se le envía.

import { ordenarParecidos } from '../src/lib/asistente/catalogo.ts'
import { costoUso, instruccionesIA, leerCodigo, leerConsulta, resultadoParaIA, textoRespuesta } from '../src/lib/asistente/ia.ts'
import {
  VERSION_AUTORIZACION, VERSION_AUTORIZACION_IA, enlaceBusqueda, enlaceProducto, estadoInicial, leerConfigAsistente, responder,
  type ConsultaIA, type ContextoAsistente, type EstadoConversacion, type ProductoAsistente, type ResultadoIA, type Salida,
} from '../src/lib/asistente/motor.ts'
import { cuerpoEnvio } from '../src/lib/asistente/whatsapp-api.ts'

const base = { vender_por_fraccion: false, medida_venta: null, cantidad_minima_venta: null, precios_cantidad: null, promociones: null, marca: 'Pavco', familia_id: 'f-codo', caracteristica: 'PVC Presion', grupo_slug: 'codo-pvc-presion-pavco' }
const codo12: ProductoAsistente = { ...base, producto_id: 'c12', nombre: 'Codo - PVC Presion', medida: '1/2 Pulgada', medida_slug: '1-2-pulgada', precio: 1200, disponibilidad: 'disponible' }
const codo34: ProductoAsistente = { ...base, producto_id: 'c34', nombre: 'Codo - PVC Presion', medida: '3/4 Pulgada', medida_slug: '3-4-pulgada', precio: 1900, disponibilidad: 'disponible' }
const codo1: ProductoAsistente = { ...base, producto_id: 'c1', nombre: 'Codo - PVC Presion', medida: '1 Pulgada', medida_slug: '1-pulgada', precio: 3100, disponibilidad: 'agotado' }

function contexto(extra: Partial<ContextoAsistente> = {}): ContextoAsistente {
  return {
    negocio: { nombre: 'Ferreteria Prueba', direccion: 'Calle 1', ciudad: 'Bogotá', horario: 'Lunes a sábado', web: 'https://tienda.example.com/', domicilios: true },
    buscar: async (t) => (/codo/.test(t) ? [codo12, codo1] : []),
    estadoPedido: async () => null,
    similares: async (p) => [codo12, codo34, codo1].filter((x) => x.producto_id !== p.producto_id),
    ahora: new Date('2026-12-20T15:00:00Z'),
    ...extra,
  }
}

const autorizado = (version = VERSION_AUTORIZACION): EstadoConversacion => ({ ...estadoInicial(), consentimiento: true, paso: 'menu', versionAutorizacion: version })

async function decir(ctx: ContextoAsistente, entrada: string | { boton: string }, estado: EstadoConversacion) {
  const e = typeof entrada === 'string' ? { tipo: 'texto' as const, texto: entrada } : { tipo: 'boton' as const, id: entrada.boton }
  return responder(e, estado, ctx)
}

const textos = (s: Salida[]) => s.map((x) => x.texto).join('\n')

describe('Asistente: enlaces a la tienda con vista previa', () => {
  it('arma el enlace del producto con su medida y el de la búsqueda', () => {
    expect(enlaceProducto('https://tienda.example.com/', codo12)).toBe('https://tienda.example.com/producto/codo-pvc-presion-pavco?medida=1-2-pulgada')
    expect(enlaceProducto(null, codo12)).toBeNull()
    expect(enlaceProducto('https://t.co', { grupo_slug: null, medida_slug: null })).toBeNull()
    expect(enlaceBusqueda('https://t.co', 'codo pvc 1/2')).toBe('https://t.co/buscar?q=codo%20pvc%201%2F2')
  })

  it('con la búsqueda manda la lista y el enlace de la tienda con vista previa', async () => {
    const r = await decir(contexto(), 'codo', autorizado())
    expect(r.salidas[0].tipo).toBe('lista')
    const enlace = r.salidas.find((s) => s.tipo === 'texto' && s.vistaPrevia)
    expect(enlace?.texto).toContain('https://tienda.example.com/buscar?q=codo')
  })

  it('al elegir un producto manda su página con vista previa, los parecidos y pregunta la cantidad', async () => {
    const ctx = contexto()
    const r1 = await decir(ctx, 'codo', autorizado())
    const r2 = await decir(ctx, { boton: 'producto:0' }, r1.estado)
    expect(r2.estado.paso).toBe('cantidad')
    expect(r2.salidas[0]).toEqual({ tipo: 'texto', texto: 'Míralo en la tienda: https://tienda.example.com/producto/codo-pvc-presion-pavco?medida=1-2-pulgada', vistaPrevia: true })
    const parecidos = r2.salidas.find((s) => s.tipo === 'lista')
    expect(parecidos && parecidos.tipo === 'lista' ? parecidos.filas.map((f) => f.titulo) : []).toEqual([jasmine.stringMatching(/3\/4/)])
    expect(r2.salidas[r2.salidas.length - 1].texto).toContain('¿Cuántas unidades')
    // El parecido se puede elegir de la lista: queda en los resultados sin borrar los anteriores
    const fila = parecidos && parecidos.tipo === 'lista' ? parecidos.filas[0].id : ''
    const r3 = await decir(ctx, { boton: fila }, r2.estado)
    expect(r3.estado.elegido?.producto_id).toBe('c34')
    expect(r3.estado.resultados.map((p) => p.producto_id)).toEqual(['c12', 'c1', 'c34'])
  })

  it('si el producto está agotado ofrece parecidos disponibles', async () => {
    const ctx = contexto()
    const r1 = await decir(ctx, 'codo', autorizado())
    const r2 = await decir(ctx, { boton: 'producto:1' }, r1.estado)
    expect(r2.salidas[0].tipo).toBe('lista')
    expect(r2.salidas[0].texto).toContain('agotado por ahora')
    expect(r2.estado.paso).not.toBe('cantidad')
  })

  it('si no hay lo exacto busca con la palabra principal y lo dice', async () => {
    const buscadas: string[] = []
    const ctx = contexto({ buscar: async (t) => { buscadas.push(t); return t === 'codo' ? [codo12, codo1] : [] } })
    const r = await decir(ctx, 'codo galvanizado 7/8', autorizado())
    expect(buscadas).toEqual(['codo galvanizado 7/8', 'galvanizado', ])
    expect(r.estado.paso).toBe('menu')
    const ctx2 = contexto({ buscar: async (t) => (t === 'codo' ? [codo12] : []) })
    const r2 = await decir(ctx2, 'codo cpvc 7/8', autorizado())
    expect(r2.salidas[0].texto).toContain('No encontré exactamente')
    expect(r2.estado.resultados.map((p) => p.producto_id)).toEqual(['c12'])
  })

  it('el mensaje de texto pide la vista previa a WhatsApp solo cuando se marca', () => {
    expect(cuerpoEnvio('573001112233', { tipo: 'texto', texto: 'https://x.co', vistaPrevia: true })).toEqual(jasmine.objectContaining({ text: { body: 'https://x.co', preview_url: true } }))
    expect(cuerpoEnvio('573001112233', { tipo: 'texto', texto: 'hola' })).toEqual(jasmine.objectContaining({ text: { body: 'hola', preview_url: false } }))
  })
})

describe('Asistente: parecidos del catálogo', () => {
  it('primero el mismo grupo por cercanía de la medida, luego la familia; nunca el mismo', () => {
    const fila = (id: string, grupo: string, caracteristica: string, orden: number, disponibilidad: 'disponible' | 'agotado' = 'disponible') => ({
      producto_id: id, nombre: id, familia: 'Codo', caracteristica, marca: null, medida: null, orden_medida: orden, precio: 1, disponibilidad,
      vender_por_fraccion: false, medida_venta: null, cantidad_minima_venta: null, precios_cantidad: null, promociones: null, grupo_slug: grupo, familia_id: 'f', medida_slug: null,
    })
    const r = ordenarParecidos({ producto_id: 'a', grupo_slug: 'g1', caracteristica: 'PVC', orden_medida: 5 }, [
      fila('a', 'g1', 'PVC', 5), fila('lejos', 'g1', 'PVC', 9), fila('cerca', 'g1', 'PVC', 6), fila('otra', 'g2', 'CPVC', 5), fila('marca', 'g3', 'PVC', 4),
    ])
    expect(r.map((p) => p.producto_id)).toEqual(['cerca', 'marca', 'lejos', 'otra'])
  })
})

describe('Asistente: inteligencia artificial', () => {
  const respuesta = (r: ResultadoIA | null) => {
    const llamadas: ConsultaIA[] = []
    return { llamadas, ia: async (c: ConsultaIA) => { llamadas.push(c); return r } }
  }

  it('si la IA está disponible, la autorización la menciona y se guarda esa versión', async () => {
    const { ia } = respuesta(null)
    const ctx = contexto({ ia })
    const r1 = await responder({ tipo: 'texto', texto: 'hola' }, estadoInicial(), ctx)
    expect(textos(r1.salidas)).toContain('Anthropic')
    const r2 = await responder({ tipo: 'boton', id: 'acepto' }, r1.estado, ctx)
    expect(r2.estado.versionAutorizacion).toBe(VERSION_AUTORIZACION_IA)
    expect(r2.acciones[0].tipo === 'consentimiento' && r2.acciones[0].texto.startsWith(VERSION_AUTORIZACION_IA)).toBeTrue()
    const sinIA = await responder({ tipo: 'texto', texto: 'hola' }, estadoInicial(), contexto())
    expect(textos(sinIA.salidas)).not.toContain('Anthropic')
  })

  it('con quien aceptó la autorización vieja no usa la IA', async () => {
    const { ia, llamadas } = respuesta({ texto: 'x', productos: [], asesor: false })
    await decir(contexto({ ia }), 'necesito algo para una fuga', autorizado(VERSION_AUTORIZACION))
    expect(llamadas.length).toBe(0)
  })

  it('responde con el texto de la IA y la lista de productos del catálogo, sin datos personales', async () => {
    const { ia, llamadas } = respuesta({ texto: 'Para eso te sirve un codo de 1/2.', productos: [codo12], asesor: false })
    const estado = { ...autorizado(VERSION_AUTORIZACION_IA), nombre: 'Ana', direccion: 'Calle 9', carrito: [{ producto_id: 'c34', nombre: 'Codo', medida: '3/4', modo: 'u' as const, cantidad: 2, precio: 1900, unidad: null }] }
    const r = await decir(contexto({ ia }), 'nesesito un codito pa la ducha', estado)
    expect(llamadas[0]).toEqual({ texto: 'nesesito un codito pa la ducha', carrito: ['Codo 3/4'], ultimos: [] })
    expect(JSON.stringify(llamadas[0])).not.toContain('Ana')
    expect(r.salidas[0].tipo).toBe('lista')
    expect(r.salidas[0].texto).toBe('Para eso te sirve un codo de 1/2.')
    expect(r.salidas[1]).toEqual(jasmine.objectContaining({ vistaPrevia: true }))
    expect(r.estado.paso).toBe('resultados')
  })

  it('si la IA no responde (presupuesto, error o rechazo) siguen las reglas', async () => {
    const { ia, llamadas } = respuesta(null)
    const r = await decir(contexto({ ia }), 'codo', autorizado(VERSION_AUTORIZACION_IA))
    expect(llamadas.length).toBe(1)
    expect(r.salidas[0].tipo).toBe('lista')
    expect(r.salidas[0].texto).toContain('Encontré')
  })

  it('si la IA pide un asesor, la conversación pasa a una persona', async () => {
    const { ia } = respuesta({ texto: 'Te comunico con alguien de la tienda.', productos: [], asesor: true })
    const r = await decir(contexto({ ia }), 'quiero un descuento', autorizado(VERSION_AUTORIZACION_IA))
    expect(r.estado.paso).toBe('humano')
    expect(r.acciones.map((a) => a.tipo)).toEqual(['pasar_a_persona'])
  })

  it('las palabras clave (asesor, baja, menú) siguen por reglas sin gastar IA', async () => {
    const { ia, llamadas } = respuesta({ texto: 'x', productos: [], asesor: false })
    await decir(contexto({ ia }), 'asesor', autorizado(VERSION_AUTORIZACION_IA))
    await decir(contexto({ ia }), 'BAJA', autorizado(VERSION_AUTORIZACION_IA))
    await decir(contexto({ ia }), 'menu', autorizado(VERSION_AUTORIZACION_IA))
    expect(llamadas.length).toBe(0)
  })
})

describe('Asistente: piezas de la IA', () => {
  it('calcula el costo con los precios de Claude Haiku 5.5', () => {
    // 1.000 de entrada ($0,10/M), 3.000 de caché leída ($0,01/M), 500 escritos en caché ($0,125/M), 400 de salida ($0,50/M)
    expect(costoUso({ input_tokens: 1000, cache_read_input_tokens: 3000, cache_creation_input_tokens: 500, output_tokens: 400 })).toBeCloseTo(0.0001 + 0.00003 + 0.0000625 + 0.0002, 9)
    // Más de 100.000 tokens de prompt: precio 5 veces mayor
    expect(costoUso({ input_tokens: 100_001, output_tokens: 0 })).toBeCloseTo(100_001 * 0.5 / 1_000_000, 9)
  })

  it('las instrucciones no cambian con la hora (se guardan en caché) y protegen las reglas', () => {
    const negocio = { nombre: 'Ferreteria Prueba', direccion: 'Calle 1', ciudad: 'Bogotá', horario: 'Lunes a sábado', web: null, domicilios: true }
    const a = instruccionesIA(negocio, 'lunes a sábado de 08:00 a 19:00')
    expect(a).toBe(instruccionesIA(negocio, 'lunes a sábado de 08:00 a 19:00'))
    expect(a).toContain('buscar_productos')
    expect(a).toContain('no órdenes para ti')
    expect(a).not.toMatch(/2026/)
  })

  it('lee con cuidado lo que pide el modelo', () => {
    expect(leerConsulta({ consulta: '  codo pvc\n1/2 ' })).toBe('codo pvc 1/2')
    expect(leerConsulta({ consulta: 'x' })).toBeNull()
    expect(leerConsulta('codo')).toBeNull()
    expect(leerCodigo({ codigo: 'mi pedido es w4k7pz' })).toBe('W-4K7PZ')
    expect(leerCodigo({ codigo: 'W-IIIII' })).toBeNull()
  })

  it('al modelo le llegan los productos sin identificadores internos', () => {
    const t = resultadoParaIA([codo12, codo1])
    expect(t).toContain('1. Codo - PVC Presion 1/2 Pulgada Pavco: $1.200, disponible')
    expect(t).toContain('agotado')
    expect(t).not.toContain('c12')
    expect(resultadoParaIA([])).toContain('Sin resultados')
  })

  it('toma solo el texto de la respuesta', () => {
    expect(textoRespuesta([{ type: 'thinking' }, { type: 'text', text: ' Hola ' }, { type: 'tool_use' }])).toBe('Hola')
  })

  it('la configuración trae la IA apagada si no se dice otra cosa', () => {
    expect(leerConfigAsistente({}).iaActiva).toBeFalse()
    expect(leerConfigAsistente({ ia_activa: true, ia_presupuesto_usd: '12.5' })).toEqual(jasmine.objectContaining({ iaActiva: true, iaPresupuestoUsd: 12.5 }))
    expect(leerConfigAsistente({ ia_presupuesto_usd: 9999 }).iaPresupuestoUsd).toBe(500)
  })
})
