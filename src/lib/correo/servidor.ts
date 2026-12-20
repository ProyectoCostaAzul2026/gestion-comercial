// Envío de correos desde el servidor (Route Handlers) por SMTP, con la configuración de Configuración › Correo y la
// contraseña guardada en Vault (solo la lee la clave de servicio). Nunca corre en el navegador.
//
// Pensado para Gmail con una contraseña de aplicación (gratis, hasta unos 500 correos al día), pero sirve cualquier
// servidor SMTP con puerto 465 (SSL) o 587 (STARTTLS).

import nodemailer from 'nodemailer'
import type { SupabaseClient } from '@supabase/supabase-js'
import { correoFactura, correoValido, nombreAdjunto, type CorreoArmado } from './mensaje.ts'
import { urlConsultaDian } from '@/lib/facturacion/documento'
import { documentoDesdeFila, type ConfigFacturacion, type FilaFactura, type ResolucionFila } from '@/lib/facturacion/motor'

export interface ConfigCorreo {
  activo: boolean
  servidor: string
  puerto: number
  usuario: string | null
  remitente_nombre: string | null
  responder_a: string | null
  enviar_facturas: boolean
}

export interface CorreoListo { config: ConfigCorreo; clave: string }

/** Lo que falta para poder enviar, en palabras (nunca valores) */
export function faltaCorreo(config: Partial<ConfigCorreo> | null, hayClave: boolean): string[] {
  const falta: string[] = []
  if (!config) return ['activar el correo en la base de datos (migración correo_y_asistente_ia)']
  if (!correoValido(config.usuario)) falta.push('el correo que envía (usuario)')
  if (!hayClave) falta.push('la contraseña de aplicación')
  if (!config.activo) falta.push('encender el correo')
  return falta
}

/** Configuración y contraseña del correo; null si falta algo */
export async function leerCorreo(servicio: SupabaseClient): Promise<{ listo: CorreoListo | null; falta: string[] }> {
  const [{ data: config, error }, { data: secretos }] = await Promise.all([
    servicio.from('correo_config').select('activo, servidor, puerto, usuario, remitente_nombre, responder_a, enviar_facturas').maybeSingle(),
    servicio.rpc('secretos_correo'),
  ])
  const clave = (secretos as { correo_clave?: string } | null)?.correo_clave ?? ''
  const c = error ? null : (config as ConfigCorreo | null)
  const falta = faltaCorreo(c, !!clave)
  return { listo: falta.length || !c ? null : { config: c, clave }, falta }
}

export interface Adjunto { nombre: string; contenido: Buffer; tipo: string }

/** Envía un correo; lanza un error con un mensaje en español si el servidor lo rechaza */
export async function enviarCorreo(listo: CorreoListo, para: string, correo: CorreoArmado, adjuntos: Adjunto[] = []) {
  if (!correoValido(para)) throw new Error('El correo de destino no es válido')
  const { config, clave } = listo
  const transporte = nodemailer.createTransport({
    host: config.servidor,
    port: config.puerto,
    secure: config.puerto === 465,
    requireTLS: config.puerto === 587,
    auth: { user: config.usuario!, pass: clave },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  })
  try {
    await transporte.sendMail({
      from: { name: config.remitente_nombre ?? config.usuario!, address: config.usuario! },
      to: para.trim(),
      replyTo: config.responder_a ?? undefined,
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
      attachments: adjuntos.map((a) => ({ filename: a.nombre, content: a.contenido, contentType: a.tipo })),
      disableFileAccess: true,
      disableUrlAccess: true,
    })
  } catch (e) {
    const texto = e instanceof Error ? e.message : ''
    if (/invalid login|username and password not accepted|535/i.test(texto)) {
      throw new Error('El servidor de correo rechazó el usuario o la contraseña. En Gmail se usa una contraseña de aplicación, no la normal.')
    }
    if (/timeout|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(texto)) throw new Error('No se pudo conectar con el servidor de correo')
    throw new Error(`El correo no salió: ${texto.slice(0, 200) || 'error desconocido'}`)
  } finally {
    transporte.close()
  }
}

