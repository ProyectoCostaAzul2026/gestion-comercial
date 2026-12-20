// Asistente de WhatsApp: autorización de datos, búsqueda, cantidades (unidades y fracción), pedido para recoger y a
// domicilio, estado de un pedido, paso a una persona y baja; precios vigentes; firma de Meta, lectura de mensajes y
// límites de WhatsApp; búsqueda en el catálogo y fila del buzón.

import { filtrarCatalogo, palabrasBusqueda } from '../src/lib/asistente/catalogo.ts'
import {
  CONFIG_POR_DEFECTO, codigoPedido, enHorario, estadoInicial, leerCantidad, leerConfigAsistente, precioVigente, responder,
  textoAtencion, type ContextoAsistente, type EstadoConversacion, type ProductoAsistente, type Salida,
} from '../src/lib/asistente/motor.ts'
import { filaBuzon, nuevoCodigo } from '../src/lib/asistente/pedido.ts'
import { cuerpoEnvio, firmaValida, leerMensajes, telefonoLocal } from '../src/lib/asistente/whatsapp-api.ts'

const codo: ProductoAsistente = {
  producto_id: 'p1', nombre: 'Codo PVC Presion', medida: '1/2 Pulgada', marca: 'Pavco', precio: 1200, disponibilidad: 'disponible',
  vender_por_fraccion: false, medida_venta: null, cantidad_minima_venta: null, precios_cantidad: [{ desde: 10, precio: 1000 }], promociones: null,
}
const cable: ProductoAsistente = {
  producto_id: 'p2', nombre: 'Cable THHN 12', medida: '100 Metro', marca: 'Generica', precio: 2400, disponibilidad: 'pocas',
  vender_por_fraccion: true, medida_venta: 'metros', cantidad_minima_venta: 0.5, precios_cantidad: null, promociones: null,
}
const agotado: ProductoAsistente = { ...codo, producto_id: 'p3', nombre: 'Codo CPVC', disponibilidad: 'agotado' }

function contexto(extra: Partial<ContextoAsistente> = {}): ContextoAsistente & { pedidos: unknown[]; consultas: string[] } {
  const pedidos: unknown[] = []
  const consultas: string[] = []
  return {
    negocio: { nombre: 'Ferreteria Prueba', direccion: 'Calle 1 # 2-3', ciudad: 'Bogotá', horario: 'Lunes a sábado 7 a 6', web: 'https://tienda.example.com', domicilios: true },
    buscar: async (t) => (/codo/.test(t) ? [codo, agotado] : /cable/.test(t) ? [cable] : []),
    estadoPedido: async (c) => { consultas.push(c); return c === 'W-4K7PZ' ? { estado: 'listo', tipo: 'pedido', total: 15000 } : null },
    crearPedido: async (p) => { pedidos.push(p); return { ok: true, codigo: 'W-ABCDE' } },
    ahora: new Date('2026-12-17T15:00:00Z'),
    pedidos,
    consultas,
    ...extra,
  }
}

async function conversar(ctx: ContextoAsistente, pasos: (string | { boton: string } | { lat: number; lng: number })[], estado = estadoInicial()) {
  let e: EstadoConversacion = estado
  let ultimas: Salida[] = []
  const acciones: string[] = []
  for (const p of pasos) {
    const entrada = typeof p === 'string' ? { tipo: 'texto' as const, texto: p } : 'boton' in p ? { tipo: 'boton' as const, id: p.boton } : { tipo: 'ubicacion' as const, ...p }
    const r = await responder(entrada, e, ctx)
    e = r.estado
    ultimas = r.salidas
    acciones.push(...r.acciones.map((a) => a.tipo))
  }
  return { estado: e, salidas: ultimas, acciones, texto: ultimas.map((s) => s.texto).join('\n') }
}

const conAutorizacion = (): EstadoConversacion => ({ ...estadoInicial(), consentimiento: true, paso: 'menu' })

