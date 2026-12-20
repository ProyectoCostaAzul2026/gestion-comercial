'use client'

// Factura electrónica de una venta (detalle de la venta): facturar, ver el estado, reintentar, descargar el PDF y el
// XML, mandarla por WhatsApp y hacer las notas crédito de las devoluciones y de la anulación.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, FileCode2, FileText, Loader2, Mail, MessageCircle, Receipt, RefreshCw, Send } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { Input } from '@/components/ui/input'
import { correoValido } from '@/lib/correo/mensaje'
import { faltantesCliente, urlConsultaDian, type ClienteFiscal } from '@/lib/facturacion/documento'
import {
  ETIQUETA_ESTADO, documentoDesdeFila,
  type ConfigFacturacion, type FilaFactura, type ResolucionFila,
} from '@/lib/facturacion/motor'

export interface DevolucionVenta { id: string; tipo: string; monto_devuelto: number; created_at: string }

/** A qué correo salió una factura (null si la migración correo_y_asistente_ia no está) */
export interface EnvioCorreo { id: string; correo_enviado_a: string | null; correo_enviado_en: string | null; correo_error: string | null }

interface Props {
  ventaId: string
  esAdmin: boolean
  ventaAnulada: boolean
  /** null si la migración todavía no está en la base */
  facturas: FilaFactura[] | null
  config: ConfigFacturacion | null
  resoluciones: ResolucionFila[]
  devoluciones: DevolucionVenta[]
  cliente: (Partial<ClienteFiscal> & { id?: string }) | null
  envios?: Record<string, EnvioCorreo> | null
}

const COLOR: Record<string, string> = {
  aceptada: 'text-entra',
  pendiente: 'text-aviso',
  no_disponible: 'text-aviso',
  rechazada: 'text-sale',
  error: 'text-sale',
}

const pesos = (n: number) => `$${Number(n).toLocaleString('es-CO')}`

