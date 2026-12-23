// Correos que manda el sistema (por ahora, las facturas electrónicas). Aquí solo se arma el mensaje: asunto, texto y
// HTML, sin red ni secretos, para poder probarlo con specs. El envío está en servidor.ts.

/** Correo simple y seguro: sin espacios, saltos de línea, comas, punto y coma ni comillas (evita destinatarios ocultos) */
export function correoValido(correo: string | null | undefined): boolean {
  const c = (correo ?? '').trim()
  return c.length >= 6 && c.length <= 200 && /^[^@\s<>"(),;:\\[\]]+@[^@\s<>"(),;:\\[\]]+\.[a-z]{2,}$/i.test(c)
}

const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const pesos = (n: number) => `$${Math.round(Number(n)).toLocaleString('es-CO')}`

export interface DatosCorreoFactura {
  negocio: string
  tipo: 'factura' | 'nota_credito'
  numero: string
  total: number
  cliente: string
  /** Simulada o del ambiente de pruebas: no tiene validez fiscal */
  prueba: boolean
  cufe: string | null
  urlDian: string | null
  telefono?: string | null
  correoNegocio?: string | null
}

export interface CorreoArmado { asunto: string; texto: string; html: string }

/** Asunto, texto y HTML del correo con la factura (el PDF y el XML van como adjuntos) */
export function correoFactura(d: DatosCorreoFactura): CorreoArmado {
  const documento = d.tipo === 'factura' ? 'Factura electrónica' : 'Nota crédito'
  const asunto = `${documento} ${d.numero} de ${d.negocio}${d.prueba ? ' (PRUEBA, sin validez fiscal)' : ''}`.replace(/[\r\n]+/g, ' ').slice(0, 200)
  const saludo = d.cliente.trim() ? `Hola, ${d.cliente.trim()}:` : 'Hola:'
  const lineas = [
    saludo,
    '',
    `Te enviamos la ${documento.toLowerCase()} ${d.numero} por ${pesos(d.total)}. Van adjuntos el PDF y el archivo XML.`,
    d.prueba
      ? 'Es un documento de PRUEBA: no se envió a la DIAN y no tiene validez fiscal.'
      : d.cufe ? `Código único (CUFE): ${d.cufe}` : '',
    !d.prueba && d.urlDian ? `Puedes consultarla en la DIAN: ${d.urlDian}` : '',
    '',
    'Gracias por tu compra.',
    d.negocio,
    [d.telefono, d.correoNegocio].filter(Boolean).join(' · '),
  ].filter((l, i, todas) => l !== '' || (i > 0 && todas[i - 1] !== ''))
  const texto = lineas.join('\n').trim()
  const cuerpo = `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:24px">
<p style="margin:0 0 4px;font-size:18px;font-weight:bold;color:#12355b">${html(d.negocio)}</p>
<p style="margin:0 0 16px;font-size:14px;color:#556270">${html(documento)} ${html(d.numero)}</p>
${d.prueba ? '<p style="margin:0 0 16px;padding:10px 12px;background:#fff4d6;border-radius:6px;font-size:14px"><strong>Documento de prueba:</strong> no se envió a la DIAN y no tiene validez fiscal.</p>' : ''}
<p style="margin:0 0 12px;font-size:15px">${html(saludo)}</p>
<p style="margin:0 0 12px;font-size:15px">Te enviamos la ${html(documento.toLowerCase())} <strong>${html(d.numero)}</strong> por <strong>${html(pesos(d.total))}</strong>. Van adjuntos el PDF y el archivo XML.</p>
${!d.prueba && d.cufe ? `<p style="margin:0 0 12px;font-size:12px;color:#556270;word-break:break-all">CUFE: ${html(d.cufe)}</p>` : ''}
${!d.prueba && d.urlDian ? `<p style="margin:0 0 12px;font-size:14px"><a href="${html(d.urlDian)}" style="color:#1f5fa0">Consultar en la DIAN</a></p>` : ''}
<p style="margin:16px 0 0;font-size:14px">Gracias por tu compra.<br>${html(d.negocio)}${[d.telefono, d.correoNegocio].filter(Boolean).length ? `<br><span style="color:#556270">${html([d.telefono, d.correoNegocio].filter(Boolean).join(' · '))}</span>` : ''}</p>
</div></body></html>`
  return { asunto, texto, html: cuerpo }
}

/** Correo de prueba desde Configuración › Correo */
export function correoPrueba(negocio: string): CorreoArmado {
  const texto = `Este es un correo de prueba del sistema de ${negocio}. Si te llegó, el correo del sistema está bien configurado.`
  return {
    asunto: `Prueba del correo del sistema de ${negocio}`.replace(/[\r\n]+/g, ' ').slice(0, 200),
    texto,
    html: `<!DOCTYPE html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;padding:24px"><p>${html(texto)}</p></body></html>`,
  }
}

/** Reclamación o garantía para el vendedor de un proveedor: el texto que se escribió en la app, tal cual */
export function correoProveedor(negocio: string, asunto: string, texto: string): CorreoArmado {
  return {
    asunto: `${asunto} de ${negocio}`.replace(/[\r\n]+/g, ' ').slice(0, 200),
    texto,
    html: `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:24px">
<p style="margin:0 0 16px;font-size:18px;font-weight:bold;color:#12355b">${html(negocio)}</p>
<p style="margin:0;font-size:15px;line-height:1.5">${html(texto).replace(/\r?\n/g, '<br>')}</p>
</div></body></html>`,
  }
}

/** Nombre del archivo adjunto: solo letras, números y guiones */
export function nombreAdjunto(tipo: 'factura' | 'nota_credito', numero: string, extension: 'pdf' | 'xml'): string {
  return `${tipo === 'factura' ? 'factura' : 'nota-credito'}-${numero.replace(/[^A-Za-z0-9-]/g, '')}.${extension}`
}
