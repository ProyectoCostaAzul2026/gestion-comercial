// Pedido del asistente al buzón de la tienda (web.pedidos): la misma puerta y las mismas reglas que un pedido de la
// página web. La base vuelve a poner los precios, valida cantidades, zona de domicilio y límites por teléfono.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { PedidoAsistente } from './motor.ts'

const LETRAS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

export function nuevoCodigo(aleatorio: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n): string {
  let c = 'W-'
  for (let i = 0; i < 5; i++) c += LETRAS[aleatorio(LETRAS.length)]
  return c
}

/** Fila para el buzón, con el teléfono de 10 dígitos del cliente */
export function filaBuzon(p: PedidoAsistente, telefono: string, codigo: string) {
  return {
    codigo,
    tipo: 'pedido' as const,
    entrega: p.entrega,
    nombre: p.nombre,
    telefono,
    empresa: null,
    correo: null,
    direccion: p.direccion,
    barrio: p.barrio,
    notas: p.notas,
    zona_hasta_km: null,
    ...(p.ubicacion ? { cliente_lat: p.ubicacion.lat, cliente_lng: p.ubicacion.lng } : {}),
    total_cliente: p.total_cliente,
    items: p.items,
    autoriza_datos: true as const,
    texto_autorizacion: p.texto_autorizacion.slice(0, 800),
  }
}

export async function crearPedidoBuzon(
  publico: SupabaseClient, p: PedidoAsistente, telefono: string,
): Promise<{ ok: true; codigo: string } | { ok: false; mensaje: string }> {
  for (let intento = 0; intento < 3; intento++) {
    const codigo = nuevoCodigo()
    const { error } = await publico.schema('web').from('pedidos').insert(filaBuzon(p, telefono, codigo))
    if (!error) return { ok: true, codigo }
    if (error.code === '23505') continue
    return { ok: false, mensaje: error.code === 'P0001' ? error.message : 'hubo un problema técnico. Escribe "asesor" y te ayudamos.' }
  }
  return { ok: false, mensaje: 'no se pudo generar el código. Intenta otra vez.' }
}
