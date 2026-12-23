'use client'

import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { useState, useMemo, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Search, Plus, Trash2, Printer, MessageCircle, Package } from 'lucide-react'
import { cadaUna, enPlural, precioConCantidad, type TramoPrecio } from '@/lib/precios-cantidad'
import { leerPromocion, precioBase, textoHasta, type PromocionVigente } from '@/lib/promociones-precio'
import { AvisoPrecioCantidad } from './precios-cantidad'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { useNavegacion } from '@/lib/navegacion'
import type { PedidoWeb } from '@/lib/pedidos-web'

interface ProductoSearch {
  unidad_medida: string | null
  id: string; nombre: string; codigo: string | null
  precio_venta: number; stock_almacen: number; tiene_iva: boolean; imagen_url?: string | null
  iva_incluido: boolean; porcentaje_iva: number
  /** Precios por cantidad (buscar_productos), de menor a mayor cantidad mínima */
  precios_cantidad?: TramoPrecio[] | null
  /** Venta por fracción: cómo se mide, lo que vale cada metro (kilo...) y sus precios por cantidad */
  vender_por_fraccion?: boolean; medida_venta?: string | null; precio_por_unidad_medida?: number | null
  cantidad_minima_venta?: number | null; precios_fraccion?: TramoPrecio[] | null
  /** Promoción vigente (buscar_productos o promociones_vigentes) */
  promocion?: PromocionVigente | null
}

interface ServicioSearch { id: string; nombre: string; descripcion: string | null; precio: number }

interface ItemCotizacion {
  imagen_url?: string | null
  key: string; producto_id: string; nombre: string
  precio_unitario: number; cantidad: number
  descuento_habilitado: boolean; descuento_porcentaje: number
  agotado: boolean
  /** Precio normal; con precios por cantidad, precio_unitario sigue al tramo que alcance la cantidad */
  precio_base: number
  tramos: TramoPrecio[]
  /** Cantidad mínima del tramo que aplica (null: precio normal). Esa línea no admite descuento */
  tramo_desde: number | null
  /** Promoción de la que sale precio_base (como en la venta). Esa línea no admite descuento */
  promocion?: PromocionVigente | null
  precio_normal?: number
  /** Línea por fracción: cómo se mide (metro, kg) y de a cuánto se vende. Sin ella, la línea va por unidades */
  medida?: string | null
  minimo?: number
}

/** «50 metros» o «3»: la cantidad de una línea como la lee el cliente */
const cantidadLinea = (i: ItemCotizacion) =>
  i.medida ? `${i.cantidad.toLocaleString('es-CO')} ${enPlural(i.medida, i.cantidad)}` : String(i.cantidad)

/** Línea por fracción de un producto, con la cantidad que se pida */
function lineaFraccion(p: ProductoSearch, key: string, cantidad: number): ItemCotizacion {
  const precio = Number(p.precio_por_unidad_medida ?? 0)
  return conCantidad({
    key, producto_id: p.id, nombre: p.nombre, imagen_url: p.imagen_url ?? null, precio_unitario: precio, cantidad,
    descuento_habilitado: false, descuento_porcentaje: 0, agotado: p.stock_almacen <= 0, precio_base: precio,
    tramos: p.precios_fraccion ?? [], tramo_desde: null, medida: p.medida_venta || 'fracción', minimo: Number(p.cantidad_minima_venta) || 1,
  }, cantidad)
}

// Una línea que va con el precio de una promoción (no con un precio por cantidad más barato)
function enPromocion(item: ItemCotizacion): boolean {
  return item.tramo_desde == null && !!item.promocion && item.precio_unitario === item.precio_base
}

// Cambia la cantidad de una línea. Si el producto tiene precios por cantidad, el precio pasa al del tramo que alcance
// (o al normal), con la misma regla de la venta; si no, se conserva el precio escrito. Con tramo no lleva descuento.
function conCantidad(item: ItemCotizacion, cantidad: number): ItemCotizacion {
  if (item.tramos.length === 0) {
    return { ...item, cantidad, ...(item.promocion ? { descuento_habilitado: false, descuento_porcentaje: 0 } : {}) }
  }
  const { precio, tramo } = precioConCantidad(item.precio_base, item.tramos, cantidad)
  return {
    ...item, cantidad, precio_unitario: precio, tramo_desde: tramo ? tramo.cantidad_minima : null,
    ...(tramo || item.promocion ? { descuento_habilitado: false, descuento_porcentaje: 0 } : {}),
  }
}

interface ServicioCotizacion {
  key: string; servicio_id: string | null; nombre_servicio: string
  precio_aplicado: number; descuento_habilitado: boolean; descuento_porcentaje: number
}

/** Cotización pedida desde la página web, con los productos como están hoy en el sistema */
export interface CotizacionDesdeWeb {
  pedido: PedidoWeb
  productos: ProductoSearch[]
}

