// Lector mínimo de archivos ZIP, sin dependencias: lista los archivos y descomprime los que vienen guardados o con
// "deflate" (los dos métodos que usan los ZIP de la factura electrónica). Usa DecompressionStream, que traen los
// navegadores actuales y Node 18 o posterior. No abre ZIP cifrados ni partidos.

export interface ArchivoZip {
  nombre: string
  /** Tamaño ya descomprimido, según el índice del ZIP */
  tamano: number
  leer: () => Promise<Uint8Array>
}

/** Tamaño máximo que se descomprime de un archivo del ZIP (una factura en XML pesa mucho menos) */
export const MAXIMO_DESCOMPRIMIDO = 8 * 1024 * 1024

const FIRMA_FIN = 0x06054b50
const FIRMA_CENTRAL = 0x02014b50
const FIRMA_LOCAL = 0x04034b50

/** true si los bytes empiezan como un ZIP */
export function esZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
}

async function inflar(datos: Uint8Array, esperado: number): Promise<Uint8Array> {
  const flujo = new Blob([datos as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const lector = flujo.getReader()
  const partes: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await lector.read()
    if (done) break
    total += value.length
    if (total > Math.max(esperado, 0) + 1024 || total > MAXIMO_DESCOMPRIMIDO) {
      await lector.cancel()
      throw new Error('El archivo del ZIP es más grande de lo que dice su índice')
    }
    partes.push(value)
  }
  const salida = new Uint8Array(total)
  let pos = 0
  for (const p of partes) { salida.set(p, pos); pos += p.length }
  return salida
}

/** Lista los archivos de un ZIP. Lanza un error con un mensaje para el usuario si el ZIP no se puede leer. */
export function listarZip(bytes: Uint8Array): ArchivoZip[] {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // El final del índice está en los últimos 22 bytes, más un comentario de hasta 65.535
  let fin = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (vista.getUint32(i, true) === FIRMA_FIN) { fin = i; break }
  }
  if (fin < 0) throw new Error('El ZIP está dañado o incompleto')
  const cantidad = vista.getUint16(fin + 10, true)
  let pos = vista.getUint32(fin + 16, true)
  if (cantidad > 200) throw new Error('El ZIP trae demasiados archivos')
  const decodificador = new TextDecoder()
  const archivos: ArchivoZip[] = []
  for (let n = 0; n < cantidad; n++) {
    if (pos + 46 > bytes.length || vista.getUint32(pos, true) !== FIRMA_CENTRAL) throw new Error('El ZIP está dañado')
    const banderas = vista.getUint16(pos + 8, true)
    const metodo = vista.getUint16(pos + 10, true)
    const comprimido = vista.getUint32(pos + 20, true)
    const tamano = vista.getUint32(pos + 24, true)
    const largoNombre = vista.getUint16(pos + 28, true)
    const largoExtra = vista.getUint16(pos + 30, true)
    const largoComentario = vista.getUint16(pos + 32, true)
    const local = vista.getUint32(pos + 42, true)
    const nombre = decodificador.decode(bytes.subarray(pos + 46, pos + 46 + largoNombre))
    pos += 46 + largoNombre + largoExtra + largoComentario
    if (nombre.endsWith('/')) continue
    archivos.push({
      nombre,
      tamano,
      leer: async () => {
        if (banderas & 1) throw new Error('El ZIP tiene clave: descomprímelo y sube el XML')
        if (tamano > MAXIMO_DESCOMPRIMIDO) throw new Error('El archivo dentro del ZIP es demasiado grande')
        if (local + 30 > bytes.length || vista.getUint32(local, true) !== FIRMA_LOCAL) throw new Error('El ZIP está dañado')
        const inicio = local + 30 + vista.getUint16(local + 26, true) + vista.getUint16(local + 28, true)
        const datos = bytes.subarray(inicio, inicio + comprimido)
        if (metodo === 0) return datos.slice()
        if (metodo === 8) return inflar(datos, tamano)
        throw new Error('El ZIP usa una compresión que no se puede leer aquí: descomprímelo y sube el XML')
      },
    })
  }
  return archivos
}
