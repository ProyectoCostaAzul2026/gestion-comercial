'use client'

import { useState, useCallback, useMemo, useSyncExternalStore, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { calcularIvaUnitario } from '@/lib/precio-utils'
import { enPlural, ordenarTramos, precioConCantidad, preciosFraccion, type TramoPrecio } from '@/lib/precios-cantidad'
import { leerPromocion, precioBase, promocionTerminada, textoHasta, type PromocionVigente } from '@/lib/promociones-precio'
import { baseConEspecial, leerEspecial, type ListaAplicada, type PrecioEspecial } from '@/lib/listas-precios'
import { cobroKits, planKit, textoDescuento } from '@/lib/kits'
import { firmaCupon, formatoEmitido, normalizarCodigo, textoCuponWhatsApp, type CuponEntregado } from '@/lib/cupones'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { Dialogo } from '@/components/ui/dialogo'
import { CAMPOS_PRODUCTO_VENTA } from '@/lib/campos-venta'
import { AvisoPrecioCantidad } from './precios-cantidad'
import { toast } from '@/lib/avisos'
import { LLAVES_VACIO, LlavesEnVenta, type DatosLlavesVenta } from './llaves-en-venta'
import { Button } from '@/components/ui/button'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Search, Plus, Minus, Trash2, AlertTriangle, ArrowRightLeft, Wrench, Check, ChevronDown, ChevronLeft,
  ChevronRight, Percent, PackagePlus, ShoppingBasket, UserRound, Boxes, Ticket, Copy, MessageCircle,
} from 'lucide-react'
import { MedioPagoIcono } from '@/components/ui/medio-pago-icono'
import { CobroQr, type CobroPagado } from '@/components/modulos/cobro-qr'
import { AyudaPesoVenta } from './peso-por-unidad'
import { useNavegacion } from '@/lib/navegacion'
import { MapaDialogo } from './mapa-dialogo'
import { UbicacionDesplegable } from './ubicacion-desplegable'

type MetodoPago = 'efectivo' | 'nequi' | 'daviplata' | 'tarjeta'

interface ClienteSearch {
  id: string
  nombre: string
  telefono: string | null
  nit_cc: string | null
  email: string | null
  es_cliente_generico: boolean
}

interface ProductoSearch {
  unidad_medida: string | null
  id: string
  nombre: string
  codigo: string | null
  precio_venta: number
  stock_almacen: number
  stock_bodega: number
  ubicacion: string | null
  vender_por_fraccion: boolean
  medida_venta: string | null
  cantidad_total_unidad: number | null
  cantidad_minima_venta: number | null
  precio_por_unidad_medida: number | null
  remanente_fraccion: number
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  imagen_url: string | null
  /** Peso de una unidad en gramos, si el producto se cuenta por peso */
  peso_unitario_g?: number | null
  /** Precios por cantidad (buscar_productos), de menor a mayor cantidad mínima */
  precios_cantidad?: TramoPrecio[] | null
  /** Precios por cantidad de la fracción (metros, kilos) */
  precios_fraccion?: TramoPrecio[] | null
  /** Promoción vigente (buscar_productos o promociones_vigentes): su precio es la base de la venta por unidades */
  promocion?: PromocionVigente | null
}

/** Marca de tiempo para las claves de las líneas de un kit (fuera del componente: el compilador de React no la toma por render) */
const selloKit = () => Date.now()

interface KitVenta {
  id: string
  nombre: string
  /** Descuento si se lleva completo (0: el kit solo agrega sus productos, cada uno a su precio de siempre) */
  descuento_pct: number
  componentes: { producto_id: string; cantidad: number; precio_kit: number }[]
}

/** Kit al que pertenece una línea por unidades (solo kits con descuento). La línea se cobra al menor entre su precio de
 * kit y el que ya tendría, mientras el kit esté completo en la venta (kitsCompletos, igual que registrar_venta). */
export interface KitLinea {
  id: string
  nombre: string
  descuento_pct: number
  /** Productos del kit y lo que lleva de cada uno; vacío mientras no se ha leído (venta que sale de un pedido web) */
  componentes: { producto_id: string; cantidad: number }[]
  /** Precio por unidad de este producto en el kit completo */
  precio_kit: number
}

interface ServicioSearch {
  id: string
  nombre: string
  descripcion: string | null
  precio: number
}

interface ItemCarrito {
  key: string
  producto_id: string
  nombre: string
  precio_unitario: number
  iva_unitario: number
  cantidad: number
  stock_almacen: number
  stock_bodega: number
  ubicacion: string | null
  descuento_habilitado: boolean
  descuento_porcentaje: number
  es_fraccionado: boolean
  cantidad_fraccion: number
  medida_venta: string | null
  cantidad_minima_venta: number | null
  remanente_fraccion: number
  cantidad_total_unidad: number | null
  imagen_url: string | null
  /** Peso de una unidad en gramos: la venta muestra cuánto pesar (solo en unidades completas) */
  peso_unitario_g: number | null
  /** Precio base por unidad (el de la promoción vigente o el normal); precio_unitario es este o el del tramo de precio
   * por cantidad que aplique */
  precio_base: number
  /** Precio normal, para mostrarlo tachado cuando la línea va en promoción */
  precio_normal?: number
  /** Promoción de la que sale precio_base (null: sin promoción). Esa línea no admite descuento */
  promocion?: PromocionVigente | null
  /** Lista de precios del cliente de la que sale precio_base (null: sin lista). Esa línea no admite descuento */
  lista?: ListaAplicada | null
  /** IVA del producto en % (0 si no tiene), para el IVA contenido en el precio que se cobre */
  porcentaje_iva: number
  /** Precios por cantidad: los de la unidad completa o, en una línea por fracción, los de la fracción */
  tramos: TramoPrecio[]
  /** Cantidad mínima del tramo que aplica (null: precio normal). Esa línea no admite descuento */
  tramo_desde: number | null
  /** En una línea por fracción, lo que vale la unidad completa: avisa cuando sale mejor llevarla */
  precio_completo?: number
  /** Kit con descuento del que hace parte la línea. Esa línea no admite descuento ni la venta descuento global */
  kit?: KitLinea | null
  /** Si la línea del kit se cobra con su precio de kit (true) o con el que ya tenía, más barato (false). null: sin kit */
  precio_kit_aplica?: boolean | null
  /** La línea lleva el descuento de un cupón: 'caja' (el cupón de esta venta, ver cupon) o 'pedido' (el que ya usó el
   * pedido web). Su descuento no se cambia a mano y la venta no admite otro descuento. */
  cupon?: 'caja' | 'pedido' | null
}

/** Cupón aplicado en caja (validar_cupon_caja). Si cambian las líneas o el cliente (firma), se quita. */
export interface CuponVenta {
  codigo: string
  nombre: string
  pct: number
  descuento: number
  firma: string
}

interface ServicioCarrito {
  key: string
  servicio_id: string | null
  nombre_servicio: string
  precio_aplicado: number
  descuento_habilitado: boolean
  descuento_porcentaje: number
}

interface PagoItem {
  metodo: MetodoPago
  monto: number
  monto_recibido: number
  vueltas: number
}

interface AlertaStockInfo {
  productoId: string
  productoNombre: string
  stockAlmacen: number
  stockBodega: number
  cantidadNecesaria: number
}

/**
 * Lo que hay que guardar de una venta sin registrar para retomarla (ventas paralelas, borradores y transferencias).
 * Debe ser JSON: se guarda en ventas_en_curso.datos.
 */
export interface EstadoVenta {
  cliente: ClienteSearch
  carrito: ItemCarrito[]
  serviciosCarrito: ServicioCarrito[]
  descuentoHabilitado: boolean
  descuentoTotalActivo: boolean
  descuentoTotalPct: number
  editandoTotalManual: boolean
  totalManual: string
  esCredito: boolean
  fechaPagoCredito: string
  esMixto: boolean
  metodoPagoUnico: MetodoPago
  pagos: PagoItem[]
  facturaElectronica: boolean
  emailFactura: string
  observaciones: string
  paso: 'venta' | 'cobro'
  /** Pedido de la página web del que salió la venta: al registrarla, el pedido queda entregado con esta venta */
  pedidoWebId?: string
  /** Cupón aplicado en caja */
  cupon?: CuponVenta | null
}

/** Lo que se ve de una venta en su pestaña */
export interface ResumenVenta {
  cliente: string
  lineas: number
  total: number
}

interface NuevaVentaFormProps {
  clienteGeneral: ClienteSearch
  catalogo: ServicioSearch[]
  maxDescuentoPct?: number
  whatsappNegocio?: string | null
  /** Para retomar una venta guardada */
  inicial?: Partial<EstadoVenta>
  /** Cada cambio de la venta (para guardarla y mostrarla en su pestaña) */
  onCambio?: (estado: EstadoVenta, resumen: ResumenVenta) => void
  /** Al registrarla: si se pasa, quien la contiene decide a dónde ir */
  onRegistrada?: (ventaId: string, conRecibo: boolean) => void
  /** Botón atrás del encabezado (en el paso de armar la venta) */
  onSalir?: () => void
  /** Pestañas de ventas paralelas, debajo del encabezado */
  pestanas?: React.ReactNode
  /** Botones extra del encabezado (pasar la venta, nueva venta paralela) */
  accionesCabecera?: React.ReactNode
  /** Prefijo de los id de los campos (hay varias ventas en la misma página) */
  prefijoId?: string
}

const METODOS: MetodoPago[] = ['efectivo', 'nequi', 'daviplata', 'tarjeta']
const METODO_LABEL: Record<MetodoPago, string> = {
  efectivo: 'Efectivo',
  nequi: 'Nequi',
  daviplata: 'Daviplata',
  tarjeta: 'Tarjeta',
}

// IVA informativo por unidad: el contenido en el precio de venta, que ya trae el IVA
// (iva_incluido se refiere al costo, no al precio). Debe coincidir con registrar_venta.
function calcularIva(p: Pick<ProductoSearch, 'tiene_iva' | 'porcentaje_iva' | 'precio_venta'>): number {
  if (!p.tiene_iva) return 0
  return calcularIvaUnitario(p.precio_venta, p.porcentaje_iva)
}

// Redondea hacia arriba a la centena, como las RPC de venta. Primero lleva el valor a centavos para que un
// error de coma flotante (35700.000000001) no sume $100 al total.
function redondear100(valor: number): number {
  const centavos = Math.round(valor * 100) / 100
  if (centavos % 100 === 0) return centavos
  return Math.ceil(centavos / 100) * 100
}

// Una línea de un kit completo que se cobra con su precio de kit (más barato que el que tendría sin el kit)
function enKit(item: ItemCarrito): boolean {
  return !item.es_fraccionado && !!item.kit && item.precio_kit_aplica === true
}

// Una línea por unidades que se cobra con el precio de una promoción (no con un precio por cantidad o de kit más barato)
function enPromocion(item: ItemCarrito): boolean {
  return !item.es_fraccionado && item.tramo_desde == null && !!item.promocion && !enKit(item)
}

// Una línea por unidades que se cobra con el precio de la lista del cliente (no con un precio por cantidad o de kit más barato)
function enLista(item: ItemCarrito): boolean {
  return !item.es_fraccionado && item.tramo_desde == null && !!item.lista && !enKit(item)
}

/**
 * Precios de las líneas de los productos que van en un kit con descuento, como los cobra registrar_venta: el precio por
 * cantidad cuenta todo lo que se lleva del producto en la venta (líneas del kit y sueltas), y cada línea de un kit
 * completo se cobra al menor entre su precio de kit y el que ya tendría (promoción, lista o tramo), nunca los dos. Las
 * líneas de un kit que quedó incompleto pierden la marca y vuelven a su precio. Devuelve el mismo carrito si no cambia
 * nada, y los nombres de los kits que se deshicieron.
 */
function ajustarKits(carrito: ItemCarrito[]): { carrito: ItemCarrito[]; deshechos: string[] } {
  if (!carrito.some(i => !!i.kit) && new Set(carrito.filter(i => !i.es_fraccionado).map(i => i.producto_id)).size === carrito.filter(i => !i.es_fraccionado).length) {
    return { carrito, deshechos: [] }
  }
  const { resultado, deshechos } = cobroKits(
    carrito.map(i => ({
      producto_id: i.producto_id, cantidad: i.cantidad, porUnidad: !i.es_fraccionado, descuento_porcentaje: i.descuento_porcentaje,
      kit: i.kit ?? null,
    })),
    (indice, total) => {
      const { precio, tramo } = precioConCantidad(carrito[indice].precio_base, carrito[indice].tramos, total)
      return { precio, tramoDesde: tramo ? tramo.cantidad_minima : null }
    },
  )
  let cambio = false
  const nuevo = carrito.map((item, indice) => {
    const r = resultado[indice]
    if (!r) return item
    const sinDescuento = !!r.kit || r.tramoDesde != null || !!item.promocion || !!item.lista
    const listo: ItemCarrito = {
      ...item,
      kit: r.kit,
      precio_kit_aplica: r.kit ? r.aplica : null,
      precio_unitario: r.precio,
      iva_unitario: item.porcentaje_iva > 0 ? calcularIvaUnitario(r.precio, item.porcentaje_iva) : 0,
      tramo_desde: r.tramoDesde,
      ...(sinDescuento ? { descuento_habilitado: false, descuento_porcentaje: 0, cupon: null } : {}),
    }
    const igual = listo.kit === (item.kit ?? null) && listo.precio_kit_aplica === (item.precio_kit_aplica ?? null)
      && listo.precio_unitario === item.precio_unitario && listo.tramo_desde === item.tramo_desde
      && listo.descuento_porcentaje === item.descuento_porcentaje && listo.descuento_habilitado === item.descuento_habilitado
      && listo.iva_unitario === item.iva_unitario
    if (igual) return item
    cambio = true
    return listo
  })
  return { carrito: cambio ? nuevo : carrito, deshechos }
}

/** Precio de las líneas por fracción según todo lo que se lleva del producto por metros o kilos. Mismo carrito si nada cambia */
function ajustarFracciones(carrito: ItemCarrito[]): ItemCarrito[] {
  const indices = carrito.flatMap((it, i) => (it.es_fraccionado && it.tramos.length > 0 ? [i] : []))
  if (indices.length === 0) return carrito
  const precios = preciosFraccion(indices.map(i => ({
    producto_id: carrito[i].producto_id, cantidad: carrito[i].cantidad_fraccion, precioBase: carrito[i].precio_base, tramos: carrito[i].tramos,
  })))
  let cambio = false
  const nuevo = [...carrito]
  indices.forEach((i, k) => {
    const { precio, tramoDesde } = precios[k]
    if (carrito[i].precio_unitario === precio && carrito[i].tramo_desde === tramoDesde) return
    cambio = true
    nuevo[i] = {
      ...carrito[i], precio_unitario: precio, tramo_desde: tramoDesde,
      iva_unitario: carrito[i].porcentaje_iva > 0 ? calcularIvaUnitario(precio, carrito[i].porcentaje_iva) : 0,
    }
  })
  return cambio ? nuevo : carrito
}

/** Kits y fracciones: los precios que dependen de todo el carrito */
function ajustarPrecios(carrito: ItemCarrito[]): { carrito: ItemCarrito[]; deshechos: string[] } {
  const kits = ajustarKits(carrito)
  return { carrito: ajustarFracciones(kits.carrito), deshechos: kits.deshechos }
}