// Las líneas de la cotización web con los precios de hoy: unidades y fracciones (metros, kilos) con su precio por cantidad
function carritoDesdeWeb({ pedido, productos }: CotizacionDesdeWeb): ItemCotizacion[] {
  return pedido.items.map((i, n) => {
    const pr = productos.find(x => x.id === i.producto_id)
    const key = `${i.producto_id}-web-${n}`
    if (i.modo === 'fraccion') {
      if (pr?.precio_por_unidad_medida) return lineaFraccion(pr, key, Number(i.cantidad))
      return {
        key, producto_id: i.producto_id, nombre: pr?.nombre ?? i.nombre, imagen_url: pr?.imagen_url ?? null,
        precio_unitario: Number(i.precio), cantidad: Number(i.cantidad), descuento_habilitado: false, descuento_porcentaje: 0,
        agotado: (pr?.stock_almacen ?? 0) <= 0, precio_base: Number(i.precio), tramos: [], tramo_desde: null,
        medida: i.unidad || pr?.medida_venta || 'fracción', minimo: 1,
      }
    }
    const promocion = pr ? leerPromocion(pr.promocion) : null
    const precio = pr ? precioBase(pr.precio_venta, promocion) : Number(i.precio)
    return conCantidad({
      key, producto_id: i.producto_id, nombre: pr?.nombre ?? i.nombre, imagen_url: pr?.imagen_url ?? null,
      precio_unitario: precio, cantidad: 1, descuento_habilitado: false, descuento_porcentaje: 0,
      agotado: (pr?.stock_almacen ?? 0) <= 0, precio_base: precio, tramos: pr?.precios_cantidad ?? [], tramo_desde: null,
      promocion: pr && precio < pr.precio_venta ? promocion : null, precio_normal: pr?.precio_venta,
    }, Math.max(1, Math.round(Number(i.cantidad))))
  })
}

function redondear100(v: number) { return v % 100 === 0 ? v : Math.ceil(v / 100) * 100 }
function fmt(n: number) { return `$${Math.round(n).toLocaleString('es-CO')}` }
function fmtFecha(f: string) {
  const [y, m, d] = f.split('-')
  const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  return `${d}/${meses[parseInt(m)-1]}/${y}`
}

const INPUT_CLS = 'border-linea bg-superficie-2 text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25'
const LABEL_CLS = 'text-sm font-semibold text-suave'

