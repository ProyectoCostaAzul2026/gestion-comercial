// Factura electrónica: CUFE con el ejemplo del anexo técnico de la DIAN, dígito de verificación, totales en centavos,
// XML UBL (orden de los elementos), forma canónica, firma XAdES verificada con la llave pública, conector DIAN (ZIP,
// nombres, respuesta), Siigo y las validaciones del conector simulado.

import { certificadoDePrueba, leerCertificado, llavePublicaDe, sha256Base64, verificarRsaSha256 } from '../src/lib/facturacion/cripto.ts'
import {
  cadenaCufe, calcularCufe, calcularTotales, cantidadTexto, codigoUnidad, digitoVerificacion, faltantesCliente,
  fechaHoraBogota, monto, municipio, separarNit, urlConsultaDian, type Documento, type Totales,
} from '../src/lib/facturacion/documento.ts'
import { crc32, dianDisponible, interpretarRespuesta, nombresArchivo, zipUnArchivo } from '../src/lib/facturacion/dian.ts'
import { POLITICA_FIRMA, firmarXades } from '../src/lib/facturacion/firma.ts'
import {
  CLAVE_EJEMPLO_ANEXO, documentoDesdeFila, faltantesEmisor, generarDocumento, validarDocumento, type FilaFactura,
} from '../src/lib/facturacion/motor.ts'
import { facturaSiigo, interpretarSiigo, siigoDisponible } from '../src/lib/facturacion/siigo.ts'
import { construirXml } from '../src/lib/facturacion/ubl.ts'
import { buscar, canonico, el, esElemento, textoDe, type ElementoXml } from '../src/lib/facturacion/xml.ts'

const bogota = municipio('11001')!

function documentoBase(cambios: Partial<Documento> = {}): Documento {
  return {
    tipo: 'factura',
    ambiente: 'pruebas',
    numeracion: { prefijo: 'PRUE', numero: 5, resolucion: '18760000001', fechaResolucion: '2026-01-01', desde: 1, hasta: 1000, vigenteDesde: '2026-01-01', vigenteHasta: '2030-12-31' },
    fecha: '2026-12-17',
    hora: '10:20:30-05:00',
    emisor: { razonSocial: 'Ferreteria Prueba', nombreComercial: 'Prueba', nit: '900123456', dv: '8', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false, direccion: 'Calle 1', municipio: bogota, correo: 'f@example.com', telefono: '3000000000' },
    adquirente: { tipoDocumento: '13', numero: '1020304050', nombre: 'Cliente Prueba', tipoPersona: 'natural', responsabilidades: 'R-99-PN', responsableIva: false, municipio: bogota },
    lineas: [
      { codigo: 'LAM-0001', descripcion: 'Lampara LED', cantidad: 2, unidad: '94', precioUnitario: 25000, total: 50000, ivaPorcentaje: 19 },
      { codigo: 'CAB-0002', descripcion: 'Cable 12', cantidad: 2.5, unidad: 'MTR', precioUnitario: 3100, total: 7400, ivaPorcentaje: 0 },
    ],
    totalAPagar: 57400,
    formaPago: 'contado',
    pagos: [{ codigo: '10', monto: 57400 }],
    softwareId: 'sw-prueba',
    ...cambios,
  }
}

const hijosDe = (e: ElementoXml) => e.hijos.filter(esElemento).map((h) => h.nombre)

