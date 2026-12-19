// Emisión en el servidor (Route Handlers): lee la factura preparada, los secretos (solo con la clave de servicio), arma
// y firma el XML y lo manda por el conector de la configuración. Nunca corre en el navegador.
//
// Cortes: el conector `dian` necesita certificado, identificador, PIN, clave técnica y el envío real encendido en
// Configuración (o FACTURACION_DIAN_ACTIVA=si en Vercel); el conector `siigo` necesita credenciales, la configuración de
// Siigo y su envío real encendido (o FACTURACION_SIIGO_ACTIVA=si). Si falta algo,
// `disponibilidad` lo dice y no se reserva número ni se envía nada.

import forge from 'node-forge'
import type { SupabaseClient } from '@supabase/supabase-js'
import { importarLlavePrivada, type FirmanteXml } from './cripto.ts'
import { dianDisponible, enviarDocumentoDian } from './dian.ts'
import { calcularTotales } from './documento.ts'
import {
  CLAVE_EJEMPLO_ANEXO, PIN_SIMULADO, documentoDesdeFila, faltantesEmisor, generarDocumento, validarDocumento,
  type ConfigFacturacion, type EstadoFactura, type FilaFactura, type ResolucionFila,
} from './motor.ts'
import { enviarFacturaSiigo, interpretarSiigo, llamarSiigo, notaCreditoSiigo, siigoDisponible, tokenSiigo } from './siigo.ts'

export type Secretos = Partial<Record<
  'fe_certificado' | 'fe_certificado_clave' | 'fe_software_pin' | 'fe_clave_tecnica_pruebas' | 'fe_clave_tecnica_produccion'
  | 'siigo_usuario' | 'siigo_llave', string>>

/** Llave privada y certificado de un archivo .p12/.pfx en base64 */
export async function leerP12(base64: string, clave: string): Promise<FirmanteXml> {
  const der = forge.util.decode64(base64.replace(/\s+/g, ''))
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), clave)
  const llaves = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []
  const llaveBag = llaves[0] ?? (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [])[0]
  if (!llaveBag?.key) throw new Error('El certificado no trae la llave privada')
  const certs = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  // El certificado del firmante es el que corresponde a la llave (no el de la entidad que lo expidió)
  const publica = forge.pki.setRsaPublicKey((llaveBag.key as forge.pki.rsa.PrivateKey).n, (llaveBag.key as forge.pki.rsa.PrivateKey).e)
  const propio = certs.find((c) => c.cert && forge.pki.publicKeyToPem(c.cert.publicKey) === forge.pki.publicKeyToPem(publica)) ?? certs[0]
  if (!propio?.cert) throw new Error('El archivo no trae el certificado')
  const pkcs8 = forge.asn1.toDer(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(llaveBag.key as forge.pki.rsa.PrivateKey))).getBytes()
  const certDer = forge.asn1.toDer(forge.pki.certificateToAsn1(propio.cert)).getBytes()
  const aBytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
  return { llave: await importarLlavePrivada(aBytes(pkcs8)), certificado: aBytes(certDer) }
}

export function disponibilidad(config: ConfigFacturacion, secretos: Secretos): { disponible: boolean; falta: string[] } {
  const emisor = faltantesEmisor(config.emisor).map((f) => `${f} del negocio`)
  if (config.conector === 'simulado') return { disponible: emisor.length === 0, falta: emisor }
  if (config.conector === 'dian') {
    const d = dianDisponible({
      activa: !!config.dian_activa || process.env.FACTURACION_DIAN_ACTIVA === 'si',
      certificado: !!secretos.fe_certificado && !!secretos.fe_certificado_clave,
      softwareId: config.software_id,
      pin: !!secretos.fe_software_pin,
      claveTecnica: !!secretos[`fe_clave_tecnica_${config.ambiente}`],
      testSetId: config.test_set_id,
      ambiente: config.ambiente,
    })
    return { disponible: d.disponible && emisor.length === 0, falta: [...emisor, ...d.falta] }
  }
  const s = siigoDisponible({
    activa: !!config.siigo_activa || process.env.FACTURACION_SIIGO_ACTIVA === 'si',
    usuario: !!secretos.siigo_usuario,
    llave: !!secretos.siigo_llave,
    config: config.siigo ?? {},
  })
  return { disponible: s.disponible, falta: s.falta }
}

type Servicio = SupabaseClient

export async function leerConfigYSecretos(servicio: Servicio): Promise<{ config: ConfigFacturacion; secretos: Secretos }> {
  const [{ data: config, error }, { data: secretos }] = await Promise.all([
    servicio.from('facturacion_config').select('*').maybeSingle(),
    servicio.rpc('secretos_facturacion'),
  ])
  if (error || !config) throw new Error('Falta activar la factura electrónica en la base de datos (migración factura_electronica_emision)')
  return { config: config as ConfigFacturacion, secretos: (secretos ?? {}) as Secretos }
}

export interface ResultadoEmision {
  estado: EstadoFactura
  numero: string
  cufe: string | null
  mensajes: string[]
}

async function registrar(servicio: Servicio, id: string, estado: EstadoFactura, extra: {
  cufe?: string | null; xml?: string | null; emitida?: Date | null; respuesta?: unknown; mensajes?: string[]; externoId?: string | null
}) {
  const { error } = await servicio.rpc('registrar_resultado_factura', {
    p_id: id,
    p_estado: estado,
    p_cufe: extra.cufe ?? null,
    p_xml: extra.xml ?? null,
    p_emitida_en: extra.emitida ? extra.emitida.toISOString() : null,
    p_respuesta: (extra.respuesta ?? null) as never,
    p_mensajes: (extra.mensajes ?? []) as never,
    p_externo_id: extra.externoId ?? null,
  })
  if (error) throw new Error(error.message)
}

