// XML UBL 2.1 de la factura electrónica de venta y de la nota crédito, con las extensiones de la DIAN (anexo técnico
// 1.9). El orden de los elementos sigue los esquemas oficiales de OASIS: el UBL rechaza un elemento fuera de orden.
// La firma XAdES va en la segunda extensión (ver firma.ts).

import { el, type ElementoXml } from './xml.ts'
import {
  cantidadTexto, monto, numeroCompleto, type Adquirente, type Documento, type Emisor, type Municipio, type Totales,
} from './documento.ts'

export const NS = {
  invoice: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
  creditNote: 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2',
  cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
  cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
  ext: 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2',
  sts: 'dian:gov:co:facturaelectronica:Structures-2-1',
  ds: 'http://www.w3.org/2000/09/xmldsig#',
  xades: 'http://uri.etsi.org/01903/v1.3.2#',
  xades141: 'http://uri.etsi.org/01903/v1.4.1#',
  xsi: 'http://www.w3.org/2001/XMLSchema-instance',
}

const AGENCIA = { schemeAgencyID: '195', schemeAgencyName: 'CO, DIAN (Dirección de Impuestos y Aduanas Nacionales)' }
/** NIT de la DIAN, que autoriza los documentos */
const NIT_DIAN = { nit: '800197268', dv: '4' }
const COP = { currencyID: 'COP' }

const valor = (nombre: string, c: number) => el(nombre, COP, monto(c))

function direccion(nombre: string, linea: string | null | undefined, m: Municipio): ElementoXml {
  return el(nombre, null,
    el('cbc:ID', null, m.codigo),
    el('cbc:CityName', null, m.nombre),
    el('cbc:CountrySubentity', null, m.departamento),
    el('cbc:CountrySubentityCode', null, m.departamentoCodigo),
    linea ? el('cac:AddressLine', null, el('cbc:Line', null, linea)) : null,
    el('cac:Country', null,
      el('cbc:IdentificationCode', null, 'CO'),
      el('cbc:Name', { languageID: 'es' }, 'Colombia')),
  )
}

function esquemaTributario(responsableIva: boolean): ElementoXml {
  return el('cac:TaxScheme', null,
    el('cbc:ID', null, responsableIva ? '01' : 'ZZ'),
    el('cbc:Name', null, responsableIva ? 'IVA' : 'No aplica'))
}

function idFiscal(nombre: string, numero: string, tipo: string, dv: string | null | undefined): ElementoXml {
  return el(nombre, { ...AGENCIA, schemeID: tipo === '31' ? dv : null, schemeName: tipo }, numero)
}

function emisor(e: Emisor): ElementoXml {
  return el('cac:AccountingSupplierParty', null,
    el('cbc:AdditionalAccountID', null, e.tipoPersona === 'juridica' ? '1' : '2'),
    el('cac:Party', null,
      el('cac:PartyName', null, el('cbc:Name', null, e.nombreComercial || e.razonSocial)),
      el('cac:PhysicalLocation', null, direccion('cac:Address', e.direccion, e.municipio)),
      el('cac:PartyTaxScheme', null,
        el('cbc:RegistrationName', null, e.razonSocial),
        idFiscal('cbc:CompanyID', e.nit, '31', e.dv),
        el('cbc:TaxLevelCode', { listName: e.responsableIva ? '48' : '49' }, e.responsabilidades),
        direccion('cac:RegistrationAddress', e.direccion, e.municipio),
        esquemaTributario(e.responsableIva)),
      el('cac:PartyLegalEntity', null,
        el('cbc:RegistrationName', null, e.razonSocial),
        idFiscal('cbc:CompanyID', e.nit, '31', e.dv),
        e.matricula ? el('cac:CorporateRegistrationScheme', null, el('cbc:Name', null, e.matricula)) : null),
      el('cac:Contact', null,
        e.telefono ? el('cbc:Telephone', null, e.telefono) : null,
        e.correo ? el('cbc:ElectronicMail', null, e.correo) : null),
    ),
  )
}

function adquirente(a: Adquirente): ElementoXml {
  const contacto = a.telefono || a.correo
  return el('cac:AccountingCustomerParty', null,
    el('cbc:AdditionalAccountID', null, a.tipoPersona === 'juridica' ? '1' : '2'),
    el('cac:Party', null,
      el('cac:PartyIdentification', null, idFiscalSimple(a)),
      el('cac:PartyName', null, el('cbc:Name', null, a.nombre)),
      a.municipio ? el('cac:PhysicalLocation', null, direccion('cac:Address', a.direccion, a.municipio)) : null,
      el('cac:PartyTaxScheme', null,
        el('cbc:RegistrationName', null, a.nombre),
        idFiscal('cbc:CompanyID', a.numero, a.tipoDocumento, a.dv),
        el('cbc:TaxLevelCode', { listName: a.responsableIva ? '48' : '49' }, a.responsabilidades),
        a.municipio ? direccion('cac:RegistrationAddress', a.direccion, a.municipio) : null,
        esquemaTributario(a.responsableIva)),
      el('cac:PartyLegalEntity', null,
        el('cbc:RegistrationName', null, a.nombre),
        idFiscal('cbc:CompanyID', a.numero, a.tipoDocumento, a.dv)),
      contacto
        ? el('cac:Contact', null,
          a.telefono ? el('cbc:Telephone', null, a.telefono) : null,
          a.correo ? el('cbc:ElectronicMail', null, a.correo) : null)
        : null,
    ),
  )
}

