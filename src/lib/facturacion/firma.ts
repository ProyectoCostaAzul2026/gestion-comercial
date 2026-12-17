// Firma XAdES-EPES de la factura electrónica, con la política de firma v2 de la DIAN: firma "enveloped" dentro de la
// segunda extensión UBL, RSA-SHA256, huellas SHA-256 y forma canónica C14N inclusiva. Tres referencias: el documento
// (sin la firma), la información de la llave y las propiedades firmadas (hora, certificado, política y rol).

import { aBase64, firmarRsaSha256, leerCertificado, sha256Base64, type FirmanteXml } from './cripto.ts'
import { buscar, canonico, el, esElemento, type ElementoXml } from './xml.ts'

export const POLITICA_FIRMA = {
  url: 'https://facturaelectronica.dian.gov.co/politicadefirma/v2/politicadefirmav2.pdf',
  descripcion: 'Política de firma para facturas electrónicas de la República de Colombia.',
  /** SHA-256 del PDF de la política, en base64 (calculado sobre el archivo publicado por la DIAN) */
  huella: 'dMoMvtcG5aIzgYo0tIsSQeVJBDnUnfSOfBpxXrmor0Y=',
}

export const ALG = {
  c14n: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  excC14n: 'http://www.w3.org/2001/10/xml-exc-c14n#',
  rsaSha256: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
  sha256: 'http://www.w3.org/2001/04/xmlenc#sha256',
  enveloped: 'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
}

export type RolFirmante = 'supplier' | 'third party'

/** Hora de la firma en Bogotá: 2026-12-17T10:20:30-05:00 */
export function horaFirma(d: Date): string {
  const b = new Date(d.getTime() - 5 * 3_600_000)
  return b.toISOString().slice(0, 19) + '-05:00'
}

function idAleatorio(): string {
  return globalThis.crypto.randomUUID()
}

export function referencia(uri: string, huella: string, extra?: { id?: string; tipo?: string; transformaciones?: ElementoXml[] }) {
  return el('ds:Reference', { Id: extra?.id, Type: extra?.tipo, URI: uri },
    extra?.transformaciones?.length ? el('ds:Transforms', null, extra.transformaciones) : null,
    el('ds:DigestMethod', { Algorithm: ALG.sha256 }),
    el('ds:DigestValue', null, huella))
}

/**
 * Firma el documento UBL: pone ds:Signature en la segunda ext:UBLExtension y devuelve el valor de la firma.
 * El árbol queda listo para escribirse con `documentoXml`.
 */
export async function firmarXades(
  raiz: ElementoXml,
  firmante: FirmanteXml,
  opciones: { fecha?: Date; rol?: RolFirmante } = {},
): Promise<{ valorFirma: string; idFirma: string }> {
  const extensiones = raiz.hijos.find((h): h is ElementoXml => esElemento(h) && h.nombre === 'ext:UBLExtensions')
  const segunda = extensiones?.hijos.filter((h): h is ElementoXml => esElemento(h) && h.nombre === 'ext:UBLExtension')[1]
  const contenido = segunda?.hijos.find((h): h is ElementoXml => esElemento(h) && h.nombre === 'ext:ExtensionContent')
  if (!contenido) throw new Error('El documento no tiene la extensión para la firma')
  contenido.hijos = []

  const id = `xmldsig-${idAleatorio()}`
  const cert = leerCertificado(firmante.certificado)
  const huellaCert = await sha256Base64(firmante.certificado)

  const llave = el('ds:KeyInfo', { Id: `${id}-keyinfo` },
    el('ds:X509Data', null, el('ds:X509Certificate', null, aBase64(firmante.certificado))))

  const propiedades = el('xades:SignedProperties', { Id: `${id}-signedprops` },
    el('xades:SignedSignatureProperties', null,
      el('xades:SigningTime', null, horaFirma(opciones.fecha ?? new Date())),
      el('xades:SigningCertificate', null,
        el('xades:Cert', null,
          el('xades:CertDigest', null,
            el('ds:DigestMethod', { Algorithm: ALG.sha256 }),
            el('ds:DigestValue', null, huellaCert)),
          el('xades:IssuerSerial', null,
            el('ds:X509IssuerName', null, cert.emisor),
            el('ds:X509SerialNumber', null, cert.serie)))),
      el('xades:SignaturePolicyIdentifier', null,
        el('xades:SignaturePolicyId', null,
          el('xades:SigPolicyId', null,
            el('xades:Identifier', null, POLITICA_FIRMA.url),
            el('xades:Description', null, POLITICA_FIRMA.descripcion)),
          el('xades:SigPolicyHash', null,
            el('ds:DigestMethod', { Algorithm: ALG.sha256 }),
            el('ds:DigestValue', null, POLITICA_FIRMA.huella)))),
      el('xades:SignerRole', null,
        el('xades:ClaimedRoles', null, el('xades:ClaimedRole', null, opciones.rol ?? 'supplier')))))

  const calificadas = el('xades:QualifyingProperties', { Target: `#${id}` }, propiedades)
  const objeto = el('ds:Object', null, calificadas)
  const valorFirma = el('ds:SignatureValue', { Id: `${id}-sigvalue` })
  const firma = el('ds:Signature', { Id: id }, valorFirma, llave, objeto)
  contenido.hijos.push(firma)

  // Huellas: el documento sin la firma, la llave y las propiedades, cada una con sus espacios de nombres heredados
  const huellaDoc = await sha256Base64(canonico(raiz, [], { omitir: (e) => e === firma }))
  const enLlave = buscar(raiz, (e) => e === llave)!
  const huellaLlave = await sha256Base64(canonico(llave, enLlave.ancestros))
  const enProps = buscar(raiz, (e) => e === propiedades)!
  const huellaProps = await sha256Base64(canonico(propiedades, enProps.ancestros))

  const infoFirmada = el('ds:SignedInfo', null,
    el('ds:CanonicalizationMethod', { Algorithm: ALG.c14n }),
    el('ds:SignatureMethod', { Algorithm: ALG.rsaSha256 }),
    referencia('', huellaDoc, { id: `${id}-ref0`, transformaciones: [el('ds:Transform', { Algorithm: ALG.enveloped })] }),
    referencia(`#${id}-keyinfo`, huellaLlave),
    referencia(`#${id}-signedprops`, huellaProps, { tipo: 'http://uri.etsi.org/01903#SignedProperties' }))
  firma.hijos.unshift(infoFirmada)

  const enInfo = buscar(raiz, (e) => e === infoFirmada)!
  const valor = await firmarRsaSha256(firmante.llave, canonico(infoFirmada, enInfo.ancestros))
  valorFirma.hijos = [valor]
  return { valorFirma: valor, idFirma: id }
}
