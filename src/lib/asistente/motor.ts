// Asistente de WhatsApp por reglas (sin IA, sin costo): recibe un mensaje y el estado de la conversación y responde.
// No sabe de WhatsApp ni de la base: lo que necesita (buscar productos, estado de un pedido, datos del negocio) llega en
// el contexto, y lo que hay que hacer afuera (crear el pedido, pasar a una persona, dar de baja) sale como acciones.
// Así el mismo motor sirve en el simulador del sistema y en el webhook de Meta.
//
// Reglas: pide la autorización de datos (Ley 1581 de 2012) antes de atender; "BAJA" deja de escribirle para siempre;
// "asesor" pasa la conversación a una persona por 12 horas; los pedidos entran al buzón de la tienda web, que vuelve a
// poner los precios y valida todo, así que los precios del chat son una guía.

export type Paso =
  | 'consentimiento' | 'menu' | 'resultados' | 'cantidad' | 'carrito' | 'entrega' | 'ubicacion' | 'direccion'
  | 'nombre' | 'confirmar' | 'pedido_codigo' | 'humano' | 'baja'

export type Disponibilidad = 'disponible' | 'pocas' | 'agotado'

export interface ProductoAsistente {
  producto_id: string
  nombre: string
  medida: string | null
  marca: string | null
  precio: number
  disponibilidad: Disponibilidad
  vender_por_fraccion: boolean
  medida_venta: string | null
  cantidad_minima_venta: number | null
  precios_cantidad: { desde: number; precio: number }[] | null
  /** Venta por fracción: lo que vale cada metro (kilo...) y sus precios por cantidad */
  precio_por_unidad_medida?: number | null
  precios_fraccion?: { desde: number; precio: number }[] | null
  promociones: { precio: number; desde: string | null; hasta: string | null }[] | null
  /** Para el enlace a la página del producto en la tienda y para buscar parecidos */
  grupo_slug?: string | null
  medida_slug?: string | null
  familia_id?: string | null
  caracteristica?: string | null
}

export interface LineaCarrito {
  producto_id: string
  nombre: string
  medida: string | null
  modo: 'u' | 'f'
  cantidad: number
  precio: number
  unidad: string | null
}

export interface EstadoConversacion {
  paso: Paso
  consentimiento: boolean
  carrito: LineaCarrito[]
  resultados: ProductoAsistente[]
  elegido: ProductoAsistente | null
  entrega: 'recoger' | 'domicilio' | null
  ubicacion: { lat: number; lng: number } | null
  direccion: string | null
  barrio: string | null
  nombre: string | null
  /** Hasta cuándo atiende una persona (ISO) */
  humanoHasta: string | null
  /** Versión del texto de autorización que aceptó (la de la IA menciona al proveedor) */
  versionAutorizacion?: string | null
}

export type Entrada =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'boton'; id: string }
  | { tipo: 'ubicacion'; lat: number; lng: number }

export type Salida =
  | { tipo: 'texto'; texto: string; vistaPrevia?: boolean }
  | { tipo: 'botones'; texto: string; botones: { id: string; titulo: string }[] }
  | { tipo: 'lista'; texto: string; boton: string; filas: { id: string; titulo: string; descripcion?: string }[] }

export interface PedidoAsistente {
  entrega: 'recoger' | 'domicilio'
  nombre: string
  direccion: string | null
  barrio: string | null
  ubicacion: { lat: number; lng: number } | null
  items: { producto_id: string; modo: 'u' | 'f'; cantidad: number; nombre: string }[]
  total_cliente: number
  notas: string
  texto_autorizacion: string
}

export type Accion =
  | { tipo: 'consentimiento'; acepta: boolean; texto: string }
  | { tipo: 'crear_pedido'; pedido: PedidoAsistente }
  | { tipo: 'pasar_a_persona' }
  | { tipo: 'baja' }

export interface ContextoAsistente {
  negocio: { nombre: string; direccion: string | null; ciudad: string | null; horario: string | null; web: string | null; domicilios: boolean }
  buscar: (texto: string) => Promise<ProductoAsistente[]>
  estadoPedido: (codigo: string) => Promise<{ estado: string; tipo: string; total: number } | null>
  /** Crea el pedido y devuelve su código, o el mensaje de la base si lo rechaza */
  crearPedido?: (p: PedidoAsistente) => Promise<{ ok: true; codigo: string } | { ok: false; mensaje: string }>
  ahora: Date
  /** Configuración del administrador (tabla asistente_config); sin ella, los valores por defecto */
  config?: ConfigAsistente
  /** Productos parecidos (otras medidas del grupo, luego de la familia), del catálogo público */
  similares?: (p: ProductoAsistente) => Promise<ProductoAsistente[]>
  /**
   * Inteligencia artificial (Claude Haiku 5.5): interpreta el texto libre del cliente. Solo se usa con quien aceptó la
   * autorización que la menciona. null si no responde (sin presupuesto, error, rechazo): siguen las reglas.
   */
  ia?: (c: ConsultaIA) => Promise<ResultadoIA | null>
}