// Le pone a cada línea por unidades el precio especial que da la base de datos para el cliente de la venta (su lista o
// la promoción vigente, la más barata; sin especial, el normal). Devuelve la misma línea si no cambia nada.
function conEspecial(item: ItemCarrito, especial: PrecioEspecial | null, ahora: number): ItemCarrito {
  if (item.es_fraccionado || item.precio_normal == null) return item
  const { precio, promocion, lista } = baseConEspecial(item.precio_normal, especial, ahora)
  if (precio === item.precio_base && (promocion?.id ?? null) === (item.promocion?.id ?? null)
    && (lista?.id ?? null) === (item.lista?.id ?? null)) return item
  return conCantidad({ ...item, precio_base: precio, promocion, lista }, item.cantidad)
}

// Cambia la cantidad de una línea por unidades y le pone su precio: el del tramo de precio por cantidad que alcance o la
// base (promoción vigente o precio normal), con el IVA contenido en ese precio. Una línea con precio por cantidad o en
// promoción no lleva descuento. Es la misma regla de registrar_venta y registrar_venta_credito
// (src/lib/precios-cantidad.ts y src/lib/promociones-precio.ts).
function conCantidad(item: ItemCarrito, cantidad: number): ItemCarrito {
  if (item.es_fraccionado) return { ...item, cantidad }
  const { precio, tramo } = precioConCantidad(item.precio_base, item.tramos, cantidad)
  return {
    ...item,
    cantidad,
    precio_unitario: precio,
    iva_unitario: item.porcentaje_iva > 0 ? calcularIvaUnitario(precio, item.porcentaje_iva) : 0,
    tramo_desde: tramo ? tramo.cantidad_minima : null,
    ...(tramo || item.promocion || item.lista || item.kit ? { descuento_habilitado: false, descuento_porcentaje: 0, cupon: null } : {}),
  }
}

// Una línea cuya promoción ya terminó vuelve al precio normal (con su precio por cantidad, si alcanza): la base de
// datos tampoco la cobraría con el precio de la promoción. Si el cliente tiene lista, la consulta de precios especiales
// le pone después el de su lista.
function sinPromocionVencida(item: ItemCarrito, ahora: number): ItemCarrito {
  if (item.es_fraccionado || item.precio_normal == null || !promocionTerminada(item.promocion, ahora)) return item
  return conCantidad({ ...item, promocion: null, precio_base: item.precio_normal }, item.cantidad)
}

// El carrito con las promociones terminadas quitadas, o null si ninguna terminó
function sinPromocionesVencidas(carrito: ItemCarrito[]): ItemCarrito[] | null {
  const ahora = Date.now()
  return carrito.some(it => sinPromocionVencida(it, ahora) !== it) ? carrito.map(it => sinPromocionVencida(it, ahora)) : null
}

// Si cantidad es múltiplo de minimo, tolerando el error de coma flotante (0.3 / 0.1 da 2.9999999999999996)
function esMultiplo(cantidad: number, minimo: number): boolean {
  const veces = Math.round(cantidad / minimo)
  return Math.abs(veces * minimo - cantidad) < 1e-6
}

// Hasta que React conecte los eventos no debe parecer que la caja acepta búsquedas.
const sinCambios = () => () => {}
const listo = () => true
const esperando = () => false

function useBusquedaVenta<T>(operacion: 'buscar_clientes' | 'buscar_productos') {
  const [texto, setTexto] = useState('')
  const [respuesta, setRespuesta] = useState<{ consulta: string; filas: T[]; error: boolean }>()
  const consulta = texto.trim()

  useEffect(() => {
    if (!consulta) return
    const controlador = new AbortController()
    const espera = setTimeout(async () => {
      const { data, error } = await createClient().rpc(operacion, { p_query: consulta })
        .abortSignal(controlador.signal)
      if (!controlador.signal.aborted) {
        setRespuesta({ consulta, filas: (data ?? []) as T[], error: !!error })
      }
    }, 180)
    return () => {
      clearTimeout(espera)
      controlador.abort()
    }
  }, [consulta, operacion])

  function cambiar(valor: string) {
    if (valor.trim() !== consulta) setRespuesta(undefined)
    setTexto(valor)
  }

  const actual = respuesta?.consulta === consulta ? respuesta : undefined
  const filas = actual?.filas ?? []
  let aviso = ''
  if (consulta && !actual) aviso = 'Buscando…'
  else if (actual?.error) aviso = 'No pudimos buscar. Comprueba la conexión e intenta de nuevo.'
  else if (consulta && !filas.length) aviso = 'Sin resultados. Prueba con otro término.'
  return { texto, cambiar, filas, aviso }
}

export type ProductoVenta = ProductoSearch

/** Línea nueva del carrito para un producto: una unidad completa, o la fracción mínima (metros, kilos) */
function nuevaLinea(p: ProductoSearch, modo: 'completo' | 'fraccion'): ItemCarrito {
  if (modo === 'completo') {
    const promocion = leerPromocion(p.promocion)
    const base = precioBase(p.precio_venta, promocion)
    return {
      key: `${p.id}-completo-${Date.now()}`,
      producto_id: p.id, nombre: p.nombre,
      precio_unitario: base, iva_unitario: calcularIva({ ...p, precio_venta: base }),
      cantidad: 1, stock_almacen: p.stock_almacen, stock_bodega: p.stock_bodega, ubicacion: p.ubicacion,
      descuento_habilitado: false, descuento_porcentaje: 0,
      es_fraccionado: false, cantidad_fraccion: 0,
      medida_venta: null, cantidad_minima_venta: null,
      remanente_fraccion: p.remanente_fraccion, cantidad_total_unidad: p.cantidad_total_unidad,
      imagen_url: p.imagen_url, peso_unitario_g: p.peso_unitario_g ?? null,
      precio_base: base, precio_normal: p.precio_venta,
      promocion: base < p.precio_venta ? promocion : null, porcentaje_iva: p.tiene_iva ? p.porcentaje_iva : 0,
      tramos: p.precios_cantidad ?? [], tramo_desde: null,
    }
  }
  return {
    key: `${p.id}-fraccion-${Date.now()}`,
    producto_id: p.id, nombre: `${p.nombre} (fracción)`,
    // IVA contenido en el precio de cada metro o kilo
    precio_unitario: p.precio_por_unidad_medida ?? 0,
    iva_unitario: p.tiene_iva ? calcularIvaUnitario(p.precio_por_unidad_medida ?? 0, p.porcentaje_iva) : 0,
    cantidad: 1, stock_almacen: p.stock_almacen, stock_bodega: p.stock_bodega, ubicacion: p.ubicacion,
    descuento_habilitado: false, descuento_porcentaje: 0,
    es_fraccionado: true, cantidad_fraccion: p.cantidad_minima_venta ?? 1,
    medida_venta: p.medida_venta, cantidad_minima_venta: p.cantidad_minima_venta,
    remanente_fraccion: p.remanente_fraccion, cantidad_total_unidad: p.cantidad_total_unidad,
    imagen_url: p.imagen_url, peso_unitario_g: null,
    precio_base: p.precio_por_unidad_medida ?? 0, porcentaje_iva: p.tiene_iva ? p.porcentaje_iva : 0,
    tramos: p.precios_fraccion ?? [], tramo_desde: null, precio_completo: p.precio_venta,
  }
}

/**
 * Línea del carrito con la cantidad ya elegida (pedido de la página web): unidades con su precio por cantidad, o una
 * fracción con los metros o kilos pedidos. El stock se revisa al cobrar, como en cualquier venta.
 */
export function lineaConCantidad(p: ProductoSearch, modo: 'completo' | 'fraccion', cantidad: number, n = 0, kit?: { id: string; nombre: string } | null): ItemCarrito {
  // Una línea de kit del pedido llega con el kit sin leer: la venta lo lee (kits_venta) y le pone su precio de kit
  const marca: Partial<ItemCarrito> = kit && modo === 'completo'
    ? { kit: { id: kit.id, nombre: kit.nombre, descuento_pct: 0, componentes: [], precio_kit: 0 } }
    : {}
  const base = { ...nuevaLinea(p, modo), ...marca, key: `${p.id}-${modo}-pedido-${n}` }
  if (modo === 'fraccion') return { ...base, cantidad_fraccion: cantidad }
  return conCantidad(base, Math.max(1, Math.round(cantidad)))
}

