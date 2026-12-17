// Ejecutar con Node 22.18 o posterior mediante node --test tests/factura-electronica.test.mjs
// Todos los datos son inventados.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateRawSync } from 'node:zlib'
import { leerArchivoFactura, leerFacturaXml, normalizarNit, normalizarReferencia, proveedorPorNit, textoDeXml } from '../src/lib/factura-electronica.ts'
import { armarRenglones, datoDeRenglon, datosParaGuardar, problemasRenglones, renglonesParaImportar, unirRepetidos } from '../src/lib/factura-recepcion.ts'
import { leerXml } from '../src/lib/xml-simple.ts'

const linea = (id, desc, ref, cant, unidad, total, precio, iva, extra = '') => `
  <cac:InvoiceLine>
    <cbc:ID>${id}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${unidad}">${cant}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="COP">${total}</cbc:LineExtensionAmount>
    ${extra}
    <cac:TaxTotal><cbc:TaxAmount currencyID="COP">${(total * iva) / 100}</cbc:TaxAmount>
      <cac:TaxSubtotal><cbc:TaxableAmount currencyID="COP">${total}</cbc:TaxableAmount><cbc:TaxAmount currencyID="COP">${(total * iva) / 100}</cbc:TaxAmount>
        <cac:TaxCategory><cbc:Percent>${iva}.00</cbc:Percent><cac:TaxScheme><cbc:ID>01</cbc:ID><cbc:Name>IVA</cbc:Name></cac:TaxScheme></cac:TaxCategory>
      </cac:TaxSubtotal></cac:TaxTotal>
    <cac:Item><cbc:Description>${desc}</cbc:Description><cbc:BrandName>Marca &amp; Cía</cbc:BrandName>
      ${ref ? `<cac:SellersItemIdentification><cbc:ID>${ref}</cbc:ID></cac:SellersItemIdentification>` : ''}
      <cac:StandardItemIdentification><cbc:ID schemeID="999">7700000000017</cbc:ID></cac:StandardItemIdentification>
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="COP">${precio}</cbc:PriceAmount><cbc:BaseQuantity unitCode="${unidad}">1</cbc:BaseQuantity></cac:Price>
  </cac:InvoiceLine>`

const factura = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <!-- comentario -->
  <cbc:ID>FEPR15</cbc:ID>
  <cbc:UUID schemeName="CUFE-SHA384">cufe-de-prueba-0001</cbc:UUID>
  <cbc:IssueDate>2026-12-10</cbc:IssueDate>
  <cbc:DueDate>2027-01-09</cbc:DueDate>
  <cbc:DocumentCurrencyCode>COP</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party>
    <cac:PartyName><cbc:Name>Nombre Comercial</cbc:Name></cac:PartyName>
    <cac:PhysicalLocation><cac:Address><cbc:CityName>Bogotá</cbc:CityName><cac:AddressLine><cbc:Line>Calle 1 # 2-3</cbc:Line></cac:AddressLine></cac:Address></cac:PhysicalLocation>
    <cac:PartyTaxScheme><cbc:RegistrationName>PROVEEDOR DE PRUEBA S.A.S.</cbc:RegistrationName><cbc:CompanyID schemeAgencyID="195" schemeID="5" schemeName="31">900000001</cbc:CompanyID></cac:PartyTaxScheme>
    <cac:Contact><cbc:Telephone>6010000000</cbc:Telephone><cbc:ElectronicMail>facturas@prueba.invalid</cbc:ElectronicMail></cac:Contact>
  </cac:Party></cac:AccountingSupplierParty>
  <cac:TaxTotal><cbc:TaxAmount currencyID="COP">1520</cbc:TaxAmount>
    <cac:TaxSubtotal><cbc:TaxAmount currencyID="COP">1520</cbc:TaxAmount><cac:TaxCategory><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>01</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="COP">8000.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="COP">8000.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="COP">9520.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="COP">9520.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  ${linea(1, 'TUBO PVC PRESION 1/2&quot;', 'TP-12', 10, '94', 5000, 600, 19,
    '<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:Amount currencyID="COP">1000</cbc:Amount></cac:AllowanceCharge>')}
  ${linea(2, 'CABLE <![CDATA[#12 & más]]>', 'CB12', 2.5, 'MTR', 3000, 1200, 19)}