describe('Asistente de WhatsApp: conversación', () => {
  it('pide la autorización de datos antes de atender y la guarda al aceptar', async () => {
    const ctx = contexto()
    const r1 = await conversar(ctx, ['hola'])
    expect(r1.salidas[0].tipo).toBe('botones')
    expect(r1.texto).toContain('Ley 1581')
    expect(r1.acciones).toEqual([])
    const r2 = await conversar(ctx, [{ boton: 'acepto' }], r1.estado)
    expect(r2.acciones).toEqual(['consentimiento'])
    expect(r2.estado.consentimiento).toBeTrue()
    expect(r2.salidas[0].tipo).toBe('lista')
    const r3 = await conversar(ctx, [{ boton: 'no_acepto' }, 'codo'])
    expect(r3.estado.consentimiento).toBeFalse()
    expect(r3.texto).toContain('¿Aceptas?')
  })

  it('busca, agrega con el precio por cantidad y envía un pedido para recoger', async () => {
    const ctx = contexto()
    const r = await conversar(ctx, ['codo pvc', { boton: 'producto:0' }, '12', { boton: 'terminar' }, { boton: 'recoger' }, 'Ana Perez', { boton: 'confirmar' }], conAutorizacion())
    expect(ctx.pedidos.length).toBe(1)
    const pedido = ctx.pedidos[0] as { entrega: string; nombre: string; items: { cantidad: number; modo: string }[]; total_cliente: number }
    expect(pedido.entrega).toBe('recoger')
    expect(pedido.nombre).toBe('Ana Perez')
    expect(pedido.items).toEqual([{ producto_id: 'p1', modo: 'u', cantidad: 12, nombre: 'Codo PVC Presion 1/2 Pulgada' }] as never)
    expect(pedido.total_cliente).toBe(12000) // desde 10 unidades, $1.000 cada una
    expect(r.texto).toContain('W-ABCDE')
    expect(r.estado.carrito).toEqual([])
    expect(r.acciones).toContain('crear_pedido')
  })

  it('a domicilio pide la ubicación, la dirección con barrio y confirma', async () => {
    const ctx = contexto()
    const r = await conversar(ctx, ['cable', { boton: 'producto:0' }, '3,5', { boton: 'terminar' }, { boton: 'domicilio' }, 'aqui', { lat: 4.6, lng: -74.1 }, 'Calle 10 # 20-30', 'Calle 10 # 20-30, Kennedy', 'Beto'], conAutorizacion())
    expect(r.estado.paso).toBe('confirmar')
    expect(r.texto).toContain('A domicilio: Calle 10 # 20-30, Kennedy')
    expect(r.estado.ubicacion).toEqual({ lat: 4.6, lng: -74.1 })
    await conversar(ctx, [{ boton: 'confirmar' }], r.estado)
    const pedido = ctx.pedidos[0] as { items: { modo: string; cantidad: number }[]; barrio: string; ubicacion: unknown }
    expect(pedido.items[0].modo).toBe('f')
    expect(pedido.items[0].cantidad).toBe(3.5)
    expect(pedido.barrio).toBe('Kennedy')
  })

  it('revisa la cantidad: enteras por unidad, múltiplos del mínimo por fracción, y no deja pedir agotados', async () => {
    const ctx = contexto()
    const unidad = await conversar(ctx, ['codo', { boton: 'producto:0' }, '2,5'], conAutorizacion())
    expect(unidad.texto).toContain('unidades enteras')
    const fraccion = await conversar(ctx, ['cable', { boton: 'producto:0' }, '1.2'], conAutorizacion())
    expect(fraccion.texto).toContain('Se vende de 0.5 en 0.5')
    const sinStock = await conversar(ctx, ['codo', '2'], conAutorizacion())
    expect(sinStock.texto).toContain('agotado')
    expect(sinStock.estado.elegido).toBeNull()
  })

  it('responde el estado de un pedido solo con su código', async () => {
    const ctx = contexto()
    const r = await conversar(ctx, ['cómo va mi pedido w-4k7pz?'], conAutorizacion())
    expect(ctx.consultas).toEqual(['W-4K7PZ'])
    expect(r.texto).toContain('listo para entregar')
    const otro = await conversar(ctx, [{ boton: 'estado' }, 'W-ZZZZZ'], conAutorizacion())
    expect(otro.texto).toContain('No encontré el pedido W-ZZZZZ')
  })

  it('pasa a una persona y calla hasta que se pide el menú o pasa el tiempo', async () => {
    const ctx = contexto()
    const r1 = await conversar(ctx, ['quiero hablar con un asesor'], conAutorizacion())
    expect(r1.acciones).toEqual(['pasar_a_persona'])
    const callado = await conversar(ctx, ['hola?'], r1.estado)
    expect(callado.salidas).toEqual([])
    const vuelve = await conversar(ctx, ['menu'], r1.estado)
    expect(vuelve.estado.paso).toBe('menu')
    const despues = await conversar({ ...ctx, ahora: new Date('2026-12-18T15:00:00Z') }, ['codo'], r1.estado)
    // La lista y, debajo, el enlace de la búsqueda en la tienda (con vista previa)
    expect(despues.salidas.map((s) => s.tipo)).toEqual(['lista', 'texto'])
  })

  it('con BAJA no vuelve a escribir', async () => {
    const ctx = contexto()
    const r = await conversar(ctx, ['BAJA'], conAutorizacion())
    expect(r.acciones).toEqual(['baja'])
    const despues = await conversar(ctx, ['hola', 'menu'], r.estado)
    expect(despues.salidas).toEqual([])
    expect(despues.acciones).toEqual([])
  })

  it('lo que no reconoce lo busca y avisa si no hay resultados', async () => {
    const r = await conversar(contexto(), ['tornillo inexistente'], conAutorizacion())
    expect(r.texto).toContain('No encontré')
  })
})

