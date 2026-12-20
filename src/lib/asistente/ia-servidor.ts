// Llamada a Claude Haiku 5.5 desde el servidor (webhook de WhatsApp y simulador). Solo corre con la llave guardada en
// Vault y mientras el gasto del mes no llegue al presupuesto. Cada respuesta deja su uso (tokens y costo, sin datos del
// cliente) en asistente_ia_uso. Si algo falla, devuelve null y el motor sigue con las reglas.
//
// Usa la API de mensajes con un ciclo corto de herramientas (máximo 4 llamadas por mensaje del cliente): así cada
// respuesta tarda pocos segundos y cuesta una fracción de centavo.

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { HERRAMIENTAS_IA, MODELO_IA, costoUso, instruccionesIA, leerCodigo, leerConsulta, resultadoParaIA, textoRespuesta } from './ia.ts'
import { textoAtencion, type ConfigAsistente, type ConsultaIA, type ContextoAsistente, type ProductoAsistente, type ResultadoIA } from './motor.ts'

const MAX_LLAMADAS = 4

const ESTADOS: Record<string, string> = {
  recibido: 'recibido, la tienda lo está revisando', cotizada: 'cotizado', aceptado: 'aceptado', alistamiento: 'en alistamiento',
  listo: 'listo para entregar', entregado: 'entregado', cancelado: 'cancelado', venta_anulada: 'en revisión',
}

export interface OpcionesIA {
  servicio: SupabaseClient
  llave: string
  origen: 'whatsapp' | 'simulador'
  negocio: ContextoAsistente['negocio']
  config: ConfigAsistente
  buscar: (texto: string) => Promise<ProductoAsistente[]>
  estadoPedido: ContextoAsistente['estadoPedido'] | null
}

type Resultado = 'respondio' | 'asesor' | 'sin_respuesta' | 'rechazo' | 'error'

/** ¿Queda presupuesto este mes? Si no se puede saber, no se gasta. */
export async function presupuestoDisponible(servicio: SupabaseClient, presupuestoUsd: number): Promise<boolean> {
  if (!(presupuestoUsd > 0)) return false
  const { data, error } = await servicio.rpc('gasto_asistente_ia_mes' as never)
  if (error) return false
  return Number(data ?? 0) < presupuestoUsd
}

export async function responderConIA(consulta: ConsultaIA, o: OpcionesIA): Promise<ResultadoIA | null> {
  if (!(await presupuestoDisponible(o.servicio, o.config.iaPresupuestoUsd))) return null

  const cliente = new Anthropic({ apiKey: o.llave, maxRetries: 1, timeout: 20_000 })
  const contexto = [
    consulta.carrito.length ? `Ya lleva en su pedido: ${consulta.carrito.join('; ')}.` : '',
    consulta.ultimos.length ? `Lo último que vio: ${consulta.ultimos.join('; ')}.` : '',
  ].filter(Boolean).join(' ')
  const mensajes: Anthropic.MessageParam[] = [
    { role: 'user', content: contexto ? `${contexto}\n\nMensaje del cliente: ${consulta.texto}` : consulta.texto },
  ]
  const sistema = instruccionesIA(o.negocio, textoAtencion(o.config))
  const uso = { llamadas: 0, entrada: 0, lectura: 0, escritura: 0, salida: 0, costo: 0 }
  let productos: ProductoAsistente[] = []
  let asesor = false
  let texto = ''
  let resultado: Resultado = 'sin_respuesta'

  try {
    while (uso.llamadas < MAX_LLAMADAS) {
      const r = await cliente.messages.create({
        model: MODELO_IA,
        max_tokens: 4096,
        cache_control: { type: 'ephemeral' },
        output_config: { effort: 'low' },
        system: sistema,
        tools: HERRAMIENTAS_IA,
        messages: mensajes,
      })
      uso.llamadas += 1
      uso.entrada += r.usage.input_tokens
      uso.lectura += r.usage.cache_read_input_tokens ?? 0
      uso.escritura += r.usage.cache_creation_input_tokens ?? 0
      uso.salida += r.usage.output_tokens
      uso.costo += costoUso(r.usage)

      if (r.stop_reason === 'refusal') { resultado = 'rechazo'; break }
      if (r.stop_reason !== 'tool_use') {
        texto = textoRespuesta(r.content)
        resultado = texto || productos.length ? 'respondio' : 'sin_respuesta'
        break
      }

      // El turno del modelo vuelve completo (con su razonamiento) y después todos los resultados juntos
      mensajes.push({ role: 'assistant', content: r.content })
      const resultados: Anthropic.ToolResultBlockParam[] = []
      for (const b of r.content) {
        if (b.type !== 'tool_use') continue
        if (b.name === 'buscar_productos') {
          const q = leerConsulta(b.input)
          const encontrados = q ? (await o.buscar(q)).slice(0, 10) : []
          if (encontrados.length) productos = encontrados
          resultados.push({ type: 'tool_result', tool_use_id: b.id, content: q ? resultadoParaIA(encontrados) : 'La consulta está vacía', is_error: !q })
        } else if (b.name === 'estado_pedido') {
          const codigo = leerCodigo(b.input)
          const p = codigo && o.estadoPedido ? await o.estadoPedido(codigo) : null
          resultados.push({
            type: 'tool_result', tool_use_id: b.id,
            content: !codigo ? 'Ese no es un código de pedido válido (W- y 5 letras o números)'
              : p ? `El pedido ${codigo} está ${ESTADOS[p.estado] ?? p.estado}. Total: $${Math.round(p.total).toLocaleString('es-CO')}.`
                : `No hay un pedido ${codigo} con este número de WhatsApp.`,
          })
        } else if (b.name === 'pasar_a_asesor') {
          asesor = true
          resultados.push({ type: 'tool_result', tool_use_id: b.id, content: 'Listo: la conversación pasa a una persona.' })
        } else {
          resultados.push({ type: 'tool_result', tool_use_id: b.id, content: 'Esa herramienta no existe', is_error: true })
        }
      }
      if (asesor) {
        texto = textoRespuesta(r.content)
        resultado = 'asesor'
        break
      }
      mensajes.push({ role: 'user', content: resultados })
    }
  } catch {
    resultado = 'error'
  }

  if (uso.llamadas > 0) {
    await o.servicio.from('asistente_ia_uso' as never).insert({
      origen: o.origen, modelo: MODELO_IA, llamadas: uso.llamadas, tokens_entrada: uso.entrada, tokens_cache_lectura: uso.lectura,
      tokens_cache_escritura: uso.escritura, tokens_salida: uso.salida, costo_usd: Math.round(uso.costo * 1_000_000) / 1_000_000, resultado,
    } as never)
  }

  if (resultado === 'error' || resultado === 'rechazo') return null
  if (resultado === 'asesor') return { texto, productos: [], asesor: true }
  if (!texto && !productos.length) return null
  return { texto, productos, asesor: false }
}