</Invoice>`

const adjunto = (interno, cdata = true) => `<?xml version="1.0" encoding="UTF-8"?>
<AttachedDocument xmlns="urn:oasis:names:specification:ubl:schema:xsd:AttachedDocument-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>FEPR15</cbc:ID>
  <cac:Attachment><cac:ExternalReference><cbc:MimeCode>text/xml</cbc:MimeCode><cbc:EncodingCode>UTF-8</cbc:EncodingCode>
    <cbc:Description>${cdata ? `<![CDATA[${interno.replaceAll(']]>', ']]]]><![CDATA[>')}]]>` : interno.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</cbc:Description>
  </cac:ExternalReference></cac:Attachment>
</AttachedDocument>`

/** ZIP de un solo archivo, comprimido con deflate */
function zip(nombre, contenido, metodo = 8) {
  const datos = Buffer.from(contenido, 'utf8')
  const comp = metodo === 8 ? deflateRawSync(datos) : datos
  const n = Buffer.from(nombre)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(metodo, 8)
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(datos.length, 22); local.writeUInt16LE(n.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(metodo, 10)
  central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(datos.length, 24); central.writeUInt16LE(n.length, 28)
  central.writeUInt32LE(0, 42)
  const inicioCentral = local.length + n.length + comp.length
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10)
  fin.writeUInt32LE(central.length + n.length, 12); fin.writeUInt32LE(inicioCentral, 16)
  return new Uint8Array(Buffer.concat([local, n, comp, central, n, fin]))
}

test('Lee el proveedor, el número, las fechas y los totales de la factura', () => {
  const f = leerFacturaXml(factura)
  assert.equal(f.numero, 'FEPR15')
  assert.equal(f.cufe, 'cufe-de-prueba-0001')
  assert.equal(f.fechaEmision, '2026-12-10')
  assert.equal(f.fechaVence, '2027-01-09')
  assert.deepEqual(f.proveedor, {
    nombre: 'PROVEEDOR DE PRUEBA S.A.S.', nit: '900000001', dv: '5', telefono: '6010000000',
    correo: 'facturas@prueba.invalid', direccion: 'Calle 1 # 2-3, Bogotá',
  })
  assert.equal(f.totales.total, 9520)
  assert.equal(f.totales.subtotal, 8000)
  assert.equal(f.totales.iva, 1520)
})

test('Lee los renglones con el costo neto sin IVA, la referencia, la unidad y el IVA', () => {
  const f = leerFacturaXml(factura)
  assert.equal(f.renglones.length, 2)
  const [tubo, cable] = f.renglones
  assert.equal(tubo.descripcion, 'TUBO PVC PRESION 1/2"')
  assert.equal(tubo.referencia, 'TP-12')
  assert.equal(tubo.codigoEstandar, '7700000000017')
  assert.equal(tubo.marca, 'Marca & Cía')
  assert.equal(tubo.cantidad, 10)
  assert.equal(tubo.costoUnitario, 500, 'el descuento del renglón baja el costo')
  assert.equal(tubo.precioLista, 600)
  assert.equal(tubo.descuento, 1000)
  assert.equal(tubo.iva, 19)
  assert.equal(cable.descripcion, 'CABLE #12 & más')
  assert.equal(cable.unidad, 'MTR')
  assert.equal(cable.costoUnitario, 1200)
  assert.ok(f.avisos.some(a => a.includes('2.5') && a.includes('metro')), 'avisa la cantidad con decimales')
})

test('Saca la factura del documento adjunto de la DIAN, con CDATA o con el XML escapado', () => {
  assert.equal(leerFacturaXml(adjunto(factura)).numero, 'FEPR15')
  assert.equal(leerFacturaXml(adjunto(factura, false)).renglones[0].referencia, 'TP-12')
})

test('Lee el XML dentro de un ZIP, comprimido o guardado, y rechaza lo que no es factura', async () => {
  assert.equal((await leerArchivoFactura(zip('ad0900000001.xml', adjunto(factura)))).numero, 'FEPR15')
  assert.equal((await leerArchivoFactura(zip('factura.xml', factura, 0))).renglones.length, 2)
  await assert.rejects(leerArchivoFactura(zip('factura.pdf', '%PDF-1.4')), /no trae el XML/)
  await assert.rejects(leerArchivoFactura(new TextEncoder().encode('%PDF-1.7 ...')), /Es un PDF/)
  await assert.rejects(leerArchivoFactura(new TextEncoder().encode('hola')), /no es un XML ni un ZIP/)
  await assert.rejects(leerArchivoFactura(new TextEncoder().encode('<CreditNote><ID>1</ID></CreditNote>')), /nota crédito/)
  await assert.rejects(leerArchivoFactura(new TextEncoder().encode('<Invoice><ID>1</ID>')), /mal formado/)
})

test('Respeta la codificación ISO-8859-1 que declara el XML', () => {
  const latin = Uint8Array.from(Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>Ñandú</a>', 'latin1'))
  assert.equal(leerXml(textoDeXml(latin)).texto, 'Ñandú')
  assert.equal(leerXml(textoDeXml(new TextEncoder().encode('\uFEFF<a>Ñandú</a>'))).texto, 'Ñandú')
})

test('Normaliza NIT y referencias, y encuentra el proveedor por NIT', () => {
  assert.equal(normalizarNit('900.000.001-5'), '900000001')
  assert.equal(normalizarNit('900000001'), '900000001')
  assert.equal(normalizarReferencia(' tp-12 05/a '), 'TP1205A')
  const lista = [{ id: 'a', nit_ruc: '800.111.222-3' }, { id: 'b', nit_ruc: '9000000015' }, { id: 'c', nit_ruc: null }]
  assert.equal(proveedorPorNit(lista, '800111222')?.id, 'a')
  assert.equal(proveedorPorNit(lista, '900000001')?.id, 'b', 'NIT guardado con el dígito pegado')
  assert.equal(proveedorPorNit(lista, '123'), null)
})

test('Arma los renglones: lo seguro queda con producto y lo parecido por nombre queda por confirmar', () => {
  const f = leerFacturaXml(factura)
  const r = armarRenglones(f.renglones, [
    { linea: 1, producto_id: 'p1', nombre: 'Tubo', como: 'referencia', parecido: 1 },
    { linea: 2, producto_id: 'p2', nombre: 'Cable', como: 'nombre', parecido: 0.6 },
  ])
  assert.equal(r[0].productoId, 'p1')
  assert.equal(r[1].productoId, null)
  assert.equal(r[1].sugerencia?.producto_id, 'p2')
  assert.deepEqual(problemasRenglones(r), ['Renglón 2: la cantidad debe ser un número entero mayor que cero'])
  r[1].cantidad = 3
  assert.deepEqual(problemasRenglones(r), [])
  assert.deepEqual(renglonesParaImportar(r)[1], { producto_id: null, descripcion: 'CABLE #12 & más', referencia: 'CB12', cantidad_facturada: 3, costo_unitario: 1200 })
})

test('Une el mismo producto con el mismo costo y avisa si el costo es distinto', () => {
  const base = { descripcion: 'x', referencia: null, productoNombre: 'x', como: 'referencia', sugerencia: null }
  const unidos = unirRepetidos([
    { ...base, linea: 1, productoId: 'p', cantidad: 2, costo: 10 },
    { ...base, linea: 2, productoId: 'p', cantidad: 3, costo: 10 },
    { ...base, linea: 3, productoId: 'p', cantidad: 1, costo: 12 },
  ])
  assert.equal(unidos.length, 2)
  assert.equal(unidos[0].cantidad, 5)
  assert.match(problemasRenglones(unidos)[0], /mismo producto/)
})

test('Guarda lo leído y luego lo encuentra para llenar el producto nuevo', () => {
  const datos = datosParaGuardar(leerFacturaXml(factura))
  assert.equal(datos.cufe, 'cufe-de-prueba-0001')
  assert.equal(datos.renglones[1].iva, 19)
  const guardado = JSON.parse(JSON.stringify(datos))
  assert.equal(datoDeRenglon(guardado, { referencia: 'CB12', descripcion: 'otra' })?.descripcion, 'CABLE #12 & más')
  assert.equal(datoDeRenglon(guardado, { referencia: null, descripcion: 'TUBO PVC PRESION 1/2"' })?.marca, 'Marca & Cía')
  assert.equal(datoDeRenglon(null, { referencia: 'x', descripcion: 'x' }), null)
  assert.equal(datoDeRenglon({ renglones: 'no' }, { referencia: 'x', descripcion: 'x' }), null)
})
