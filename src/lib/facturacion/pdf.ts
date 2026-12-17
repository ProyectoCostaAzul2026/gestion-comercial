// Representación gráfica de la factura electrónica y de la nota crédito (PDF con jsPDF): datos del negocio y del
// cliente, productos, totales, CUFE, código QR de consulta en la DIAN y la resolución de numeración. Si el documento
// salió del conector simulado o del ambiente de pruebas, lo dice en grande: no tiene validez fiscal.

import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import qrcode from 'qrcode-generator'
import { TIPOS_DOCUMENTO, calcularTotales, numeroCompleto, urlConsultaDian, type Documento } from './documento.ts'

const pesos = (c: number) => `$${(c / 100).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

const MEDIOS: Record<string, string> = {
  '10': 'Efectivo', '47': 'Transferencia', '48': 'Tarjeta', '49': 'Tarjeta débito', ZZZ: 'Otro', '1': 'Otro',
}

function dibujarQr(pdf: jsPDF, texto: string, x: number, y: number, lado: number) {
  const qr = qrcode(0, 'M')
  qr.addData(texto)
  qr.make()
  const n = qr.getModuleCount()
  const m = lado / n
  pdf.setFillColor(0, 0, 0)
  for (let f = 0; f < n; f++) {
    for (let c = 0; c < n; c++) if (qr.isDark(f, c)) pdf.rect(x + c * m, y + f * m, m, m, 'F')
  }
}

export function pdfFactura(doc: Documento, d: { cufe: string; simulado: boolean; logo?: string | null }): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'letter' })
  const t = calcularTotales(doc)
  const ancho = pdf.internal.pageSize.getWidth()
  const factura = doc.tipo === 'factura'
  const prueba = d.simulado || doc.ambiente === 'pruebas'
  let y = 14

  if (prueba) {
    pdf.setFillColor(254, 243, 199)
    pdf.rect(10, 6, ancho - 20, 7, 'F')
    pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(146, 64, 14)
    pdf.text(d.simulado ? 'DOCUMENTO DE PRUEBA SIN VALIDEZ FISCAL (simulado)' : 'DOCUMENTO DEL AMBIENTE DE PRUEBAS DE LA DIAN: SIN VALIDEZ FISCAL', ancho / 2, 11, { align: 'center' })
    y = 20
  }

  const e = doc.emisor
  pdf.setTextColor(20, 20, 20).setFont('helvetica', 'bold').setFontSize(13)
  pdf.text(e.nombreComercial || e.razonSocial, 12, y)
  pdf.setFont('helvetica', 'normal').setFontSize(8.5)
  const datosEmisor = [
    e.razonSocial !== e.nombreComercial ? e.razonSocial : null,
    `NIT ${e.nit}-${e.dv} · ${e.responsableIva ? 'Responsable de IVA' : 'No responsable de IVA'}`,
    `${e.direccion} · ${e.municipio.nombre}, ${e.municipio.departamento}`,
    [e.telefono, e.correo].filter(Boolean).join(' · '),
  ].filter((l): l is string => !!l)
  datosEmisor.forEach((l, i) => pdf.text(l, 12, y + 5 + i * 4))

  pdf.setFont('helvetica', 'bold').setFontSize(11)
  pdf.text(factura ? 'FACTURA ELECTRÓNICA DE VENTA' : 'NOTA CRÉDITO ELECTRÓNICA', ancho - 12, y, { align: 'right' })
  pdf.setFontSize(14).text(`No. ${numeroCompleto(doc.numeracion)}`, ancho - 12, y + 6, { align: 'right' })
  pdf.setFont('helvetica', 'normal').setFontSize(8.5)
  pdf.text(`Emitida: ${doc.fecha} ${doc.hora.slice(0, 8)}`, ancho - 12, y + 11, { align: 'right' })
  if (factura && doc.formaPago === 'credito') pdf.text(`Crédito · vence ${doc.vence ?? '—'}`, ancho - 12, y + 15, { align: 'right' })
  y += 8 + datosEmisor.length * 4 + 4

  const a = doc.adquirente
  pdf.setDrawColor(200).line(12, y, ancho - 12, y)
  y += 5
  pdf.setFont('helvetica', 'bold').text(factura ? 'Cliente' : 'Cliente', 12, y)
  pdf.setFont('helvetica', 'normal')
  const tipoDoc = TIPOS_DOCUMENTO.find((td) => td.codigo === a.tipoDocumento)?.nombre ?? 'Documento'
  const datosCliente = [
    a.nombre,
    `${tipoDoc} ${a.numero}${a.dv ? `-${a.dv}` : ''}`,
    [a.direccion, a.municipio?.nombre].filter(Boolean).join(' · '),
    [a.telefono, a.correo].filter(Boolean).join(' · '),
  ].filter(Boolean)
  datosCliente.forEach((l, i) => pdf.text(l, 12, y + 4 + i * 4))
  if (!factura && doc.referencia) {
    pdf.setFont('helvetica', 'bold').text('Factura afectada', ancho / 2 + 5, y)
    pdf.setFont('helvetica', 'normal')
    pdf.text(`${doc.referencia.numero} del ${doc.referencia.fecha}`, ancho / 2 + 5, y + 4)
    pdf.text(`Motivo: ${doc.motivo?.descripcion ?? ''}`, ancho / 2 + 5, y + 8)
  }
  y += 4 + datosCliente.length * 4 + 3

  autoTable(pdf, {
    startY: y,
    margin: { left: 12, right: 12 },
    head: [['Código', 'Descripción', 'Cant.', 'Precio', 'Desc.', 'Total']],
    body: t.lineas.map((l) => [
      l.codigo,
      l.descripcion,
      `${Number(l.cantidad).toLocaleString('es-CO', { maximumFractionDigits: 3 })}${l.unidad === '94' ? '' : ` ${l.unidad}`}`,
      pesos(l.precioBase),
      l.ajuste > 0 ? pesos(l.ajuste) : l.ajuste < 0 ? `+${pesos(-l.ajuste)}` : '',
      pesos(l.base + l.iva),
    ]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255 },
    columnStyles: { 0: { cellWidth: 22 }, 2: { halign: 'right', cellWidth: 16 }, 3: { halign: 'right', cellWidth: 22 }, 4: { halign: 'right', cellWidth: 18 }, 5: { halign: 'right', cellWidth: 24 } },
  })
  y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6

  const filas: [string, string][] = [['Subtotal', pesos(t.base)]]
  if (t.iva) filas.push(['IVA', pesos(t.iva)])
  if (t.descuento) filas.push(['Descuento', `-${pesos(t.descuento)}`])
  if (t.redondeo) filas.push(['Redondeo', pesos(t.redondeo)])
  filas.push([factura ? 'Total a pagar' : 'Total de la nota', pesos(t.total)])
  filas.forEach(([k, v], i) => {
    const ultimo = i === filas.length - 1
    pdf.setFont('helvetica', ultimo ? 'bold' : 'normal').setFontSize(ultimo ? 11 : 9)
    pdf.text(k, ancho - 60, y + i * 5)
    pdf.text(v, ancho - 12, y + i * 5, { align: 'right' })
  })
  if (factura) {
    pdf.setFont('helvetica', 'normal').setFontSize(8.5)
    const medios = doc.pagos.map((p) => MEDIOS[p.codigo] ?? p.codigo).join(', ')
    pdf.text(`Forma de pago: ${doc.formaPago === 'credito' ? 'Crédito' : 'Contado'} · ${medios}`, 12, y)
  }
  y += filas.length * 5 + 6

  const lado = 32
  const url = urlConsultaDian(d.cufe, doc.ambiente)
  dibujarQr(pdf, url, 12, y, lado)
  pdf.setFont('helvetica', 'bold').setFontSize(8).text(factura ? 'CUFE' : 'CUDE', 12 + lado + 4, y + 3)
  pdf.setFont('courier', 'normal').setFontSize(7)
  pdf.text(pdf.splitTextToSize(d.cufe, ancho - 12 - (12 + lado + 4)), 12 + lado + 4, y + 7)
  pdf.setFont('helvetica', 'normal').setFontSize(7.5)
  const n = doc.numeracion
  const textos = [
    factura && n.resolucion
      ? `Autorización de numeración de facturación DIAN No. ${n.resolucion}${n.fechaResolucion ? ` del ${n.fechaResolucion}` : ''}, prefijo ${n.prefijo || '(sin prefijo)'}, del ${n.desde} al ${n.hasta}, vigente del ${n.vigenteDesde} al ${n.vigenteHasta}.`
      : null,
    'Consulta este documento en la DIAN con el código QR.',
    `Software propio del facturador. Identificador: ${doc.softwareId}.`,
  ].filter((l): l is string => !!l)
  pdf.text(pdf.splitTextToSize(textos.join(' '), ancho - 12 - (12 + lado + 4)), 12 + lado + 4, y + 18)
  return pdf
}