export interface ConsultaIA {
  texto: string
  /** Lo que lleva en el pedido (solo nombres) y lo último que buscó: contexto sin datos personales */
  carrito: string[]
  ultimos: string[]
}

export interface ResultadoIA {
  texto: string
  productos: ProductoAsistente[]
  asesor: boolean
}

export interface OpcionesMenu { buscar: boolean; carrito: boolean; estado: boolean; horario: boolean; persona: boolean }

export interface ConfigAsistente {
  /** Apagado: después de la autorización, todo pasa a una persona */
  activo: boolean
  saludo: string | null
  mensajeFueraHorario: string | null
  /** "HH:MM", hora de Bogotá */
  atencionDesde: string
  atencionHasta: string
  /** 1 = lunes ... 7 = domingo */
  diasAtencion: number[]
  /** Palabras extra que piden asesor, en minúscula y sin tildes */
  palabrasAsesor: string[]
  horasConPersona: number
  opciones: OpcionesMenu
  /** Inteligencia artificial (Claude Haiku 5.5) en WhatsApp: apagada por defecto */
  iaActiva: boolean
  /** Tope de gasto de la IA al mes, en dólares; al llegar, siguen las reglas */
  iaPresupuestoUsd: number
}

export const CONFIG_POR_DEFECTO: ConfigAsistente = {
  activo: true, saludo: null, mensajeFueraHorario: null, atencionDesde: '07:00', atencionHasta: '18:00',
  diasAtencion: [1, 2, 3, 4, 5, 6], palabrasAsesor: [], horasConPersona: 12,
  opciones: { buscar: true, carrito: true, estado: true, horario: true, persona: true },
  iaActiva: false, iaPresupuestoUsd: 5,
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d/

/** Lee la fila de asistente_config con cuidado: lo que no venga bien toma el valor por defecto */
export function leerConfigAsistente(fila: unknown): ConfigAsistente {
  const f = (fila && typeof fila === 'object' ? fila : {}) as Record<string, unknown>
  const d = CONFIG_POR_DEFECTO
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null)
  const hora = (v: unknown, def: string) => (typeof v === 'string' && HORA.test(v) ? v.slice(0, 5) : def)
  const dias = Array.isArray(f.dias_atencion) ? f.dias_atencion.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7) : []
  const palabras = Array.isArray(f.palabras_asesor) ? f.palabras_asesor.map((p) => normalizar(String(p))).filter(Boolean).slice(0, 20) : []
  const horas = Number(f.horas_con_persona)
  const op = (f.opciones && typeof f.opciones === 'object' ? f.opciones : {}) as Record<string, unknown>
  return {
    activo: f.activo !== false,
    saludo: texto(f.saludo),
    mensajeFueraHorario: texto(f.mensaje_fuera_horario),
    atencionDesde: hora(f.atencion_desde, d.atencionDesde),
    atencionHasta: hora(f.atencion_hasta, d.atencionHasta),
    diasAtencion: dias.length ? [...new Set(dias)].sort() : d.diasAtencion,
    palabrasAsesor: palabras,
    horasConPersona: Number.isInteger(horas) && horas >= 1 && horas <= 72 ? horas : d.horasConPersona,
    opciones: {
      buscar: op.buscar !== false, carrito: op.carrito !== false, estado: op.estado !== false,
      horario: op.horario !== false, persona: op.persona !== false,
    },
    iaActiva: f.ia_activa === true,
    iaPresupuestoUsd: Number.isFinite(Number(f.ia_presupuesto_usd)) && Number(f.ia_presupuesto_usd) >= 0 ? Math.min(Number(f.ia_presupuesto_usd), 500) : d.iaPresupuestoUsd,
  }
}

const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

/** ¿Está la tienda en horario de atención? (hora de Bogotá, UTC-5 sin horario de verano) */
export function enHorario(c: ConfigAsistente, ahora: Date): boolean {
  const bogota = new Date(ahora.getTime() - 5 * 3_600_000)
  const dia = bogota.getUTCDay() === 0 ? 7 : bogota.getUTCDay()
  const hhmm = `${String(bogota.getUTCHours()).padStart(2, '0')}:${String(bogota.getUTCMinutes()).padStart(2, '0')}`
  return c.diasAtencion.includes(dia) && hhmm >= c.atencionDesde && hhmm < c.atencionHasta
}

/** "lunes a sábado de 07:00 a 18:00" */
export function textoAtencion(c: ConfigAsistente): string {
  const d = c.diasAtencion
  const seguidos = d.every((n, i) => i === 0 || n === d[i - 1] + 1)
  const dias = d.length === 7 ? 'todos los días' : d.length === 1 ? `los ${DIAS[d[0]]}` : seguidos ? `${DIAS[d[0]]} a ${DIAS[d[d.length - 1]]}` : d.map((n) => DIAS[n]).join(', ')
  return `${dias} de ${c.atencionDesde} a ${c.atencionHasta}`
}

export interface Respuesta {
  salidas: Salida[]
  estado: EstadoConversacion
  acciones: Accion[]
}