describe('Factura electrónica: CUFE y datos fiscales', () => {
  it('el CUFE del ejemplo del anexo técnico da el mismo resultado de la DIAN', async () => {
    const doc = documentoBase({
      ambiente: 'produccion',
      numeracion: { prefijo: '', numero: 323200000129 },
      fecha: '2019-01-16',
      hora: '10:53:10-05:00',
      emisor: { ...documentoBase().emisor, nit: '700085371' },
      adquirente: { ...documentoBase().adquirente, numero: '800199436' },
    })
    const totales = { base: 150000000, iva: 28500000, total: 178500000 } as Totales
    const clave = '693ff6f2a553c3646a063436fd4dd9ded0311471'
    expect(cadenaCufe(doc, totales, clave)).toBe('3232000001292019-01-1610:53:10-05:001500000.0001285000.00040.00030.001785000.00700085371800199436693ff6f2a553c3646a063436fd4dd9ded03114711')
    expect(await calcularCufe(doc, totales, clave)).toBe('8bb918b19ba22a694f1da11c643b5e9de39adf60311cf179179e9b33381030bcd4c3c3f156c506ed5908f9276f5bd9b4')
  })

  it('el dígito de verificación sigue el módulo 11 de la DIAN', () => {
    expect(digitoVerificacion('800197268')).toBe('4') // DIAN
    expect(digitoVerificacion('890903938')).toBe('8')
    expect(digitoVerificacion('900123456')).toBe('8')
    expect(digitoVerificacion('900.123.456')).toBe('8')
  })

  it('separa el NIT escrito con puntos y guion', () => {
    expect(separarNit('900.123.456-8')).toEqual({ numero: '900123456', dv: '8' })
    expect(separarNit('1.020.304.050')).toEqual({ numero: '1020304050', dv: null })
    expect(faltantesCliente({ nombre: 'Ana', nit_cc: '123', tipo_documento: '13' })).toEqual(['número de documento'])
    expect(faltantesCliente({ nombre: 'Ana', nit_cc: '1020304050', tipo_documento: '13' })).toEqual([])
  })

  it('formatea montos, cantidades, unidades, fecha de Bogotá y el QR', () => {
    expect(monto(5740000)).toBe('57400.00')
    expect(monto(5)).toBe('0.05')
    expect(cantidadTexto(2)).toBe('2')
    expect(cantidadTexto(2.5)).toBe('2.5')
    expect(codigoUnidad('100 Metro', true)).toBe('MTR')
    expect(codigoUnidad('1/2 Pulgada', false)).toBe('94')
    expect(fechaHoraBogota(new Date('2026-12-18T02:30:05Z'))).toEqual({ fecha: '2026-12-17', hora: '21:30:05-05:00' })
    expect(urlConsultaDian('abc', 'pruebas')).toBe('https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=abc')
    expect(urlConsultaDian('abc', 'produccion')).toBe('https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=abc')
  })
})

describe('Factura electrónica: totales', () => {
  it('sin responsabilidad de IVA, la línea vale lo cobrado y el resto va como descuento o redondeo', () => {
    const t = calcularTotales(documentoBase())
    expect(t.base).toBe(5740000)
    expect(t.iva).toBe(0)
    expect(t.baseGravada).toBe(0)
    expect(t.lineas[1].bruto).toBe(775000) // 2,5 m × $3.100
    expect(t.lineas[1].ajuste).toBe(35000) // descuento de $350 en la línea
    expect(t.descuento).toBe(0)
    expect(t.total).toBe(5740000)

    const conDescuento = calcularTotales(documentoBase({ totalAPagar: 57000 }))
    expect(conDescuento.descuento).toBe(40000)
    expect(conDescuento.redondeo).toBe(0)
    const conRedondeo = calcularTotales(documentoBase({ totalAPagar: 57450 }))
    expect(conRedondeo.redondeo).toBe(5000)
    expect(conRedondeo.total).toBe(conRedondeo.conImpuestos + conRedondeo.redondeo)
  })

  it('con IVA, separa el IVA contenido en el precio ($11.900 al 19 % son $10.000 + $1.900)', () => {
    const doc = documentoBase({
      emisor: { ...documentoBase().emisor, responsableIva: true },
      lineas: [{ codigo: 'X', descripcion: 'X', cantidad: 1, unidad: '94', precioUnitario: 11900, total: 11900, ivaPorcentaje: 19 }],
      totalAPagar: 11900,
    })
    const t = calcularTotales(doc)
    expect([t.base, t.iva, t.conImpuestos, t.total]).toEqual([1000000, 190000, 1190000, 1190000])
    expect(t.ivaPorTarifa).toEqual([{ porcentaje: 19, base: 1000000, iva: 190000 }])
  })
})