/** Arma, firma y envía una factura o nota ya preparada; anota el resultado */
export async function procesarFactura(servicio: Servicio, id: string): Promise<ResultadoEmision> {
  const { config, secretos } = await leerConfigYSecretos(servicio)
  const { data: fila } = await servicio.from('facturas_electronicas')
    .select('id, tipo, venta_id, factura_id, devolucion_id, resolucion_id, ambiente, conector, prefijo, numero, numero_completo, emitida_en, estado, cufe, mensajes, intentos, documento, total, motivo_codigo, motivo, externo_id')
    .eq('id', id).maybeSingle()
  if (!fila) throw new Error('La factura no existe')
  const f = fila as FilaFactura
  if (f.estado === 'aceptada') return { estado: 'aceptada', numero: f.numero_completo, cufe: f.cufe, mensajes: [] }
  const { data: resolucion } = await servicio.from('facturacion_resoluciones').select('*').eq('id', f.resolucion_id).maybeSingle()

  const conf = { ...config, conector: f.conector }
  const disp = disponibilidad(conf, secretos)
  if (!disp.disponible) {
    const mensajes = [`Falta: ${disp.falta.join('; ')}`]
    await registrar(servicio, id, 'no_disponible', { mensajes })
    return { estado: 'no_disponible', numero: f.numero_completo, cufe: null, mensajes }
  }

  const ahora = new Date()
  const doc = documentoDesdeFila(f, config, resolucion as ResolucionFila | null, ahora)
  try {
    if (f.conector === 'simulado') {
      const g = await generarDocumento({ doc, claveTecnica: CLAVE_EJEMPLO_ANEXO, pin: PIN_SIMULADO, fechaFirma: ahora })
      const errores = validarDocumento(g.doc, g.totales, g.cufe)
      const estado: EstadoFactura = errores.length ? 'rechazada' : 'aceptada'
      const mensajes = errores.length ? errores : ['Aceptada por el simulador. Es una prueba: no tiene validez ante la DIAN.']
      await registrar(servicio, id, estado, { cufe: g.cufe, xml: g.xml, emitida: ahora, mensajes, respuesta: { simulado: true } })
      return { estado, numero: f.numero_completo, cufe: g.cufe, mensajes }
    }

    if (f.conector === 'dian') {
      const firmante = await leerP12(secretos.fe_certificado!, secretos.fe_certificado_clave!)
      const g = await generarDocumento({
        doc, claveTecnica: secretos[`fe_clave_tecnica_${f.ambiente}`]!, pin: secretos.fe_software_pin!, firmante, fechaFirma: ahora,
      })
      const errores = validarDocumento(g.doc, g.totales, g.cufe)
      if (errores.length) {
        await registrar(servicio, id, 'rechazada', { cufe: g.cufe, xml: g.xml, emitida: ahora, mensajes: errores })
        return { estado: 'rechazada', numero: f.numero_completo, cufe: g.cufe, mensajes: errores }
      }
      const r = await enviarDocumentoDian({
        xmlFirmado: g.xml, tipo: f.tipo, nit: g.doc.emisor.nit, anio: Number(g.doc.fecha.slice(0, 4)),
        consecutivo: Number(f.numero), firmante, ambiente: f.ambiente, testSetId: config.test_set_id,
      })
      const estado: EstadoFactura = r.valido ? 'aceptada' : r.zipKey ? 'pendiente' : r.errores.length ? 'rechazada' : 'error'
      const mensajes = r.valido
        ? [r.descripcion ?? 'Aceptada por la DIAN']
        : r.zipKey ? ['Enviada al set de pruebas de la DIAN; consulta el resultado en el portal de habilitación']
          : [r.descripcion, ...r.errores].filter((m): m is string => !!m)
      await registrar(servicio, id, estado, { cufe: g.cufe, xml: g.xml, emitida: ahora, mensajes, respuesta: r })
      return { estado, numero: f.numero_completo, cufe: g.cufe, mensajes }
    }

    // Siigo: Siigo arma, firma y envía; aquí solo se le pasan los datos
    const totales = calcularTotales(doc)
    let r
    if (f.tipo === 'factura') {
      r = await enviarFacturaSiigo({ usuario: secretos.siigo_usuario!, llave: secretos.siigo_llave!, doc, tot: totales, config: config.siigo ?? {} })
    } else {
      const facturaSiigo = f.documento.referencia?.externo_id
      if (!facturaSiigo) throw new Error('La factura de esta nota no se hizo por Siigo')
      const token = await tokenSiigo(secretos.siigo_usuario!, secretos.siigo_llave!)
      const resp = await llamarSiigo(token, 'POST', '/v1/credit-notes', notaCreditoSiigo(doc, totales, config.siigo ?? {}, facturaSiigo))
      r = interpretarSiigo(resp.status, resp.cuerpo)
    }
    await registrar(servicio, id, r.estado, { cufe: r.cufe, emitida: ahora, mensajes: r.mensajes, respuesta: r.respuesta, externoId: r.id })
    return { estado: r.estado, numero: r.numero ?? f.numero_completo, cufe: r.cufe, mensajes: r.mensajes }
  } catch (e) {
    const mensajes = [e instanceof Error ? e.message : 'Error al emitir']
    await registrar(servicio, id, 'error', { mensajes })
    return { estado: 'error', numero: f.numero_completo, cufe: null, mensajes }
  }
}