export const VERSION_AUTORIZACION = 'asistente-2026-12-17'
/** Autorización que además dice que los mensajes los interpreta una IA de un proveedor en el exterior */
export const VERSION_AUTORIZACION_IA = 'asistente-2026-12-20-ia'
/** Horas con persona por defecto (la configuración del administrador puede cambiarlas) */
export const HORAS_CON_PERSONA = CONFIG_POR_DEFECTO.horasConPersona
const MAX_LINEAS = 30

export function estadoInicial(): EstadoConversacion {
  return {
    paso: 'consentimiento', consentimiento: false, carrito: [], resultados: [], elegido: null, entrega: null,
    ubicacion: null, direccion: null, barrio: null, nombre: null, humanoHasta: null,
  }
}

export function textoAutorizacion(negocio: string, web: string | null, ia = false): string {
  return `${negocio} usa tu número de WhatsApp y los datos que escribas aquí (nombre, dirección y ubicación) solo para ` +
    `responderte, cotizar y atender tus pedidos, según la Ley 1581 de 2012${web ? ` y la política de privacidad de ${web.replace(/\/$/, '')}/privacidad` : ''}. ` +
    (ia
      ? 'Para entender lo que escribes, un asistente de inteligencia artificial de Anthropic (Estados Unidos) procesa tus mensajes por encargo nuestro; no recibe tu número ni los usa para entrenar sus modelos. '
      : '') +
    'Puedes pedir que borremos tus datos cuando quieras, y escribir BAJA para no recibir más mensajes.'
}

/** Página del producto en la tienda (con la medida elegida); null sin dirección de la tienda o sin datos del grupo */
export function enlaceProducto(web: string | null, p: Pick<ProductoAsistente, 'grupo_slug' | 'medida_slug'>): string | null {
  if (!web || !p.grupo_slug) return null
  const base = web.replace(/\/$/, '')
  return `${base}/producto/${encodeURIComponent(p.grupo_slug)}${p.medida_slug ? `?medida=${encodeURIComponent(p.medida_slug)}` : ''}`
}

/** Búsqueda en la tienda con lo que escribió el cliente */
export function enlaceBusqueda(web: string | null, texto: string): string | null {
  const q = texto.trim().slice(0, 80)
  if (!web || !q) return null
  return `${web.replace(/\/$/, '')}/buscar?q=${encodeURIComponent(q)}`
}

export function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`
const corto = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n - 1)}…`)

const DISPONIBILIDAD: Record<Disponibilidad, string> = { disponible: 'Disponible', pocas: 'Pocas unidades', agotado: 'Agotado' }

/**
 * Precio por unidad que aplica hoy para esa cantidad: el menor entre lista, promoción vigente y precio por cantidad. Un
 * producto que se vende por fracción se cotiza por metro (o kilo), con sus precios por cantidad de la fracción.
 */
export function precioVigente(p: ProductoAsistente, cantidad: number, ahora: Date): number {
  if (p.vender_por_fraccion && Number(p.precio_por_unidad_medida) > 0) {
    let porMedida = Number(p.precio_por_unidad_medida)
    for (const tramo of p.precios_fraccion ?? []) if (cantidad >= tramo.desde) porMedida = Math.min(porMedida, Number(tramo.precio))
    return porMedida
  }
  let precio = Number(p.precio)
  const t = ahora.getTime()
  for (const pr of p.promociones ?? []) {
    const desde = pr.desde ? new Date(pr.desde).getTime() : -Infinity
    const hasta = pr.hasta ? new Date(pr.hasta).getTime() : Infinity
    if (t >= desde && t <= hasta) precio = Math.min(precio, Number(pr.precio))
  }
  for (const tramo of p.precios_cantidad ?? []) if (cantidad >= tramo.desde) precio = Math.min(precio, Number(tramo.precio))
  return precio
}

export function totalCarrito(carrito: LineaCarrito[]): number {
  return carrito.reduce((s, l) => s + Math.round(l.precio * l.cantidad), 0)
}

function nombreProducto(p: { nombre: string; medida: string | null }): string {
  return p.medida ? `${p.nombre} ${p.medida}` : p.nombre
}

const FILAS_MENU: { id: keyof OpcionesMenu; titulo: string; descripcion?: string }[] = [
  { id: 'buscar', titulo: 'Buscar un producto', descripcion: 'Precio y si hay disponible' },
  { id: 'carrito', titulo: 'Mi pedido', descripcion: 'Ver lo que llevas y enviarlo' },
  { id: 'estado', titulo: 'Estado de un pedido', descripcion: 'Con el código W-XXXXX' },
  { id: 'horario', titulo: 'Horario y ubicación' },
  { id: 'persona', titulo: 'Hablar con una persona' },
]

function menu(texto = '¿En qué te ayudo?', opciones: OpcionesMenu = CONFIG_POR_DEFECTO.opciones): Salida {
  const filas = FILAS_MENU.filter((f) => opciones[f.id])
  // Si el administrador quitó todas, al menos queda hablar con una persona
  return { tipo: 'lista', texto, boton: 'Ver opciones', filas: filas.length ? filas : FILAS_MENU.filter((f) => f.id === 'persona') }
}

