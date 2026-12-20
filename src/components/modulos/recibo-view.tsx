'use client'

import { useState, useSyncExternalStore } from 'react'
import { Printer, MessageCircle, Check, ReceiptText, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { toast } from '@/lib/avisos'
import { anchoPapelGuardado, escaparHtml as e, estiloPos, guardarAnchoPapel, imprimirHtml, type AnchoPapel } from '@/lib/impresion'

const METODO_LABEL: Record<string, string> = {
  efectivo: 'Efectivo', nequi: 'Nequi', daviplata: 'Daviplata',
  tarjeta: 'Tarjeta', mixto: 'Mixto', credito: 'Crédito',
}

function fmt(n: number) { return `$${Math.round(n).toLocaleString('es-CO')}` }
function fmtFecha(fecha: string) {
  const [y, m, d] = fecha.split('-')
  const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  return `${d}/${meses[parseInt(m)-1]}/${y}`
}

const EVENTO_PAPEL = 'papel-pos-cambio'
function alCambiarPapel(cb: () => void) {
  window.addEventListener(EVENTO_PAPEL, cb)
  return () => window.removeEventListener(EVENTO_PAPEL, cb)
}

interface ReciboViewProps {
  venta: {
    id: string; numero_ticket: number; fecha: string; hora: string
    total: number; subtotal: number; total_descuentos: number; total_iva: number
    tipo_pago: string; observaciones: string | null
    clientes: { nombre: string; telefono: string | null; nit_cc: string | null } | null
    empleado: { nombre_completo: string } | null
    factura_electronica?: boolean
  }
  items: {
    id: string; nombre_producto: string; precio_unitario: number; cantidad: number
    descuento_linea: number; subtotal_linea: number
    es_fraccionado: boolean; cantidad_fraccion: number | null
    /** Cantidad mínima del tramo de precio por cantidad con que se cobró (null: precio normal) */
    precio_cantidad_desde?: number | null
  }[]
  servicios: { id: string; nombre_servicio: string; precio_aplicado: number }[]
  pagos: { id: string; metodo: string; monto: number }[]
  config: {
    nombre: string; nit: string | null; direccion: string | null
    telefono: string | null; email: string | null; ciudad: string | null
    regimen: string | null; mensaje_pie: string | null
    logo_url?: string | null; whatsapp_negocio?: string | null
  } | null
}

export function ReciboView({ venta, items, servicios, pagos, config }: ReciboViewProps) {
  const cliente = venta.clientes
  const hora = venta.hora?.slice(0, 5) ?? ''
  const fecha = fmtFecha(venta.fecha)

  const cartaCSS = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #1a1a1a; max-width: 700px; margin: 30px auto; padding: 30px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    .logo { max-height: 70px; max-width: 160px; object-fit: contain; }
    .business-info { text-align: right; }
    .business-name { font-size: 18px; font-weight: bold; color: #18222b; }
    .hr { border: none; border-top: 2px solid #18222b; margin: 16px 0; }
    .hr-light { border: none; border-top: 1px solid #e2e8f0; margin: 10px 0; }
    .title { font-size: 15px; font-weight: bold; text-align: center; letter-spacing: 2px; margin: 16px 0; color: #18222b; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
    .info-item { font-size: 11px; }
    .info-label { color: #64748b; font-size: 10px; text-transform: ; letter-spacing: 0.5px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th { background: #18222b; color: #fff; padding: 6px 8px; text-align: left; font-size: 11px; }
    th:last-child { text-align: right; }
    td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
    td:last-child { text-align: right; }
    tr:nth-child(even) { background: #f8fafc; }
    .totals { margin-left: auto; width: 260px; margin-top: 12px; }
    .totals-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
    .totals-total { font-size: 15px; font-weight: bold; border-top: 2px solid #18222b; padding-top: 6px; margin-top: 4px; }
    .pagos-section { margin-top: 12px; }
    .pago-row { display: flex; justify-content: space-between; font-size: 11px; color: #475569; padding: 2px 0; }
    .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
    .green { color: #15803d; }
    .badge { background: #f0fdf4; border: 1px solid #bbf7d0; color: #15803d; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: bold; }
  `

  const buildPOSContent = () => `
    <div class="c">
      <div class="b" style="font-size:13px">${e(config?.nombre ?? 'Mi Negocio')}</div>
      ${config?.regimen ? `<div class="s">${e(config.regimen)}</div>` : ''}
      ${config?.nit ? `<div class="s">NIT: ${e(config.nit)}</div>` : ''}
      ${config?.direccion ? `<div class="s">${e(config.direccion)}</div>` : ''}
      ${config?.ciudad ? `<div class="s">${e(config.ciudad)}</div>` : ''}
      ${config?.telefono ? `<div class="s">Tel: ${e(config.telefono)}</div>` : ''}
    </div>
    <hr class="hr"/>
    <div class="c b">RECIBO DE VENTA</div>
    <div class="c" style="font-size:13px">Ticket #${String(venta.numero_ticket).padStart(4, '0')}</div>
    <div class="c s">${fecha} &nbsp; ${hora}</div>
    <hr class="hr"/>
    <div>Cliente: <span class="b">${e(cliente?.nombre ?? 'Cliente General')}</span></div>
    ${cliente?.nit_cc ? `<div class="s">CC/NIT: ${e(cliente.nit_cc)}</div>` : ''}
    <div class="s">Atendió: ${e(venta.empleado?.nombre_completo ?? '—')}</div>
    <hr class="hr"/>
    ${items.map(i => `
      <div class="item-name b">${e(i.nombre_producto)}${i.precio_cantidad_desde != null ? ' (precio por cantidad)' : ''}</div>
      <div class="row item-detail">
        <span class="s">${i.es_fraccionado ? `${i.cantidad_fraccion} und.` : `${i.cantidad} × ${fmt(i.precio_unitario)}`}</span>
        <span>${fmt(Number(i.subtotal_linea))}</span>
      </div>
      ${Number(i.descuento_linea) > 0 ? `<div class="row item-detail s green"><span>Descuento</span><span>-${fmt(Number(i.descuento_linea))}</span></div>` : ''}
    `).join('')}
    ${servicios.length > 0 ? `
      <hr class="hr"/>
      ${servicios.map(s => `
        <div class="row">
          <span>${e(s.nombre_servicio)}</span>
          <span>${fmt(Number(s.precio_aplicado))}</span>
        </div>
      `).join('')}
    ` : ''}
    <hr class="hr"/>
    ${Number(venta.subtotal) !== Number(venta.total) ? `
      <div class="row s"><span>Subtotal</span><span>${fmt(Number(venta.subtotal))}</span></div>
    ` : ''}
    ${Number(venta.total_descuentos) > 0 ? `
      <div class="row s green"><span>Descuentos</span><span>-${fmt(Number(venta.total_descuentos))}</span></div>
    ` : ''}
    <hr class="hr"/>
    <div class="row total"><span>TOTAL</span><span>${fmt(Number(venta.total))}</span></div>
    <hr class="hr"/>
    ${pagos.map(p => `
      <div class="row"><span>${METODO_LABEL[p.metodo] ?? p.metodo}</span><span>${fmt(Number(p.monto))}</span></div>
    `).join('')}
    ${venta.observaciones ? `<hr class="hr"/><div class="s">Obs: ${e(venta.observaciones)}</div>` : ''}
    ${config?.mensaje_pie ? `<hr class="hr"/><div class="pie">${e(config.mensaje_pie)}</div>` : ''}
  `

  const buildCartaContent = () => `
    <div class="header">
      ${config?.logo_url ? `<img src="${e(config.logo_url)}" class="logo" alt="logo"/>` : '<div></div>'}
      <div class="business-info">
        <div class="business-name">${e(config?.nombre ?? 'Mi Negocio')}</div>
        ${config?.regimen ? `<div style="font-size:11px;color:#64748b">${e(config.regimen)}</div>` : ''}
        ${config?.nit ? `<div style="font-size:11px">NIT: ${e(config.nit)}</div>` : ''}
        ${config?.direccion ? `<div style="font-size:11px">${e(config.direccion)}</div>` : ''}
        ${config?.ciudad ? `<div style="font-size:11px">${e(config.ciudad)}</div>` : ''}
        ${config?.telefono ? `<div style="font-size:11px">Tel: ${e(config.telefono)}</div>` : ''}
        ${config?.email ? `<div style="font-size:11px">${e(config.email)}</div>` : ''}
      </div>
    </div>
    <hr class="hr"/>
    <div class="title">RECIBO DE VENTA</div>
    <div class="info-grid">
      <div class="info-item"><div class="info-label">Ticket</div><div style="font-size:14px;font-weight:bold">#${String(venta.numero_ticket).padStart(4,'0')}</div></div>
      <div class="info-item"><div class="info-label">Fecha</div><div>${fecha} ${hora}</div></div>
      <div class="info-item"><div class="info-label">Cliente</div><div style="font-weight:600">${e(cliente?.nombre ?? 'Cliente General')}</div>${cliente?.nit_cc ? `<div style="font-size:10px;color:#64748b">CC/NIT: ${e(cliente.nit_cc)}</div>` : ''}</div>
      <div class="info-item"><div class="info-label">Atendió</div><div>${e(venta.empleado?.nombre_completo ?? '—')}</div></div>
    </div>
    <hr class="hr-light"/>
    <table>
      <thead><tr><th>Producto / Servicio</th><th>Cant.</th><th>Precio unit.</th><th>Descuento</th><th>Subtotal</th></tr></thead>
      <tbody>
        ${items.map(i => `
          <tr>
            <td>${e(i.nombre_producto)}${i.precio_cantidad_desde != null ? ' <em>(precio por cantidad)</em>' : ''}</td>
            <td>${i.es_fraccionado ? i.cantidad_fraccion : i.cantidad}</td>
            <td>${fmt(Number(i.precio_unitario))}</td>
            <td class="green">${Number(i.descuento_linea) > 0 ? `-${fmt(Number(i.descuento_linea))}` : '—'}</td>
            <td><strong>${fmt(Number(i.subtotal_linea))}</strong></td>
          </tr>
        `).join('')}
        ${servicios.map(s => `
          <tr>
            <td>${e(s.nombre_servicio)} <span style="font-size:9px;color:#94a3b8">(servicio)</span></td>
            <td>1</td>
            <td>${fmt(Number(s.precio_aplicado))}</td>
            <td>—</td>
            <td><strong>${fmt(Number(s.precio_aplicado))}</strong></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div class="totals">
      ${Number(venta.subtotal) !== Number(venta.total) ? `<div class="totals-row"><span style="color:#64748b">Subtotal</span><span>${fmt(Number(venta.subtotal))}</span></div>` : ''}
      ${Number(venta.total_descuentos) > 0 ? `<div class="totals-row green"><span>Descuentos</span><span>-${fmt(Number(venta.total_descuentos))}</span></div>` : ''}
      <div class="totals-row totals-total"><span>TOTAL</span><span>${fmt(Number(venta.total))}</span></div>
    </div>
    <div class="pagos-section">
      <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Forma de pago</div>
      ${pagos.map(p => `<div class="pago-row"><span>${METODO_LABEL[p.metodo] ?? p.metodo}</span><span>${fmt(Number(p.monto))}</span></div>`).join('')}
    </div>
    ${venta.observaciones ? `<div style="margin-top:12px;font-size:11px;color:#475569;background:#f8fafc;padding:8px;border-radius:4px">Obs: ${e(venta.observaciones)}</div>` : ''}
    <div class="footer">${e(config?.mensaje_pie ?? '')}</div>
  `

  const ancho = useSyncExternalStore(alCambiarPapel, anchoPapelGuardado, () => '80' as AnchoPapel)
  const [imprimiendo, setImprimiendo] = useState(false)

  const elegirAncho = (a: AnchoPapel) => {
    guardarAnchoPapel(a)
    window.dispatchEvent(new Event(EVENTO_PAPEL))
  }

  const handleImprimir = async (formato: 'pos' | 'carta') => {
    setImprimiendo(true)
    const titulo = `Recibo ${String(venta.numero_ticket).padStart(4, '0')}`
    const estilo = formato === 'pos' ? estiloPos(ancho) : cartaCSS
    const cuerpo = formato === 'pos' ? buildPOSContent() : buildCartaContent()
    await imprimirHtml(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/><title>${titulo}</title><style>${estilo}</style></head><body>${cuerpo}</body></html>`)
    setImprimiendo(false)
  }

  const buildWhatsAppTexto = () => {
    const lineasItems = items.map(i =>
      i.es_fraccionado
        ? `  • ${i.nombre_producto} × ${i.cantidad_fraccion} und. = ${fmt(Number(i.subtotal_linea))}`
        : `  • ${i.nombre_producto} × ${i.cantidad} = ${fmt(Number(i.subtotal_linea))}${Number(i.descuento_linea) > 0 ? ` (desc. -${fmt(Number(i.descuento_linea))})` : ''}`
    ).join('\n')

    const lineasServicios = servicios.length > 0
      ? '\n\n*Servicios:*\n' + servicios.map(s => `  • ${s.nombre_servicio} = ${fmt(Number(s.precio_aplicado))}`).join('\n')
      : ''

    const lineasPagos = pagos.map(p => `  ${METODO_LABEL[p.metodo] ?? p.metodo}: ${fmt(Number(p.monto))}`).join('\n')

    return [
      `🏪 *${config?.nombre ?? 'Mi Negocio'}*`,
      `📄 Recibo #${String(venta.numero_ticket).padStart(4, '0')} — ${fecha} ${hora}`,
      ``,
      `👤 Cliente: ${cliente?.nombre ?? 'Cliente General'}`,
      `🧑 Atendió: ${venta.empleado?.nombre_completo ?? '—'}`,
      ``,
      `*Productos:*`,
      lineasItems,
      lineasServicios,
      ``,
      Number(venta.total_descuentos) > 0 ? `💚 Descuentos: -${fmt(Number(venta.total_descuentos))}` : '',
      `💰 *TOTAL: ${fmt(Number(venta.total))}*`,
      ``,
      `*Pago:*`,
      lineasPagos,
      venta.observaciones ? `\n📝 ${venta.observaciones}` : '',
      ``,
      config?.mensaje_pie ? `_${config.mensaje_pie}_` : '',
    ].filter(l => l !== undefined && l !== '').join('\n')
  }

  const handleWhatsAppCliente = () => {
    const enlace = enlaceWhatsApp(cliente?.telefono, buildWhatsAppTexto())
    if (!enlace) { toast.error('Este cliente no tiene un teléfono válido registrado'); return }
    window.open(enlace, '_blank')
  }

  const handleWhatsAppNegocio = () => {
    const enlace = enlaceWhatsApp(config?.whatsapp_negocio, buildWhatsAppTexto())
    if (!enlace) { toast.error('Configura el número de WhatsApp del negocio en Configuración'); return }
    window.open(enlace, '_blank')
  }

  return (
    <div className="mx-auto grid max-w-4xl items-start gap-6 md:grid-cols-2 print:block">
      <section className="space-y-3 rounded-2xl bg-superficie p-3 sm:p-4 print:hidden">
        <div className="flex items-center gap-2">
          <ReceiptText className="size-5 text-enlace" aria-hidden />
          <h2 className="text-lg font-bold text-tinta">Papel de la impresora POS</h2>
        </div>
        <div role="group" aria-label="Ancho del papel de la impresora" className="grid grid-cols-2 gap-1 rounded-xl bg-fondo p-1">
          {(['80', '58'] as const).map(a => (
            <button key={a} type="button" aria-pressed={ancho === a} onClick={() => elegirAncho(a)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-bold ${ancho === a ? 'bg-superficie-2 text-enlace ring-1 ring-enlace' : 'text-suave'}`}>
              {ancho === a && <Check className="size-4" aria-hidden />}{a} mm
            </button>
          ))}
        </div>
        <Button type="button" className="h-12 w-full bg-accion text-base font-bold text-sobre-accion hover:bg-accion/90" disabled={imprimiendo} onClick={() => handleImprimir('pos')}>
          <Printer className="size-5" aria-hidden />Imprimir recibo
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11 px-1" disabled={imprimiendo} onClick={() => handleImprimir('carta')} aria-label="Imprimir en carta">
            <FileText className="size-4" aria-hidden />En carta
          </Button>
          <Button type="button" variant="outline" className="min-h-11 px-1 text-entra" onClick={handleWhatsAppCliente} aria-label="WhatsApp cliente">
            <MessageCircle className="size-4" aria-hidden />WhatsApp
          </Button>
          {config?.whatsapp_negocio && (
            <Button type="button" variant="outline" className="col-span-2 min-h-11 text-enlace" onClick={handleWhatsAppNegocio}>
              <MessageCircle className="size-4" aria-hidden />Factura electrónica
            </Button>
          )}
        </div>
        <details className="border-t border-linea text-sm text-suave">
          <summary className="min-h-11 cursor-pointer pt-3 font-semibold text-enlace">Cómo imprimir en papel térmico</summary>
          El ancho de {ancho} mm se recuerda en este equipo. Al imprimir, elige la impresora térmica y quita los encabezados y pies de página del navegador.
        </details>
      </section>

      <div className={`mx-auto w-full wrap-anywhere rounded-xl border border-linea bg-white p-4 font-mono text-xs text-slate-900 shadow-xl print:max-w-xs ${ancho === '58' ? 'max-w-[252px]' : 'max-w-xs'}`}>
        <div className="mb-3 space-y-0.5 text-center">
          <p className="text-sm font-bold text-slate-900">{config?.nombre ?? 'Mi Negocio'}</p>
          {config?.regimen && <p className="text-slate-500">{config.regimen}</p>}
          {config?.nit && <p className="text-slate-500">NIT: {config.nit}</p>}
          {config?.direccion && <p className="text-slate-500">{config.direccion}</p>}
          {config?.ciudad && <p className="text-slate-500">{config.ciudad}</p>}
          {config?.telefono && <p className="text-slate-500">Tel: {config.telefono}</p>}
        </div>

        <div className="my-2 border-t border-dashed border-slate-300" />

        <div className="mb-2 space-y-0.5 text-center">
          <p className="font-bold text-slate-900">RECIBO DE VENTA</p>
          <p className="text-sm font-bold text-slate-900">Ticket #{String(venta.numero_ticket).padStart(4, '0')}</p>
          <p className="text-slate-500">{fecha} · {hora}</p>
        </div>

        <div className="my-2 border-t border-dashed border-slate-300" />

        <div className="mb-2 space-y-0.5">
          <p className="text-slate-900">Cliente: <span className="font-medium">{cliente?.nombre ?? 'Cliente General'}</span></p>
          {cliente?.nit_cc && <p className="text-slate-600">CC/NIT: {cliente.nit_cc}</p>}
          <p className="text-slate-600">Atendió: {venta.empleado?.nombre_completo ?? '—'}</p>
        </div>

        <div className="my-2 border-t border-dashed border-slate-300" />

        <div className="mb-2 space-y-1">
          {items.map(i => (
            <div key={i.id}>
              <p className="font-medium text-slate-900">
                {i.nombre_producto}
                {i.precio_cantidad_desde != null && <span className="ml-1 text-xs font-normal text-slate-600">(precio por cantidad)</span>}
              </p>
              <div className="flex justify-between pl-2 text-slate-700">
                <span>{i.es_fraccionado ? `${i.cantidad_fraccion} und.` : `${i.cantidad} × ${fmt(Number(i.precio_unitario))}`}</span>
                <span>{fmt(Number(i.subtotal_linea))}</span>
              </div>
              {Number(i.descuento_linea) > 0 && (
                <div className="flex justify-between pl-2 text-green-700">
                  <span>Descuento</span>
                  <span>-{fmt(Number(i.descuento_linea))}</span>
                </div>
              )}
            </div>
          ))}
          {servicios.map(s => (
            <div key={s.id} className="flex justify-between text-slate-900">
              <span>{s.nombre_servicio}</span>
              <span>{fmt(Number(s.precio_aplicado))}</span>
            </div>
          ))}
        </div>

        <div className="my-2 border-t border-dashed border-slate-300" />

        {Number(venta.subtotal) !== Number(venta.total) && (
          <div className="mb-1 flex justify-between text-slate-500">
            <span>Subtotal</span><span>{fmt(Number(venta.subtotal))}</span>
          </div>
        )}
        {Number(venta.total_descuentos) > 0 && (
          <div className="mb-1 flex justify-between text-green-700">
            <span>Descuentos</span><span>-{fmt(Number(venta.total_descuentos))}</span>
          </div>
        )}

        <div className="my-2 border-t border-dashed border-slate-300" />

        <div className="flex justify-between text-sm font-bold text-slate-900">
          <span>TOTAL</span><span>{fmt(Number(venta.total))}</span>
        </div>

        <div className="my-2 border-t border-dashed border-slate-300" />

        {pagos.map(p => (
          <div key={p.id} className="flex justify-between text-slate-700">
            <span>{METODO_LABEL[p.metodo] ?? p.metodo}</span>
            <span>{fmt(Number(p.monto))}</span>
          </div>
        ))}

        {venta.observaciones && (
          <>
            <div className="my-2 border-t border-dashed border-slate-300" />
            <p className="text-slate-500">Obs: {venta.observaciones}</p>
          </>
        )}

        {config?.mensaje_pie && (
          <>
            <div className="my-2 border-t border-dashed border-slate-300" />
            <p className="text-center text-slate-500">{config.mensaje_pie}</p>
          </>
        )}
      </div>
    </div>
  )
}