function idFiscalSimple(a: Adquirente): ElementoXml {
  return el('cbc:ID', { schemeID: a.tipoDocumento === '31' ? a.dv : null, schemeName: a.tipoDocumento }, a.numero)
}

function extensionesDian(doc: Documento, codigoSoftware: string, qr: string): ElementoXml {
  const n = doc.numeracion
  const control = doc.tipo === 'factura'
    ? el('sts:InvoiceControl', null,
      el('sts:InvoiceAuthorization', null, n.resolucion ?? ''),
      el('sts:AuthorizationPeriod', null,
        el('cbc:StartDate', null, n.vigenteDesde ?? ''),
        el('cbc:EndDate', null, n.vigenteHasta ?? '')),
      el('sts:AuthorizedInvoices', null,
        n.prefijo ? el('sts:Prefix', null, n.prefijo) : null,
        el('sts:From', null, n.desde ?? ''),
        el('sts:To', null, n.hasta ?? '')))
    : null
  return el('ext:UBLExtension', null, el('ext:ExtensionContent', null, el('sts:DianExtensions', null,
    control,
    el('sts:InvoiceSource', null, el('cbc:IdentificationCode', {
      listAgencyID: '6',
      listAgencyName: 'United Nations Economic Commission for Europe',
      listSchemeURI: 'urn:oasis:names:specification:ubl:codelist:gc:CountryIdentificationCode-2.1',
    }, 'CO')),
    el('sts:SoftwareProvider', null,
      el('sts:ProviderID', { ...AGENCIA, schemeID: doc.emisor.dv, schemeName: '31' }, doc.emisor.nit),
      el('sts:SoftwareID', AGENCIA, doc.softwareId)),
    el('sts:SoftwareSecurityCode', AGENCIA, codigoSoftware),
    el('sts:AuthorizationProvider', null,
      el('sts:AuthorizationProviderID', { ...AGENCIA, schemeID: NIT_DIAN.dv, schemeName: '31' }, NIT_DIAN.nit)),
    el('sts:QRCode', null, qr),
  )))
}

function impuestos(lineaOTotal: { iva: number; tarifas: { porcentaje: number; base: number; iva: number }[] }): ElementoXml {
  return el('cac:TaxTotal', null,
    valor('cbc:TaxAmount', lineaOTotal.iva),
    lineaOTotal.tarifas.map((t) => el('cac:TaxSubtotal', null,
      valor('cbc:TaxableAmount', t.base),
      valor('cbc:TaxAmount', t.iva),
      el('cac:TaxCategory', null,
        el('cbc:Percent', null, t.porcentaje.toFixed(2)),
        esquemaTributario(true)))))
}

function ajusteLinea(id: number, l: Totales['lineas'][number]): ElementoXml | null {
  if (l.ajuste === 0) return null
  const cargo = l.ajuste < 0
  const valorAjuste = Math.abs(l.ajuste)
  return el('cac:AllowanceCharge', null,
    el('cbc:ID', null, id),
    el('cbc:ChargeIndicator', null, cargo ? 'true' : 'false'),
    el('cbc:AllowanceChargeReason', null, cargo ? 'Cargo' : 'Descuento'),
    el('cbc:MultiplierFactorNumeric', null, l.bruto ? ((valorAjuste * 100) / l.bruto).toFixed(2) : '0.00'),
    valor('cbc:Amount', valorAjuste),
    valor('cbc:BaseAmount', l.bruto))
}