function resumenCarrito(c: LineaCarrito[]): string {
  if (!c.length) return 'Tu pedido está vacío.'
  const lineas = c.map((l) => `• ${l.cantidad}${l.modo === 'f' && l.unidad ? ` ${l.unidad}` : ''} × ${nombreProducto(l)} = ${pesos(l.precio * l.cantidad)}`)
  return [...lineas, `Total aproximado: ${pesos(totalCarrito(c))}`].join('\n')
}

function botonesCarrito(texto: string): Salida {
  return { tipo: 'botones', texto, botones: [{ id: 'buscar', titulo: 'Agregar otro' }, { id: 'terminar', titulo: 'Enviar pedido' }, { id: 'vaciar', titulo: 'Vaciar' }] }
}

function intencion(t: string, palabrasAsesor: string[] = []): string | null {
  const n = normalizar(t)
  if (/^(baja|stop|parar|no mas mensajes|no me escriban)$/.test(n)) return 'baja'
  if (/^(menu|inicio|hola|buenas|buenos dias|buenas tardes|buenas noches|holi|ola)\b/.test(n)) return 'menu'
  if (/\b(asesor|persona|humano|vendedor|alguien)\b/.test(n)) return 'persona'
  if (palabrasAsesor.some((p) => ` ${n} `.includes(` ${p} `))) return 'persona'
  if (/\b(horario|ubicacion|direccion|donde quedan|donde estan|abren|cierran)\b/.test(n)) return 'horario'
  if (/^(mi pedido|ver pedido|carrito|mi lista)$/.test(n)) return 'carrito'
  if (/\b(estado|seguimiento)\b/.test(n)) return 'estado'
  return null
}

export function codigoPedido(t: string): string | null {
  const m = t.toUpperCase().match(/\bW-?([2-9A-HJ-NP-Z]{5})\b/)
  return m ? `W-${m[1]}` : null
}