export function NuevaVentaForm({ clienteGeneral, catalogo, maxDescuentoPct = 0.10, whatsappNegocio, inicial, onCambio, onRegistrada, onSalir, pestanas, accionesCabecera, prefijoId = '' }: NuevaVentaFormProps) {
  const { volver, reemplazar } = useNavegacion()
  const supabase = createClient()

  // ── Duplicados de llaves (garantía) ──
  const [llaves, setLlaves] = useState<DatosLlavesVenta>(LLAVES_VACIO)
  const cambiarLlaves = useCallback((c: Partial<DatosLlavesVenta>) => setLlaves(prev => ({ ...prev, ...c })), [])

  // ── Cliente ──
  const [cliente, setCliente] = useState<ClienteSearch>(inicial?.cliente ?? clienteGeneral)
  const interactivo = useSyncExternalStore(sinCambios, listo, esperando)
  const busquedaCliente = useBusquedaVenta<ClienteSearch>('buscar_clientes')
  const [mostrarNuevoCliente, setMostrarNuevoCliente] = useState(false)
  const [nuevoCliente, setNuevoCliente] = useState({ nombre: '', telefono: '', nit_cc: '', email: '' })
  const [guardandoCliente, setGuardandoCliente] = useState(false)

  // ── Carrito ──
  const [carrito, setCarrito] = useState<ItemCarrito[]>(inicial?.carrito ?? [])
  // «¿Dónde está?» de una línea de la venta: el mapa en una ventana, sin salir de la venta
  const [dondeEsta, setDondeEsta] = useState<{ id: string; nombre: string } | null>(null)
  // Si una promoción termina con la venta abierta, sus líneas pasan al precio normal: se revisa cada 30 segundos y
  // antes de cobrar, así la pantalla nunca muestra un precio que la base de datos ya no cobra.
  useEffect(() => {
    const revisar = () => {
      const nuevo = sinPromocionesVencidas(carrito)
      if (!nuevo) return
      setCarrito(nuevo)
      toast.info('Terminó una promoción: esos productos pasaron a su precio normal')
    }
    revisar()
    const reloj = window.setInterval(revisar, 30_000)
    return () => window.clearInterval(reloj)
  }, [carrito])

  // Kits con descuento: cada cambio del carrito revisa que sigan completos y les pone su precio (ajustarPrecios). Si uno
  // queda incompleto (se quitó un producto o cambió una cantidad), sus productos vuelven a su precio de siempre.
  useEffect(() => {
    const ajustar = () => {
      const { carrito: nuevo, deshechos } = ajustarPrecios(carrito)
      if (nuevo === carrito) return
      setCarrito(nuevo)
      if (deshechos.length > 0) {
        toast.info(`${deshechos.length === 1 ? `El kit "${deshechos[0]}" quedó incompleto` : `Los kits ${deshechos.map(n => `"${n}"`).join(', ')} quedaron incompletos`}: sus productos vuelven a su precio de siempre`)
      }
    }
    ajustar()
  }, [carrito])

  // Una venta que sale de un pedido web trae las líneas del kit marcadas pero sin sus productos: se leen aquí. Si el
  // kit ya no está activo o perdió el descuento, las líneas quedan normales.
  const kitsPorLeer = [...new Set(carrito.filter(i => i.kit && i.kit.componentes.length === 0).map(i => i.kit!.id))].sort().join(',')
  useEffect(() => {
    if (!kitsPorLeer) return
    let vigente = true
    createClient().rpc('kits_venta').then(({ data }) => {
      if (!vigente) return
      const porId = new Map((data ?? []).map(k => [k.id, k]))
      setCarrito(prev => prev.map(it => {
        if (!it.kit || it.kit.componentes.length > 0) return it
        const k = porId.get(it.kit.id)
        const componentes = (Array.isArray(k?.componentes) ? k.componentes : []) as { producto_id: string; cantidad: number; precio_kit: number }[]
        const propio = componentes.find(c => c.producto_id === it.producto_id)
        if (!k || !(Number(k.descuento_pct) > 0) || !propio) return conCantidad({ ...it, kit: null, precio_kit_aplica: null }, it.cantidad)
        return {
          ...it,
          kit: {
            id: k.id, nombre: k.nombre, descuento_pct: Number(k.descuento_pct), precio_kit: Number(propio.precio_kit),
            componentes: componentes.map(c => ({ producto_id: c.producto_id, cantidad: Number(c.cantidad) })),
          },
        }
      }))
    })
    return () => { vigente = false }
  }, [kitsPorLeer])

  // Lista de precios del cliente elegido (null: no tiene, o es el cliente general)
  const [listaCliente, setListaCliente] = useState<{ clienteId: string; lista: { id: string; nombre: string } | null }>()
  useEffect(() => {
    let vigente = true
    if (cliente.es_cliente_generico) return
    createClient().from('cliente_listas').select('lista_id, listas_precios!inner(nombre, activa)').eq('cliente_id', cliente.id)
      .eq('listas_precios.activa', true).maybeSingle()
      .then(({ data }) => {
        if (!vigente) return
        const fila = data as { lista_id: string; listas_precios: { nombre: string } } | null
        setListaCliente({ clienteId: cliente.id, lista: fila ? { id: fila.lista_id, nombre: fila.listas_precios.nombre } : null })
      })
    return () => { vigente = false }
  }, [cliente.id, cliente.es_cliente_generico])
  const listaDelCliente = !cliente.es_cliente_generico && listaCliente?.clienteId === cliente.id ? listaCliente.lista : null

  // Con un cliente que tiene lista (o si el carrito trae precios de una lista de otro cliente), cada línea por unidades
  // toma el precio especial que da la base de datos para ese cliente. Un cliente sin lista no consulta nada: paga
  // exactamente lo que pagaba antes. La clave incluye la promoción de cada línea, así al terminar una se vuelve a consultar.
  const claveEspeciales = carrito.filter(i => !i.es_fraccionado)
    .map(i => `${i.producto_id}:${i.promocion?.id ?? ''}:${i.lista?.id ?? ''}`).sort().join(',')
  const hayListaEnCarrito = carrito.some(i => !!i.lista)
  useEffect(() => {
    if (!claveEspeciales || (!listaDelCliente && !hayListaEnCarrito)) return
    let vigente = true
    const ids = [...new Set(claveEspeciales.split(',').map(c => c.split(':')[0]))]
    createClient().rpc('precios_especiales', { p_cliente_id: cliente.id, p_productos: ids }).then(({ data, error }) => {
      if (!vigente || error) return
      const especiales = new Map<string, PrecioEspecial | null>()
      for (const fila of data ?? []) especiales.set(fila.producto_id, leerEspecial(fila.especial))
      const ahora = Date.now()
      setCarrito(prev => {
        const nuevo = prev.map(it => conEspecial(it, especiales.get(it.producto_id) ?? null, ahora))
        return nuevo.some((it, i) => it !== prev[i]) ? nuevo : prev
      })
    })
    return () => { vigente = false }
  }, [claveEspeciales, cliente.id, listaDelCliente, hayListaEnCarrito])
  // Pantalla: armar la venta o cobrar; paneles que se abren a pedido
  const [paso, setPaso] = useState<'venta' | 'cobro'>(inicial?.paso ?? 'venta')
  const [mostrarCliente, setMostrarCliente] = useState(false)
  const [mostrarServicios, setMostrarServicios] = useState(false)
  const [mostrarKits, setMostrarKits] = useState(false)
  // Kits activos (null: todavía no se han leído); se leen la primera vez que se abre el panel
  const [kits, setKits] = useState<KitVenta[] | null>(null)
  const [agregandoKit, setAgregandoKit] = useState<string | null>(null)
  const busquedaProducto = useBusquedaVenta<ProductoSearch>('buscar_productos')
  const [mostrarAltaRapida, setMostrarAltaRapida] = useState(false)
  const [altaRapida, setAltaRapida] = useState({ nombre: '', precio: 0, margen: 30, unidades: 1 })
  const [guardandoAltaRapida, setGuardandoAltaRapida] = useState(false)
  const [alertaStock, setAlertaStock] = useState<AlertaStockInfo | null>(null)
  const [transfiriendo, setTransfiriendo] = useState(false)
  const [cantidadTransferir, setCantidadTransferir] = useState(1)

  // ── Servicios ──
  const [serviciosCarrito, setServiciosCarrito] = useState<ServicioCarrito[]>(inicial?.serviciosCarrito ?? [])
  const [mostrarNuevoServicio, setMostrarNuevoServicio] = useState(false)
  const [nuevoServicio, setNuevoServicio] = useState({ nombre: '', descripcion: '', precio: 0 })
  const [guardandoServicio, setGuardandoServicio] = useState(false)

  // ── Descuentos ──
  const [descuentoHabilitado, setDescuentoHabilitado] = useState(inicial?.descuentoHabilitado ?? false)
  const [descuentoTotalActivo, setDescuentoTotalActivo] = useState(inicial?.descuentoTotalActivo ?? false)
  const [descuentoTotalPct, setDescuentoTotalPct] = useState(inicial?.descuentoTotalPct ?? 5)
  const [editandoTotalManual, setEditandoTotalManual] = useState(inicial?.editandoTotalManual ?? false)
  const [totalManual, setTotalManual] = useState(inicial?.totalManual ?? '')

  // ── Crédito ──
  const [esCredito, setEsCredito] = useState(inicial?.esCredito ?? false)
  const [fechaPagoCredito, setFechaPagoCredito] = useState(inicial?.fechaPagoCredito ?? '')

  // ── Pago ──
  const [esMixto, setEsMixto] = useState(inicial?.esMixto ?? false)
  const [metodoPagoUnico, setMetodoPagoUnico] = useState<MetodoPago>(inicial?.metodoPagoUnico ?? 'efectivo')
  const [pagos, setPagos] = useState<PagoItem[]>(inicial?.pagos ?? [
    { metodo: 'efectivo', monto: 0, monto_recibido: 0, vueltas: 0 },
  ])

  // ── Otros ──
  const [facturaElectronica, setFacturaElectronica] = useState(inicial?.facturaElectronica ?? false)
  const [emailFactura, setEmailFactura] = useState(inicial?.emailFactura ?? '')
  const [observaciones, setObservaciones] = useState(inicial?.observaciones ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [submitAction, setSubmitAction] = useState<'con_recibo' | 'sin_recibo'>('sin_recibo')

  // ── Cupón (sql/cupones.sql) ──
  // Se valida en la base con el cliente y las líneas; las líneas a precio normal reciben el porcentaje que da su precio
  // con cupón. Si después cambian las líneas o el cliente, el cupón se quita y hay que volver a aplicarlo.
  const [cupon, setCupon] = useState<CuponVenta | null>(inicial?.cupon ?? null)
  const [mostrarCupon, setMostrarCupon] = useState(false)
  const [codigoCupon, setCodigoCupon] = useState('')
  const [aplicandoCupon, setAplicandoCupon] = useState(false)
  const [entregados, setEntregados] = useState<{ cupones: CuponEntregado[]; faltaTelefono: boolean; seguir: () => void } | null>(null)
  const firmaActual = firmaCupon(carrito, cliente.id)
  const hayCuponPedido = carrito.some(i => i.cupon === 'pedido')
  // Se ajusta durante el render (no en un efecto) para que no haya un render intermedio con el cupón viejo
  const [avisoCupon, setAvisoCupon] = useState<{ codigo: string } | null>(null)
  const sinCuponCaja = (prev: ItemCarrito[]) =>
    prev.map(it => it.cupon === 'caja' ? { ...it, cupon: null, descuento_habilitado: false, descuento_porcentaje: 0 } : it)
  if (cupon && cupon.firma !== firmaActual) {
    setCupon(null)
    setCarrito(sinCuponCaja)
    setAvisoCupon({ codigo: cupon.codigo })
  } else if (!cupon && carrito.some(i => i.cupon === 'caja')) {
    // Una venta retomada con líneas de cupón de caja pero sin el cupón (no debería pasar): se quitan esos descuentos
    setCarrito(sinCuponCaja)
  }
  useEffect(() => {
    if (avisoCupon) toast.info(`Cambió la venta: se quitó el cupón ${avisoCupon.codigo}. Aplícalo otra vez si sigue sirviendo.`)
  }, [avisoCupon])

  const aplicarCupon = async () => {
    const codigo = normalizarCodigo(codigoCupon)
    if (!codigo) { toast.error('Escribe el código del cupón'); return }
    if (cliente.es_cliente_generico) { toast.error('Para usar un cupón elige el cliente, con su celular'); return }
    if (descuentoHabilitado) { toast.error('Quita el descuento manual para usar un cupón: no se suman'); return }
    if (hayCuponPedido) { toast.error('Este pedido ya trae su cupón'); return }
    if (carrito.length === 0) { toast.error('Agrega primero los productos'); return }
    setAplicandoCupon(true)
    const { data, error } = await supabase.rpc('validar_cupon_caja', {
      p_codigo: codigo,
      p_cliente_id: cliente.id,
      p_items: carrito.map(i => ({
        producto_id: i.producto_id, cantidad: i.es_fraccionado ? 1 : i.cantidad, precio_unitario: i.precio_unitario,
        es_fraccionado: i.es_fraccionado, kit_id: i.kit && !i.es_fraccionado ? i.kit.id : null,
      })),
    })
    setAplicandoCupon(false)
    if (error) { toast.error('No se pudo revisar el cupón', { description: error.message }); return }
    const r = data as { ok: boolean; mensaje?: string; codigo?: string; nombre?: string; descuento_pct?: number; descuento?: number;
      lineas?: { producto_id: string; descuento_porcentaje: number }[] }
    if (!r?.ok) { toast.error(r?.mensaje ?? 'El cupón no sirve para esta venta'); return }
    const porProducto = new Map((r.lineas ?? []).map(l => [l.producto_id, Number(l.descuento_porcentaje)]))
    setCarrito(prev => prev.map(it => {
      const pct = !it.es_fraccionado && !it.kit ? porProducto.get(it.producto_id) : undefined
      return pct ? { ...it, cupon: 'caja', descuento_habilitado: true, descuento_porcentaje: pct } : it
    }))
    setCupon({ codigo: r.codigo ?? codigo, nombre: r.nombre ?? '', pct: Number(r.descuento_pct), descuento: Number(r.descuento ?? 0), firma: firmaActual })
    setCodigoCupon('')
    toast.success(`Cupón ${r.codigo ?? codigo} aplicado`, { description: `${r.descuento_pct} % en ${porProducto.size} ${porProducto.size === 1 ? 'producto' : 'productos'}` })
  }

  const quitarCupon = () => {
    setCupon(null)
    setCarrito(prev => prev.map(it => it.cupon === 'caja' ? { ...it, cupon: null, descuento_habilitado: false, descuento_porcentaje: 0 } : it))
  }

  /**
   * Después de registrar: pide los cupones que ganó el cliente. Nunca frena la venta. El uso del cupón de caja ya quedó
   * con la venta (registrar_venta_con_cupon y registrar_venta_credito_con_cupon, en la misma transacción).
   */
  // Factura electrónica al vender (solo si en Configuración está encendido "Emitir sola al vender"); no detiene la caja
  const facturarAlVender = (ventaId: string) => {
    if (!facturaElectronica) return
    fetch('/api/facturacion/emitir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'facturar', ventaId, automatica: true }),
    })
      .then((r) => r.json())
      .then((r: { estado?: string; numero?: string; mensajes?: string[] }) => {
        if (r.estado === 'aceptada') toast.success(`Factura ${r.numero ?? ''} emitida`, { description: (r.mensajes ?? []).join(' ') })
        else if (r.estado && r.estado !== 'omitida') toast.warning('La factura electrónica no salió', { description: `${(r.mensajes ?? []).join(' ')} Reintenta desde el detalle de la venta.` })
      })
      .catch(() => toast.warning('La factura electrónica no salió', { description: 'Reintenta desde el detalle de la venta.' }))
  }

  const despuesDeRegistrar = async (ventaId: string, seguir: () => void) => {
    facturarAlVender(ventaId)
    // Los duplicados de llaves quedan anotados con quién los hizo y el cliente, para la garantía
    const duplicados = llaves.registrar ? llaves.modelos.flatMap(id => {
      const cantidad = carrito.filter(i => i.producto_id === id && !i.es_fraccionado).reduce((s, i) => s + i.cantidad, 0)
      return cantidad > 0 ? [{
        producto_id: id, cantidad, venta_id: ventaId, hecha_por: llaves.hechaPor || null,
        ...(cliente.es_cliente_generico ? { cliente_nombre: llaves.nombre, cliente_telefono: llaves.telefono } : {}),
      }] : []
    }) : []
    if (duplicados.length > 0) {
      const { error: errLlaves } = await supabase.rpc('registrar_duplicados_llave', { p_llaves: duplicados })
      if (errLlaves) toast.warning('El duplicado de la llave no quedó anotado', { description: `${errLlaves.message}. Regístralo en Llaves.` })
    }
    if (cobroQr) {
      const { error: errCobro } = await supabase.rpc('vincular_venta_cobro', { p_id: cobroQr.cobroId, p_venta_id: ventaId })
      if (errCobro) toast.warning('El cobro con QR no quedó unido a la venta', { description: `${errCobro.message}. Referencia ${cobroQr.referencia}.` })
      setCobroQr(null)
    }
    const { data, error } = await supabase.rpc('emitir_cupones_venta', { p_venta_id: ventaId })
    if (error) { console.warn('Cupones automáticos:', error.message); seguir(); return }
    const r = data as { cupones?: CuponEntregado[]; falta_telefono?: boolean } | null
    const cupones = r?.cupones ?? []
    if (cupones.length === 0 && !r?.falta_telefono) { seguir(); return }
    setEntregados({ cupones, faltaTelefono: !!r?.falta_telefono, seguir })
  }

  // ─── Cálculos ────────────────────────────────────────────────────────────

  const descuentosPorProducto = useMemo(() =>
    carrito.reduce((sum, item) => {
      if (item.es_fraccionado || !item.descuento_habilitado) return sum
      return sum + item.precio_unitario * item.cantidad * (item.descuento_porcentaje / 100)
    }, 0), [carrito])

  const descuentosPorServicio = useMemo(() =>
    serviciosCarrito.reduce((sum, s) => {
      if (!s.descuento_habilitado) return sum
      return sum + s.precio_aplicado * (s.descuento_porcentaje / 100)
    }, 0), [serviciosCarrito])

  const subtotalProductosBruto = useMemo(() =>
    carrito.reduce((sum, item) => {
      if (item.es_fraccionado) return sum + item.precio_unitario * item.cantidad_fraccion
      return sum + item.precio_unitario * item.cantidad
    }, 0), [carrito])

  const subtotalServicios = useMemo(() =>
    serviciosCarrito.reduce((sum, s) => sum + s.precio_aplicado, 0), [serviciosCarrito])

  const subtotalTotal = useMemo(() =>
    subtotalProductosBruto - descuentosPorProducto + subtotalServicios - descuentosPorServicio,
    [subtotalProductosBruto, descuentosPorProducto, subtotalServicios, descuentosPorServicio])

  // Una venta con precio por cantidad o promoción no admite descuento global ni total editado (la BD también lo exige):
  // haya una línea así, esas dos opciones quedan apagadas
  const hayPrecioCantidad = carrito.some(i => i.tramo_desde != null || (!i.es_fraccionado && (enPromocion(i) || enLista(i) || !!i.kit)))
  // Un cupón tampoco se suma a otro descuento
  const hayCupon = !!cupon || carrito.some(i => !!i.cupon)
  const descuentoTotalVigente = descuentoTotalActivo && !hayPrecioCantidad && !hayCupon
  const totalManualVigente = editandoTotalManual && !hayPrecioCantidad && !hayCupon

  const descuentoTotalMonto = useMemo(() => {
    if (!descuentoHabilitado || !descuentoTotalVigente) return 0
    return subtotalTotal * descuentoTotalPct / 100
  }, [descuentoHabilitado, descuentoTotalVigente, subtotalTotal, descuentoTotalPct])

  const totalAntesRedondeo = useMemo(() => {
    if (totalManualVigente && totalManual !== '') return parseFloat(totalManual) || 0
    return subtotalTotal - descuentoTotalMonto
  }, [subtotalTotal, descuentoTotalMonto, totalManualVigente, totalManual])

  const totalRedondeado = useMemo(() => redondear100(totalAntesRedondeo), [totalAntesRedondeo])

  // Total de la venta sin el ajuste manual: el total editado a mano no puede superarlo (la BD también lo valida)
  const totalCalculado = useMemo(() => redondear100(subtotalTotal - descuentoTotalMonto), [subtotalTotal, descuentoTotalMonto])

  const ivaInformativo = useMemo(() =>
    carrito.reduce((sum, item) => sum + item.iva_unitario * (item.es_fraccionado ? item.cantidad_fraccion : item.cantidad), 0),
    [carrito])

  const valorBruto = subtotalProductosBruto + subtotalServicios
  const descuentoAcumuladoPct = valorBruto > 0 ? (valorBruto - totalAntesRedondeo) / valorBruto : 0
  const minPagoPermitido = redondear100(valorBruto * (1 - maxDescuentoPct))
  const sumaPagos = useMemo(() => pagos.reduce((sum, p) => sum + p.monto, 0), [pagos])
  const diferenciaPago = useMemo(() => totalRedondeado - sumaPagos, [totalRedondeado, sumaPagos])
  const pagoEfectivo = pagos.find(p => p.metodo === 'efectivo')
  const hayEfectivo = !!pagoEfectivo && !esCredito

  // ─── Acciones ────────────────────────────────────────────────────────────

  const guardarNuevoCliente = async () => {
    if (!nuevoCliente.nombre.trim()) { toast.error('El nombre es obligatorio'); return }
    if (nuevoCliente.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevoCliente.email)) {
      toast.error('El email no es válido'); return
    }
    setGuardandoCliente(true)
    const { data, error } = await supabase
      .from('clientes')
      .insert({ nombre: nuevoCliente.nombre, telefono: nuevoCliente.telefono || null, nit_cc: nuevoCliente.nit_cc || null, email: nuevoCliente.email || null, activo: true, es_cliente_generico: false })
      .single()
    setGuardandoCliente(false)
    if (error) { toast.error('No se pudo completar la acción', { description: error.message }); return }
    setCliente(data)
    if (facturaElectronica && (data as any)?.email) setEmailFactura((data as any).email)
    setMostrarNuevoCliente(false)
    setNuevoCliente({ nombre: '', telefono: '', nit_cc: '', email: '' })
    toast.success('Cliente creado')
  }

  const agregarProducto = (p: ProductoSearch, modo: 'completo' | 'fraccion' = 'completo') => {
    busquedaProducto.cambiar('')

    if (modo === 'completo') {
      // Una línea de un kit no recibe unidades sueltas: el kit se rompería. Lo suelto va en su propia línea.
      const idx = carrito.findIndex(i => i.producto_id === p.id && !i.es_fraccionado && !i.kit)
      if (idx >= 0) {
        const item = carrito[idx]
        const nuevaCantidad = item.cantidad + 1
        if (nuevaCantidad > p.stock_almacen) {
          if (p.stock_bodega > 0) {
            setAlertaStock({ productoId: p.id, productoNombre: p.nombre, stockAlmacen: p.stock_almacen, stockBodega: p.stock_bodega, cantidadNecesaria: nuevaCantidad - p.stock_almacen })
            setCantidadTransferir(Math.min(nuevaCantidad - p.stock_almacen, p.stock_bodega))
          } else {
            toast.error(`No hay stock suficiente para ${p.nombre}`)
          }
          return
        }
        setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, nuevaCantidad) : it))
        return
      }

      if (p.stock_almacen <= 0) {
        if (p.stock_bodega > 0) {
          setAlertaStock({ productoId: p.id, productoNombre: p.nombre, stockAlmacen: 0, stockBodega: p.stock_bodega, cantidadNecesaria: 1 })
          setCantidadTransferir(1)
        } else {
          toast.error(`${p.nombre} está agotado`)
        }
        return
      }

      setCarrito(prev => [...prev, nuevaLinea(p, 'completo')])
      return
    }

    if (p.stock_almacen <= 0 && p.remanente_fraccion <= 0) {
      toast.error(`No hay stock ni remanente disponible para ${p.nombre}`)
      return
    }

    setCarrito(prev => [...prev, nuevaLinea(p, 'fraccion')])
  }

  // Cantidad de una línea por unidades: si pasa del stock del almacén, ofrece traer de bodega o avisa el máximo
  const cambiarCantidad = (idx: number, item: ItemCarrito, val: number) => {
    if (val > item.stock_almacen) {
      if (item.stock_bodega > 0) {
        setAlertaStock({ productoId: item.producto_id, productoNombre: item.nombre, stockAlmacen: item.stock_almacen, stockBodega: item.stock_bodega, cantidadNecesaria: val - item.stock_almacen })
        setCantidadTransferir(Math.min(val - item.stock_almacen, item.stock_bodega))
      } else {
        toast.error(`Máximo disponible en almacén: ${item.stock_almacen}`)
      }
      return
    }
    setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, val) : it))
  }

  const handleTransferirStock = async () => {
    if (!alertaStock) return
    if (cantidadTransferir <= 0) { toast.error('La cantidad debe ser mayor a 0'); return }
    if (cantidadTransferir > alertaStock.stockBodega) { toast.error(`Solo hay ${alertaStock.stockBodega} unidades en bodega`); return }
    setTransfiriendo(true)
    try {
      const { error } = await supabase.rpc('mover_stock_bodega_almacen', { p_producto_id: alertaStock.productoId, p_cantidad: cantidadTransferir })
      if (error) throw error
      toast.success(`${cantidadTransferir} unidad(es) transferidas a Almacén`)
      setCarrito(prev => prev.map(it => it.producto_id === alertaStock.productoId
        ? { ...it, stock_almacen: it.stock_almacen + cantidadTransferir, stock_bodega: it.stock_bodega - cantidadTransferir }
        : it))
      setAlertaStock(null)
    } catch (err: any) {
      toast.error('No se pudo transferir', { description: err.message })
    } finally {
      setTransfiriendo(false)
    }
  }

  const guardarAltaRapida = async () => {
    if (!altaRapida.nombre.trim() || altaRapida.precio <= 0) { toast.error('Nombre y precio son obligatorios'); return }
    const unidades = Math.floor(altaRapida.unidades)
    if (!(unidades >= 1)) { toast.error('Escribe cuántas unidades hay', { description: 'Cuenta también la que vas a vender: sin existencias no se puede registrar la venta.' }); return }
    setGuardandoAltaRapida(true)
    const costo = altaRapida.precio * (1 - altaRapida.margen / 100) / 1.19
    const { data, error } = await supabase.from('productos').insert({
      nombre: altaRapida.nombre, precio_venta: altaRapida.precio, precio_costo_base: Math.round(costo),
      stock_actual: 0, stock_bodega: 0, stock_almacen: 0, stock_minimo: 0,
      prioridad: 3, tiene_iva: true, iva_incluido: false, porcentaje_iva: 19,
      activo: true, vender_por_fraccion: false, remanente_fraccion: 0,
      // Queda en Inventario › Por completar hasta que tenga categoría, familia y proveedor con costo
      por_completar: true,
    }).select('id, nombre, precio_venta, tiene_iva, iva_incluido, porcentaje_iva').single()
    if (error) { setGuardandoAltaRapida(false); toast.error('No se pudo completar la acción', { description: error.message }); return }
    // Las unidades entran con el conteo de inventario, para que quede el movimiento con quién y cuándo
    const conteo = await supabase.rpc('registrar_conteo_inventario', { p_conteos: [{ producto_id: data.id, stock_almacen: unidades, stock_bodega: 0 }] })
    setGuardandoAltaRapida(false)
    if (conteo.error) {
      setMostrarAltaRapida(false)
      toast.error('El producto se creó, pero sin existencias', { description: `Escribe cuántas hay en Inventario › Conteo y búscalo de nuevo. ${conteo.error.message}` })
      return
    }
    const iva = calcularIva(data)
    setCarrito(prev => [...prev, {
      key: `${data.id}-${Date.now()}`, producto_id: data.id, nombre: data.nombre,
      precio_unitario: data.precio_venta, iva_unitario: iva,
      cantidad: 1, stock_almacen: unidades, stock_bodega: 0, ubicacion: null,
      descuento_habilitado: false, descuento_porcentaje: 0,
      es_fraccionado: false, cantidad_fraccion: 0,
      medida_venta: null, cantidad_minima_venta: null, remanente_fraccion: 0, cantidad_total_unidad: null,
      imagen_url: null, peso_unitario_g: null,
      precio_base: data.precio_venta, porcentaje_iva: data.tiene_iva ? data.porcentaje_iva : 0, tramos: [], tramo_desde: null,
    }])
    setMostrarAltaRapida(false)
    setAltaRapida({ nombre: '', precio: 0, margen: 30, unidades: 1 })
    toast.success('Producto creado y agregado al carrito. Queda en Inventario › Por completar.')
  }

  const abrirKits = async () => {
    const abrir = !mostrarKits
    setMostrarKits(abrir)
    if (!abrir || kits) return
    // kits_venta trae el descuento y el precio de kit de cada producto (sql/kits_descuento.sql). Si todavía no existe,
    // se leen los kits como antes: sin descuento, cada producto a su precio.
    const conDescuento = await supabase.rpc('kits_venta')
    if (!conDescuento.error) {
      setKits((conDescuento.data ?? []).map(k => ({
        id: k.id, nombre: k.nombre, descuento_pct: Number(k.descuento_pct),
        componentes: ((Array.isArray(k.componentes) ? k.componentes : []) as { producto_id: string; cantidad: number; precio_kit: number }[])
          .map(c => ({ producto_id: c.producto_id, cantidad: Number(c.cantidad), precio_kit: Number(c.precio_kit) })),
      })))
      return
    }
    const { data, error } = await supabase.from('kits')
      .select('id, nombre, kit_productos(cantidad, orden, producto_id)')
      .eq('activo', true).order('orden').order('nombre')
    if (error) { setKits([]); toast.error('No se pudieron leer los kits', { description: error.message }); return }
    setKits((data ?? []).map(k => ({
      id: k.id, nombre: k.nombre, descuento_pct: 0,
      componentes: [...(k.kit_productos ?? [])].sort((a, b) => a.orden - b.orden).map(c => ({ producto_id: c.producto_id, cantidad: c.cantidad, precio_kit: 0 })),
    })))
  }

  // Un kit entra completo o no entra. Sin descuento, cada producto se suma a su línea normal por unidades, con su precio
  // de hoy (promoción, precio por cantidad y lista del cliente, igual que si se agregara uno por uno). Con descuento,
  // cada producto va en una línea marcada con el kit y ajustarKits le pone su precio de kit. Si algo no alcanza, no
  // agrega nada.
  const agregarKit = async (kit: KitVenta) => {
    if (agregandoKit) return
    setAgregandoKit(kit.id)
    const ids = kit.componentes.map(c => c.producto_id)
    const [{ data: productos, error }, { data: promociones }] = await Promise.all([
      supabase.from('productos').select(`${CAMPOS_PRODUCTO_VENTA}, activo`).in('id', ids),
      supabase.rpc('promociones_vigentes', { p_productos: ids }),
    ])
    setAgregandoKit(null)
    if (error) { toast.error('No se pudo agregar el kit', { description: error.message }); return }
    const promocionDe = new Map((promociones ?? []).map(f => [f.producto_id, f.promocion]))
    const porId = new Map((productos ?? []).map(pr => {
      const { precios_cantidad, precios_fraccion, activo, ...resto } = pr as unknown as ProductoSearch & { activo: boolean }
      return [resto.id, {
        activo,
        producto: {
          ...resto,
          precios_cantidad: ordenarTramos(precios_cantidad ?? []),
          precios_fraccion: ordenarTramos(precios_fraccion ?? []),
          promocion: (promocionDe.get(resto.id) ?? null) as PromocionVigente | null,
        } as ProductoSearch,
      }]
    }))
    // Lo que ya hay de cada producto en la venta, sumando sus líneas (sueltas y de kits)
    const enCarrito = new Map<string, number>()
    for (const i of carrito) if (!i.es_fraccionado) enCarrito.set(i.producto_id, (enCarrito.get(i.producto_id) ?? 0) + i.cantidad)
    const plan = planKit(kit.componentes.map(c => {
      const leido = porId.get(c.producto_id)
      return {
        producto_id: c.producto_id, cantidad: c.cantidad, nombre: leido?.producto.nombre ?? 'Un producto que ya no existe',
        activo: !!leido?.activo, stock_almacen: leido?.producto.stock_almacen ?? 0, stock_bodega: leido?.producto.stock_bodega ?? 0,
      }
    }), enCarrito)
    if (plan.faltantes.length > 0) {
      toast.error(`No se agregó "${kit.nombre}"`, { description: plan.faltantes.join(' · ') })
      return
    }
    const sello = selloKit()
    const conDescuento = kit.descuento_pct > 0
    const marca = (c: KitVenta['componentes'][number]): KitLinea => ({
      id: kit.id, nombre: kit.nombre, descuento_pct: kit.descuento_pct, precio_kit: c.precio_kit,
      componentes: kit.componentes.map(x => ({ producto_id: x.producto_id, cantidad: x.cantidad })),
    })
    setCarrito(prev => {
      let nuevo = prev
      kit.componentes.forEach((c, i) => {
        const p = porId.get(c.producto_id)!.producto
        const idx = nuevo.findIndex(it => it.producto_id === c.producto_id && !it.es_fraccionado
          && (conDescuento ? it.kit?.id === kit.id : !it.kit))
        nuevo = idx >= 0
          ? nuevo.map((it, j) => j === idx ? conCantidad(it, it.cantidad + c.cantidad) : it)
          : [...nuevo, conCantidad({ ...nuevaLinea(p, 'completo'), key: `${p.id}-kit-${sello}-${i}`, ...(conDescuento ? { kit: marca(c) } : {}) }, c.cantidad)]
      })
      return nuevo
    })
    toast.success(`Kit "${kit.nombre}" agregado`, {
      description: conDescuento
        ? `Completo lleva ${textoDescuento(kit.descuento_pct)} % menos, sin sumarse a otros descuentos. Si quitas un producto, todo vuelve a su precio.`
        : 'Cada producto queda en su línea con su precio de hoy.',
    })
  }

  const agregarServicio = (s: ServicioSearch) => {
    setServiciosCarrito(prev => [...prev, {
      key: `${s.id}-${Date.now()}`, servicio_id: s.id, nombre_servicio: s.nombre,
      precio_aplicado: s.precio, descuento_habilitado: false, descuento_porcentaje: 0,
    }])
  }

  const guardarNuevoServicio = async () => {
    if (!nuevoServicio.nombre.trim() || nuevoServicio.precio <= 0) { toast.error('Nombre y precio son obligatorios'); return }
    setGuardandoServicio(true)
    const { data, error } = await supabase.from('servicios')
      .insert({ nombre: nuevoServicio.nombre, descripcion: nuevoServicio.descripcion || null, precio: nuevoServicio.precio, activo: true })
      .select('id, nombre, descripcion, precio').single()
    setGuardandoServicio(false)
    if (error) { toast.error('No se pudo completar la acción', { description: error.message }); return }
    agregarServicio(data)
    setMostrarNuevoServicio(false)
    setNuevoServicio({ nombre: '', descripcion: '', precio: 0 })
    toast.success('Servicio creado y agregado')
  }

  const validarDescuento = (pct: number) => Math.min(Math.max(0, pct), 10)

  const toggleMetodoPago = (m: MetodoPago) => {
    setPagos(prev => {
      const existe = prev.find(p => p.metodo === m)
      if (existe) { if (prev.length === 1) return prev; return prev.filter(p => p.metodo !== m) }
      return [...prev, { metodo: m, monto: 0, monto_recibido: 0, vueltas: 0 }]
    })
  }

  const actualizarPago = (m: MetodoPago, campo: keyof PagoItem, valor: number) => {
    setPagos(prev => prev.map(p => {
      if (p.metodo !== m) return p
      const actualizado = { ...p, [campo]: valor }
      if (campo === 'monto_recibido' || campo === 'monto') actualizado.vueltas = Math.max(0, actualizado.monto_recibido - actualizado.monto)
      return actualizado
    }))
  }

  // ─── Validación y submit ──────────────────────────────────────────────────

  const validate = (): string | null => {
    if (carrito.length === 0 && serviciosCarrito.length === 0) return 'Agrega al menos un producto o servicio'
    if (esCredito && cliente.es_cliente_generico) return 'Las ventas a crédito requieren seleccionar un cliente específico'
    for (const item of carrito) {
      if (item.es_fraccionado && item.cantidad_minima_venta && !esMultiplo(item.cantidad_fraccion, item.cantidad_minima_venta)) {
        return `La cantidad de "${item.nombre}" debe ser múltiplo de ${item.cantidad_minima_venta} ${item.medida_venta}`
      }
    }
    if (totalManualVigente && totalManual !== '') {
      if (totalRedondeado <= 0) return 'El total debe ser mayor que cero'
      if (totalRedondeado > totalCalculado) {
        return `El total editado no puede ser mayor que el total de la venta ($${totalCalculado.toLocaleString('es-CO')})`
      }
    }
    if (descuentoAcumuladoPct > maxDescuentoPct + 0.001) {
      return `Descuento acumulado (${(descuentoAcumuladoPct * 100).toFixed(1)}%) supera el máximo permitido (${(maxDescuentoPct * 100).toFixed(0)}%). Mínimo a pagar: $${minPagoPermitido.toLocaleString('es-CO')}`
    }
    // Una venta a crédito no se paga ahora: no hay pagos que validar
    if (esCredito) return null
    if (esMixto && Math.abs(diferenciaPago) > 1) {
      return `La suma de pagos ($${sumaPagos.toLocaleString('es-CO')}) no coincide con el total ($${totalRedondeado.toLocaleString('es-CO')})`
    }
    if (hayEfectivo) {
      const recibido = esMixto ? (pagoEfectivo?.monto_recibido ?? 0) : (pagos[0]?.monto_recibido ?? 0)
      const monto = esMixto ? (pagoEfectivo?.monto ?? 0) : totalRedondeado
      if (recibido <= 0) return 'El monto recibido en efectivo es obligatorio'
      if (recibido < monto) return 'El monto recibido no puede ser menor al monto a pagar en efectivo'
    }
    return null
  }

  const handleSubmit = async (action: 'con_recibo' | 'sin_recibo') => {
    const error = validate()
    if (error) { toast.error(error); return }
    const sinVencidas = sinPromocionesVencidas(carrito)
    if (sinVencidas) {
      setCarrito(sinVencidas)
      toast.error('Terminó una promoción: esos productos pasaron a su precio normal. Revisa el total antes de cobrar.')
      return
    }
    if (carrito.some(i => i.kit && i.kit.componentes.length === 0)) { toast.error('Todavía se están leyendo los kits del pedido. Intenta de nuevo en un momento.'); return }
    if (ajustarPrecios(carrito).carrito !== carrito) { toast.error('Los precios de la venta cambiaron. Revisa el total antes de cobrar.'); return }
    if (cupon && cupon.firma !== firmaActual) { toast.error('Cambió la venta: vuelve a aplicar el cupón antes de cobrar.'); return }
    setSubmitting(true)
    setSubmitAction(action)
    try {
      const items = carrito.map(item => ({
        producto_id: item.producto_id,
        es_fraccionado: item.es_fraccionado,
        cantidad: item.es_fraccionado ? 1 : item.cantidad,
        cantidad_fraccion: item.es_fraccionado ? item.cantidad_fraccion : null,
        descuento_habilitado: item.descuento_habilitado,
        descuento_porcentaje: item.descuento_porcentaje,
        // El precio que se ve en pantalla: la BD lo compara con el que cobra y avisa si cambió
        precio_unitario: item.precio_unitario,
        // Línea de un kit completo con descuento (la BD revisa que el kit esté completo)
        ...(item.kit && !item.es_fraccionado ? { kit_id: item.kit.id } : {}),
      }))

      const serviciosPayload = serviciosCarrito.map(s => ({
        servicio_id: s.servicio_id,
        nombre_servicio: s.nombre_servicio,
        precio_aplicado: s.descuento_habilitado ? s.precio_aplicado * (1 - s.descuento_porcentaje / 100) : s.precio_aplicado,
      }))

      let descuentoTipo: string | null = null
      if (descuentoHabilitado) {
        if (totalManualVigente && totalManual !== '') descuentoTipo = 'manual'
        else if (descuentoTotalVigente) descuentoTipo = 'total'
        else descuentoTipo = 'por_producto'
      }
      // Con el total editado a mano, la BD lo usa como total de la venta (y de la deuda, si es a crédito)
      const totalManualPayload = descuentoTipo === 'manual' ? totalRedondeado : undefined

      // ── Venta a crédito ──
      if (esCredito) {
        const argsCredito = {
          p_cliente_id: cliente.id,
          p_items: items,
          p_servicios: serviciosPayload.length > 0 ? serviciosPayload : null,
          p_descuento_habilitado: descuentoHabilitado,
          p_descuento_tipo: descuentoTipo || undefined,
          p_descuento_total_porcentaje: descuentoHabilitado && descuentoTotalVigente ? descuentoTotalPct : 0,
          p_fecha_pago_programada: fechaPagoCredito || undefined,
          p_observaciones: observaciones || undefined,
          p_factura_electronica: facturaElectronica,
          p_total_manual: totalManualPayload,
        }
        // Con cupón de caja, la venta y el uso del cupón quedan en una sola transacción: si el cupón ya no sirve, no hay venta
        const { data, error: rpcError } = cupon
          ? await supabase.rpc('registrar_venta_credito_con_cupon', { p_cupon: cupon.codigo, ...argsCredito })
          : await supabase.rpc('registrar_venta_credito', argsCredito)
        if (rpcError) throw rpcError
        toast.success('Venta a crédito registrada', { description: `${cliente.nombre} · ${pesos(totalRedondeado)}`, action: { label: 'Ver venta', onClick: () => reemplazar(`/dashboard/ventas/${data}`) } })
        await despuesDeRegistrar(String(data), () => terminar(String(data), action === 'con_recibo'))
        return
      }

      // ── Venta normal ──
      let pagosPayload: any[]
      if (esMixto) {
        pagosPayload = pagos.map(p => ({
          metodo: p.metodo, monto: p.monto,
          monto_recibido: p.metodo === 'efectivo' ? p.monto_recibido : null,
          vueltas: p.metodo === 'efectivo' ? p.vueltas : null,
        }))
      } else {
        pagosPayload = [{
          metodo: metodoPagoUnico, monto: totalRedondeado,
          monto_recibido: metodoPagoUnico === 'efectivo' ? (pagos[0]?.monto_recibido ?? 0) : null,
          vueltas: metodoPagoUnico === 'efectivo' ? (pagos[0]?.vueltas ?? 0) : null,
        }]
      }

      const argsVenta = {
        p_cliente_id: cliente.id,
        p_tipo_pago: esMixto ? 'mixto' : metodoPagoUnico,
        p_items: items,
        p_pagos: pagosPayload,
        p_descuento_habilitado: descuentoHabilitado,
        p_descuento_tipo: descuentoTipo || undefined,
        p_descuento_total_porcentaje: descuentoHabilitado && descuentoTotalVigente ? descuentoTotalPct : 0,
        p_factura_electronica: facturaElectronica,
        p_observaciones: observaciones || undefined,
        p_servicios: serviciosPayload.length > 0 ? serviciosPayload : null,
        p_total_manual: totalManualPayload,
      }
      const { data, error: rpcError } = cupon
        ? await supabase.rpc('registrar_venta_con_cupon', { p_cupon: cupon.codigo, ...argsVenta })
        : await supabase.rpc('registrar_venta', argsVenta)

      if (rpcError) throw rpcError
      toast.success('Venta registrada', { description: `${pesos(totalRedondeado)} · ${esMixto ? 'Varios medios' : METODO_LABEL[metodoPagoUnico]}`, action: { label: 'Ver venta', onClick: () => reemplazar(`/dashboard/ventas/${data}`) } })

      // WhatsApp automático si factura electrónica está activa
      if (facturaElectronica && whatsappNegocio) {
        const numero = whatsappNegocio.replace(/\D/g, '')
        const lineas = carrito.map(i =>
          i.es_fraccionado
            ? `• ${i.nombre} × ${i.cantidad_fraccion} = $${(i.precio_unitario * i.cantidad_fraccion).toLocaleString('es-CO')}`
            : `• ${i.nombre} × ${i.cantidad} = $${(i.precio_unitario * i.cantidad).toLocaleString('es-CO')}`
        )
        const texto = [
          `🧾 *Factura Electrónica*`,
          `Cliente: ${cliente.nombre}`,
          cliente.nit_cc ? `CC/NIT: ${cliente.nit_cc}` : '',
          ``,
          `*Productos:*`,
          ...lineas,
          serviciosCarrito.length > 0 ? `*Servicios:*` : '',
          ...serviciosCarrito.map(s => `• ${s.nombre_servicio} = $${s.precio_aplicado.toLocaleString('es-CO')}`),
          ``,
          `*Total: $${totalRedondeado.toLocaleString('es-CO')}*`,
          observaciones ? `📝 ${observaciones}` : '',
        ].filter(Boolean).join('\n')
        window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank')
      }

      await despuesDeRegistrar(String(data), () => terminar(String(data), action === 'con_recibo'))

    } catch (err: any) {
      toast.error('No se pudo registrar la venta', { description: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  // Quien contiene la venta (ventas paralelas) decide qué pasa al registrarla; si no, como siempre
  const terminar = (ventaId: string, conRecibo: boolean) => {
    if (onRegistrada) { onRegistrada(ventaId, conRecibo); return }
    if (conRecibo) reemplazar(`/dashboard/ventas/${ventaId}?recibo=1`)
    else volver('/dashboard/ventas', { refrescar: true })
  }

  // Avisa cada cambio de la venta (no en el primer dibujo)
  const onCambioRef = useRef(onCambio)
  useEffect(() => { onCambioRef.current = onCambio }, [onCambio])
  const primerDibujo = useRef(true)
  useEffect(() => {
    if (primerDibujo.current) { primerDibujo.current = false; return }
    onCambioRef.current?.(
      { cliente, carrito, serviciosCarrito, descuentoHabilitado, descuentoTotalActivo, descuentoTotalPct, editandoTotalManual, totalManual,
        esCredito, fechaPagoCredito, esMixto, metodoPagoUnico, pagos, facturaElectronica, emailFactura, observaciones, paso,
        cupon, ...(inicial?.pedidoWebId ? { pedidoWebId: inicial.pedidoWebId } : {}) },
      { cliente: cliente.es_cliente_generico ? 'Mostrador' : cliente.nombre, lineas: carrito.length + serviciosCarrito.length, total: totalRedondeado },
    )
  }, [cliente, carrito, serviciosCarrito, descuentoHabilitado, descuentoTotalActivo, descuentoTotalPct, editandoTotalManual, totalManual,
    esCredito, fechaPagoCredito, esMixto, metodoPagoUnico, pagos, facturaElectronica, emailFactura, observaciones, paso, totalRedondeado, cupon])

  // ─── Render ───────────────────────────────────────────────────────────────
  // Dos pasos en modo tarea (sin la barra de navegación): armar la venta y cobrar. El total vive en el letrero amarillo.

  const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`
  const medioElegido: MedioVenta = esCredito ? 'credito' : esMixto ? 'varios' : metodoPagoUnico
  // Cobro con QR en el mostrador (Wompi o QR fijo): deja el medio elegido y la referencia en las observaciones
  const [cobroQr, setCobroQr] = useState<CobroPagado | null>(null)
  const elegirMedio = (m: MedioVenta) => {
    if (m === 'credito') {
      if (cliente.es_cliente_generico) { toast.error('Para vender a crédito elige primero el cliente'); return }
      setEsCredito(true); setEsMixto(false); return
    }
    setEsCredito(false)
    if (m === 'varios') {
      if (!esMixto) setPagos([{ metodo: 'efectivo', monto: 0, monto_recibido: 0, vueltas: 0 }])
      setEsMixto(true); return
    }
    setEsMixto(false)
    setMetodoPagoUnico(m)
    setPagos([{ metodo: m, monto: totalRedondeado, monto_recibido: 0, vueltas: 0 }])
  }
  // Con el cobro pagado, el medio de la venta queda fijo: Wompi entra como tarjeta (llega al banco como un datáfono)
  const alPagarConQr = (p: CobroPagado) => {
    setCobroQr(p)
    elegirMedio(p.medioVenta)
    const nota = p.tipo === 'wompi' ? `Cobro QR Wompi ${p.referencia}${p.metodo ? ` (${p.metodo})` : ''}` : `Cobro QR fijo ${p.medioVenta} ${p.referencia}, confirmado a mano`
    setObservaciones(o => (o ? `${o}. ${nota}` : nota))
  }
  const recibido = pagos[0]?.monto_recibido ?? 0
  const cambiarRecibido = (r: number) =>
    setPagos([{ metodo: 'efectivo', monto: totalRedondeado, monto_recibido: r, vueltas: Math.max(0, r - totalRedondeado) }])
  const billetes = Array.from(new Set([10000, 20000, 50000, 100000].map(d => Math.ceil(totalRedondeado / d) * d)))
    .filter(v => v > totalRedondeado).slice(0, 3)
  const vueltas = esMixto ? (pagoEfectivo?.vueltas ?? 0) : Math.max(0, recibido - totalRedondeado)
  const lineas = carrito.length + serviciosCarrito.length
  const irACobrar = () => {
    if (lineas === 0) { toast.error('Agrega al menos un producto o servicio'); return }
    if (!esMixto && !esCredito) {
      setPagos(p => [{ metodo: metodoPagoUnico, monto: totalRedondeado, monto_recibido: p[0]?.monto_recibido ?? 0,
        vueltas: Math.max(0, (p[0]?.monto_recibido ?? 0) - totalRedondeado) }])
    }
    setPaso('cobro')
    window.scrollTo({ top: 0 })
  }
  const CAMPO = 'h-12 border-linea bg-superficie text-tinta placeholder:text-tenue'
  const ETIQUETA = 'text-sm font-semibold text-suave'
  const BOTON_LINEA = 'flex h-12 min-w-0 aria-expanded:border-accion aria-expanded:bg-accion/10 items-center justify-center gap-2 rounded-xl border border-linea-fuerte bg-superficie text-[15px] font-semibold text-tinta transition-colors hover:bg-velo/5'

  const resumen = (
    <dl className="space-y-1.5 text-[15px]">
      <div className="flex justify-between"><dt className="text-suave">Productos</dt><dd className="cifra text-lg text-tinta">{pesos(subtotalProductosBruto)}</dd></div>
      {descuentosPorProducto > 0 && <div className="flex justify-between text-entra"><dt>Descuento en productos</dt><dd className="cifra text-lg">−{pesos(descuentosPorProducto)}</dd></div>}
      {subtotalServicios > 0 && <div className="flex justify-between"><dt className="text-suave">Servicios</dt><dd className="cifra text-lg text-tinta">{pesos(subtotalServicios)}</dd></div>}
      {descuentosPorServicio > 0 && <div className="flex justify-between text-entra"><dt>Descuento en servicios</dt><dd className="cifra text-lg">−{pesos(descuentosPorServicio)}</dd></div>}
      {descuentoTotalMonto > 0 && <div className="flex justify-between text-entra"><dt>Descuento al total ({descuentoTotalPct}%)</dt><dd className="cifra text-lg">−{pesos(descuentoTotalMonto)}</dd></div>}
      {ivaInformativo > 0 && <div className="flex justify-between text-sm text-tenue"><dt>IVA incluido en los precios</dt><dd className="cifra text-base">{pesos(ivaInformativo)}</dd></div>}
      {totalRedondeado !== Math.round(totalAntesRedondeo) && totalAntesRedondeo > 0 && (
        <p className="text-sm text-tenue">Total redondeado desde {pesos(totalAntesRedondeo)}</p>
      )}
    </dl>
  )

  // Letrero amarillo con el total: abajo en el celular, en la columna derecha en el PC
  const letrero = (
    <div className="flex items-center gap-3 rounded-[18px] bg-letrero py-3 pl-[18px] pr-3 text-tinta-fija shadow-[0_8px_24px_rgba(0,0,0,.22)]">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {esCredito ? `A crédito, ${cliente.nombre}` : `${lineas} ${lineas === 1 ? 'línea' : 'líneas'}`}
        </p>
        <p className="cifra text-[36px] font-bold leading-none">{pesos(totalRedondeado)}</p>
      </div>
      {paso === 'venta' ? (
        <button type="button" onClick={irACobrar}
          className="flex h-14 items-center gap-1.5 rounded-[14px] bg-tinta-fija px-6 text-[19px] font-bold text-letrero transition active:scale-[.98] disabled:opacity-60">
          Cobrar <ChevronRight className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      ) : (
        <button type="button" onClick={() => handleSubmit('con_recibo')} disabled={submitting}
          className="flex h-14 items-center gap-1.5 rounded-[14px] bg-tinta-fija px-5 text-[17px] font-bold text-letrero transition active:scale-[.98] disabled:opacity-60">
          <Check className="size-5" strokeWidth={2.5} aria-hidden />
          {submitting && submitAction === 'con_recibo' ? 'Guardando…' : 'Registrar'}
        </button>
      )}
    </div>
  )

  return (
    <div className="-mx-4 -mt-4 md:-mx-6 md:-mt-6">
      {/* Encabezado de la tarea */}
      <header className="sticky top-[env(safe-area-inset-top)] z-20 flex items-center gap-1 bg-fondo/95 px-2 pb-2 pt-3 backdrop-blur md:px-4 lg:top-0 lg:pt-4">
        <button type="button" aria-label={paso === 'cobro' ? 'Volver a la venta' : 'Salir de la venta'}
          onClick={() => (paso === 'cobro' ? setPaso('venta') : onSalir ? onSalir() : volver('/dashboard/ventas'))}
          className="flex size-11 items-center justify-center rounded-xl text-tinta hover:bg-velo/5">
          <ChevronLeft className="size-6" strokeWidth={2} aria-hidden />
        </button>
        <h1 className="min-w-0 flex-1 truncate whitespace-nowrap text-[20px] font-bold text-tinta sm:text-[22px]">{paso === 'cobro' ? 'Cobrar' : 'Nueva venta'}</h1>
        {paso === 'venta' && (
          <button type="button" onClick={() => setMostrarCliente(v => !v)} aria-expanded={mostrarCliente}
            className="mr-1 flex h-11 max-w-[30%] sm:max-w-[40%] shrink-0 items-center gap-1.5 rounded-full border border-linea bg-superficie pl-2.5 pr-3 text-[15px] font-semibold text-tinta">
            <UserRound className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
            <span className={cliente.es_cliente_generico ? 'truncate max-[399px]:sr-only' : 'truncate'}>{cliente.es_cliente_generico ? 'Mostrador' : cliente.nombre}</span>
          </button>
        )}
        {accionesCabecera}
      </header>
      {pestanas}

      <div className="flex flex-col gap-6 px-4 pb-40 md:px-6 lg:flex-row lg:items-start lg:pb-10">
        <div className="min-w-0 flex-1 space-y-4">
          {paso === 'venta' ? (
            <>
              {/* CLIENTE */}
              {mostrarCliente && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-tinta">Cliente</h2>
                    {!cliente.es_cliente_generico && (
                      <button type="button" onClick={() => setCliente(clienteGeneral)} className="h-10 px-1 text-[15px] font-semibold text-enlace">
                        Volver a mostrador
                      </button>
                    )}
                  </div>
                  {listaDelCliente && (
                    <p className="text-sm text-entra">
                      {cliente.nombre} tiene la lista de precios {listaDelCliente.nombre}: sus productos se cobran con ese precio.
                    </p>
                  )}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-tenue" aria-hidden />
                      <Input
                        disabled={!interactivo}
                        value={busquedaCliente.texto}
                        aria-label="Buscar cliente"
                        onChange={e => busquedaCliente.cambiar(e.target.value)}
                        placeholder="Nombre, teléfono o documento"
                        className={`${CAMPO} pl-10 text-base`}
                      />
                      {busquedaCliente.aviso && (
                        <p role="status" className="absolute z-20 mt-1 w-full rounded-xl border border-linea bg-superficie p-3 text-sm text-tinta shadow-lg">{busquedaCliente.aviso}</p>
                      )}
                      {busquedaCliente.filas.length > 0 && (
                        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-linea bg-superficie shadow-xl">
                          {busquedaCliente.filas.map(c => (
                            <button key={c.id} type="button"
                              className="flex min-h-12 w-full items-center justify-between gap-2 border-b border-linea px-3 text-left last:border-0 hover:bg-velo/5"
                              onClick={() => {
                                setCliente(c)
                                busquedaCliente.cambiar('')
                                setMostrarCliente(false)
                                if (facturaElectronica && (c as any).email) setEmailFactura((c as any).email)
                              }}
                            >
                              <span className="font-semibold text-tinta">{c.nombre}</span>
                              {c.telefono && <span className="text-sm text-suave">{c.telefono}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <Button type="button" variant="outline" className="h-12 border-linea bg-superficie font-semibold text-tinta" onClick={() => setMostrarNuevoCliente(v => !v)}>
                      <Plus className="size-4" aria-hidden />Nuevo
                    </Button>
                  </div>
                  {mostrarNuevoCliente && (
                    <div className="space-y-2 rounded-xl bg-superficie-2 p-3">
                      <p className={ETIQUETA}>Cliente nuevo</p>
                      <Input placeholder="Nombre *" aria-label="Nombre" className={CAMPO} value={nuevoCliente.nombre} onChange={e => setNuevoCliente(p => ({ ...p, nombre: e.target.value }))} />
                      <div className="grid grid-cols-2 gap-2">
                        <Input placeholder="Teléfono" aria-label="Teléfono" inputMode="tel" className={CAMPO} value={nuevoCliente.telefono} onChange={e => setNuevoCliente(p => ({ ...p, telefono: e.target.value }))} />
                        <Input placeholder="NIT o cédula" aria-label="NIT o cédula" className={CAMPO} value={nuevoCliente.nit_cc} onChange={e => setNuevoCliente(p => ({ ...p, nit_cc: e.target.value }))} />
                      </div>
                      <Input placeholder="Correo" aria-label="Correo" type="email" className={CAMPO} value={nuevoCliente.email} onChange={e => setNuevoCliente(p => ({ ...p, email: e.target.value }))} />
                      <div className="grid grid-cols-2 gap-2">
                        <Button type="button" className="h-11 bg-accion font-bold text-sobre-accion" onClick={guardarNuevoCliente} disabled={guardandoCliente}>
                          {guardandoCliente ? 'Guardando…' : 'Guardar cliente'}
                        </Button>
                        <Button type="button" variant="outline" className="h-11 border-linea bg-transparent text-tinta" onClick={() => setMostrarNuevoCliente(false)}>Cancelar</Button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* BUSCAR PRODUCTO */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[22px] -translate-y-1/2 text-tenue" strokeWidth={1.75} aria-hidden />
                  <Input
                    disabled={!interactivo}
                    value={busquedaProducto.texto}
                    aria-label="Buscar producto"
                    onChange={e => busquedaProducto.cambiar(e.target.value)}
                    placeholder="Producto, medida o código"
                    className="h-[52px] rounded-xl border-linea bg-superficie pl-11 text-[17px] text-tinta placeholder:text-tenue"
                  />
                  {busquedaProducto.aviso && (
                    <p role="status" className="absolute z-20 mt-1 w-full rounded-xl border border-linea bg-superficie p-3 text-sm text-tinta shadow-lg">{busquedaProducto.aviso}</p>
                  )}
                  {busquedaProducto.filas.length > 0 && (
                    <ul className="absolute z-20 mt-2 max-h-[min(54dvh,440px)] w-[calc(100%+60px)] overflow-y-auto overscroll-contain rounded-2xl border border-linea-fuerte bg-superficie shadow-2xl">
                      {busquedaProducto.filas.map(p => {
                        const sinStock = p.stock_almacen <= 0 && p.stock_bodega <= 0
                        const promo = leerPromocion(p.promocion)
                        const base = precioBase(p.precio_venta, promo)
                        const primero = (p.precios_cantidad ?? []).find(t => t.precio_unitario < base)
                        const primeroFraccion = (p.precios_fraccion ?? []).find(t => t.precio_unitario < (p.precio_por_unidad_medida ?? 0))
                        return (
                          <li key={p.id} className="border-b border-linea last:border-0">
                            {p.vender_por_fraccion ? (
                              <div className="space-y-2 p-3">
                                <p className="font-semibold text-tinta">{p.nombre}{p.unidad_medida && <span className="mt-1 block w-fit rounded-md bg-accion/10 px-2 py-0.5 text-[15px] font-bold text-brand-yellow">{p.unidad_medida}</span>}</p>
                                <div className="grid grid-cols-2 gap-2">
                                  <button type="button" className="min-h-14 rounded-xl border border-linea px-3 py-2 text-left hover:bg-velo/5" onClick={() => agregarProducto(p, 'completo')}>
                                    <span className="block text-[15px] font-semibold text-tinta">Unidad completa</span>
                                    <span className="text-sm text-suave">{pesos(base)}{base < p.precio_venta && <> <s>{pesos(p.precio_venta)}</s></>}, almacén {p.stock_almacen}</span>
                                    {primero && <span className="block text-xs font-semibold text-entra">Desde {primero.cantidad_minima}: {pesos(primero.precio_unitario)} c/u</span>}
                                  </button>
                                  <button type="button" className="min-h-14 rounded-xl border border-linea px-3 py-2 text-left hover:bg-velo/5" onClick={() => agregarProducto(p, 'fraccion')}>
                                    <span className="block text-[15px] font-semibold text-tinta">Por {p.medida_venta}</span>
                                    <span className="text-sm text-suave">{pesos(p.precio_por_unidad_medida ?? 0)} el {p.medida_venta}, quedan {p.remanente_fraccion}</span>
                                    {primeroFraccion && <span className="block text-xs font-semibold text-entra">Desde {primeroFraccion.cantidad_minima} {enPlural(p.medida_venta)}: {pesos(primeroFraccion.precio_unitario)}</span>}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button type="button" disabled={sinStock} onClick={() => agregarProducto(p, 'completo')}
                                className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-velo/5 disabled:opacity-50">
                                <MiniaturaProducto url={p.imagen_url} className="size-12" />
                                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                  <span className="block font-semibold leading-tight text-tinta">{p.nombre}</span>
                                  {p.unidad_medida && <span className="mt-1 block w-fit rounded-md bg-accion/10 px-2 py-0.5 text-[15px] font-bold text-brand-yellow">{p.unidad_medida}</span>}
                                  <span className="mt-0.5 flex flex-wrap gap-x-2 text-sm text-suave">
                                    {p.codigo && <span>{p.codigo}</span>}
                                  </span>
                                </span>
                                <span className="shrink-0 text-right">
                                  {base < p.precio_venta && promo && (
                                    <span className="block text-xs font-semibold text-entra">{promo.nombre} <s className="font-normal text-suave">{pesos(p.precio_venta)}</s></span>
                                  )}
                                  <span className="cifra block text-xl font-bold text-tinta">{pesos(base)}</span>
                                  {primero && <span className="block text-xs font-semibold text-entra">Desde {primero.cantidad_minima}: {pesos(primero.precio_unitario)}</span>}
                                  <span className={`block text-sm ${p.stock_almacen <= 0 ? 'font-semibold text-sale' : 'text-suave'}`}>
                                    {p.stock_almacen <= 0 ? (p.stock_bodega > 0 ? `Solo en bodega: ${p.stock_bodega}` : 'Agotado') : `${p.stock_almacen} en almacén`}
                                  </span>
                                </span>
                              </button>
                            )}
                            <UbicacionDesplegable productoId={p.id} ubicacion={p.ubicacion} className={`pr-3 ${p.vender_por_fraccion ? '-mt-1 pl-3' : '-mt-1.5 pl-[72px]'}`}
                              onMapa={() => setDondeEsta({ id: p.id, nombre: p.nombre })} />
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
                <button type="button" onClick={() => setMostrarAltaRapida(v => !v)} aria-expanded={mostrarAltaRapida} aria-label="Crear un producto que no está en el inventario"
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-linea bg-superficie text-tinta hover:bg-velo/5">
                  <PackagePlus className="size-6" strokeWidth={1.75} aria-hidden />
                </button>
              </div>

              {mostrarAltaRapida && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <div>
                    <h2 className="text-lg font-bold text-tinta">Producto que no está en el inventario</h2>
                    <p className="text-sm text-suave">Queda en Inventario, Por completar, hasta que alguien complete sus datos.</p>
                  </div>
                  <Input placeholder="Nombre del producto *" aria-label="Nombre del producto" className={CAMPO} value={altaRapida.nombre} onChange={e => setAltaRapida(p => ({ ...p, nombre: e.target.value }))} />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor={`${prefijoId}alta-precio`} className={ETIQUETA}>Precio de venta *</label>
                      <Input id={`${prefijoId}alta-precio`} type="number" inputMode="numeric" className={CAMPO} value={altaRapida.precio || ''} onChange={e => setAltaRapida(p => ({ ...p, precio: parseFloat(e.target.value) || 0 }))} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={`${prefijoId}alta-unidades`} className={ETIQUETA}>Unidades que hay *</label>
                      <Input id={`${prefijoId}alta-unidades`} type="number" inputMode="numeric" min={1} className={CAMPO} value={altaRapida.unidades || ''} onChange={e => setAltaRapida(p => ({ ...p, unidades: parseFloat(e.target.value) || 0 }))} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={`${prefijoId}alta-margen`} className={ETIQUETA}>Margen %</label>
                      <Input id={`${prefijoId}alta-margen`} type="number" inputMode="numeric" min={0} max={99} className={CAMPO} value={altaRapida.margen || ''} onChange={e => setAltaRapida(p => ({ ...p, margen: parseFloat(e.target.value) || 0 }))} />
                    </div>
                    {altaRapida.precio > 0 && (
                      <p className="self-end pb-2.5 text-sm text-suave">Costo calculado<span className="cifra block text-lg text-tinta">{pesos(altaRapida.precio * (1 - altaRapida.margen / 100) / 1.19)}</span></p>
                    )}
                  </div>
                  <p className="text-sm text-suave">Cuenta también las que vas a vender: el sistema las descuenta al registrar.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" className="h-11 bg-accion font-bold text-sobre-accion" onClick={guardarAltaRapida} disabled={guardandoAltaRapida}>
                      {guardandoAltaRapida ? 'Creando…' : 'Crear y agregar'}
                    </Button>
                    <Button type="button" variant="outline" className="h-11 border-linea bg-transparent text-tinta" onClick={() => setMostrarAltaRapida(false)}>Cancelar</Button>
                  </div>
                </section>
              )}

              {alertaStock && (
                <section className="space-y-3 rounded-2xl bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] p-4">
                  <div className="flex gap-3">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-aviso" aria-hidden />
                    <div>
                      <p className="font-semibold text-tinta">No alcanza lo que hay en almacén de {alertaStock.productoNombre}</p>
                      <p className="text-sm text-suave">En almacén hay {alertaStock.stockAlmacen} y en bodega {alertaStock.stockBodega}. Pasa unidades de bodega para venderlas.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input type="number" inputMode="numeric" aria-label="Unidades a pasar de bodega" min={1} max={alertaStock.stockBodega} value={cantidadTransferir || ''}
                      onChange={e => setCantidadTransferir(parseInt(e.target.value) || 0)} className="h-11 w-24 border-linea bg-superficie text-tinta" />
                    <span className="text-sm text-suave">de {alertaStock.stockBodega}</span>
                    <Button type="button" className="h-11 bg-accion font-bold text-sobre-accion" onClick={handleTransferirStock} disabled={transfiriendo}>
                      <ArrowRightLeft className="size-4" aria-hidden />{transfiriendo ? 'Pasando…' : 'Pasar a almacén'}
                    </Button>
                    <Button type="button" variant="outline" className="h-11 border-linea bg-transparent text-tinta" onClick={() => setAlertaStock(null)}>Ahora no</Button>
                  </div>
                </section>
              )}

              {/* EN LA VENTA */}
              {lineas > 0 ? (
                <section>
                  <div className="flex items-baseline justify-between px-1 pb-2">
                    <h2 className="text-[17px] font-semibold text-tinta">En la venta</h2>
                    <button type="button" className="h-10 px-1 text-[15px] font-semibold text-enlace"
                      onClick={() => { setCarrito([]); setServiciosCarrito([]) }}>Vaciar</button>
                  </div>
                  <ul className="overflow-hidden rounded-2xl bg-superficie">
                    {carrito.map((item, idx) => {
                      const salto = item.es_fraccionado ? (item.cantidad_minima_venta ?? 0.5) : 1
                      const cantidad = item.es_fraccionado ? item.cantidad_fraccion : item.cantidad
                      const subtotal = item.es_fraccionado
                        ? item.precio_unitario * item.cantidad_fraccion
                        : item.precio_unitario * item.cantidad * (1 - (item.descuento_habilitado ? item.descuento_porcentaje / 100 : 0))
                      const cambiar = (n: number) => {
                        if (item.es_fraccionado) {
                          const v = Math.max(salto, Math.round(n * 1000) / 1000)
                          setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, cantidad_fraccion: v } : it))
                        } else if (n >= 1) cambiarCantidad(idx, item, n)
                      }
                      return (
                        <li key={item.key} className="space-y-2.5 border-b border-linea p-3.5 last:border-0">
                          <div className="flex items-start gap-3">
                            <MiniaturaProducto url={item.imagen_url} tam="md" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[17px] font-semibold leading-tight text-tinta">{item.nombre}</p>
                              <p className="mt-0.5 text-sm text-suave">
                                {item.es_fraccionado ? `Por ${item.medida_venta}` : `${item.stock_almacen} en almacén`}
                              </p>
                              {!item.kit && (
                                <UbicacionDesplegable productoId={item.producto_id} ubicacion={item.ubicacion} onMapa={() => setDondeEsta({ id: item.producto_id, nombre: item.nombre })} />
                              )}
                            </div>
                            <p className="cifra shrink-0 text-[21px] font-bold text-tinta">{pesos(subtotal)}</p>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="flex items-center overflow-hidden rounded-xl border border-linea">
                              <button type="button" aria-label="Quitar uno" onClick={() => cambiar(cantidad - salto)} disabled={cantidad <= salto}
                                className="flex h-11 w-12 items-center justify-center bg-superficie-2 text-tinta disabled:opacity-40">
                                <Minus className="size-5" aria-hidden />
                              </button>
                              <input type="number" inputMode="decimal" aria-label={`Cantidad de ${item.nombre}`}
                                step={salto} min={salto} max={item.es_fraccionado ? undefined : item.stock_almacen}
                                value={cantidad || ''} onFocus={e => e.target.select()}
                                onChange={e => {
                                  const raw = e.target.value
                                  if (item.es_fraccionado) {
                                    setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, cantidad_fraccion: parseFloat(raw) || 0 } : it))
                                    return
                                  }
                                  if (raw === '') { setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, 0) : it)); return }
                                  const val = parseInt(raw)
                                  if (!isNaN(val) && val >= 1) cambiarCantidad(idx, item, val)
                                }}
                                onBlur={e => {
                                  if (!item.es_fraccionado && (!e.target.value || parseInt(e.target.value) < 1)) {
                                    setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, 1) : it))
                                  }
                                }}
                                className="cifra h-11 w-16 bg-transparent text-center text-xl font-bold text-tinta outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
                              <button type="button" aria-label="Agregar uno" onClick={() => cambiar(cantidad + salto)}
                                className="flex h-11 w-12 items-center justify-center bg-superficie-2 text-tinta">
                                <Plus className="size-5" aria-hidden />
                              </button>
                            </div>
                            <span className="flex-1 text-sm text-suave">
                              {pesos(item.precio_unitario)} {item.es_fraccionado ? `el ${item.medida_venta}` : 'c/u'}
                            </span>
                            <button type="button" aria-label={`Quitar ${item.nombre} de la venta`} onClick={() => setCarrito(prev => prev.filter((_, i) => i !== idx))}
                              className="flex size-11 items-center justify-center rounded-xl text-suave hover:bg-[color-mix(in_oklab,var(--sale)_12%,transparent)] hover:text-sale">
                              <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
                            </button>
                          </div>
                          {item.es_fraccionado && item.cantidad_minima_venta && item.cantidad_fraccion > 0 && !esMultiplo(item.cantidad_fraccion, item.cantidad_minima_venta) && (
                            <p className="text-sm font-semibold text-sale">Debe ser múltiplo de {item.cantidad_minima_venta}</p>
                          )}
                          {enPromocion(item) && item.promocion && (
                            <p className="text-xs font-semibold text-entra">
                              Promoción {item.promocion.nombre}, {textoHasta(item.promocion.hasta)}
                              {item.precio_normal != null && <> (normal <s>{pesos(item.precio_normal)}</s>)</>}. Sin descuento adicional.
                            </p>
                          )}
                          {item.kit && !item.es_fraccionado && (
                            <p className="text-xs font-semibold text-entra">
                              Kit {item.kit.nombre}
                              {enKit(item)
                                ? <>{item.precio_normal != null && <> (normal <s>{pesos(item.precio_normal)}</s>)</>}, completo lleva {textoDescuento(item.kit.descuento_pct)} % menos.</>
                                : <>: este producto ya tiene un precio más bajo, así que se cobra ese.</>} Sin descuento adicional.
                            </p>
                          )}
                          {enLista(item) && item.lista && (
                            <p className="text-xs font-semibold text-entra">
                              Precio de lista {item.lista.nombre}
                              {item.precio_normal != null && <> (normal <s>{pesos(item.precio_normal)}</s>)</>}. Sin descuento adicional.
                            </p>
                          )}
                          {item.es_fraccionado
                            ? <AvisoPrecioCantidad tramos={item.tramos} precioVenta={item.precio_base} medida={item.medida_venta}
                                cantidad={carrito.reduce((n, i) => n + (i.es_fraccionado && i.producto_id === item.producto_id ? i.cantidad_fraccion : 0), 0)} />
                            : <AvisoPrecioCantidad tramos={item.tramos} precioVenta={item.precio_base} cantidad={item.cantidad} />}
                          {item.es_fraccionado && !!item.precio_completo && !!item.cantidad_total_unidad && item.stock_almacen > 0
                            && item.cantidad_fraccion <= item.cantidad_total_unidad && subtotal > item.precio_completo && (
                            <p className="text-xs font-semibold text-aviso">
                              Sale mejor completo: {item.cantidad_total_unidad.toLocaleString('es-CO')} {enPlural(item.medida_venta)} por {pesos(item.precio_completo)}.
                            </p>
                          )}
                          {!item.es_fraccionado && item.peso_unitario_g != null && item.peso_unitario_g > 0 && (
                            <AyudaPesoVenta id={`peso-${item.key}`} pesoUnitario={item.peso_unitario_g} cantidad={item.cantidad}
                              onCantidad={n => cambiarCantidad(idx, item, n)} />
                          )}
                          {descuentoHabilitado && !item.es_fraccionado && item.tramo_desde == null && !enPromocion(item) && !enLista(item) && !item.kit && (
                            <div className="flex items-center gap-2 border-t border-linea pt-2">
                              <Switch checked={item.descuento_habilitado} aria-label="Descuento en este producto"
                                onCheckedChange={v => setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_habilitado: v, descuento_porcentaje: v ? 5 : 0 } : it))} />
                              <span className="text-sm text-suave">Descuento</span>
                              {item.descuento_habilitado && (
                                <div className="ml-auto flex items-center gap-1">
                                  <Input type="number" inputMode="numeric" min={0} max={10} aria-label="Porcentaje de descuento" className="h-10 w-16 border-linea bg-superficie-2 text-tinta" value={item.descuento_porcentaje || ''}
                                    onChange={e => setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_porcentaje: validarDescuento(parseFloat(e.target.value) || 0) } : it))} />
                                  <span className="text-sm text-suave">% (máx. 10)</span>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                    {serviciosCarrito.map((s, idx) => (
                      <li key={s.key} className="space-y-2 border-b border-linea p-3.5 last:border-0">
                        <div className="flex items-center gap-3">
                          <span className="flex size-14 shrink-0 items-center justify-center rounded-[10px] bg-superficie-2 text-enlace">
                            <Wrench className="size-6" strokeWidth={1.75} aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[17px] font-semibold leading-tight text-tinta">{s.nombre_servicio}</p>
                            <p className="text-sm text-suave">Servicio{s.descuento_habilitado && s.descuento_porcentaje > 0 ? `, ${s.descuento_porcentaje}% de descuento` : ''}</p>
                          </div>
                          <p className="cifra text-[21px] font-bold text-tinta">{pesos(s.precio_aplicado * (1 - (s.descuento_habilitado ? s.descuento_porcentaje / 100 : 0)))}</p>
                          <button type="button" aria-label={`Quitar ${s.nombre_servicio}`} onClick={() => setServiciosCarrito(prev => prev.filter((_, i) => i !== idx))}
                            className="flex size-11 items-center justify-center rounded-xl text-suave hover:text-sale">
                            <Trash2 className="size-5" strokeWidth={1.75} aria-hidden />
                          </button>
                        </div>
                        {descuentoHabilitado && (
                          <div className="flex items-center gap-2 border-t border-linea pt-2">
                            <Switch checked={s.descuento_habilitado} aria-label="Descuento en este servicio"
                              onCheckedChange={v => setServiciosCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_habilitado: v, descuento_porcentaje: v ? 5 : 0 } : it))} />
                            <span className="text-sm text-suave">Descuento</span>
                            {s.descuento_habilitado && (
                              <div className="ml-auto flex items-center gap-1">
                                <Input type="number" inputMode="numeric" min={0} max={10} aria-label="Porcentaje de descuento" className="h-10 w-16 border-linea bg-superficie-2 text-tinta" value={s.descuento_porcentaje || ''}
                                  onChange={e => setServiciosCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_porcentaje: validarDescuento(parseFloat(e.target.value) || 0) } : it))} />
                                <span className="text-sm text-suave">%</span>
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : !mostrarAltaRapida && (
                <div className="flex flex-col items-center gap-2 rounded-2xl bg-superficie px-6 py-8 text-center">
                  <ShoppingBasket className="mb-2 size-14 rounded-2xl bg-accion/10 p-3 text-accion" strokeWidth={1.5} aria-hidden />
                  <p className="text-xl font-bold text-tinta">Busca el primer producto</p>
                  <p className="text-[15px] text-suave">Escribe el nombre, la medida o el código. También puedes agregar un servicio.</p>
                </div>
              )}

              <LlavesEnVenta productos={carrito.filter(i => !i.es_fraccionado).map(i => i.producto_id)} valor={llaves} onCambio={cambiarLlaves}
                conCliente={cliente.es_cliente_generico ? null : cliente.nombre} />

              {/* SERVICIO Y DESCUENTO */}
              <div className="grid grid-cols-2 gap-2 min-[470px]:grid-cols-4">
                <button type="button" className={BOTON_LINEA} aria-expanded={mostrarServicios} onClick={() => setMostrarServicios(v => !v)}>
                  <Wrench className="size-[18px]" strokeWidth={1.75} aria-hidden />Servicio
                </button>
                <button type="button" className={BOTON_LINEA} aria-expanded={mostrarKits} onClick={abrirKits}>
                  <Boxes className="size-[18px]" strokeWidth={1.75} aria-hidden />Kit
                </button>
                <button type="button" className={`${BOTON_LINEA} ${cupon || hayCuponPedido ? 'border-solid border-accion bg-accion/10' : ''}`} aria-expanded={mostrarCupon}
                  onClick={() => setMostrarCupon(v => !v)}>
                  <Ticket className="size-[18px]" strokeWidth={1.75} aria-hidden />Cupón
                </button>
                <button type="button" className={`${BOTON_LINEA} ${descuentoHabilitado ? 'border-solid border-accion bg-accion/10' : ''}`} aria-pressed={descuentoHabilitado}
                  onClick={() => {
                    if (!descuentoHabilitado && hayCupon) { toast.error('La venta tiene un cupón: no admite otro descuento'); return }
                    const v = !descuentoHabilitado
                    setDescuentoHabilitado(v)
                    if (!v) {
                      setDescuentoTotalActivo(false); setEditandoTotalManual(false); setTotalManual('')
                      setCarrito(prev => prev.map(it => ({ ...it, descuento_habilitado: false, descuento_porcentaje: 0 })))
                      setServiciosCarrito(prev => prev.map(it => ({ ...it, descuento_habilitado: false, descuento_porcentaje: 0 })))
                    }
                  }}>
                  <Percent className="size-[18px]" strokeWidth={1.75} aria-hidden />Descuento
                </button>
              </div>

              {mostrarServicios && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-tinta">Agregar servicio</h2>
                    <button type="button" className="h-10 px-1 text-[15px] font-semibold text-enlace" onClick={() => setMostrarNuevoServicio(v => !v)}>
                      {mostrarNuevoServicio ? 'Elegir de la lista' : 'Servicio nuevo'}
                    </button>
                  </div>
                  {!mostrarNuevoServicio && catalogo.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {catalogo.map(s => (
                        <button key={s.id} type="button" onClick={() => agregarServicio(s)}
                          className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-linea px-3 text-left hover:bg-velo/5">
                          <span className="font-semibold text-tinta">{s.nombre}</span>
                          <span className="cifra text-lg text-tinta">{pesos(s.precio)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {(mostrarNuevoServicio || catalogo.length === 0) && (
                    <div className="space-y-2">
                      <Input placeholder="Nombre *" aria-label="Nombre del servicio" className={CAMPO} value={nuevoServicio.nombre} onChange={e => setNuevoServicio(p => ({ ...p, nombre: e.target.value }))} />
                      <Input placeholder="Descripción" aria-label="Descripción" className={CAMPO} value={nuevoServicio.descripcion} onChange={e => setNuevoServicio(p => ({ ...p, descripcion: e.target.value }))} />
                      <div className="space-y-1">
                        <label htmlFor={`${prefijoId}serv-precio`} className={ETIQUETA}>Precio *</label>
                        <Input id={`${prefijoId}serv-precio`} type="number" inputMode="numeric" className={CAMPO} value={nuevoServicio.precio || ''} onChange={e => setNuevoServicio(p => ({ ...p, precio: parseFloat(e.target.value) || 0 }))} />
                      </div>
                      <Button type="button" className="h-11 bg-accion font-bold text-sobre-accion" onClick={guardarNuevoServicio} disabled={guardandoServicio}>
                        {guardandoServicio ? 'Guardando…' : 'Guardar y agregar'}
                      </Button>
                    </div>
                  )}
                </section>
              )}

              {mostrarCupon && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <h2 className="text-lg font-bold text-tinta">Cupón</h2>
                  {hayCuponPedido ? (
                    <p className="text-[15px] text-suave">Este pedido web ya trae su cupón: sus productos van con el descuento.</p>
                  ) : cupon ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-superficie-2 p-3">
                      <p className="text-[15px] text-tinta">
                        <strong>{formatoEmitido(cupon.codigo)}</strong>{cupon.nombre ? ` · ${cupon.nombre}` : ''} · {cupon.pct} % en {carrito.filter(i => i.cupon === 'caja').length} productos, {pesos(cupon.descuento)} menos
                      </p>
                      <button type="button" className="h-10 px-1 text-[15px] font-semibold text-enlace" onClick={quitarCupon}>Quitar</button>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <Input aria-label="Código del cupón" placeholder="Código" className={`${CAMPO} uppercase`} value={codigoCupon} maxLength={24}
                          onChange={e => setCodigoCupon(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aplicarCupon() } }} />
                        <Button type="button" className="h-12 bg-accion font-bold text-sobre-accion" onClick={aplicarCupon} disabled={aplicandoCupon}>
                          {aplicandoCupon ? 'Revisando…' : 'Aplicar'}
                        </Button>
                      </div>
                      <p className="text-sm text-suave">
                        Necesita el cliente con su celular: cada cliente usa cada cupón una vez. Aplícalo cuando ya estén todos los productos;
                        no se suma a promociones, kits, listas, precios por cantidad ni a otro descuento.
                      </p>
                    </>
                  )}
                </section>
              )}

              {mostrarKits && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <h2 className="text-lg font-bold text-tinta">Agregar kit</h2>
                  {kits === null && <p className="text-[15px] text-suave">Cargando kits…</p>}
                  {kits?.length === 0 && <p className="text-[15px] text-suave">No hay kits activos. Un administrador los crea en Kits.</p>}
                  {kits && kits.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {kits.map(k => (
                        <button key={k.id} type="button" onClick={() => agregarKit(k)} disabled={!!agregandoKit}
                          className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-linea px-3 text-left hover:bg-velo/5 disabled:opacity-60">
                          <span className="font-semibold text-tinta">{k.nombre}</span>
                          <span className="text-sm text-suave">{agregandoKit === k.id ? 'Agregando…' : `${k.componentes.length} productos${k.descuento_pct > 0 ? ` · ${textoDescuento(k.descuento_pct)} % menos completo` : ''}`}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {descuentoHabilitado && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <h2 className="text-lg font-bold text-tinta">Descuento</h2>
                  {hayPrecioCantidad && (
                    <p className="rounded-xl bg-superficie-2 p-3 text-sm text-suave">
                      Hay productos con precio por cantidad o en promoción: la venta no admite descuento al total ni total escrito a mano. A los demás
                      productos sí les puedes poner descuento en su línea.
                    </p>
                  )}
                  <div className="flex min-h-12 items-center gap-3">
                    <Switch checked={descuentoTotalVigente} disabled={hayPrecioCantidad} aria-label="Descuento al total"
                      onCheckedChange={v => { setDescuentoTotalActivo(v); if (v) setEditandoTotalManual(false) }} />
                    <span className="text-[15px] text-tinta">Descuento al total</span>
                    {descuentoTotalVigente && (
                      <div className="ml-auto flex items-center gap-1">
                        <Input type="number" inputMode="numeric" min={0} max={10} aria-label="Porcentaje al total" className="h-10 w-16 border-linea bg-superficie-2 text-tinta" value={descuentoTotalPct || ''}
                          onChange={e => setDescuentoTotalPct(validarDescuento(parseFloat(e.target.value) || 0))} />
                        <span className="text-sm text-suave">%</span>
                      </div>
                    )}
                  </div>
                  <div className="flex min-h-12 items-center gap-3">
                    <Switch checked={totalManualVigente} disabled={hayPrecioCantidad} aria-label="Escribir el total a mano" onCheckedChange={v => {
                      setEditandoTotalManual(v)
                      if (v) { setDescuentoTotalActivo(false); setTotalManual(String(totalRedondeado)) }
                      else setTotalManual('')
                    }} />
                    <span className="text-[15px] text-tinta">Escribir el total a mano</span>
                    {totalManualVigente && (
                      <Input type="number" inputMode="numeric" aria-label="Total" className="ml-auto h-10 w-32 border-linea bg-superficie-2 text-tinta" value={totalManual}
                        onChange={e => setTotalManual(e.target.value)}
                        onBlur={() => {
                          const val = parseFloat(totalManual) || 0
                          if (val < minPagoPermitido) {
                            toast.error(`El total no puede bajar de ${pesos(minPagoPermitido)} (descuento máximo ${(maxDescuentoPct * 100).toFixed(0)}%)`)
                            setTotalManual(String(minPagoPermitido))
                          }
                        }} />
                    )}
                  </div>
                  <p className="text-sm text-suave">
                    Descuento de la venta: <strong className={descuentoAcumuladoPct > maxDescuentoPct ? 'text-sale' : 'text-tinta'}>{(descuentoAcumuladoPct * 100).toFixed(1)}%</strong> de
                    {' '}{(maxDescuentoPct * 100).toFixed(0)}% permitido. El total no puede bajar de <strong className="text-tinta">{pesos(minPagoPermitido)}</strong>.
                  </p>
                </section>
              )}
            </>
          ) : (
            <>
              {/* ─── COBRAR ─── */}
              <div className="flex flex-col items-center gap-0.5 pt-2 text-center">
                <p className="text-[15px] text-suave">
                  {lineas} {lineas === 1 ? 'línea' : 'líneas'}, {cliente.es_cliente_generico ? 'cliente de mostrador' : cliente.nombre}
                </p>
                <p className="cifra text-[clamp(32px,10vw,56px)] font-bold leading-none text-tinta wrap-anywhere">{pesos(totalRedondeado)}</p>
              </div>

              <fieldset>
                <legend className="mb-2.5 text-[17px] font-semibold text-tinta">¿Cómo paga?</legend>
                <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
                  {MEDIOS_VENTA.map(m => {
                    const activo = medioElegido === m.valor
                    return (
                      <button key={m.valor} type="button" aria-pressed={activo} onClick={() => elegirMedio(m.valor)}
                        className={`flex h-[84px] flex-col items-center justify-center gap-2 rounded-[14px] border-2 text-[15px] font-semibold text-tinta transition-colors ${
                          activo ? 'border-accion bg-accion/10' : 'border-linea bg-superficie hover:bg-velo/5'}`}>
                        <MedioPagoIcono medio={m.valor} />
                        {m.nombre}
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              {!esCredito && !esMixto && (
                cobroQr ? (
                  <p className="rounded-xl bg-superficie-2 p-3 text-sm text-entra">
                    {cobroQr.tipo === 'wompi' ? 'Pagado con QR de Wompi' : `Pagado con QR fijo (${cobroQr.medioVenta}), confirmado a mano`}. Referencia {cobroQr.referencia}. Registra la venta sin cambiar el total ni el medio.
                  </p>
                ) : (
                  <CobroQr total={totalRedondeado} onPagado={alPagarConQr} />
                )
              )}

              {medioElegido === 'efectivo' && (
                <section className="space-y-2.5">
                  <h2 className="text-[17px] font-semibold text-tinta">¿Con cuánto paga?</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {[totalRedondeado, ...billetes].map((v, i) => (
                      <button key={v} type="button" aria-pressed={recibido === v} onClick={() => cambiarRecibido(v)}
                        className={`cifra h-[52px] rounded-xl border-2 text-[22px] font-bold text-tinta ${recibido === v ? 'border-accion bg-accion/10' : 'border-linea bg-superficie'}`}>
                        {i === 0 ? 'Exacto' : pesos(v)}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`${prefijoId}recibido`} className={ETIQUETA}>Otro valor</label>
                    <Input id={`${prefijoId}recibido`} type="number" inputMode="numeric" value={recibido || ''} onFocus={e => e.target.select()}
                      onChange={e => cambiarRecibido(parseFloat(e.target.value) || 0)} placeholder="Lo que entrega el cliente"
                      className={`${CAMPO} cifra text-xl`} />
                  </div>
                  <div className="flex items-center justify-between rounded-[14px] bg-[color-mix(in_oklab,var(--entra)_14%,transparent)] px-4 py-3.5">
                    <span className="text-[17px] font-semibold text-tinta">Vuelto</span>
                    <span className="cifra text-[34px] font-bold text-entra">{pesos(vueltas)}</span>
                  </div>
                </section>
              )}

              {(medioElegido === 'nequi' || medioElegido === 'daviplata' || medioElegido === 'tarjeta') && (
                <p className="rounded-[14px] bg-superficie px-4 py-3.5 text-[15px] text-suave">Confirma que el pago llegó antes de registrar la venta.</p>
              )}

              {medioElegido === 'credito' && (
                <section className="space-y-3 rounded-2xl bg-superficie p-4">
                  <div>
                    <h2 className="text-lg font-bold text-tinta">A crédito para {cliente.nombre}</h2>
                    <p className="text-[15px] text-suave">El inventario se descuenta ya y el saldo queda en la cuenta del cliente.</p>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`${prefijoId}fecha-credito`} className={ETIQUETA}>Fecha en que pagará (opcional)</label>
                    <Input id={`${prefijoId}fecha-credito`} type="date" value={fechaPagoCredito} onChange={e => setFechaPagoCredito(e.target.value)} className={`${CAMPO} w-full sm:w-56`} />
                  </div>
                </section>
              )}

              {medioElegido === 'varios' && (
                <section className="space-y-2">
                  <h2 className="text-[17px] font-semibold text-tinta">Reparte el pago</h2>
                  {METODOS.map(m => {
                    const pagoActivo = pagos.find(p => p.metodo === m)
                    return (
                      <div key={m} className={`space-y-2 rounded-[14px] border-2 p-3 ${pagoActivo ? 'border-accion bg-superficie' : 'border-linea bg-superficie'}`}>
                        <label className="flex min-h-10 items-center gap-3">
                          <Switch checked={!!pagoActivo} onCheckedChange={() => toggleMetodoPago(m)} aria-label={METODO_LABEL[m]} />
                          <MedioPagoIcono medio={m} className="h-6 w-9" />
                          <span className="text-[15px] font-semibold text-tinta">{METODO_LABEL[m]}</span>
                        </label>
                        {pagoActivo && (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label htmlFor={`monto-${m}`} className={ETIQUETA}>Monto</label>
                              <Input id={`monto-${m}`} type="number" inputMode="numeric" className={`${CAMPO} cifra text-lg`} value={pagoActivo.monto || ''} onFocus={e => e.target.select()} onChange={e => actualizarPago(m, 'monto', parseFloat(e.target.value) || 0)} />
                            </div>
                            {m === 'efectivo' && (
                              <div className="space-y-1">
                                <label htmlFor={`${prefijoId}recibido-mixto`} className={ETIQUETA}>Recibido *</label>
                                <Input id={`${prefijoId}recibido-mixto`} type="number" inputMode="numeric" className={`${CAMPO} cifra text-lg`} value={pagoActivo.monto_recibido || ''} onFocus={e => e.target.select()} onChange={e => actualizarPago(m, 'monto_recibido', parseFloat(e.target.value) || 0)} />
                              </div>
                            )}
                            {m === 'efectivo' && pagoActivo.vueltas > 0 && (
                              <p className="col-span-2 text-[15px] text-suave">Vuelto: <span className="cifra text-lg font-bold text-entra">{pesos(pagoActivo.vueltas)}</span></p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {Math.abs(diferenciaPago) > 1 && (
                    <p className="text-[15px] font-semibold text-sale">
                      {diferenciaPago > 0 ? `Falta repartir ${pesos(diferenciaPago)}` : `Sobran ${pesos(Math.abs(diferenciaPago))}`}
                    </p>
                  )}
                </section>
              )}

              {/* Factura y observaciones */}
              <details className="group rounded-2xl bg-superficie">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-semibold text-tinta">
                  Factura electrónica y observaciones
                  <ChevronDown className="size-5 text-suave transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="space-y-3 px-4 pb-4">
                  <label className="flex min-h-10 items-center gap-3">
                    <Switch checked={facturaElectronica} onCheckedChange={v => {
                      setFacturaElectronica(v)
                      if (v && (cliente as any).email) setEmailFactura((cliente as any).email)
                    }} aria-label="Factura electrónica" />
                    <span className="text-[15px] text-tinta">Factura electrónica</span>
                  </label>
                  {facturaElectronica && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label htmlFor={`${prefijoId}nit-fe`} className={ETIQUETA}>NIT del cliente</label>
                        <Input id={`${prefijoId}nit-fe`} value={cliente.nit_cc ?? ''} readOnly className={`${CAMPO} bg-superficie-2`} />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`${prefijoId}email-fe`} className={ETIQUETA}>Correo del cliente</label>
                        <Input id={`${prefijoId}email-fe`} type="email" className={CAMPO} placeholder="correo@ejemplo.com" value={emailFactura} onChange={e => setEmailFactura(e.target.value)} />
                      </div>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label htmlFor={`${prefijoId}obs`} className={ETIQUETA}>Observaciones</Label>
                    <Textarea id={`${prefijoId}obs`} className="border-linea bg-superficie-2 text-tinta placeholder:text-tenue" value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2} placeholder="Opcional" />
                  </div>
                </div>
              </details>

              <div className="rounded-2xl bg-superficie px-4 py-3 lg:hidden">{resumen}</div>

              <Button type="button" variant="outline" onClick={() => handleSubmit('sin_recibo')} disabled={submitting}
                className="h-12 w-full border-linea bg-superficie text-[15px] font-semibold text-tinta">
                {submitting && submitAction === 'sin_recibo' ? 'Guardando…' : 'Registrar sin recibo'}
              </Button>
            </>
          )}
        </div>

        {/* PC: resumen y letrero en la columna derecha */}
        <aside className="hidden lg:block lg:w-[380px] lg:shrink-0">
          <div className="sticky top-20 space-y-3 rounded-[18px] bg-superficie p-4">
            <h2 className="text-lg font-bold text-tinta">Resumen</h2>
            {resumen}
            {letrero}
          </div>
        </aside>
      </div>

      {/* Celular: letrero fijo abajo */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-fondo via-fondo/95 to-transparent px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-6 lg:hidden">
        {letrero}
      </div>

      {/* Cupones que ganó el cliente con esta venta (cupones automáticos): se le entregan antes de seguir */}
      {dondeEsta && (
        <MapaDialogo productoId={dondeEsta.id} nombre={dondeEsta.nombre} abierto={!!dondeEsta} alCambiar={abre => { if (!abre) setDondeEsta(null) }} />
      )}
      <Dialogo abierto={!!entregados} obligatoria sinCerrar
        alCambiar={a => { if (!a && entregados) { const seguir = entregados.seguir; setEntregados(null); seguir() } }}
        icono={<Ticket className="size-6 text-accion" aria-hidden />}
        titulo={entregados && entregados.cupones.length > 0 ? `El cliente ganó ${entregados.cupones.length === 1 ? 'un cupón' : `${entregados.cupones.length} cupones`}` : 'Cupón sin entregar'}
        descripcion={entregados && entregados.cupones.length > 0 ? 'Entrégaselo para su próxima compra: dícteselo, escríbelo en el recibo o mándalo por WhatsApp.' : undefined}>
        <div className="space-y-3">
          {entregados?.cupones.map(c => {
            const enlace = enlaceWhatsApp(c.telefono, textoCuponWhatsApp('Ferreléctricos Costa Azul', c))
            return (
              <div key={c.codigo} className="space-y-2 rounded-xl border border-linea bg-superficie-2 p-3">
                <p className="cifra text-2xl font-bold tracking-wider text-tinta">{c.codigo}</p>
                <p className="text-sm text-suave">
                  {c.descuento_pct} % para la próxima compra{c.minimo_compra > 0 ? ` desde ${pesos(c.minimo_compra)}` : ''}, hasta el{' '}
                  {new Date(c.vence).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long' })}. Solo con el celular {c.telefono}.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={async () => {
                    try { await navigator.clipboard.writeText(c.codigo); toast.success('Código copiado') } catch { toast.error('No se pudo copiar') }
                  }}><Copy /> Copiar</Button>
                  {enlace && <a href={enlace} target="_blank" rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-linea px-3 text-sm font-semibold text-tinta hover:bg-velo/5">
                    <MessageCircle className="size-4" aria-hidden /> WhatsApp</a>}
                </div>
              </div>
            )
          })}
          {entregados?.faltaTelefono && (
            <p className="rounded-xl bg-superficie-2 p-3 text-sm text-suave">
              Esta compra daba un cupón, pero el cliente no tiene celular de 10 dígitos registrado. Para la próxima, regístralo con su celular.
            </p>
          )}
          <Button type="button" className="h-12 w-full bg-accion font-bold text-sobre-accion"
            onClick={() => { if (!entregados) return; const seguir = entregados.seguir; setEntregados(null); seguir() }}>
            Listo
          </Button>
        </div>
      </Dialogo>
    </div>
  )
}

type MedioVenta = MetodoPago | 'credito' | 'varios'
const MEDIOS_VENTA: { valor: MedioVenta; nombre: string }[] = [
  { valor: 'efectivo', nombre: 'Efectivo' },
  { valor: 'nequi', nombre: 'Nequi' },
  { valor: 'daviplata', nombre: 'Daviplata' },
  { valor: 'tarjeta', nombre: 'Tarjeta' },
  { valor: 'credito', nombre: 'Crédito' },
  { valor: 'varios', nombre: 'Varios medios' },
]
