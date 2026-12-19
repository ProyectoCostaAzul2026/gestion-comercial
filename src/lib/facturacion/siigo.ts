// Conector de respaldo con la API de Siigo Nube (https://developers.siigo.com): Siigo firma la factura y la envía a la
// DIAN. Sirve con Siigo Nube profesional independiente, emprendedor o premium.
//
// DETENIDO hasta tener el usuario y la llave de acceso de la API (Siigo Nube > Alianzas > Mis credenciales), elegir en
// Configuración los identificadores del comprobante, del vendedor y de las formas de pago, probar en el ambiente de
// pruebas que da el soporte de Siigo y poner FACTURACION_SIIGO_ACTIVA=si. Siigo no publica si las facturas por API
// gastan documentos del plan: se confirma con ellos antes de activar.
//
// Cada línea lleva el código del producto del sistema; ese producto debe existir en Siigo con el mismo código
// (`productoSiigo` arma el alta). Los productos viejos de Siigo se quedan como están, para su historial.

import type { Documento, Totales } from './documento.ts'

export const API_SIIGO = 'https://api.siigo.com'
/** Nombre de la integración que Siigo pide en el encabezado Partner-Id (no es secreto) */
export const PARTNER_ID = 'CostaAzulGestion'

export interface ConfigSiigo {
  /** Tipo de comprobante de factura (GET /v1/document-types?type=FV) */
  comprobanteFactura?: number | null
  /** Tipo de comprobante de nota crédito (GET /v1/document-types?type=NC) */
  comprobanteNota?: number | null
  /** Vendedor (GET /v1/users) */
  vendedor?: number | null
  /** Forma de pago por medio del sistema (GET /v1/payment-types?document_type=FV) */
  formasPago?: Record<string, number | null> | null
  /** Impuesto IVA del 19 % (GET /v1/taxes), solo si el negocio pasa a ser responsable de IVA */
  impuestoIva?: number | null
  /** Grupo de inventario para crear productos (GET /v1/account-groups) */
  grupoInventario?: number | null
}

export function siigoDisponible(d: { activa: boolean; usuario: boolean; llave: boolean; config: ConfigSiigo }): { disponible: boolean; falta: string[] } {
  const falta: string[] = []
  if (!d.usuario || !d.llave) falta.push('el usuario y la llave de acceso de la API de Siigo')
  if (!d.config.comprobanteFactura) falta.push('el tipo de comprobante de factura en Siigo')
  if (!d.config.vendedor) falta.push('el vendedor de Siigo')
  if (!d.config.formasPago || !Object.values(d.config.formasPago).some(Boolean)) falta.push('las formas de pago de Siigo')
  if (!d.activa) falta.push('encender el envío real por Siigo (en esta misma página, con la verificación en dos pasos)')
  return { disponible: falta.length === 0, falta }
}

const pesos = (c: number) => Math.round(c) / 100

/** Medio del sistema según el código de la DIAN que lleva el documento */
function medioSistema(codigo: string): string {
  switch (codigo) {
    case '10': return 'efectivo'
    case '48':
    case '49': return 'tarjeta'
    case '47': return 'transferencia'
    default: return 'credito'
  }
}

export function clienteSiigo(doc: Documento) {
  const a = doc.adquirente
  const partes = a.nombre.trim().split(/\s+/)
  const nombre = a.tipoPersona === 'juridica' || partes.length < 2
    ? [a.nombre.trim()]
    : [partes.slice(0, Math.ceil(partes.length / 2)).join(' '), partes.slice(Math.ceil(partes.length / 2)).join(' ')]
  return {
    type: 'Customer',
    person_type: a.tipoPersona === 'juridica' ? 'Company' : 'Person',
    id_type: a.tipoDocumento,
    identification: a.numero,
    check_digit: a.tipoDocumento === '31' ? a.dv ?? undefined : undefined,
    name: nombre,
    fiscal_responsibilities: [{ code: a.responsabilidades.split(';')[0] || 'R-99-PN' }],
    address: {
      address: a.direccion || 'Sin dirección',
      city: {
        country_code: 'Co',
        state_code: a.municipio?.departamentoCodigo ?? '11',
        city_code: a.municipio?.codigo ?? '11001',
      },
    },
    phones: a.telefono ? [{ number: a.telefono.replace(/\D/g, '').slice(-10) }] : undefined,
    contacts: a.correo ? [{ first_name: nombre[0], last_name: nombre[1] ?? '', email: a.correo }] : undefined,
  }
}