describe('Asistente de WhatsApp: configuración del administrador', () => {
  it('apagado: después de la autorización todo pasa a una persona y "menú" no lo despierta', async () => {
    const ctx = contexto({ config: { ...CONFIG_POR_DEFECTO, activo: false } })
    const r = await conversar(ctx, ['hola', { boton: 'acepto' }])
    expect(r.acciones).toEqual(['consentimiento', 'pasar_a_persona'])
    expect(r.estado.paso).toBe('humano')
    expect(r.texto).toContain('persona de la tienda te responde')
    expect(r.texto).not.toContain('menú')
    const r2 = await conversar(ctx, ['menu'], r.estado)
    expect(r2.salidas).toEqual([])
  })

  it('palabras propias que piden asesor y horas con persona', async () => {
    const ctx = contexto({ config: { ...CONFIG_POR_DEFECTO, palabrasAsesor: ['cotizar obra'], horasConPersona: 2 } })
    const r = await conversar(ctx, ['Quiero cotizar obra grande'], conAutorizacion())
    expect(r.acciones).toEqual(['pasar_a_persona'])
    expect(new Date(r.estado.humanoHasta!).getTime() - ctx.ahora.getTime()).toBe(2 * 3_600_000)
  })

  it('fuera del horario lo dice con el mensaje del administrador', async () => {
    // Domingo 20 de diciembre de 2026, 10 a. m. en Bogotá
    const domingo = new Date('2026-12-20T15:00:00Z')
    const ctx = contexto({ ahora: domingo, config: { ...CONFIG_POR_DEFECTO, mensajeFueraHorario: 'Te escribimos el lunes temprano.' } })
    const r = await conversar(ctx, ['asesor'], conAutorizacion())
    expect(r.texto).toContain('Te escribimos el lunes temprano.')
    const sinMensaje = await conversar(contexto({ ahora: domingo }), ['asesor'], conAutorizacion())
    expect(sinMensaje.texto).toContain('fuera del horario de atención (lunes a sábado de 07:00 a 18:00)')
  })

  it('saludo propio y menú solo con las opciones encendidas', async () => {
    const ctx = contexto({ config: { ...CONFIG_POR_DEFECTO, saludo: 'Bienvenido a la ferretería.', opciones: { ...CONFIG_POR_DEFECTO.opciones, carrito: false, estado: false } } })
    const r = await conversar(ctx, ['hola'], conAutorizacion())
    const lista = r.salidas[0] as Extract<Salida, { tipo: 'lista' }>
    expect(lista.texto).toBe('Bienvenido a la ferretería.')
    expect(lista.filas.map((f) => f.id)).toEqual(['buscar', 'horario', 'persona'])
  })

  it('horario en hora de Bogotá y lectura segura de la fila', () => {
    const c = CONFIG_POR_DEFECTO
    expect(enHorario(c, new Date('2026-12-17T12:00:00Z'))).toBeTrue() // jueves 7:00
    expect(enHorario(c, new Date('2026-12-17T11:59:00Z'))).toBeFalse() // jueves 6:59
    expect(enHorario(c, new Date('2026-12-17T23:00:00Z'))).toBeFalse() // jueves 18:00
    expect(enHorario(c, new Date('2026-12-20T15:00:00Z'))).toBeFalse() // domingo
    expect(textoAtencion({ ...c, diasAtencion: [1, 3, 5] })).toBe('lunes, miércoles, viernes de 07:00 a 18:00')
    const leida = leerConfigAsistente({ activo: false, atencion_desde: '08:00:00', dias_atencion: [6, 1, 9], palabras_asesor: ['Cotizar', ''], horas_con_persona: 500, opciones: { persona: false } })
    expect(leida.activo).toBeFalse()
    expect(leida.atencionDesde).toBe('08:00')
    expect(leida.diasAtencion).toEqual([1, 6])
    expect(leida.palabrasAsesor).toEqual(['cotizar'])
    expect(leida.horasConPersona).toBe(12)
    expect(leida.opciones.persona).toBeFalse()
    expect(leerConfigAsistente(null)).toEqual(CONFIG_POR_DEFECTO)
  })
})

