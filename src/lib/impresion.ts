// Impresión de recibos en impresora POS (térmica de 58 u 80 mm) o en carta, desde el navegador.
// Se imprime desde un marco oculto en la misma página: no abre ventanas (que el celular puede bloquear) y funciona con
// cualquier impresora instalada en el equipo (USB o red en el computador; en Android, con el servicio de impresión de
// la impresora, por ejemplo RawBT para las Bluetooth). El ancho del papel se guarda en cada equipo.

export type AnchoPapel = '80' | '58'

const CLAVE_PAPEL = 'papel-pos'

export function anchoPapelGuardado(): AnchoPapel {
  if (typeof window === 'undefined') return '80'
  try {
    return window.localStorage.getItem(CLAVE_PAPEL) === '58' ? '58' : '80'
  } catch {
    return '80'
  }
}

export function guardarAnchoPapel(ancho: AnchoPapel) {
  try {
    window.localStorage.setItem(CLAVE_PAPEL, ancho)
  } catch {
    // Sin almacenamiento: se usa el ancho elegido solo esta vez
  }
}

/** Texto seguro para meter en el HTML del recibo (nombres de productos, observaciones) */
export function escaparHtml(texto: string | number | null | undefined): string {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Estilos del recibo para papel térmico. El área que imprime un rollo de 80 mm es de unos 72 mm y la de uno de 58 mm,
 * de unos 48 mm. Sin márgenes de página: el papel lo pone la impresora.
 */
export function estiloPos(ancho: AnchoPapel): string {
  const util = ancho === '58' ? 48 : 72
  const letra = ancho === '58' ? 10.5 : 12
  return `
    @page { margin: 0; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { background: #fff; color: #000; }
    body { font-family: 'Courier New', Courier, monospace; font-size: ${letra}px; line-height: 1.3; width: ${util}mm; padding: 3mm 0 6mm; margin: 0 auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .c { text-align: center; }
    .b { font-weight: bold; }
    .s { font-size: ${letra - 1.5}px; }
    .hr { border: none; border-top: 1px dashed #000; margin: 5px 0; }
    .row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin: 1px 0; }
    .row > span:last-child { white-space: nowrap; }
    .item-name { margin-top: 4px; word-break: break-word; }
    .item-detail { padding-left: 6px; }
    .total { font-size: ${letra + 3}px; font-weight: bold; }
    .pie { text-align: center; font-size: ${letra - 1.5}px; margin-top: 8px; }
  `
}

/** Imprime un documento HTML completo desde un marco oculto y lo quita al terminar */
export function imprimirHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const marco = document.createElement('iframe')
    marco.setAttribute('aria-hidden', 'true')
    marco.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
    document.body.appendChild(marco)
    const doc = marco.contentDocument
    const ventana = marco.contentWindow
    if (!doc || !ventana) { marco.remove(); resolve(); return }
    let listo = false
    const quitar = () => { if (listo) return; listo = true; setTimeout(() => marco.remove(), 500); resolve() }
    doc.open()
    doc.write(html)
    doc.close()
    const imprimir = () => {
      ventana.addEventListener('afterprint', quitar, { once: true })
      ventana.focus()
      ventana.print()
      // Algunos navegadores no avisan cuando se cierra el diálogo
      setTimeout(quitar, 60_000)
    }
    // Espera a que carguen las imágenes (el logo en la versión carta)
    const imagenes = Array.from(doc.images).filter((i) => !i.complete)
    if (imagenes.length === 0) { setTimeout(imprimir, 50); return }
    let faltan = imagenes.length
    const una = () => { faltan -= 1; if (faltan === 0) imprimir() }
    for (const img of imagenes) { img.addEventListener('load', una, { once: true }); img.addEventListener('error', una, { once: true }) }
    setTimeout(() => { if (faltan > 0) { faltan = 0; imprimir() } }, 3000)
  })
}