export function CotizacionForm({ catalogo, config, maxDescuentoPct = 0.10, desdeWeb }: {
  catalogo: ServicioSearch[]
  config: any
  maxDescuentoPct?: number
  /** Cotización pedida desde la página web (?pedido=): llena el cliente, la nota y los productos */
  desdeWeb?: CotizacionDesdeWeb | null
}) {
  const supabase = createClient()
  const { volver } = useNavegacion()

  const web = desdeWeb?.pedido
  const [nombreCotizante, setNombreCotizante] = useState(web ? `${web.nombre}${web.empresa ? ` (${web.empresa})` : ''}` : '')
  const [telefonoCotizante, setTelefonoCotizante] = useState(web?.telefono ?? '')
  const [observaciones, setObservaciones] = useState(web ? `Cotización web ${web.codigo}${web.notas ? `. ${web.notas}` : ''}` : '')
  const [marcadaEnviada, setMarcadaEnviada] = useState(web?.estado !== 'recibido')
  const [validezDias, setValidezDias] = useState(30)

  const [carrito, setCarrito] = useState<ItemCotizacion[]>(() => (desdeWeb ? carritoDesdeWeb(desdeWeb) : []))
  const [serviciosCarrito, setServiciosCarrito] = useState<ServicioCotizacion[]>([])
  const [queryProducto, setQueryProducto] = useState('')
  const [resultadosProducto, setResultadosProducto] = useState<ProductoSearch[]>([])

  const [descuentoHabilitado, setDescuentoHabilitado] = useState(false)
  const [descuentoTotalPct, setDescuentoTotalPct] = useState(5)
  const [descuentoTotalActivo, setDescuentoTotalActivo] = useState(false)
  const [editandoTotalManual, setEditandoTotalManual] = useState(false)
  const [totalManual, setTotalManual] = useState('')

  const buscarProductos = useCallback(async (q: string) => {
    if (!q.trim()) { setResultadosProducto([]); return }
    const { data } = await supabase.rpc('buscar_productos', { p_query: q.trim() })
    setResultadosProducto((data as any) ?? [])
  }, [supabase])

  const agregarProducto = (p: ProductoSearch, fraccion = false) => {
    setResultadosProducto([]); setQueryProducto('')
    const idx = carrito.findIndex(i => i.producto_id === p.id && !!i.medida === fraccion)
    if (idx >= 0) {
      setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, it.cantidad + (it.minimo ?? 1)) : it))
      return
    }
    if (fraccion) {
      setCarrito(prev => [...prev, lineaFraccion(p, `${p.id}-fraccion-${Date.now()}`, Number(p.cantidad_minima_venta) || 1)])
      return
    }
    const promocion = leerPromocion(p.promocion)
    const base = precioBase(p.precio_venta, promocion)
    setCarrito(prev => [...prev, {
      key: `${p.id}-${Date.now()}`, producto_id: p.id, nombre: p.nombre, imagen_url: p.imagen_url ?? null,
      precio_unitario: base, cantidad: 1,
      descuento_habilitado: false, descuento_porcentaje: 0,
      agotado: p.stock_almacen <= 0,
      precio_base: base, tramos: p.precios_cantidad ?? [], tramo_desde: null,
      promocion: base < p.precio_venta ? promocion : null, precio_normal: p.precio_venta,
    }])
  }

  const agregarServicio = (s: ServicioSearch) => {
    setServiciosCarrito(prev => [...prev, {
      key: `${s.id}-${Date.now()}`, servicio_id: s.id, nombre_servicio: s.nombre,
      precio_aplicado: s.precio, descuento_habilitado: false, descuento_porcentaje: 0,
    }])
  }

  // Cálculos
  const subtotalBruto = useMemo(() =>
    carrito.reduce((s, i) => s + i.precio_unitario * i.cantidad, 0) +
    serviciosCarrito.reduce((s, sv) => s + sv.precio_aplicado, 0),
    [carrito, serviciosCarrito])

  const descuentosPorItem = useMemo(() =>
    carrito.reduce((s, i) => i.descuento_habilitado ? s + i.precio_unitario * i.cantidad * i.descuento_porcentaje / 100 : s, 0) +
    serviciosCarrito.reduce((s, sv) => sv.descuento_habilitado ? s + sv.precio_aplicado * sv.descuento_porcentaje / 100 : s, 0),
    [carrito, serviciosCarrito])

  const subtotalConItemDesc = subtotalBruto - descuentosPorItem

  // Como en la venta: con precios por cantidad o promoción no hay descuento sobre el total ni total editado
  const hayPrecioCantidad = carrito.some(i => i.tramo_desde != null || enPromocion(i))
  const descuentoTotalVigente = descuentoTotalActivo && !hayPrecioCantidad
  const totalManualVigente = editandoTotalManual && !hayPrecioCantidad

  const descuentoTotal = descuentoHabilitado && descuentoTotalVigente
    ? subtotalConItemDesc * descuentoTotalPct / 100 : 0

  const totalAntesRedondeo = totalManualVigente && totalManual !== ''
    ? parseFloat(totalManual) || 0
    : subtotalConItemDesc - descuentoTotal

  const totalRedondeado = redondear100(totalAntesRedondeo)
  const descuentoAcumuladoPct = subtotalBruto > 0 ? (subtotalBruto - totalAntesRedondeo) / subtotalBruto : 0
  const minPagoPermitido = redondear100(subtotalBruto * (1 - maxDescuentoPct))

  const fechaHoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
  const fechaVencimiento = (() => {
    const d = new Date(fechaHoy + 'T12:00:00')
    d.setDate(d.getDate() + validezDias)
    return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
  })()

  // Construir HTML de la cotización
  const buildCotizacionHTML = (formato: 'pos' | 'carta') => {
    const lineasItems = carrito.map(i => {
      const subtotal = i.precio_unitario * i.cantidad * (1 - (i.descuento_habilitado ? i.descuento_porcentaje / 100 : 0))
      return formato === 'carta'
        ? `<tr><td>${i.nombre}${i.agotado ? ' <em>(agotado)</em>' : ''}${i.tramo_desde != null ? ' <em>(precio por cantidad)</em>' : ''}${enPromocion(i) && i.promocion ? ` <em>(promoción ${i.promocion.nombre}, ${textoHasta(i.promocion.hasta)})</em>` : ''}</td><td>${cantidadLinea(i)}</td><td>${fmt(i.precio_unitario)}</td><td>${i.descuento_habilitado ? `${i.descuento_porcentaje}%` : '—'}</td><td><strong>${fmt(subtotal)}</strong></td></tr>`
        : `<div class="item-name b">${i.nombre}${i.agotado ? ' (agotado)' : ''}${i.tramo_desde != null ? ' (precio por cantidad)' : ''}${enPromocion(i) && i.promocion ? ` (promoción ${i.promocion.nombre}, ${textoHasta(i.promocion.hasta)})` : ''}</div><div class="row item-detail"><span>${cantidadLinea(i)} × ${fmt(i.precio_unitario)}${i.descuento_habilitado ? ` (-${i.descuento_porcentaje}%)` : ''}</span><span>${fmt(subtotal)}</span></div>`
    }).join('')

    const lineasServicios = serviciosCarrito.map(s => {
      const sub = s.precio_aplicado * (1 - (s.descuento_habilitado ? s.descuento_porcentaje / 100 : 0))
      return formato === 'carta'
        ? `<tr><td>${s.nombre_servicio} <em>(servicio)</em></td><td>1</td><td>${fmt(s.precio_aplicado)}</td><td>${s.descuento_habilitado ? `${s.descuento_porcentaje}%` : '—'}</td><td><strong>${fmt(sub)}</strong></td></tr>`
        : `<div class="row"><span>${s.nombre_servicio}</span><span>${fmt(sub)}</span></div>`
    }).join('')

    if (formato === 'pos') {
      return `
        <div class="c b" style="font-size:13px">${config?.nombre ?? 'Mi Negocio'}</div>
        ${config?.nit ? `<div class="c s">NIT: ${config.nit}</div>` : ''}
        ${config?.direccion ? `<div class="c s">${config.direccion}</div>` : ''}
        <hr class="hr"/>
        <div class="c b">COTIZACIÓN</div>
        <div class="c s">Fecha: ${fmtFecha(fechaHoy)}</div>
        <div class="c s">Válida hasta: ${fmtFecha(fechaVencimiento)}</div>
        <hr class="hr"/>
        ${nombreCotizante ? `<div>Para: <b>${nombreCotizante}</b></div>` : ''}
        ${telefonoCotizante ? `<div class="s">Tel: ${telefonoCotizante}</div>` : ''}
        <hr class="hr"/>
        ${lineasItems}
        ${lineasServicios}
        <hr class="hr"/>
        ${subtotalBruto !== totalRedondeado ? `<div class="row s"><span>Subtotal</span><span>${fmt(subtotalBruto)}</span></div>` : ''}
        ${descuentosPorItem + descuentoTotal > 0 ? `<div class="row s"><span>Descuentos</span><span>-${fmt(descuentosPorItem + descuentoTotal)}</span></div>` : ''}
        <hr class="hr"/>
        <div class="row b total"><span>TOTAL</span><span>${fmt(totalRedondeado)}</span></div>
        ${observaciones ? `<hr class="hr"/><div class="s">Obs: ${observaciones}</div>` : ''}
        ${config?.mensaje_pie ? `<hr class="hr"/><div class="pie">${config.mensaje_pie}</div>` : ''}
      `
    }

    return `
      <div class="header">
        ${config?.logo_url ? `<img src="${config.logo_url}" class="logo" alt="logo"/>` : '<div></div>'}
        <div class="business-info">
          <div class="business-name">${config?.nombre ?? 'Mi Negocio'}</div>
          ${config?.regimen ? `<div style="font-size:11px;color:#64748b">${config.regimen}</div>` : ''}
          ${config?.nit ? `<div style="font-size:11px">NIT: ${config.nit}</div>` : ''}
          ${config?.direccion ? `<div style="font-size:11px">${config.direccion}</div>` : ''}
          ${config?.telefono ? `<div style="font-size:11px">Tel: ${config.telefono}</div>` : ''}
        </div>
      </div>
      <hr class="hr"/>
      <div class="title">COTIZACIÓN</div>
      <div class="info-grid">
        <div class="info-item"><div class="info-label">Fecha</div><div>${fmtFecha(fechaHoy)}</div></div>
        <div class="info-item"><div class="info-label">Válida hasta</div><div>${fmtFecha(fechaVencimiento)} (${validezDias} días)</div></div>
        ${nombreCotizante ? `<div class="info-item"><div class="info-label">Para</div><div style="font-weight:600">${nombreCotizante}</div></div>` : ''}
        ${telefonoCotizante ? `<div class="info-item"><div class="info-label">Teléfono</div><div>${telefonoCotizante}</div></div>` : ''}
      </div>
      <hr class="hr-light"/>
      <table>
        <thead><tr><th>Producto / Servicio</th><th>Cant.</th><th>Precio unit.</th><th>Descuento</th><th>Subtotal</th></tr></thead>
        <tbody>${lineasItems}${lineasServicios}</tbody>
      </table>
      <div class="totals">
        ${subtotalBruto !== totalRedondeado ? `<div class="totals-row"><span style="color:#64748b">Subtotal</span><span>${fmt(subtotalBruto)}</span></div>` : ''}
        ${descuentosPorItem + descuentoTotal > 0 ? `<div class="totals-row green"><span>Descuentos</span><span>-${fmt(descuentosPorItem + descuentoTotal)}</span></div>` : ''}
        <div class="totals-row totals-total"><span>TOTAL COTIZADO</span><span>${fmt(totalRedondeado)}</span></div>
      </div>
      ${observaciones ? `<div style="margin-top:12px;font-size:11px;color:#475569;background:#f8fafc;padding:8px;border-radius:4px">Observaciones: ${observaciones}</div>` : ''}
      <div class="footer">${config?.mensaje_pie ?? ''}</div>
    `
  }

  const posCSS = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Courier New', monospace; font-size: 11px; width: 72mm; padding: 4mm; }
    .c { text-align: center; } .b { font-weight: bold; } .s { font-size: 9px; }
    .hr { border: none; border-top: 1px dashed #000; margin: 5px 0; }
    .row { display: flex; justify-content: space-between; margin: 1px 0; }
    .item-name { margin-top: 4px; } .item-detail { padding-left: 8px; }
    .total { font-size: 14px; } .pie { text-align: center; font-size: 9px; margin-top: 8px; }
  `

  const cartaCSS = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #1a1a1a; max-width: 700px; margin: 30px auto; padding: 30px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    .logo { max-height: 70px; max-width: 160px; object-fit: contain; }
    .business-info { text-align: right; } .business-name { font-size: 18px; font-weight: bold; color: #0f172a; }
    .hr { border: none; border-top: 2px solid #0f172a; margin: 16px 0; }
    .hr-light { border: none; border-top: 1px solid #e2e8f0; margin: 10px 0; }
    .title { font-size: 15px; font-weight: bold; text-align: center; letter-spacing: 2px; margin: 16px 0; color: #0f172a; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
    .info-item { font-size: 11px; } .info-label { color: #64748b; font-size: 10px; text-transform: ; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th { background: #0f172a; color: #fff; padding: 6px 8px; text-align: left; font-size: 11px; }
    th:last-child { text-align: right; } td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
    td:last-child { text-align: right; } tr:nth-child(even) { background: #f8fafc; }
    .totals { margin-left: auto; width: 260px; margin-top: 12px; }
    .totals-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
    .totals-total { font-size: 15px; font-weight: bold; border-top: 2px solid #0f172a; padding-top: 6px; margin-top: 4px; }
    .green { color: #15803d; } .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
  `

  const handleImprimir = (formato: 'pos' | 'carta') => {
    if (carrito.length === 0 && serviciosCarrito.length === 0) { toast.error('Agrega al menos un producto o servicio'); return }
    const ventana = window.open('', '_blank', 'width=900,height=700')
    if (!ventana) return
    ventana.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Cotización</title><style>${formato === 'pos' ? posCSS : cartaCSS}</style></head><body>${buildCotizacionHTML(formato)}</body></html>`)
    ventana.document.close()
    ventana.focus()
    setTimeout(() => { ventana.print(); ventana.close() }, 400)
  }

  const handleWhatsApp = () => {
    if (!telefonoCotizante) { toast.error('Ingresa el teléfono del cliente'); return }
    if (carrito.length === 0 && serviciosCarrito.length === 0) { toast.error('Agrega al menos un producto o servicio'); return }
    const lineas = [
      `📋 *COTIZACIÓN — ${config?.nombre ?? 'Mi Negocio'}*`,
      `📅 Fecha: ${fmtFecha(fechaHoy)} · Válida hasta: ${fmtFecha(fechaVencimiento)}`,
      nombreCotizante ? `👤 Para: ${nombreCotizante}` : '',
      ``,
      `*Productos y servicios:*`,
      ...carrito.map(i => {
        const sub = i.precio_unitario * i.cantidad * (1 - (i.descuento_habilitado ? i.descuento_porcentaje / 100 : 0))
        return `  • ${i.nombre}${i.agotado ? ' _(agotado)_' : ''}${i.tramo_desde != null ? ' _(precio por cantidad)_' : ''}${enPromocion(i) && i.promocion ? ` _(promoción ${i.promocion.nombre}, ${textoHasta(i.promocion.hasta)})_` : ''} × ${cantidadLinea(i)} = ${fmt(sub)}${i.descuento_habilitado ? ` (-${i.descuento_porcentaje}%)` : ''}`
      }),
      ...serviciosCarrito.map(s => {
        const sub = s.precio_aplicado * (1 - (s.descuento_habilitado ? s.descuento_porcentaje / 100 : 0))
        return `  • ${s.nombre_servicio} (servicio) = ${fmt(sub)}`
      }),
      ``,
      descuentosPorItem + descuentoTotal > 0 ? `💚 Descuentos: -${fmt(descuentosPorItem + descuentoTotal)}` : '',
      `💰 *TOTAL COTIZADO: ${fmt(totalRedondeado)}*`,
      observaciones ? `\n📝 ${observaciones}` : '',
      config?.mensaje_pie ? `\n_${config.mensaje_pie}_` : '',
    ].filter(Boolean).join('\n')
    const enlace = enlaceWhatsApp(telefonoCotizante, lineas)
    if (!enlace) { toast.error('El teléfono no es válido'); return }
    window.open(enlace, '_blank')
    void marcarWebEnviada()
  }

  // La cotización pedida desde la página queda como enviada en Pedidos web
  const marcarWebEnviada = async () => {
    if (!web || marcadaEnviada) return
    const { error } = await supabase.rpc('cambiar_estado_pedido_web', { p_id: web.id, p_estado: 'cotizada' })
    if (error) { toast.error('No se pudo marcar la cotización web como enviada', { description: error.message }); return }
    setMarcadaEnviada(true)
    toast.success(`Cotización ${web.codigo} marcada como enviada`)
  }

  const validarDesc = (v: number) => Math.min(Math.max(0, v), 10)

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="min-w-0 flex-1 space-y-5">

        {/* Header diagonal */}
        <div className="relative py-1">
          <h1 className="font-display text-2xl font-bold text-tinta md:text-3xl">Nueva <span className="text-brand-yellow">Cotización</span></h1>
          <p className="mt-0.5 text-xs text-steel-300">Productos, servicios y total para el cliente</p>
        </div>

        {/* Datos del cotizante */}
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
            Datos del cliente
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className={LABEL_CLS}>Nombre</Label>
              <Input value={nombreCotizante} className={INPUT_CLS} onChange={e => setNombreCotizante(e.target.value)} placeholder="Nombre del cliente…" />
            </div>
            <div className="space-y-1">
              <Label className={LABEL_CLS}>Celular (WhatsApp)</Label>
              <Input value={telefonoCotizante} className={INPUT_CLS} onChange={e => setTelefonoCotizante(e.target.value)} placeholder="310 123 4567" />
            </div>
          </div>
          <div className="space-y-1">
            <Label className={LABEL_CLS}>Validez (días)</Label>
            <Input type="number" min={1} aria-label="Días de validez" value={validezDias} className={`w-24 ${INPUT_CLS}`} onChange={e => setValidezDias(parseInt(e.target.value) || 30)} />
            <p className="text-xs text-steel-500">Válida hasta: {fmtFecha(fechaVencimiento)}</p>
          </div>
        </section>

        {/* Productos */}
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
            Productos
          </h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-500" />
            <Input value={queryProducto}
              onChange={async e => { setQueryProducto(e.target.value); await buscarProductos(e.target.value) }}
              placeholder="Buscar producto…" className={`h-12 pl-9 ${INPUT_CLS}`} />
            {resultadosProducto.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-linea bg-superficie shadow-xl">
                {resultadosProducto.map(p => p.vender_por_fraccion && p.precio_por_unidad_medida ? (
                  <div key={p.id} className="space-y-2 px-3 py-2">
                    <div className="flex items-center gap-2.5 text-sm">
                      <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
                      <span className="flex-1 font-medium text-tinta">{p.nombre}{p.unidad_medida && <span className="ml-2 font-bold text-brand-yellow">{p.unidad_medida}</span>}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => agregarProducto(p)} className="min-h-12 rounded-xl border border-linea px-3 py-2 text-left hover:bg-velo/5">
                        <span className="block text-sm font-semibold text-tinta">Unidad completa</span>
                        <span className="text-sm text-suave">{fmt(precioBase(p.precio_venta, leerPromocion(p.promocion)))}</span>
                      </button>
                      <button type="button" onClick={() => agregarProducto(p, true)} className="min-h-12 rounded-xl border border-linea px-3 py-2 text-left hover:bg-velo/5">
                        <span className="block text-sm font-semibold text-tinta">Por {p.medida_venta || 'fracción'}</span>
                        <span className="text-sm text-suave">{fmt(p.precio_por_unidad_medida)} {cadaUna(p.medida_venta || 'fracción')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button key={p.id} type="button"
                    className="flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-velo/5"
                    onClick={() => agregarProducto(p)}>
                    <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="xs" />
                    <span className="flex-1 font-medium text-tinta">{p.nombre}{p.unidad_medida && <span className="mt-1 block w-fit rounded-md bg-accion/10 px-2 py-0.5 text-[15px] font-bold text-brand-yellow">{p.unidad_medida}</span>}{p.stock_almacen <= 0 ? <span className="ml-2 text-xs text-brand-yellow">(agotado)</span> : null}</span>
                    <span className="cifra text-right text-lg font-bold text-tinta">
                      {(() => { const b = precioBase(p.precio_venta, leerPromocion(p.promocion)); return b < p.precio_venta ? <>{fmt(b)} <s className="block text-xs font-normal text-suave">{fmt(p.precio_venta)}</s></> : fmt(b) })()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {carrito.map((item, idx) => (
            <div key={item.key} className="space-y-2 rounded-xl border border-linea bg-superficie-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <MiniaturaProducto url={item.imagen_url} nombre={item.nombre} tam="sm" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-tinta">{item.nombre}</p>
                    {item.agotado && <p className="text-sm font-semibold text-aviso">Producto agotado</p>}
                  </div>
                </div>
                <button type="button" onClick={() => setCarrito(prev => prev.filter((_, i) => i !== idx))}
                  className="text-steel-300 hover:text-sale">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-sm font-semibold text-suave">{item.medida ? `Cantidad (${enPlural(item.medida)})` : 'Cantidad'}</label>
                  <Input type="number" min={item.minimo ?? 1} step={item.minimo ?? 1} value={item.cantidad || ''} className="border-linea bg-superficie text-tinta"
                    onChange={e => setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, it.medida ? parseFloat(e.target.value) || 0 : parseInt(e.target.value) || 1) : it))}
                    onBlur={() => { if (!(item.cantidad > 0)) setCarrito(prev => prev.map((it, i) => i === idx ? conCantidad(it, it.minimo ?? 1) : it)) }} />
                </div>
                <div>
                  <label className="text-sm font-semibold text-suave">{item.medida ? `Precio ${cadaUna(item.medida)}` : 'Precio'}</label>
                  <Input type="number" value={item.precio_unitario} className="border-linea bg-superficie text-tinta"
                    onChange={e => setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, precio_unitario: parseFloat(e.target.value) || 0 } : it))} />
                </div>
                <div>
                  <label className="text-sm font-semibold text-suave">Subtotal</label>
                  <p className="mt-2 text-sm font-semibold text-tinta">
                    {fmt(item.precio_unitario * item.cantidad * (1 - (item.descuento_habilitado ? item.descuento_porcentaje / 100 : 0)))}
                  </p>
                </div>
              </div>
              {enPromocion(item) && item.promocion && (
                <p className="text-xs font-semibold text-entra">
                  Promoción {item.promocion.nombre}, {textoHasta(item.promocion.hasta)}
                  {item.precio_normal != null && <> (normal <s>{fmt(item.precio_normal)}</s>)</>}. Sin descuento adicional.
                </p>
              )}
              <AvisoPrecioCantidad tramos={item.tramos} precioVenta={item.precio_base} cantidad={item.cantidad} medida={item.medida} />
              {descuentoHabilitado && item.tramo_desde == null && !enPromocion(item) && (
                <div className="flex items-center gap-2 border-t border-linea pt-2">
                  <Switch aria-label="Descuento del producto" checked={item.descuento_habilitado}
                    onCheckedChange={v => setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_habilitado: v, descuento_porcentaje: v ? 5 : 0 } : it))} />
                  <span className="text-xs text-steel-300">Descuento</span>
                  {item.descuento_habilitado && (
                    <div className="ml-auto flex items-center gap-1">
                      <Input type="number" min={0} max={10} className="h-7 w-16 border-linea bg-superficie text-xs text-tinta" value={item.descuento_porcentaje}
                        onChange={e => setCarrito(prev => prev.map((it, i) => i === idx ? { ...it, descuento_porcentaje: validarDesc(parseFloat(e.target.value) || 0) } : it))} />
                      <span className="text-xs text-steel-500">%</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {carrito.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <Package className="size-12 text-brand-yellow/50" />
              <p className="text-sm text-steel-300">Busca un producto para agregarlo</p>
            </div>
          )}
        </section>

        {/* Servicios */}
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
            Servicios
          </h2>
          {catalogo.length > 0 && (
            <Select items={catalogo.map(s => ({ value: s.id, label: `${s.nombre} — ${fmt(s.precio)}` }))}
              onValueChange={v => { if (!v) return; const sv = catalogo.find(s => s.id === v); if (sv) agregarServicio(sv) }} value="">
              <SelectTrigger aria-label="Servicio" className="h-12 border-linea bg-superficie-2 text-tinta"><SelectValue placeholder="Selecciona un servicio…" /></SelectTrigger>
              <SelectContent>
                {catalogo.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre} — {fmt(s.precio)}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {serviciosCarrito.map((s, idx) => (
            <div key={s.key} className="flex items-center justify-between rounded-xl border border-linea bg-superficie-2 px-3 py-2">
              <span className="text-sm font-medium text-tinta">{s.nombre_servicio}</span>
              <div className="flex items-center gap-2">
                <span className="text-sm text-tinta">{fmt(s.precio_aplicado)}</span>
                <button type="button" onClick={() => setServiciosCarrito(prev => prev.filter((_, i) => i !== idx))}
                  className="text-steel-300 hover:text-sale">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* Descuentos */}
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
              Descuentos
            </h2>
            <div className="flex items-center gap-2">
              <Switch aria-label="Habilitar descuentos" checked={descuentoHabilitado} onCheckedChange={v => {
                setDescuentoHabilitado(v)
                if (!v) { setDescuentoTotalActivo(false); setEditandoTotalManual(false); setTotalManual('') }
              }} />
              <span className={`text-sm font-semibold ${descuentoHabilitado ? 'text-brand-yellow' : 'text-steel-300'}`}>{descuentoHabilitado ? 'Habilitado' : 'Deshabilitado'}</span>
            </div>
          </div>
          {descuentoHabilitado && (
            <div className="space-y-2">
              {hayPrecioCantidad && (
                <p className="rounded-xl bg-brand-blue/10 p-2 text-xs text-steel-300">
                  Hay productos con precio por cantidad o en promoción: no admite descuento sobre el total ni total editado. A los demás
                  productos sí les puedes poner descuento en su línea.
                </p>
              )}
              <div className="flex items-center gap-3 rounded-xl border border-linea bg-superficie-2 p-3">
                <Switch aria-label="Descuento total" checked={descuentoTotalVigente} disabled={hayPrecioCantidad}
                  onCheckedChange={v => { setDescuentoTotalActivo(v); if (v) setEditandoTotalManual(false) }} />
                <span className="text-sm text-tinta">Descuento sobre el total</span>
                {descuentoTotalVigente && (
                  <div className="ml-auto flex items-center gap-1">
                    <Input type="number" min={0} max={10} className="h-7 w-16 border-linea bg-superficie text-xs text-tinta" value={descuentoTotalPct}
                      onChange={e => setDescuentoTotalPct(validarDesc(parseFloat(e.target.value) || 0))} />
                    <span className="text-xs text-steel-500">%</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-linea bg-superficie-2 p-3">
                <Switch aria-label="Total manual" checked={totalManualVigente} disabled={hayPrecioCantidad} onCheckedChange={v => {
                  setEditandoTotalManual(v)
                  if (v) { setDescuentoTotalActivo(false); setTotalManual(String(totalRedondeado)) }
                  else setTotalManual('')
                }} />
                <span className="text-sm text-tinta">Editar total manualmente</span>
                {totalManualVigente && (
                  <div className="ml-auto flex items-center gap-1">
                    <span className="text-xs text-steel-300">$</span>
                    <Input type="number" className="h-7 w-32 border-linea bg-superficie text-xs text-tinta" value={totalManual}
                      onChange={e => setTotalManual(e.target.value)}
                      onBlur={() => {
                        const val = parseFloat(totalManual) || 0
                        if (val < minPagoPermitido) { toast.error(`Mínimo: ${fmt(minPagoPermitido)}`); setTotalManual(String(minPagoPermitido)) }
                      }} />
                  </div>
                )}
              </div>
              <div className="flex justify-between rounded-xl border border-linea bg-superficie-2 px-3 py-2 text-xs">
                <span className="text-steel-300">Descuento acumulado: <strong className={descuentoAcumuladoPct > maxDescuentoPct ? 'text-sale' : 'text-tinta'}>{(descuentoAcumuladoPct * 100).toFixed(1)}%</strong> / {(maxDescuentoPct * 100).toFixed(0)}%</span>
                <span className="text-steel-300">Mín: <strong className="text-tinta">{fmt(minPagoPermitido)}</strong></span>
              </div>
            </div>
          )}
        </section>

        {/* Observaciones */}
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
            Observaciones
          </h2>
          <Textarea value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2} placeholder="Condiciones, notas especiales…" className={INPUT_CLS} />
        </section>

        {/* Botones */}
        <div className="flex flex-wrap gap-3 pb-8">
          <Button type="button" variant="outline" className="border-brand-yellow/60 bg-transparent font-semibold text-brand-yellow hover:bg-brand-yellow/10 hover:text-brand-yellow" onClick={() => handleImprimir('pos')}>
            <Printer className="mr-2 h-4 w-4" />POS 80mm
          </Button>
          <Button type="button" variant="outline" className="border-brand-yellow/60 bg-transparent font-semibold text-brand-yellow hover:bg-brand-yellow/10 hover:text-brand-yellow" onClick={() => handleImprimir('carta')}>
            <Printer className="mr-2 h-4 w-4" />Carta A4
          </Button>
          <Button type="button" variant="outline" className="border-emerald-500/40 bg-transparent font-semibold text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-400" onClick={handleWhatsApp}>
            <MessageCircle className="mr-2 h-4 w-4" />Enviar WhatsApp
          </Button>
          <Button type="button" variant="outline" className="border-linea bg-transparent text-steel-300 hover:bg-velo/5 hover:text-tinta" onClick={() => volver('/dashboard/ventas')}>
            Cancelar
          </Button>
        </div>
      </div>

      {/* Resumen sticky */}
      <div className="lg:w-72 lg:shrink-0">
        <div className="sticky top-4 space-y-3 rounded-2xl bg-superficie p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
            Resumen
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-steel-300">Subtotal bruto</dt>
              <dd className="text-tinta">{fmt(subtotalBruto)}</dd>
            </div>
            {descuentosPorItem > 0 && (
              <div className="flex justify-between text-emerald-400">
                <dt>Desc. por ítem</dt>
                <dd>-{fmt(descuentosPorItem)}</dd>
              </div>
            )}
            {descuentoTotal > 0 && (
              <div className="flex justify-between text-emerald-400">
                <dt>Desc. total ({descuentoTotalPct}%)</dt>
                <dd>-{fmt(descuentoTotal)}</dd>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between rounded-xl border border-linea bg-superficie-2 px-3 py-2.5">
              <dt className="text-sm font-medium text-tinta">Total cotizado</dt>
              <dd className="text-lg font-bold text-tinta">{fmt(totalRedondeado)}</dd>
            </div>
          </dl>
          {nombreCotizante && <p className="text-xs text-steel-300">Para: <strong className="text-tinta">{nombreCotizante}</strong></p>}
          <p className="text-xs text-steel-500">Válida hasta: {fmtFecha(fechaVencimiento)}</p>
        </div>
      </div>
    </div>
  )
}