describe('Asistente de WhatsApp: cuentas y textos', () => {
  it('precio vigente: promoción en fecha, precio por cantidad y la promoción vencida no cuenta', () => {
    const ahora = new Date('2026-12-17T15:00:00Z')
    expect(precioVigente(codo, 1, ahora)).toBe(1200)
    expect(precioVigente(codo, 10, ahora)).toBe(1000)
    const promo = { ...codo, promociones: [{ precio: 1100, desde: '2026-12-01T00:00:00Z', hasta: '2026-12-31T00:00:00Z' }, { precio: 500, desde: '2026-01-01T00:00:00Z', hasta: '2026-02-01T00:00:00Z' }] }
    expect(precioVigente(promo, 1, ahora)).toBe(1100)
  })

  it('lee cantidades y códigos de pedido', () => {
    expect(leerCantidad('3')).toBe(3)
    expect(leerCantidad('2,5 metros')).toBe(2.5)
    expect(leerCantidad('muchos')).toBeNull()
    expect(codigoPedido('mi pedido es w4k7pz')).toBe('W-4K7PZ')
    expect(codigoPedido('W-I0O11')).toBeNull() // letras que no usa el código
  })
})

describe('Asistente de WhatsApp: API de Meta (detenida)', () => {
  it('verifica la firma HMAC-SHA256 del webhook', async () => {
    const cuerpo = 'The quick brown fox jumps over the lazy dog'
    const firma = 'sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'
    expect(await firmaValida(cuerpo, firma, 'key')).toBeTrue()
    expect(await firmaValida(cuerpo + ' ', firma, 'key')).toBeFalse()
    expect(await firmaValida(cuerpo, null, 'key')).toBeFalse()
  })

  it('lee texto, botones de lista y ubicación; ignora los avisos de entrega', () => {
    const m = leerMensajes({
      entry: [{ changes: [
        { value: { contacts: [{ wa_id: '573001112233', profile: { name: 'Ana' } }], messages: [
          { id: 'a', from: '573001112233', type: 'text', text: { body: 'hola' } },
          { id: 'b', from: '573001112233', type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'producto:1' } } },
          { id: 'c', from: '573001112233', type: 'location', location: { latitude: 4.6, longitude: -74.1 } },
          { id: 'd', from: '573001112233', type: 'sticker' },
        ] } },
        { value: { statuses: [{ id: 'x' }] } },
      ] }],
    })
    expect(m.map((x) => x.entrada)).toEqual([
      { tipo: 'texto', texto: 'hola' }, { tipo: 'boton', id: 'producto:1' }, { tipo: 'ubicacion', lat: 4.6, lng: -74.1 }, null,
    ])
    expect(m[0].nombre).toBe('Ana')
    expect(telefonoLocal(m[0].telefono)).toBe('3001112233')
  })

  it('arma botones y listas dentro de los límites de WhatsApp', () => {
    const botones = cuerpoEnvio('57300', { tipo: 'botones', texto: 'x', botones: [1, 2, 3, 4].map((n) => ({ id: `b${n}`, titulo: 'Un título demasiado largo para botón' })) }) as { interactive: { action: { buttons: { reply: { title: string } }[] } } }
    expect(botones.interactive.action.buttons.length).toBe(3)
    expect(botones.interactive.action.buttons[0].reply.title.length).toBe(20)
    const lista = cuerpoEnvio('57300', { tipo: 'lista', texto: 'x', boton: 'Ver', filas: Array.from({ length: 12 }, (_, i) => ({ id: `f${i}`, titulo: 'Fila con un título muy largo', descripcion: 'd'.repeat(100) })) }) as { interactive: { action: { sections: { rows: { title: string; description: string }[] }[] } } }
    const filas = lista.interactive.action.sections[0].rows
    expect([filas.length, filas[0].title.length, filas[0].description.length]).toEqual([10, 24, 72])
  })
})