/** Líneas en el formato de Siigo: precio sin IVA, descuento en valor y el descuento del documento en la última línea */
function itemsSiigo(tot: Totales, config: ConfigSiigo) {
  const items = tot.lineas.map((l) => ({
    code: l.codigo,
    description: l.descripcion,
    quantity: Number(l.cantidad),
    price: pesos(l.precioBase),
    discount: l.ajuste > 0 ? pesos(l.ajuste) : 0,
    taxes: l.porcentaje > 0 && config.impuestoIva ? [{ id: config.impuestoIva }] : undefined,
  }))
  if (tot.descuento > 0 && items.length) items[items.length - 1].discount = pesos(Math.round(items[items.length - 1].discount * 100) + tot.descuento)
  return items
}

/** Cuerpo de POST /v1/invoices. Con stamp.send, Siigo firma la factura y la envía a la DIAN. */
export function facturaSiigo(doc: Documento, tot: Totales, config: ConfigSiigo) {
  const totalSiigo = tot.total - tot.redondeo
  const porMedio = new Map<string, number>()
  for (const p of doc.pagos) {
    const medio = medioSistema(p.codigo)
    porMedio.set(medio, (porMedio.get(medio) ?? 0) + Math.round(p.monto * 100))
  }
  const pagos = [...porMedio.entries()].map(([medio, c]) => ({
    id: config.formasPago?.[medio] ?? config.formasPago?.efectivo ?? 0,
    value: pesos(c),
    due_date: doc.formaPago === 'credito' ? doc.vence ?? doc.fecha : doc.fecha,
  }))
  // Siigo no tiene redondeo: el pago se ajusta al total sin él
  const suma = pagos.reduce((s, p) => s + Math.round(p.value * 100), 0)
  if (pagos.length && suma !== totalSiigo) pagos[0].value = pesos(Math.round(pagos[0].value * 100) + totalSiigo - suma)
  return {
    document: { id: config.comprobanteFactura },
    date: doc.fecha,
    customer: { identification: doc.adquirente.numero, branch_office: 0 },
    seller: config.vendedor,
    stamp: { send: true },
    mail: { send: false },
    observations: (doc.notas ?? []).join(' ').slice(0, 4000) || undefined,
    items: itemsSiigo(tot, config),
    payments: pagos,
  }
}

/** Cuerpo de POST /v1/credit-notes sobre una factura creada en Siigo */
export function notaCreditoSiigo(doc: Documento, tot: Totales, config: ConfigSiigo, facturaSiigoId: string) {
  return {
    document: { id: config.comprobanteNota },
    date: doc.fecha,
    invoice: facturaSiigoId,
    reason: doc.motivo?.codigo ?? '1',
    items: itemsSiigo(tot, config),
    payments: [{ id: config.formasPago?.efectivo ?? 0, value: pesos(tot.total - tot.redondeo), due_date: doc.fecha }],
  }
}

/** Cuerpo de POST /v1/products para un producto del sistema que no existe en Siigo */
export function productoSiigo(p: { codigo: string; nombre: string; precio: number; ivaPorcentaje: number }, config: ConfigSiigo) {
  return {
    code: p.codigo,
    name: p.nombre.slice(0, 100),
    account_group: config.grupoInventario,
    type: 'Product',
    stock_control: false,
    tax_classification: p.ivaPorcentaje > 0 && config.impuestoIva ? 'Taxed' : 'Excluded',
    taxes: p.ivaPorcentaje > 0 && config.impuestoIva ? [{ id: config.impuestoIva }] : undefined,
    prices: [{ currency_code: 'COP', price_list: [{ position: 1, value: p.precio }] }],
  }
}