describe('Factura electrónica: XML', () => {
  it('la forma canónica ordena atributos, hereda espacios de nombres y escapa', () => {
    const hijo = el('b:x', { z: '1', a: 'm"n' }, 'a<b & c>')
    const raiz = el('r', { xmlns: 'urn:r', 'xmlns:b': 'urn:b' }, hijo)
    expect(canonico(raiz)).toBe('<r xmlns="urn:r" xmlns:b="urn:b"><b:x a="m&quot;n" z="1">a&lt;b &amp; c&gt;</b:x></r>')
    expect(canonico(hijo, [raiz])).toBe('<b:x xmlns="urn:r" xmlns:b="urn:b" a="m&quot;n" z="1">a&lt;b &amp; c&gt;</b:x>')
    expect(canonico(hijo, [raiz], { exclusiva: true })).toBe('<b:x xmlns:b="urn:b" a="m&quot;n" z="1">a&lt;b &amp; c&gt;</b:x>')
  })

  it('la factura sigue el orden del esquema UBL y no lleva IVA si el negocio no es responsable', () => {
    const doc = documentoBase({ totalAPagar: 57000, notas: ['Venta No. 1'] })
    const t = calcularTotales(doc)
    const raiz = construirXml(doc, t, { cufe: 'c'.repeat(96), codigoSoftware: 's', qr: 'q' })
    expect(raiz.nombre).toBe('Invoice')
    expect(hijosDe(raiz).slice(0, 12)).toEqual(['ext:UBLExtensions', 'cbc:UBLVersionID', 'cbc:CustomizationID', 'cbc:ProfileID', 'cbc:ProfileExecutionID', 'cbc:ID', 'cbc:UUID', 'cbc:IssueDate', 'cbc:IssueTime', 'cbc:InvoiceTypeCode', 'cbc:Note', 'cbc:DocumentCurrencyCode'])
    expect(hijosDe(raiz)).not.toContain('cac:TaxTotal')
    expect(hijosDe(raiz).slice(-5)).toEqual(['cac:PaymentMeans', 'cac:AllowanceCharge', 'cac:LegalMonetaryTotal', 'cac:InvoiceLine', 'cac:InvoiceLine'])
    expect(textoDe(buscar(raiz, (e) => e.nombre === 'cbc:ID')!.elemento)).toBe('PRUE5')
    const total = buscar(raiz, (e) => e.nombre === 'cac:LegalMonetaryTotal')!.elemento
    expect(total.hijos.filter(esElemento).map((h) => `${h.nombre.slice(4)}=${textoDe(h)}`)).toEqual([
      'LineExtensionAmount=57400.00', 'TaxExclusiveAmount=0.00', 'TaxInclusiveAmount=57400.00', 'AllowanceTotalAmount=400.00', 'PayableAmount=57000.00',
    ])
    const linea = buscar(raiz, (e) => e.nombre === 'cac:InvoiceLine')!.elemento
    expect(hijosDe(linea)).toEqual(['cbc:ID', 'cbc:InvoicedQuantity', 'cbc:LineExtensionAmount', 'cac:Item', 'cac:Price'])
    const esquema = buscar(raiz, (e) => e.nombre === 'cac:TaxScheme')!.elemento
    expect(textoDe(esquema.hijos.find(esElemento)!)).toBe('ZZ')
  })

  it('la nota crédito lleva la factura de referencia y en sus líneas el IVA va antes del descuento', () => {
    const doc = documentoBase({
      tipo: 'nota_credito', numeracion: { prefijo: 'NC', numero: 1 },
      emisor: { ...documentoBase().emisor, responsableIva: true },
      referencia: { numero: 'PRUE5', cufe: 'f'.repeat(96), fecha: '2026-12-16' },
      motivo: { codigo: '1', descripcion: 'Devolución parcial' },
    })
    const raiz = construirXml(doc, calcularTotales(doc), { cufe: 'c'.repeat(96), codigoSoftware: 's', qr: 'q' })
    expect(raiz.nombre).toBe('CreditNote')
    const orden = hijosDe(raiz)
    expect(orden.indexOf('cac:DiscrepancyResponse')).toBeLessThan(orden.indexOf('cac:BillingReference'))
    expect(orden.indexOf('cac:BillingReference')).toBeLessThan(orden.indexOf('cac:AccountingSupplierParty'))
    expect(buscar(raiz, (e) => e.nombre === 'sts:InvoiceControl')).toBeNull()
    const linea = buscar(raiz, (e) => e.nombre === 'cac:CreditNoteLine' && textoDe(e.hijos.find(esElemento)!) === '2')!.elemento
    expect(hijosDe(linea)).toEqual(['cbc:ID', 'cbc:CreditedQuantity', 'cbc:LineExtensionAmount', 'cac:TaxTotal', 'cac:AllowanceCharge', 'cac:Item', 'cac:Price'])
  })
})