describe('Asistente de WhatsApp: catálogo y pedido', () => {
  it('busca con todas las palabras, sin tildes, y pone primero lo disponible', () => {
    expect(palabrasBusqueda('Necesito un codo de PVC 1/2 por favor')).toEqual(['codo', 'pvc', '1/2', 'favor'])
    const filas = [
      { ...codo, familia: 'Codo', caracteristica: 'PVC Presion', orden_medida: 1, disponibilidad: 'agotado' as const, producto_id: 'a' },
      { ...codo, familia: 'Codo', caracteristica: 'PVC Presion', orden_medida: 2, producto_id: 'b' },
      { ...cable, familia: 'Cable', caracteristica: 'THHN', orden_medida: 1 },
    ]
    expect(filtrarCatalogo(filas, ['codo', 'presion']).map((p) => p.producto_id)).toEqual(['b', 'a'])
  })

  it('el pedido va al buzón como uno de la tienda', () => {
    expect(nuevoCodigo()).toMatch(/^W-[2-9A-HJ-NP-Z]{5}$/)
    const fila = filaBuzon({ entrega: 'domicilio', nombre: 'Ana', direccion: 'Calle 1', barrio: 'Centro', ubicacion: { lat: 4.6, lng: -74.1 }, items: [], total_cliente: 1000, notas: 'n', texto_autorizacion: 'x'.repeat(900) }, '3001112233', 'W-ABCDE')
    expect(fila.tipo).toBe('pedido')
    expect(fila.autoriza_datos).toBeTrue()
    expect(fila.texto_autorizacion.length).toBe(800)
    expect([fila.cliente_lat, fila.cliente_lng, fila.zona_hasta_km]).toEqual([4.6, -74.1, null])
  })
})