export interface ResultadoSiigo {
  estado: 'aceptada' | 'rechazada' | 'error'
  mensajes: string[]
  id: string | null
  numero: string | null
  cufe: string | null
  respuesta: unknown
}

/** Lee la respuesta de Siigo al crear una factura o nota */
export function interpretarSiigo(status: number, cuerpo: unknown): ResultadoSiigo {
  const c = (cuerpo ?? {}) as Record<string, unknown>
  if (status >= 400) {
    const errores = Array.isArray(c.Errors) ? (c.Errors as { Message?: string; Code?: string }[]) : []
    return {
      estado: status >= 500 ? 'error' : 'rechazada',
      mensajes: errores.length ? errores.map((e) => `${e.Code ?? ''} ${e.Message ?? ''}`.trim()) : [`Siigo respondió ${status}`],
      id: null, numero: null, cufe: null, respuesta: cuerpo,
    }
  }
  const sello = (c.stamp ?? {}) as Record<string, unknown>
  const estadoSello = String(sello.status ?? '')
  return {
    estado: /accepted|aceptad/i.test(estadoSello) || !estadoSello ? 'aceptada' : 'rechazada',
    mensajes: estadoSello ? [`Estado en la DIAN: ${estadoSello}`] : [],
    id: c.id ? String(c.id) : null,
    numero: c.name ? String(c.name) : null,
    cufe: sello.cufe ? String(sello.cufe) : null,
    respuesta: cuerpo,
  }
}

/** Token de la API (dura 24 horas) */
export async function tokenSiigo(usuario: string, llave: string, enviar: typeof fetch = fetch): Promise<string> {
  const r = await enviar(`${API_SIIGO}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Partner-Id': PARTNER_ID },
    body: JSON.stringify({ username: usuario, access_key: llave }),
  })
  const c = (await r.json().catch(() => ({}))) as { access_token?: string }
  if (!r.ok || !c.access_token) throw new Error(`Siigo no aceptó las credenciales (${r.status})`)
  return c.access_token
}

export async function llamarSiigo(token: string, metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, enviar: typeof fetch = fetch) {
  const r = await enviar(`${API_SIIGO}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Partner-Id': PARTNER_ID },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  return { status: r.status, cuerpo: (await r.json().catch(() => null)) as unknown }
}

/** Crea el cliente si no existe y después la factura */
export async function enviarFacturaSiigo(d: {
  usuario: string
  llave: string
  doc: Documento
  tot: Totales
  config: ConfigSiigo
  enviar?: typeof fetch
}): Promise<ResultadoSiigo> {
  const token = await tokenSiigo(d.usuario, d.llave, d.enviar)
  const busca = await llamarSiigo(token, 'GET', `/v1/customers?identification=${encodeURIComponent(d.doc.adquirente.numero)}`, undefined, d.enviar)
  const existe = ((busca.cuerpo as { results?: unknown[] } | null)?.results ?? []).length > 0
  if (!existe) {
    const alta = await llamarSiigo(token, 'POST', '/v1/customers', clienteSiigo(d.doc), d.enviar)
    if (alta.status >= 400) return { ...interpretarSiigo(alta.status, alta.cuerpo), mensajes: ['No se pudo crear el cliente en Siigo', ...interpretarSiigo(alta.status, alta.cuerpo).mensajes] }
  }
  const r = await llamarSiigo(token, 'POST', '/v1/invoices', facturaSiigo(d.doc, d.tot, d.config), d.enviar)
  return interpretarSiigo(r.status, r.cuerpo)
}