describe('Factura electrónica: firma XAdES', () => {
  it('firma con la política de la DIAN y la firma se verifica con la llave pública del certificado', async () => {
    const doc = documentoBase()
    const raiz = construirXml(doc, calcularTotales(doc), { cufe: 'c'.repeat(96), codigoSoftware: 's', qr: 'q' })
    const firmante = await certificadoDePrueba()
    await firmarXades(raiz, firmante, { fecha: new Date('2026-12-17T15:20:30Z') })
    const firma = buscar(raiz, (e) => e.nombre === 'ds:Signature')!
    const info = buscar(raiz, (e) => e.nombre === 'ds:SignedInfo')!
    const valor = textoDe(buscar(raiz, (e) => e.nombre === 'ds:SignatureValue')!.elemento)
    expect(await verificarRsaSha256(await llavePublicaDe(firmante.certificado), canonico(info.elemento, info.ancestros), valor)).toBeTrue()
    // La huella del documento es la del documento sin la firma
    const huellas = info.elemento.hijos.filter((h): h is ElementoXml => esElemento(h) && h.nombre === 'ds:Reference')
      .map((r) => textoDe(r.hijos.find((h): h is ElementoXml => esElemento(h) && h.nombre === 'ds:DigestValue')!))
    expect(huellas[0]).toBe(await sha256Base64(canonico(raiz, [], { omitir: (e) => e === firma.elemento })))
    expect(textoDe(buscar(raiz, (e) => e.nombre === 'xades:SigningTime')!.elemento)).toBe('2026-12-17T10:20:30-05:00')
    expect(textoDe(buscar(raiz, (e) => e.nombre === 'xades:Identifier')!.elemento)).toBe(POLITICA_FIRMA.url)
    expect(textoDe(buscar(raiz, (e) => e.nombre === 'ds:X509IssuerName')!.elemento)).toBe('CN=Costa Azul - certificado de prueba,O=Prueba sin validez,C=CO')
  })

  it('lee el número de serie y el emisor del certificado', async () => {
    const { certificado } = await certificadoDePrueba('Otro nombre')
    const datos = leerCertificado(certificado)
    expect(datos.emisor).toBe('CN=Otro nombre,O=Prueba sin validez,C=CO')
    expect(datos.serie).toMatch(/^\d+$/)
    expect(datos.hasta!.getTime()).toBeGreaterThan(Date.now())
  })
})