/**
 * Envía por correo una factura o nota aceptada, con el PDF y el XML. Usa el correo del cliente que quedó en la factura
 * o el que se indique. Anota en la factura a quién salió o por qué falló. Devuelve un mensaje para la persona.
 */
export async function enviarFacturaPorCorreo(servicio: SupabaseClient, facturaId: string, destino?: string | null): Promise<{ ok: boolean; mensaje: string }> {
  const { listo, falta } = await leerCorreo(servicio)
  if (!listo) return { ok: false, mensaje: `El correo del sistema no está listo. Falta: ${falta.join('; ')}.` }

  const [{ data: fila }, { data: config }, { data: negocio }] = await Promise.all([
    servicio.from('facturas_electronicas')
      .select('id, tipo, venta_id, factura_id, devolucion_id, resolucion_id, ambiente, conector, prefijo, numero, numero_completo, emitida_en, estado, cufe, mensajes, intentos, documento, total, motivo_codigo, motivo, externo_id, xml')
      .eq('id', facturaId).maybeSingle(),
    servicio.from('facturacion_config').select('*').maybeSingle(),
    servicio.from('configuracion_negocio').select('nombre, telefono, email').limit(1).maybeSingle(),
  ])
  if (!fila || !config) return { ok: false, mensaje: 'La factura no existe' }
  const f = fila as FilaFactura & { xml: string | null }
  if (f.estado !== 'aceptada' || !f.cufe) return { ok: false, mensaje: 'Solo se envían por correo las facturas aceptadas' }

  const { data: resolucion } = await servicio.from('facturacion_resoluciones').select('*').eq('id', f.resolucion_id).maybeSingle()
  const doc = documentoDesdeFila(f, config as ConfigFacturacion, resolucion as ResolucionFila | null, new Date(f.emitida_en))
  const para = (destino ?? doc.adquirente.correo ?? '').trim()
  if (!correoValido(para)) return { ok: false, mensaje: 'El cliente no tiene un correo válido: escríbelo para enviarla.' }

  const prueba = f.conector === 'simulado' || f.ambiente === 'pruebas'
  const n = (negocio ?? {}) as { nombre?: string; telefono?: string | null; email?: string | null }
  const nombreNegocio = doc.emisor.nombreComercial || n.nombre || 'La ferretería'
  const mensaje = correoFactura({
    negocio: nombreNegocio, tipo: f.tipo, numero: f.numero_completo, total: Number(f.total), cliente: doc.adquirente.nombre,
    prueba, cufe: f.cufe, urlDian: prueba ? null : urlConsultaDian(f.cufe, f.ambiente),
    telefono: n.telefono ?? null, correoNegocio: listo.config.responder_a ?? n.email ?? null,
  })
  const { pdfFactura } = await import('@/lib/facturacion/pdf')
  const pdf = Buffer.from(pdfFactura(doc, { cufe: f.cufe, simulado: f.conector === 'simulado' }).output('arraybuffer'))
  const adjuntos: Adjunto[] = [{ nombre: nombreAdjunto(f.tipo, f.numero_completo, 'pdf'), contenido: pdf, tipo: 'application/pdf' }]
  if (f.xml) adjuntos.push({ nombre: nombreAdjunto(f.tipo, f.numero_completo, 'xml'), contenido: Buffer.from(f.xml, 'utf-8'), tipo: 'application/xml' })

  try {
    await enviarCorreo(listo, para, mensaje, adjuntos)
    await servicio.from('facturas_electronicas')
      .update({ correo_enviado_a: para.toLowerCase(), correo_enviado_en: new Date().toISOString(), correo_error: null }).eq('id', f.id)
    return { ok: true, mensaje: `Enviada por correo a ${para}` }
  } catch (e) {
    const error = (e instanceof Error ? e.message : 'El correo no salió').slice(0, 500)
    await servicio.from('facturas_electronicas').update({ correo_error: error }).eq('id', f.id)
    return { ok: false, mensaje: error }
  }
}