export function FacturaElectronicaVenta({ ventaId, esAdmin, ventaAnulada, facturas, config, resoluciones, devoluciones, cliente, envios = null }: Props) {
  const router = useRouter()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [correoAbierto, setCorreoAbierto] = useState<string | null>(null)
  const [correo, setCorreo] = useState(cliente?.email ?? '')

  if (facturas === null || !config) {
    return (
      <div className="rounded-2xl bg-superficie p-4">
        <h2 className="mb-1 font-semibold text-tinta">Factura electrónica</h2>
        <p className="text-sm text-suave">Falta activar la factura electrónica en la base de datos (migración factura_electronica_emision).</p>
      </div>
    )
  }

  const factura = facturas.find((f) => f.tipo === 'factura') ?? null
  const notas = facturas.filter((f) => f.tipo === 'nota_credito')
  const faltan = faltantesCliente(cliente)

  async function pedir(cuerpo: Record<string, unknown>, clave: string) {
    setOcupado(clave)
    try {
      const r = await fetch('/api/facturacion/emitir', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
      })
      const res = (await r.json().catch(() => ({}))) as { estado?: string; numero?: string; mensajes?: string[] }
      const detalle = (res.mensajes ?? []).join(' ')
      if (res.estado === 'aceptada') toast.success(`${res.numero ?? 'Documento'} aceptado`, { description: detalle })
      else if (res.estado === 'no_disponible') toast.warning('Facturación no disponible todavía', { description: detalle })
      else toast.error(res.estado === 'rechazada' ? 'Documento rechazado' : 'No se pudo emitir', { description: detalle || `Error ${r.status}` })
      router.refresh()
    } catch {
      toast.error('No se pudo emitir', { description: 'Revisa la conexión e intenta otra vez.' })
    } finally {
      setOcupado(null)
    }
  }

  async function enviarCorreo(f: FilaFactura) {
    setOcupado(`correo-${f.id}`)
    try {
      const r = await fetch('/api/facturacion/correo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ facturaId: f.id, correo }),
      })
      const res = (await r.json().catch(() => ({}))) as { ok?: boolean; mensaje?: string }
      if (res.ok) { toast.success('Correo enviado', { description: res.mensaje }); setCorreoAbierto(null) }
      else toast.error('El correo no salió', { description: res.mensaje ?? `Error ${r.status}` })
      router.refresh()
    } catch {
      toast.error('El correo no salió', { description: 'Revisa la conexión e intenta otra vez.' })
    } finally {
      setOcupado(null)
    }
  }

  function descargarPdf(f: FilaFactura) {
    if (!f.cufe) return
    const resolucion = resoluciones.find((r) => r.id === f.resolucion_id) ?? null
    const doc = documentoDesdeFila(f, config!, resolucion, new Date(f.emitida_en))
    import('@/lib/facturacion/pdf').then(({ pdfFactura }) => {
      pdfFactura(doc, { cufe: f.cufe!, simulado: f.conector === 'simulado' })
        .save(`${f.tipo === 'factura' ? 'factura' : 'nota-credito'}-${f.numero_completo}.pdf`)
    })
  }

  function enlaceEnvio(f: FilaFactura): string | null {
    const prueba = f.conector === 'simulado' || f.ambiente === 'pruebas'
    const texto = [
      `${f.tipo === 'factura' ? 'Factura electrónica' : 'Nota crédito'} ${f.numero_completo}`,
      `Total: ${pesos(f.total)}`,
      prueba ? 'Documento de prueba, sin validez fiscal.' : f.cufe ? `Consúltala en la DIAN: ${urlConsultaDian(f.cufe, f.ambiente)}` : '',
    ].filter(Boolean).join('\n')
    return enlaceWhatsApp(cliente?.telefono ?? null, texto)
  }

  async function facturar() {
    if (config!.conector === 'simulado') {
      const ok = await confirmar({
        titulo: 'Factura de prueba',
        mensaje: 'La facturación está en modo simulado: se arma y firma la factura completa, pero no va a la DIAN y no tiene validez fiscal.',
        textoConfirmar: 'Hacer factura de prueba',
        tono: 'info',
      })
      if (!ok) return
    }
    await pedir({ accion: 'facturar', ventaId }, 'facturar')
  }

  const notaPorDevolucion = (id: string) => notas.find((n) => n.devolucion_id === id)
  const notaAnulacion = notas.find((n) => n.motivo_codigo === '2')
  const pendientesNota = factura?.estado === 'aceptada'
    ? [
      ...devoluciones.filter((d) => d.tipo !== 'cambio' && !notaPorDevolucion(d.id))
        .map((d) => ({ clave: d.id, texto: `Nota crédito por la devolución del ${d.created_at.slice(0, 10)} (${pesos(d.monto_devuelto)})`, devolucionId: d.id as string | null })),
      ...(ventaAnulada && !notaAnulacion ? [{ clave: 'anulacion', texto: 'Nota crédito por la anulación de la venta', devolucionId: null }] : []),
    ]
    : []

  function filaDocumento(f: FilaFactura) {
    const reintentable = f.estado !== 'aceptada' && (f.tipo === 'factura' || esAdmin)
    const whatsapp = f.estado === 'aceptada' ? enlaceEnvio(f) : null
    return (
      <div key={f.id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-medium text-tinta">
            {f.tipo === 'factura' ? 'Factura' : 'Nota crédito'} {f.numero_completo}
            <span className="ml-2 text-sm text-suave">{pesos(f.total)}</span>
          </p>
          <span className={`text-sm font-semibold ${COLOR[f.estado] ?? 'text-suave'}`}>
            {f.estado === 'aceptada' ? <CheckCircle2 className="mr-1 inline size-4" aria-hidden /> : <AlertTriangle className="mr-1 inline size-4" aria-hidden />}
            {ETIQUETA_ESTADO[f.estado]}{f.conector === 'simulado' ? ' (simulada)' : f.ambiente === 'pruebas' ? ' (pruebas)' : ''}
          </span>
        </div>
        {f.cufe && <p className="break-all font-mono text-xs text-tenue">{f.tipo === 'factura' ? 'CUFE' : 'CUDE'} {f.cufe}</p>}
        {f.estado !== 'aceptada' && (f.mensajes ?? []).length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-sale">
            {(f.mensajes ?? []).map((m, i) => <li key={i}>{m}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {f.cufe && f.estado === 'aceptada' && (
            <Button variant="outline" size="sm" onClick={() => descargarPdf(f)}><FileText className="size-4" aria-hidden /> PDF</Button>
          )}
          {f.cufe && (
            <a href={`/api/facturacion/${f.id}/xml`} className={buttonVariants({ variant: 'outline', size: 'sm' })}><FileCode2 className="size-4" aria-hidden /> XML</a>
          )}
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm' })}><MessageCircle className="size-4" aria-hidden /> WhatsApp</a>
          )}
          {f.estado === 'aceptada' && envios && (
            <Button variant="outline" size="sm" className="min-h-11 aria-expanded:bg-enlace/10 aria-expanded:text-enlace" aria-expanded={correoAbierto === f.id} onClick={() => setCorreoAbierto(correoAbierto === f.id ? null : f.id)}>
              <Mail className="size-4" aria-hidden /> Correo
            </Button>
          )}
          {reintentable && (
            <Button size="sm" disabled={!!ocupado} onClick={() => pedir({ accion: 'reintentar', facturaId: f.id }, f.id)}>
              {ocupado === f.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />} Reintentar
            </Button>
          )}
        </div>
        {f.estado === 'aceptada' && envios?.[f.id] && (envios[f.id].correo_enviado_a || envios[f.id].correo_error) && (
          <p className={`rounded-lg bg-superficie-2 p-2 text-sm wrap-anywhere ${envios[f.id].correo_error && !envios[f.id].correo_enviado_a ? 'text-sale' : 'text-suave'}`}>
            {envios[f.id].correo_enviado_a
              ? `Enviada por correo a ${envios[f.id].correo_enviado_a} el ${(envios[f.id].correo_enviado_en ?? '').slice(0, 10)}.`
              : `No salió por correo: ${envios[f.id].correo_error}`}
          </p>
        )}
        {correoAbierto === f.id && (
          <div className="grid gap-2 rounded-xl bg-fondo p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <p className="text-sm font-semibold text-tinta sm:col-span-2">Correo del cliente</p>
            <Input type="email" aria-label="Correo del cliente" placeholder="correo@cliente.com" value={correo} onChange={(e) => setCorreo(e.target.value.trim())} />
            <Button size="sm" className="h-12" disabled={!correoValido(correo) || ocupado === `correo-${f.id}`} onClick={() => enviarCorreo(f)}>
              {ocupado === `correo-${f.id}` ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Enviar
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-superficie p-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-tinta"><Receipt className="mr-1.5 inline size-4" aria-hidden />Factura electrónica</h2>
        {esAdmin && <Link href="/dashboard/configuracion/factura-electronica" className="text-sm text-enlace hover:underline">Configurar</Link>}
      </div>

      {!factura && (
        ventaAnulada ? (
          <p className="text-sm text-suave">La venta está anulada: no se factura.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-suave">
              Solo para el cliente que pide factura. {config.conector === 'simulado' ? 'Modo simulado: sirve para probar, sin validez fiscal.' : ''}
            </p>
            {faltan.length > 0 ? (
              <p className="text-sm text-aviso">
                Al cliente le falta {faltan.join(', ')}.{' '}
                {cliente?.id && <Link href={`/dashboard/clientes/${cliente.id}/editar`} className="text-enlace underline">Completar datos</Link>}
              </p>
            ) : (
              <Button disabled={!!ocupado} onClick={facturar}>
                {ocupado === 'facturar' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Receipt className="size-4" aria-hidden />} Facturar
              </Button>
            )}
          </div>
        )
      )}

      <div className="divide-y divide-linea">
        {factura && filaDocumento(factura)}
        {notas.map((n) => filaDocumento(n))}
      </div>

      {esAdmin && pendientesNota.length > 0 && (
        <div className="mt-2 space-y-2 rounded-xl bg-superficie-2 p-3">
          <p className="text-sm text-aviso">Esta venta cambió después de facturarse: hace falta la nota crédito.</p>
          {pendientesNota.map((p) => (
            <Button key={p.clave} size="sm" variant="outline" disabled={!!ocupado}
              onClick={() => pedir({ accion: 'nota', facturaId: factura!.id, devolucionId: p.devolucionId }, p.clave)}>
              {ocupado === p.clave && <Loader2 className="size-4 animate-spin" aria-hidden />} {p.texto}
            </Button>
          ))}
        </div>
      )}
      {factura?.estado === 'aceptada' && devoluciones.some((d) => d.tipo === 'cambio') && (
        <p className="mt-2 text-sm text-suave">Los productos que entraron en un cambio se facturan aparte, en una venta nueva.</p>
      )}
    </div>
  )
}