describe('Factura electrónica: conector DIAN (detenido)', () => {
  it('ZIP con CRC32 estándar y nombres de archivo del anexo', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const zip = zipUnArchivo('fv.xml', new TextEncoder().encode('<a/>'))
    expect(Array.from(zip.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(nombresArchivo('factura', '900123456', 2026, 255)).toEqual({ xml: 'fv090012345600026000000ff.xml', zip: 'z090012345600026000000ff.zip' })
    expect(nombresArchivo('nota_credito', '900123456', 2026, 1).xml.startsWith('nc')).toBeTrue()
  })

  it('lee la respuesta de la DIAN con sus errores', () => {
    const r = interpretarRespuesta('<s:Envelope><s:Body><b:ErrorMessage><c:string>Regla: FAD06, Rechazo: CUFE no coincide</c:string></b:ErrorMessage><b:IsValid>false</b:IsValid><b:StatusCode>99</b:StatusCode></s:Body></s:Envelope>')
    expect(r.valido).toBeFalse()
    expect(r.codigo).toBe('99')
    expect(r.errores).toEqual(['Regla: FAD06, Rechazo: CUFE no coincide'])
  })

  it('sin certificado ni activación, dice qué falta y no envía', () => {
    const d = dianDisponible({ activa: false, certificado: false, softwareId: null, pin: false, claveTecnica: false, testSetId: null, ambiente: 'pruebas' })
    expect(d.disponible).toBeFalse()
    expect(d.falta.length).toBe(6)
    expect(dianDisponible({ activa: true, certificado: true, softwareId: 'x', pin: true, claveTecnica: true, testSetId: null, ambiente: 'produccion' }).disponible).toBeTrue()
  })
})

describe('Factura electrónica: Siigo (detenido)', () => {
  it('el pago cuadra con el total sin redondeo y el descuento del documento va en la última línea', () => {
    const doc = documentoBase({ totalAPagar: 57000, pagos: [{ codigo: '10', monto: 30000 }, { codigo: '47', monto: 27000 }] })
    const cuerpo = facturaSiigo(doc, calcularTotales(doc), { comprobanteFactura: 1, vendedor: 2, formasPago: { efectivo: 10, transferencia: 11 } })
    expect(cuerpo.payments.map((p) => [p.id, p.value])).toEqual([[10, 30000], [11, 27000]])
    expect(cuerpo.items[1].discount).toBe(750) // $350 de la línea + $400 del documento
    expect(cuerpo.stamp.send).toBeTrue()
  })

  it('sin credenciales no está disponible y lee los errores de Siigo', () => {
    expect(siigoDisponible({ activa: false, usuario: false, llave: false, config: {} }).falta.length).toBe(5)
    const r = interpretarSiigo(400, { Errors: [{ Code: 'invalid_reference', Message: 'El producto no existe' }] })
    expect(r.estado).toBe('rechazada')
    expect(r.mensajes).toEqual(['invalid_reference El producto no existe'])
  })
})

describe('Factura electrónica: de la venta al documento y simulador', () => {
  const fila: FilaFactura = {
    id: 'f1', tipo: 'factura', venta_id: 'v1', factura_id: null, devolucion_id: null, resolucion_id: 'r1', ambiente: 'pruebas',
    conector: 'simulado', prefijo: 'PRUE', numero: 7, numero_completo: 'PRUE7', emitida_en: '2026-12-17T15:00:00Z', estado: 'pendiente',
    cufe: null, mensajes: [], intentos: 0, total: 30000, motivo_codigo: null, motivo: null, externo_id: null,
    documento: {
      venta: { id: 'v1', numero_ticket: 41, fecha: '2026-12-17', hora: null, total: 30000, tipo_pago: 'credito' },
      cliente: { nombre: 'Empresa SAS', nit_cc: '900.123.456-8', tipo_documento: '31', dv: null, tipo_persona: 'juridica', responsabilidad_fiscal: 'O-13', responsable_iva: true, direccion: 'Cra 1', municipio_codigo: '25754', email: 'c@example.com', telefono: null },
      items: [{ codigo: 'CAB-0002', nombre: 'Cable', cantidad: 1, cantidad_fraccion: 10, es_fraccionado: true, unidad_medida: '100 Metro', precio_unitario: 2000, subtotal: 20000, iva_porcentaje: 0 }],
      servicios: [{ nombre: 'Corte', precio: 10000 }],
      pagos: [],
      credito: { fecha_pago_programada: '2027-01-15' },
    },
  }
  const config = { emisor: { razon_social: 'Ferreteria Prueba', nit: '900123456', direccion: 'Calle 1', municipio_codigo: '11001', correo: 'f@example.com' }, software_id: null }
  const resolucion = { id: 'r1', ambiente: 'pruebas' as const, tipo: 'factura' as const, prefijo: 'PRUE', resolucion: 'PRUEBA', fecha_resolucion: '2026-01-01', vigente_desde: '2026-01-01', vigente_hasta: '2030-12-31', desde: 1, hasta: 1000, siguiente: 8, activa: true }

  it('arma el documento: crédito con vencimiento, fracción en metros, servicio y NIT con su dígito', () => {
    const doc = documentoDesdeFila(fila, config, resolucion, new Date(fila.emitida_en))
    expect(doc.formaPago).toBe('credito')
    expect(doc.vence).toBe('2027-01-15')
    expect(doc.lineas.map((l) => [l.unidad, l.cantidad, l.total])).toEqual([['MTR', 10, 20000], ['94', 1, 10000]])
    expect([doc.adquirente.numero, doc.adquirente.dv, doc.adquirente.municipio?.nombre]).toEqual(['900123456', '8', 'Soacha'])
    expect(doc.emisor.dv).toBe('8')
    expect(doc.hora).toBe('10:00:00-05:00')
    expect(faltantesEmisor(config.emisor)).toEqual([])
  })

  it('el simulador acepta un documento correcto y rechaza números fuera de rango o vencidos', async () => {
    const doc = documentoDesdeFila(fila, config, resolucion, new Date(fila.emitida_en))
    const g = await generarDocumento({ doc, claveTecnica: CLAVE_EJEMPLO_ANEXO, pin: '00000' })
    expect(g.cufe).toMatch(/^[0-9a-f]{96}$/)
    expect(validarDocumento(g.doc, g.totales, g.cufe)).toEqual([])
    expect(g.xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="no"?><Invoice xmlns=')).toBeTrue()

    const fuera = { ...doc, numeracion: { ...doc.numeracion, numero: 5000 }, fecha: '2031-01-01' }
    expect(validarDocumento(fuera, g.totales, g.cufe)).toEqual(['El número está fuera del rango autorizado', 'La fecha está fuera de la vigencia de la resolución'])
    const malNit = { ...doc, emisor: { ...doc.emisor, dv: '3' } }
    expect(validarDocumento(malNit, g.totales, g.cufe)).toContain('El dígito de verificación del NIT del negocio no coincide')
  })
})