/** Arma el documento sin firma; `firmarXades` llena la segunda extensión */
export function construirXml(
  doc: Documento,
  totales: Totales,
  datos: { cufe: string; codigoSoftware: string; qr: string },
): ElementoXml {
  const factura = doc.tipo === 'factura'
  const conIva = doc.emisor.responsableIva
  const raiz = factura ? 'Invoice' : 'CreditNote'
  const lineas = totales.lineas.map((l, i) => {
    const impuestoLinea = conIva
      ? impuestos({ iva: l.iva, tarifas: [{ porcentaje: l.porcentaje, base: l.base, iva: l.iva }] })
      : null
    const ajuste = ajusteLinea(1, l)
    return el(factura ? 'cac:InvoiceLine' : 'cac:CreditNoteLine', null,
      el('cbc:ID', null, i + 1),
      el(factura ? 'cbc:InvoicedQuantity' : 'cbc:CreditedQuantity', { unitCode: l.unidad }, cantidadTexto(l.cantidad)),
      valor('cbc:LineExtensionAmount', l.base),
      factura ? [ajuste, impuestoLinea] : [impuestoLinea, ajuste],
      el('cac:Item', null,
        el('cbc:Description', null, l.descripcion),
        el('cac:StandardItemIdentification', null,
          el('cbc:ID', { schemeID: '999', schemeName: 'Estándar de adopción del contribuyente' }, l.codigo))),
      el('cac:Price', null,
        valor('cbc:PriceAmount', l.precioBase),
        el('cbc:BaseQuantity', { unitCode: l.unidad }, '1')),
    )
  })

  const pagos = doc.pagos.map((p) => el('cac:PaymentMeans', null,
    el('cbc:ID', null, doc.formaPago === 'credito' ? '2' : '1'),
    el('cbc:PaymentMeansCode', null, p.codigo),
    doc.formaPago === 'credito' && doc.vence ? el('cbc:PaymentDueDate', null, doc.vence) : null))

  const descuentoDoc = totales.descuento > 0
    ? el('cac:AllowanceCharge', null,
      el('cbc:ID', null, 1),
      el('cbc:ChargeIndicator', null, 'false'),
      el('cbc:AllowanceChargeReasonCode', null, '00'),
      el('cbc:AllowanceChargeReason', null, 'Descuento no condicionado'),
      el('cbc:MultiplierFactorNumeric', null, ((totales.descuento * 100) / totales.conImpuestos).toFixed(2)),
      valor('cbc:Amount', totales.descuento),
      valor('cbc:BaseAmount', totales.conImpuestos))
    : null

  return el(raiz, {
    xmlns: factura ? NS.invoice : NS.creditNote,
    'xmlns:cac': NS.cac,
    'xmlns:cbc': NS.cbc,
    'xmlns:ds': NS.ds,
    'xmlns:ext': NS.ext,
    'xmlns:sts': NS.sts,
    'xmlns:xades': NS.xades,
    'xmlns:xades141': NS.xades141,
    'xmlns:xsi': NS.xsi,
  },
  el('ext:UBLExtensions', null,
    extensionesDian(doc, datos.codigoSoftware, datos.qr),
    el('ext:UBLExtension', null, el('ext:ExtensionContent', null))),
  el('cbc:UBLVersionID', null, 'UBL 2.1'),
  el('cbc:CustomizationID', null, factura ? '10' : '20'),
  el('cbc:ProfileID', null, factura ? 'DIAN 2.1: Factura Electrónica de Venta' : 'DIAN 2.1: Nota Crédito de Factura Electrónica de Venta'),
  el('cbc:ProfileExecutionID', null, doc.ambiente === 'produccion' ? '1' : '2'),
  el('cbc:ID', null, numeroCompleto(doc.numeracion)),
  el('cbc:UUID', { schemeID: doc.ambiente === 'produccion' ? '1' : '2', schemeName: factura ? 'CUFE-SHA384' : 'CUDE-SHA384' }, datos.cufe),
  el('cbc:IssueDate', null, doc.fecha),
  el('cbc:IssueTime', null, doc.hora),
  factura && doc.formaPago === 'credito' && doc.vence ? el('cbc:DueDate', null, doc.vence) : null,
  factura ? el('cbc:InvoiceTypeCode', null, '01') : el('cbc:CreditNoteTypeCode', null, '91'),
  (doc.notas ?? []).filter(Boolean).map((n) => el('cbc:Note', null, n)),
  el('cbc:DocumentCurrencyCode', null, 'COP'),
  el('cbc:LineCountNumeric', null, totales.lineas.length),
  !factura && doc.referencia
    ? [
      el('cac:DiscrepancyResponse', null,
        el('cbc:ReferenceID', null, doc.referencia.numero),
        el('cbc:ResponseCode', null, doc.motivo?.codigo ?? '1'),
        el('cbc:Description', null, doc.motivo?.descripcion ?? 'Devolución de productos')),
      el('cac:BillingReference', null, el('cac:InvoiceDocumentReference', null,
        el('cbc:ID', null, doc.referencia.numero),
        el('cbc:UUID', { schemeName: 'CUFE-SHA384' }, doc.referencia.cufe),
        el('cbc:IssueDate', null, doc.referencia.fecha))),
    ]
    : null,
  emisor(doc.emisor),
  adquirente(doc.adquirente),
  pagos,
  descuentoDoc,
  conIva ? impuestos({ iva: totales.iva, tarifas: totales.ivaPorTarifa }) : null,
  el('cac:LegalMonetaryTotal', null,
    valor('cbc:LineExtensionAmount', totales.base),
    valor('cbc:TaxExclusiveAmount', totales.baseGravada),
    valor('cbc:TaxInclusiveAmount', totales.conImpuestos),
    totales.descuento ? valor('cbc:AllowanceTotalAmount', totales.descuento) : null,
    totales.redondeo ? valor('cbc:PayableRoundingAmount', totales.redondeo) : null,
    valor('cbc:PayableAmount', totales.total)),
  lineas,
  )
}