/** Cantidad escrita ("3", "2,5", "1.5 metros"); null si no es un número válido */
export function leerCantidad(t: string): number | null {
  const m = normalizar(t).match(/^(\d+(?:[.,]\d+)?)/)
  if (!m) return null
  const n = Number(m[1].replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Revisa la cantidad para el producto: entera si es por unidad, múltiplo del mínimo si es por fracción */
export function validarCantidad(p: ProductoAsistente, n: number): string | null {
  if (n > 9999) return 'Esa cantidad es muy grande. Para pedidos grandes escribe "asesor".'
  if (!p.vender_por_fraccion) return Number.isInteger(n) ? null : 'Este producto se vende por unidades enteras.'
  const minimo = Number(p.cantidad_minima_venta) || 1
  const veces = n / minimo
  if (Math.abs(veces - Math.round(veces)) > 1e-9) return `Se vende de ${minimo} en ${minimo} ${p.medida_venta ?? ''}`.trim() + '.'
  return null
}

export async function responder(entrada: Entrada, estadoPrevio: EstadoConversacion, ctx: ContextoAsistente): Promise<Respuesta> {
  const estado: EstadoConversacion = { ...estadoPrevio, carrito: [...estadoPrevio.carrito] }
  const salidas: Salida[] = []
  const acciones: Accion[] = []
  const fin = (): Respuesta => ({ salidas, estado, acciones })
  const texto = entrada.tipo === 'texto' ? entrada.texto.trim() : ''
  const boton = entrada.tipo === 'boton' ? entrada.id : null
  const cfg = ctx.config ?? CONFIG_POR_DEFECTO
  const menuCfg = (t?: string) => menu(t, cfg.opciones)
  const quiere = boton ?? (texto ? intencion(texto, cfg.palabrasAsesor) : null)
  const saludo = (normal: string) => cfg.saludo ?? normal
  // Pasa la conversación a una persona: el asistente calla mientras dure el tiempo configurado
  const pasarAPersona = (intro: string) => {
    estado.paso = 'humano'
    estado.humanoHasta = new Date(ctx.ahora.getTime() + cfg.horasConPersona * 3_600_000).toISOString()
    acciones.push({ tipo: 'pasar_a_persona' })
    const cuando = enHorario(cfg, ctx.ahora)
      ? 'Una persona de la tienda te responde en unos minutos.'
      : (cfg.mensajeFueraHorario ?? `Ahora estamos fuera del horario de atención (${textoAtencion(cfg)}): una persona te responde apenas abramos.`)
    salidas.push({ tipo: 'texto', texto: `${intro}${cuando}${cfg.activo ? ' Para volver al asistente escribe "menú".' : ''}` })
  }

  // De baja: no se le vuelve a escribir (ni siquiera para confirmar otra vez)
  if (estado.paso === 'baja') return fin()
  if (quiere === 'baja') {
    estado.paso = 'baja'
    acciones.push({ tipo: 'baja' })
    salidas.push({ tipo: 'texto', texto: 'Listo, no te volveremos a escribir por este chat. Si quieres volver, escríbenos al número de la tienda.' })
    return fin()
  }

  // Atiende una persona: el asistente no responde hasta que pase el tiempo o se pida el menú
  if (estado.paso === 'humano') {
    const vigente = estado.humanoHasta && new Date(estado.humanoHasta).getTime() > ctx.ahora.getTime()
    const pideMenu = cfg.activo && (boton === 'menu' || /^menu$/.test(normalizar(texto)))
    if (vigente && !pideMenu) return fin()
    estado.paso = 'menu'
    estado.humanoHasta = null
  }

  // Autorización de datos (si la IA está disponible, el texto lo dice y queda anotada esa versión)
  if (!estado.consentimiento) {
    const version = ctx.ia ? VERSION_AUTORIZACION_IA : VERSION_AUTORIZACION
    const texto = textoAutorizacion(ctx.negocio.nombre, ctx.negocio.web, !!ctx.ia)
    if (boton === 'acepto') {
      estado.consentimiento = true
      estado.versionAutorizacion = version
      estado.paso = 'menu'
      acciones.push({ tipo: 'consentimiento', acepta: true, texto: `${version}: ${texto}` })
      if (!cfg.activo) {
        pasarAPersona('¡Gracias! ')
        return fin()
      }
      salidas.push(menuCfg(saludo(`¡Gracias! Soy el asistente de ${ctx.negocio.nombre}. Escribe el producto que buscas (por ejemplo "tubo pvc 1/2") o elige una opción.`)))
      return fin()
    }
    if (boton === 'no_acepto') {
      acciones.push({ tipo: 'consentimiento', acepta: false, texto: `${version}: ${texto}` })
      salidas.push({ tipo: 'texto', texto: `Entendido. Sin tu autorización no podemos atenderte por este chat. ${horarioTexto(ctx)}` })
      return fin()
    }
    if (quiere === 'horario') {
      salidas.push({ tipo: 'texto', texto: horarioTexto(ctx) })
    }
    estado.paso = 'consentimiento'
    salidas.push({ tipo: 'botones', texto: `Hola, bienvenido a ${ctx.negocio.nombre}. ${texto} ¿Aceptas?`, botones: [{ id: 'acepto', titulo: 'Acepto' }, { id: 'no_acepto', titulo: 'No acepto' }] })
    return fin()
  }

  // Asistente apagado por el administrador: todo lo atiende una persona
  if (!cfg.activo) {
    pasarAPersona('Hola. ')
    return fin()
  }

  // Opciones generales, en cualquier paso
  switch (quiere) {
    case 'menu':
      estado.paso = 'menu'
      salidas.push(menuCfg(saludo(`Hola, soy el asistente de ${ctx.negocio.nombre}. Escribe el producto que buscas o elige una opción.`)))
      return fin()
    case 'persona':
      pasarAPersona('Te comunico con una persona de la tienda. ')
      return fin()
    case 'horario':
      salidas.push({ tipo: 'texto', texto: horarioTexto(ctx) })
      salidas.push(menuCfg())
      estado.paso = 'menu'
      return fin()
    case 'buscar':
      estado.paso = 'menu'
      salidas.push({ tipo: 'texto', texto: 'Escribe el nombre del producto y, si sabes, la medida. Por ejemplo: "codo pvc 1/2" o "cable 12".' })
      return fin()
    case 'carrito':
      estado.paso = 'carrito'
      salidas.push(estado.carrito.length ? botonesCarrito(resumenCarrito(estado.carrito)) : menuCfg('Tu pedido está vacío. Escribe el producto que buscas.'))
      return fin()
    case 'vaciar':
      estado.carrito = []
      estado.paso = 'menu'
      salidas.push(menuCfg('Listo, vacié tu pedido.'))
      return fin()
    case 'estado':
      estado.paso = 'pedido_codigo'
      salidas.push({ tipo: 'texto', texto: 'Escríbeme el código del pedido (empieza por W-, por ejemplo W-4K7PZ).' })
      return fin()
  }

  // Un código de pedido escrito en cualquier momento
  // (con guion, o sin él cuando se está pidiendo el código: así un nombre como "Walter" no se toma por código)
  const buscaCodigo = estado.paso === 'pedido_codigo' || (/\bw-[2-9a-hj-np-z]{5}\b/i.test(texto) && !['nombre', 'direccion', 'cantidad'].includes(estado.paso))
  const codigo = texto && buscaCodigo ? codigoPedido(texto) : null
  if (codigo || estado.paso === 'pedido_codigo') {
    if (!codigo) {
      salidas.push({ tipo: 'texto', texto: 'No reconozco ese código. Es una W, un guion y 5 letras o números, por ejemplo W-4K7PZ.' })
      return fin()
    }
    const p = await ctx.estadoPedido(codigo)
    estado.paso = 'menu'
    salidas.push({ tipo: 'texto', texto: p ? `El pedido ${codigo} está ${ESTADOS_PEDIDO[p.estado] ?? p.estado}. Total: ${pesos(p.total)}.` : `No encontré el pedido ${codigo} con este número de WhatsApp.` })
    salidas.push(menuCfg())
    return fin()
  }

  // Elegir un producto de los resultados (de la lista o escribiendo su número)
  const numeroResultado = estado.paso === 'resultados' && /^\d{1,2}$/.test(texto) ? Number(texto) - 1 : null
  const eleccion = boton?.startsWith('producto:') ? Number(boton.slice(9)) : numeroResultado
  if (eleccion !== null) {
    const p = estado.resultados[eleccion]
    if (!p) {
      salidas.push(menuCfg('Esa opción ya no está. Busca otra vez el producto.'))
      return fin()
    }
    const parecidos = await buscarParecidos(p, estado, ctx)
    if (p.disponibilidad === 'agotado') {
      if (parecidos.length) {
        salidas.push(listaProductos(`${nombreProducto(p)} está agotado por ahora. Estos parecidos sí los tenemos:`, parecidos, estado, ctx, 'Ver parecidos'))
      } else {
        salidas.push({ tipo: 'texto', texto: `${nombreProducto(p)} está agotado por ahora. Escribe "asesor" si quieres que te avisemos o busca otro.` })
      }
      return fin()
    }
    estado.elegido = p
    estado.paso = 'cantidad'
    const enlace = enlaceProducto(ctx.negocio.web, p)
    if (enlace) salidas.push({ tipo: 'texto', texto: `Míralo en la tienda: ${enlace}`, vistaPrevia: true })
    if (parecidos.length) salidas.push(listaProductos('También te pueden servir estos parecidos (tócalos para cambiar):', parecidos, estado, ctx, 'Ver parecidos'))
    const unidad = p.vender_por_fraccion ? (p.medida_venta ?? 'unidades') : 'unidades'
    salidas.push({ tipo: 'texto', texto: `${nombreProducto(p)}: ${pesos(precioVigente(p, 1, ctx.ahora))}${p.vender_por_fraccion ? ` por ${p.medida_venta ?? 'unidad'}` : ''}. ${DISPONIBILIDAD[p.disponibilidad]}.\n¿Cuántas ${unidad} necesitas? Escribe solo el número.` })
    return fin()
  }

  switch (estado.paso) {
    case 'cantidad': {
      const p = estado.elegido
      const n = texto ? leerCantidad(texto) : null
      if (!p) break
      if (n === null) {
        salidas.push({ tipo: 'texto', texto: 'Escribe solo el número, por ejemplo 3.' })
        return fin()
      }
      const error = validarCantidad(p, n)
      if (error) {
        salidas.push({ tipo: 'texto', texto: error })
        return fin()
      }
      if (estado.carrito.length >= MAX_LINEAS) {
        salidas.push(botonesCarrito(`Tu pedido ya tiene ${MAX_LINEAS} productos. Envíalo o escribe "asesor" para uno más grande.`))
        return fin()
      }
      const modo = p.vender_por_fraccion ? 'f' : 'u'
      const existente = estado.carrito.findIndex((l) => l.producto_id === p.producto_id && l.modo === modo)
      const cantidad = existente >= 0 ? estado.carrito[existente].cantidad + n : n
      const linea: LineaCarrito = {
        producto_id: p.producto_id, nombre: p.nombre, medida: p.medida, modo, cantidad,
        precio: precioVigente(p, cantidad, ctx.ahora), unidad: p.vender_por_fraccion ? p.medida_venta : null,
      }
      if (existente >= 0) estado.carrito[existente] = linea
      else estado.carrito.push(linea)
      estado.elegido = null
      estado.paso = 'carrito'
      salidas.push(botonesCarrito(`Agregado. ${resumenCarrito(estado.carrito)}`))
      return fin()
    }

    case 'carrito':
    case 'entrega': {
      if (boton === 'terminar' || (estado.paso === 'entrega' && !boton)) {
        if (!estado.carrito.length) {
          salidas.push(menuCfg('Tu pedido está vacío. Escribe el producto que buscas.'))
          return fin()
        }
        estado.paso = 'entrega'
        const botones = [{ id: 'recoger', titulo: 'Recoger en tienda' }]
        if (ctx.negocio.domicilios) botones.push({ id: 'domicilio', titulo: 'A domicilio' })
        salidas.push({ tipo: 'botones', texto: '¿Cómo lo quieres recibir?', botones })
        return fin()
      }
      if (boton === 'recoger' || boton === 'domicilio') {
        estado.entrega = boton
        if (boton === 'domicilio') {
          estado.paso = 'ubicacion'
          salidas.push({ tipo: 'texto', texto: 'Comparte tu ubicación (botón del clip › Ubicación) para calcular el domicilio. Si no puedes, escribe "asesor".' })
        } else {
          estado.paso = estado.nombre ? 'confirmar' : 'nombre'
          salidas.push(estado.nombre ? confirmar(estado) : { tipo: 'texto', texto: '¿A nombre de quién va el pedido?' })
        }
        return fin()
      }
      break
    }

    case 'ubicacion': {
      if (entrada.tipo === 'ubicacion') {
        estado.ubicacion = { lat: entrada.lat, lng: entrada.lng }
        estado.paso = 'direccion'
        salidas.push({ tipo: 'texto', texto: 'Gracias. Ahora escribe la dirección y el barrio, separados por coma. Ejemplo: Calle 10 # 20-30, Kennedy.' })
        return fin()
      }
      salidas.push({ tipo: 'texto', texto: 'Para el domicilio necesito tu ubicación (botón del clip › Ubicación). Si prefieres, escribe "menú" para recoger en la tienda.' })
      return fin()
    }

    case 'direccion': {
      const [direccion, ...resto] = texto.split(',')
      const barrio = resto.join(',').trim()
      if (direccion.trim().length < 5 || barrio.length < 2) {
        salidas.push({ tipo: 'texto', texto: 'Escribe la dirección y el barrio separados por coma. Ejemplo: Calle 10 # 20-30, Kennedy.' })
        return fin()
      }
      estado.direccion = corto(direccion.trim(), 160)
      estado.barrio = corto(barrio, 80)
      estado.paso = estado.nombre ? 'confirmar' : 'nombre'
      salidas.push(estado.nombre ? confirmar(estado) : { tipo: 'texto', texto: '¿A nombre de quién va el pedido?' })
      return fin()
    }

    case 'nombre': {
      if (texto.length < 3 || /\d{4,}/.test(texto)) {
        salidas.push({ tipo: 'texto', texto: 'Escribe tu nombre, por favor.' })
        return fin()
      }
      estado.nombre = corto(texto.replace(/\s+/g, ' '), 80)
      estado.paso = 'confirmar'
      salidas.push(confirmar(estado))
      return fin()
    }

    case 'confirmar': {
      if (boton === 'confirmar') {
        const pedido: PedidoAsistente = {
          entrega: estado.entrega ?? 'recoger',
          nombre: estado.nombre ?? 'Cliente WhatsApp',
          direccion: estado.entrega === 'domicilio' ? estado.direccion : null,
          barrio: estado.entrega === 'domicilio' ? estado.barrio : null,
          ubicacion: estado.entrega === 'domicilio' ? estado.ubicacion : null,
          items: estado.carrito.map((l) => ({ producto_id: l.producto_id, modo: l.modo, cantidad: l.cantidad, nombre: nombreProducto(l) })),
          total_cliente: totalCarrito(estado.carrito),
          notas: 'Pedido por el asistente de WhatsApp',
          texto_autorizacion: estado.versionAutorizacion === VERSION_AUTORIZACION_IA
            ? `${VERSION_AUTORIZACION_IA}: ${textoAutorizacion(ctx.negocio.nombre, ctx.negocio.web, true)}`
            : `${VERSION_AUTORIZACION}: ${textoAutorizacion(ctx.negocio.nombre, ctx.negocio.web)}`,
        }
        acciones.push({ tipo: 'crear_pedido', pedido })
        if (ctx.crearPedido) {
          const r = await ctx.crearPedido(pedido)
          if (!r.ok) {
            estado.paso = 'carrito'
            salidas.push(botonesCarrito(`No pude enviar el pedido: ${r.mensaje}`))
            return fin()
          }
          salidas.push({ tipo: 'texto', texto: `¡Pedido recibido! Tu código es ${r.codigo}. La tienda lo revisa y te confirma el total final. Para saber cómo va, escribe el código.` })
        } else {
          salidas.push({ tipo: 'texto', texto: 'Pedido listo para enviar (en el simulador no se crea de verdad).' })
        }
        estado.carrito = []
        estado.entrega = null
        estado.ubicacion = null
        estado.paso = 'menu'
        return fin()
      }
      if (boton === 'cancelar') {
        estado.paso = 'carrito'
        salidas.push(botonesCarrito(resumenCarrito(estado.carrito)))
        return fin()
      }
      salidas.push(confirmar(estado))
      return fin()
    }
  }

  // Cualquier otro texto: con IA (si el cliente aceptó la autorización que la menciona) o se busca como producto
  if (texto.length >= 2 && ctx.ia && estado.versionAutorizacion === VERSION_AUTORIZACION_IA) {
    const r = await ctx.ia({
      texto: corto(texto, 500),
      carrito: estado.carrito.map((l) => nombreProducto(l)).slice(0, 10),
      ultimos: estado.resultados.map((p) => nombreProducto(p)).slice(0, 5),
    }).catch(() => null)
    if (r) {
      if (r.asesor) {
        pasarAPersona(r.texto ? `${corto(r.texto, 300)} ` : 'Te comunico con una persona de la tienda. ')
        return fin()
      }
      const productos = r.productos.slice(0, 10)
      if (productos.length) {
        estado.resultados = productos
        estado.paso = 'resultados'
        salidas.push(listaProductos(corto(r.texto || 'Esto es lo que encontré:', 900), productos, estado, ctx))
        const enlace = productos.length === 1 ? enlaceProducto(ctx.negocio.web, productos[0]) : null
        if (enlace) salidas.push({ tipo: 'texto', texto: `Míralo en la tienda: ${enlace}`, vistaPrevia: true })
      } else {
        estado.paso = 'menu'
        salidas.push({ tipo: 'texto', texto: corto(r.texto || 'No encontré ese producto. Escribe "asesor" si quieres ayuda de una persona.', 1500) })
      }
      return fin()
    }
  }
  if (texto.length >= 2) {
    let encontrados = (await ctx.buscar(texto)).slice(0, 10)
    let aproximado = false
    // Sin resultados exactos: se busca solo con la palabra principal (sin la medida o el detalle que no coincidió)
    if (!encontrados.length) {
      const palabras = normalizar(texto).split(' ').filter((w) => w.length >= 3 && !/\d/.test(w))
      const principal = palabras.sort((a, b) => b.length - a.length)[0]
      if (principal && principal !== normalizar(texto)) {
        encontrados = (await ctx.buscar(principal)).filter((p) => p.disponibilidad !== 'agotado').slice(0, 10)
        aproximado = encontrados.length > 0
      }
    }
    estado.resultados = encontrados
    if (!encontrados.length) {
      estado.paso = 'menu'
      salidas.push({ tipo: 'texto', texto: `No encontré "${corto(texto, 40)}". Prueba con otra palabra (por ejemplo la familia: codo, tubo, cable) o escribe "asesor".` })
      return fin()
    }
    estado.paso = 'resultados'
    salidas.push(listaProductos(
      aproximado
        ? `No encontré exactamente "${corto(texto, 40)}", pero tengo estos parecidos. Precios con IVA incluido; el total final lo confirma la tienda.`
        : `Encontré ${encontrados.length === 10 ? 'estos' : encontrados.length} productos. Precios con IVA incluido; el total final lo confirma la tienda.`,
      encontrados, estado, ctx,
    ))
    const enlace = encontrados.length === 1 ? enlaceProducto(ctx.negocio.web, encontrados[0]) : enlaceBusqueda(ctx.negocio.web, aproximado ? texto.split(' ')[0] : texto)
    if (enlace) salidas.push({ tipo: 'texto', texto: `${encontrados.length === 1 ? 'Míralo' : 'Míralos'} en la tienda: ${enlace}`, vistaPrevia: true })
    return fin()
  }

  salidas.push(menuCfg('No te entendí. Escribe el producto que buscas o elige una opción.'))
  estado.paso = 'menu'
  return fin()
}

/**
 * Lista de productos para elegir. Las filas apuntan a su posición en estado.resultados: si los productos no están ahí
 * (parecidos), se agregan al final para que la lista anterior siga sirviendo.
 */
function listaProductos(texto: string, productos: ProductoAsistente[], estado: EstadoConversacion, ctx: ContextoAsistente, boton = 'Ver productos'): Salida {
  const filas = productos.slice(0, 10).map((p) => {
    let i = estado.resultados.findIndex((r) => r.producto_id === p.producto_id)
    if (i < 0) {
      estado.resultados = [...estado.resultados, p].slice(-30)
      i = estado.resultados.length - 1
    }
    return {
      id: `producto:${i}`,
      titulo: corto(nombreProducto(p), 24),
      descripcion: corto(`${pesos(precioVigente(p, 1, ctx.ahora))}${p.vender_por_fraccion ? ` / ${p.medida_venta ?? 'unidad'}` : ''} · ${DISPONIBILIDAD[p.disponibilidad]}${p.marca && p.marca !== 'Generica' ? ` · ${p.marca}` : ''}`, 72),
    }
  })
  return { tipo: 'lista', texto, boton, filas }
}

/** Hasta 4 parecidos disponibles, distintos del producto y de lo que ya lleva */
async function buscarParecidos(p: ProductoAsistente, estado: EstadoConversacion, ctx: ContextoAsistente): Promise<ProductoAsistente[]> {
  if (!ctx.similares) return []
  const lleva = new Set(estado.carrito.map((l) => l.producto_id))
  const todos = await ctx.similares(p).catch(() => [] as ProductoAsistente[])
  return todos.filter((x) => x.producto_id !== p.producto_id && !lleva.has(x.producto_id) && x.disponibilidad !== 'agotado').slice(0, 4)
}

const ESTADOS_PEDIDO: Record<string, string> = {
  recibido: 'recibido; la tienda lo está revisando',
  cotizada: 'cotizado; te enviamos la cotización',
  aceptado: 'aceptado',
  alistamiento: 'en alistamiento',
  listo: 'listo para entregar',
  entregado: 'entregado',
  cancelado: 'cancelado',
  venta_anulada: 'en revisión',
}

function confirmar(e: EstadoConversacion): Salida {
  const entrega = e.entrega === 'domicilio' ? `A domicilio: ${e.direccion}, ${e.barrio} (el costo del domicilio se suma según la zona)` : 'Recoger en la tienda'
  return {
    tipo: 'botones',
    texto: `${resumenCarrito(e.carrito)}\n${entrega}\nA nombre de: ${e.nombre}\n¿Envío el pedido?`,
    botones: [{ id: 'confirmar', titulo: 'Enviar pedido' }, { id: 'cancelar', titulo: 'Cambiar algo' }],
  }
}

function horarioTexto(ctx: ContextoAsistente): string {
  const n = ctx.negocio
  return [
    n.direccion ? `Estamos en ${n.direccion}${n.ciudad ? `, ${n.ciudad}` : ''}.` : null,
    n.horario ? `Horario: ${n.horario}.` : null,
    n.web ? `Catálogo: ${n.web}` : null,
  ].filter(Boolean).join(' ') || `${n.nombre}.`
}
