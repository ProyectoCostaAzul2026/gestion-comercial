'use client'

// Cobro con QR en el mostrador, desde el celular de quien atiende. Dos formas, para probarlas:
// * Wompi: QR del pago por el total exacto; se confirma SOLO con el aviso firmado de Wompi y se anuncia en voz alta.
// * QR fijo de Nequi Negocios o DaviPlata: gratis; nadie lo confirma automáticamente, quien atiende lo revisa en la app
//   del negocio y toca "Recibido" (queda a su nombre).

import { useEffect, useMemo, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'
import { CheckCircle2, Loader2, QrCode, ShieldCheck, Smartphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Dialogo } from '@/components/ui/dialogo'
import { toast } from '@/lib/avisos'
import { anunciar, textoPagoRecibido, vozActivada } from '@/lib/voz'
import { BotonVozPagos } from '@/components/ui/boton-voz-pagos'

export interface CobroPagado {
  cobroId: string
  tipo: 'wompi' | 'qr_fijo'
  /** Medio con el que se registra la venta */
  medioVenta: 'tarjeta' | 'nequi' | 'daviplata'
  referencia: string
  metodo: string | null
}

interface QrFijo { medio: 'nequi' | 'daviplata'; nombre?: string; imagen_url: string }

export const USO_METODOS = {
  wompi: 'Se confirma solo. El cliente escanea y paga con Nequi, Bancolombia, PSE, tarjeta o Daviplata; el sistema lo da por pagado cuando Wompi lo confirma y lo dice en voz alta. Cobra comisión (2,65 % + $700 + IVA; con el QR de Bancolombia, 1 %).',
  qr_fijo: 'Gratis, pero lo confirmas tú. El cliente paga al QR del negocio en Nequi o DaviPlata; revisa en la app del negocio que el dinero llegó y toca Recibido. La confirmación queda a tu nombre: nunca la des por un pantallazo.',
}

function QrSvg({ texto }: { texto: string }) {
  const celdas = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(texto)
    qr.make()
    const n = qr.getModuleCount()
    const r: string[] = []
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) r.push(`M${c + 4} ${f + 4}h1v1h-1z`)
    return { n: n + 8, d: r.join('') }
  }, [texto])
  return (
    <svg viewBox={`0 0 ${celdas.n} ${celdas.n}`} shapeRendering="crispEdges" className="mx-auto w-72 max-w-full bg-white" role="img" aria-label="Código QR del pago">
      <path d={celdas.d} fill="#000" />
    </svg>
  )
}

export function CobroQr({ total, onPagado, deshabilitado }: { total: number; onPagado: (p: CobroPagado) => void; deshabilitado?: boolean }) {
  const supabase = useMemo(() => createClient(), [])
  const [abierto, setAbierto] = useState(false)
  const [config, setConfig] = useState<{ wompi: boolean; qr: QrFijo[] } | null>(null)
  const [cobro, setCobro] = useState<{ id: string; tipo: 'wompi' | 'qr_fijo'; referencia: string; checkout?: string; qr?: QrFijo; vence: string } | null>(null)
  const [estado, setEstado] = useState<string>('pendiente')
  const [ocupado, setOcupado] = useState(false)
  const avisado = useRef(false)


  async function abrir() {
    setConfig(null)
    setAbierto(true)
    setCobro(null)
    setEstado('pendiente')
    avisado.current = false
    const { data } = await supabase.from('pagos_config').select('activo, llave_publica, qr_fijos').maybeSingle()
    const d = data as { activo?: boolean; llave_publica?: string | null; qr_fijos?: QrFijo[] } | null
    setConfig({ wompi: !!(d?.activo && d.llave_publica), qr: Array.isArray(d?.qr_fijos) ? d!.qr_fijos!.filter((q) => q?.imagen_url) : [] })
  }

  async function cobrarWompi() {
    setOcupado(true)
    try {
      const r = await fetch('/api/pagos/mostrador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ monto: total }) })
      const c = (await r.json().catch(() => ({}))) as { id?: string; referencia?: string; checkout?: string; vence_en?: string; mensaje?: string }
      if (!r.ok || !c.id || !c.checkout || !c.referencia || !c.vence_en) return toast.error('No se pudo crear el cobro', { description: c.mensaje })
      setCobro({ id: c.id, tipo: 'wompi', referencia: c.referencia, checkout: c.checkout, vence: c.vence_en })
    } catch {
      toast.error('No se pudo consultar el cobro. Revisa tu conexión.')
    } finally {
      setOcupado(false)
    }
  }

  async function cobrarQrFijo(q: QrFijo) {
    setOcupado(true)
    const { data, error } = await supabase.rpc('crear_cobro_mostrador', { p_tipo: 'qr_fijo', p_monto: total, p_medio: q.medio })
    setOcupado(false)
    const c = data as unknown as { id: string; referencia: string; vence_en: string } | null
    if (error || !c) return toast.error('No se pudo crear el cobro', { description: error?.message })
    setCobro({ id: c.id, tipo: 'qr_fijo', referencia: c.referencia, qr: q, vence: c.vence_en })
  }

  // La función del formulario puede cambiar en cada render: se guarda aparte para no reiniciar la revisión
  const alPagar = useRef(onPagado)
  useEffect(() => { alPagar.current = onPagado }, [onPagado])

  // Wompi: se revisa el estado cada 3 segundos; el cambio solo lo hace el evento firmado de Wompi en el servidor
  useEffect(() => {
    if (!abierto || !cobro || cobro.tipo !== 'wompi' || estado !== 'pendiente') return
    let vigente = true
    const t = setInterval(async () => {
      const { data } = await supabase.from('cobros_mostrador').select('estado, metodo').eq('id', cobro.id).maybeSingle()
      const d = data as { estado: string; metodo: string | null } | null
      if (!vigente || !d || d.estado === 'pendiente') return
      setEstado(d.estado)
      if (d.estado === 'aprobado' && !avisado.current) {
        avisado.current = true
        if (vozActivada()) anunciar(textoPagoRecibido(total, d.metodo, 'mostrador'))
        alPagar.current({ cobroId: cobro.id, tipo: 'wompi', medioVenta: 'tarjeta', referencia: cobro.referencia, metodo: d.metodo })
      }
    }, 3000)
    return () => { vigente = false; clearInterval(t) }
  }, [abierto, cobro, estado, supabase, total])

  async function confirmarManual() {
    if (!cobro) return
    setOcupado(true)
    const { error } = await supabase.rpc('confirmar_cobro_manual', { p_id: cobro.id, p_nota: `Revisado en la app de ${cobro.qr?.medio === 'daviplata' ? 'DaviPlata' : 'Nequi Negocios'}` })
    setOcupado(false)
    if (error) return toast.error('No se confirmó', { description: error.message })
    setEstado('confirmado_manual')
    onPagado({ cobroId: cobro.id, tipo: 'qr_fijo', medioVenta: cobro.qr?.medio ?? 'nequi', referencia: cobro.referencia, metodo: null })
  }

  async function cancelar() {
    if (ocupado) return
    if (cobro && estado === 'pendiente') {
      setOcupado(true)
      const { error } = await supabase.rpc('cancelar_cobro_mostrador', { p_id: cobro.id })
      setOcupado(false)
      if (error) return toast.error('No se pudo cancelar. Verifica el estado del cobro antes de reintentar.')
    }
    setAbierto(false)
  }

  const pagado = estado === 'aprobado' || estado === 'confirmado_manual'

  return (
    <>
      <Button type="button" variant="outline" className="h-12 w-full" disabled={deshabilitado || total <= 0} onClick={abrir}>
        <QrCode className="size-5" aria-hidden /> Cobrar con QR
      </Button>
      <Dialogo abierto={abierto} alCambiar={(a) => { if (!a) cancelar() }} titulo="Cobrar con QR">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-superficie-2 px-4 py-3">
            <span className="text-sm font-semibold text-suave">{pagado ? 'Recibido' : 'Total a cobrar'}</span>
            <strong className="cifra text-3xl text-tinta">${total.toLocaleString('es-CO')}</strong>
          </div>
          <BotonVozPagos />

          {!cobro && !config && <p className="flex items-center gap-2 text-sm text-suave"><Loader2 className="size-4 animate-spin" aria-hidden />Cargando…</p>}

          {!cobro && config && (
            <div className="space-y-3">
              <div className="space-y-2 rounded-xl border border-linea p-3">
                <h3 className="flex items-center gap-2 font-bold text-tinta"><ShieldCheck className="size-5 text-entra" aria-hidden /> Wompi</h3>
                <p className="text-sm text-suave">El sistema confirma el pago automáticamente.</p>
                <details className="text-sm text-suave">
                  <summary className="cursor-pointer py-2 font-semibold text-enlace">Medios y comisiones</summary>
                  {USO_METODOS.wompi}
                </details>
                {config.wompi ? (
                  <Button type="button" className="w-full" disabled={ocupado} onClick={cobrarWompi}>
                    {ocupado && <Loader2 className="size-4 animate-spin" aria-hidden />} Mostrar QR de Wompi
                  </Button>
                ) : <p className="text-sm font-semibold text-aviso">No disponible. Configúralo en Pago en línea.</p>}
              </div>
              <div className="space-y-2 rounded-xl border border-linea p-3">
                <h3 className="flex items-center gap-2 font-bold text-tinta"><Smartphone className="size-5 text-enlace" aria-hidden /> QR fijo del negocio</h3>
                <p className="text-sm text-suave">Confirma el ingreso en Nequi o DaviPlata antes de tocar «Recibido». Una captura de pantalla no acredita el pago.</p>
                {config.qr.length === 0
                  ? <p className="text-sm text-aviso">No hay QR fijos cargados: un administrador los sube en Configuración › Pago en línea.</p>
                  : <div className="grid gap-2 sm:grid-cols-2">{config.qr.map((q) => (
                    <Button key={q.medio} type="button" variant="outline" disabled={ocupado} onClick={() => cobrarQrFijo(q)}>{q.nombre || (q.medio === 'nequi' ? 'Nequi' : 'DaviPlata')}</Button>
                  ))}</div>}
              </div>
            </div>
          )}

          {cobro && !pagado && cobro.tipo === 'wompi' && cobro.checkout && (
            <div className="space-y-2 text-center">
              {estado === 'pendiente' ? (
                <>
                  <QrSvg texto={cobro.checkout} />
                  <p className="text-sm text-suave">Escanea con la cámara o con Nequi.</p>
                  <p role="status" className="font-semibold text-aviso">Esperando confirmación de Wompi…</p>
                  <Button type="button" variant="outline" disabled={ocupado} onClick={cancelar}>Cancelar el cobro</Button>
                </>
              ) : (
                <>
                  <p role="alert" className="font-semibold text-sale">El pago quedó {estado}.</p>
                  <Button type="button" variant="outline" onClick={abrir}>Volver a los medios de pago</Button>
                </>
              )}
            </div>
          )}

          {cobro && !pagado && cobro.tipo === 'qr_fijo' && cobro.qr && (
            <div className="space-y-2 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- imagen del QR subida por el administrador */}
              <img src={cobro.qr.imagen_url} alt={`QR de ${cobro.qr.medio}`} className="mx-auto w-64 max-w-full rounded-xl bg-white" />
              <p className="text-sm text-suave">Cobra ${total.toLocaleString('es-CO')}. Revisa en la app del negocio que llegó ese valor antes de tocar Recibido.</p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" onClick={cancelar}>Cancelar</Button>
                <Button type="button" disabled={ocupado} onClick={confirmarManual}>Recibido</Button>
              </div>
            </div>
          )}

          {pagado && (
            <div className="space-y-2 text-center">
              <CheckCircle2 className="mx-auto size-10 text-entra" aria-hidden />
              <p className="font-semibold text-tinta">{estado === 'aprobado' ? 'Pago confirmado por Wompi' : 'Pago marcado como recibido por ti'}</p>
              <p className="text-sm text-suave">Registra la venta: el medio ya quedó elegido.</p>
              <Button type="button" className="w-full" onClick={() => setAbierto(false)}>Listo</Button>
            </div>
          )}
        </div>
      </Dialogo>
    </>
  )
}
