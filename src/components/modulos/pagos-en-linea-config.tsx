'use client'

// Configuración del pago en línea con Wompi (solo administrador). Las llaves de pruebas (pub_test_, test_integrity_,
// test_events_) no mueven dinero; las de producción las pone Luis cuando decida cobrar.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, Copy, KeyRound, Loader2, QrCode } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/database.types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/avisos'
import { ambienteDeLlave, type ConfigPagos } from '@/lib/pagos/wompi'
import { CampoImagen } from '@/components/ui/campo-imagen'
import { esImagenDelSistema, valorImagen, type ValorImagen } from '@/lib/imagenes'
import { ConfirmarIdentidad } from '@/components/modulos/verificacion-dos-pasos'
import { USO_METODOS } from '@/components/modulos/cobro-qr'

interface Props {
  config: ConfigPagos
  guardados: { nombre: string; actualizado: string }[]
  /** Qué falta, sin contar el interruptor */
  estado: { disponible: boolean; falta: string[] }
  urlEventos: string
  tienda: string | null
  /** QR fijos guardados (imágenes del almacenamiento propio) */
  qrFijos: QrFijoConfig[]
  /** La sesión confirmó la verificación en dos pasos (aal2): sin ella la base no deja cambiar nada */
  dosPasos: boolean
}

type MedioQr = 'nequi' | 'daviplata'
export interface QrFijoConfig { medio: MedioQr; nombre?: string; imagen_url: string }
const MEDIOS_QR: { medio: MedioQr; etiqueta: string }[] = [
  { medio: 'nequi', etiqueta: 'Nequi Negocios' },
  { medio: 'daviplata', etiqueta: 'DaviPlata' },
]

const SECRETOS = [
  { nombre: 'wompi_integridad', etiqueta: 'Secreto de integridad', ayuda: 'Panel de Wompi › Desarrolladores › Secretos para integración técnica (test_integrity_... en pruebas).' },
  { nombre: 'wompi_eventos', etiqueta: 'Secreto de eventos', ayuda: 'Panel de Wompi › Desarrolladores › Secretos para integración técnica (test_events_... en pruebas).' },
]

export function PagosEnLineaConfig({ config, guardados, estado, urlEventos, tienda, qrFijos, dosPasos }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [llave, setLlave] = useState(config.llave_publica ?? '')
  const [activo, setActivo] = useState(config.activo)
  const [secretos, setSecretos] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const ambiente = ambienteDeLlave(llave.trim())
  const [qr, setQr] = useState<Record<MedioQr, ValorImagen>>(() => ({
    nequi: valorImagen(qrFijos.find((q) => q.medio === 'nequi')?.imagen_url ?? null),
    daviplata: valorImagen(qrFijos.find((q) => q.medio === 'daviplata')?.imagen_url ?? null),
  }))

  async function guardarQr() {
    // Solo fotos subidas al sistema: un enlace de otra web podría cambiar de QR sin que nadie lo note (la base también lo exige)
    const lista: QrFijoConfig[] = []
    for (const m of MEDIOS_QR) {
      const url = qr[m.medio].subida.trim()
      if (qr[m.medio].enlace.trim() && !url) return toast.error(`El QR de ${m.etiqueta} debe ser una foto subida`, { description: 'Toma o sube la foto del QR; no se aceptan enlaces de otras páginas.' })
      if (url && !esImagenDelSistema(url)) return toast.error(`El QR de ${m.etiqueta} no es una foto del sistema`)
      if (url) lista.push({ medio: m.medio, nombre: m.etiqueta, imagen_url: url })
    }
    setGuardando('qr')
    const { error } = await supabase.from('pagos_config').update({ qr_fijos: lista as unknown as Json, actualizado_en: new Date().toISOString() }).eq('id', true)
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('QR guardados', { description: 'Ya se pueden usar al cobrar en Nueva venta.' })
    router.refresh()
  }

  async function guardar() {
    if (llave.trim() && !ambiente) return toast.error('La llave pública empieza por pub_test_ o pub_prod_')
    setGuardando('config')
    const { error } = await supabase.from('pagos_config').update({ llave_publica: llave.trim() || null, activo, actualizado_en: new Date().toISOString() }).eq('id', true)
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Guardado')
    router.refresh()
  }

  async function guardarSecreto(nombre: string) {
    setGuardando(nombre)
    const { error } = await supabase.rpc('guardar_secreto_pagos', { p_nombre: nombre, p_valor: secretos[nombre] ?? '' })
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    setSecretos((s) => ({ ...s, [nombre]: '' }))
    toast.success('Guardado', { description: 'Queda cifrado en la base y no se vuelve a mostrar.' })
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {!dosPasos && <ConfirmarIdentidad />}
      <section className="space-y-2 rounded-2xl bg-superficie p-4 text-sm">
        {estado.disponible
          ? <p className="flex items-center gap-2 text-entra"><CheckCircle2 className="size-4" aria-hidden />Listo para cobrar {ambiente === 'pruebas' ? 'en pruebas (sin dinero real)' : 'en producción'}{activo ? '' : ', falta encenderlo'}.</p>
          : <p className="text-aviso"><CircleAlert className="mr-1 inline size-4" aria-hidden />No disponible todavía. Falta {estado.falta.filter((f) => !f.startsWith('activar')).join('; ')}.</p>}
        <p className="text-suave">Cómo funciona: cuando la tienda acepta un pedido web, en su detalle aparece «Enviar enlace de pago». El cliente paga en la página de Wompi y el pedido queda «Pagado en línea» cuando llega el aviso firmado de Wompi. Al convertirlo en venta, se registra con el medio Tarjeta.</p>
        {!tienda && <p className="text-aviso">Falta la dirección de la tienda web en Configuración › Página web.</p>}
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4">
        <h2 className="text-lg font-bold text-tinta">Wompi</h2>
        <div>
          <Label htmlFor="llave">Llave pública</Label>
          <Input id="llave" value={llave} onChange={(e) => setLlave(e.target.value)} placeholder="pub_test_..." autoComplete="off" />
          <p className="mt-1 text-xs text-tenue">{ambiente === 'pruebas' ? 'Llave de pruebas: Wompi no cobra de verdad.' : ambiente === 'produccion' ? 'Llave de producción: cobra de verdad (2,65 % + $700 + IVA por pago aprobado).' : 'Está en el panel de Wompi › Desarrolladores.'}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-tinta">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Ofrecer el pago en línea
        </label>
        <Button disabled={!dosPasos || guardando === 'config'} onClick={guardar}>{guardando === 'config' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar</Button>
        <div className="space-y-1 rounded-xl bg-superficie-2 p-3 text-sm">
          <p className="font-semibold text-tinta">URL de eventos para el panel de Wompi</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 break-all text-xs text-suave">{urlEventos}</code>
            <Button variant="outline" size="sm" aria-label="Copiar la URL de eventos" onClick={() => navigator.clipboard?.writeText(urlEventos).then(() => toast.success('Copiada'))}><Copy className="size-4" aria-hidden /></Button>
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-tinta"><QrCode className="size-5" aria-hidden />Cobro con QR en el mostrador</h2>
        <p className="text-sm text-suave">En Nueva venta, el botón «Cobrar con QR» muestra en el celular de quien atiende un código para que el cliente pague. Hay dos formas, para probar las dos y quedarse con la que más convenga:</p>
        <div className="space-y-2 text-sm">
          <div className="rounded-xl bg-superficie-2 p-3"><p className="font-semibold text-tinta">QR de Wompi</p><p className="text-suave">{USO_METODOS.wompi} Usa la llave y los secretos de esta página.</p></div>
          <div className="rounded-xl bg-superficie-2 p-3"><p className="font-semibold text-tinta">QR fijo del negocio</p><p className="text-suave">{USO_METODOS.qr_fijo} Sube abajo la foto del QR que da la app de Nequi Negocios o de DaviPlata.</p></div>
        </div>
        {MEDIOS_QR.map((m) => (
          <CampoImagen key={m.medio} etiqueta={`QR fijo de ${m.etiqueta}`} carpeta="negocio" forma="logo" enlaceDeRespaldo={false}
            ayudaEnlace="Solo se acepta la foto subida: los enlaces de otras páginas no se guardan."
            valor={qr[m.medio]} onCambio={(v) => setQr((x) => ({ ...x, [m.medio]: v }))} deshabilitado={!dosPasos} />
        ))}
        <Button disabled={!dosPasos || guardando === 'qr'} onClick={guardarQr}>{guardando === 'qr' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar QR</Button>
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4">
        <h2 className="text-lg font-bold text-tinta">Secretos</h2>
        {SECRETOS.map((s) => {
          const g = guardados.find((x) => x.nombre === s.nombre)
          return (
            <div key={s.nombre} className="space-y-1">
              <Label htmlFor={s.nombre}><KeyRound className="mr-1 inline size-4" aria-hidden />{s.etiqueta}</Label>
              <p className="text-xs text-tenue">{s.ayuda} {g ? `Guardado el ${g.actualizado.slice(0, 10)}.` : 'Sin guardar.'}</p>
              <div className="flex gap-2">
                <Input id={s.nombre} type="password" autoComplete="off" value={secretos[s.nombre] ?? ''} onChange={(e) => setSecretos((x) => ({ ...x, [s.nombre]: e.target.value }))} />
                <Button variant="outline" disabled={!dosPasos || !secretos[s.nombre] || guardando === s.nombre} onClick={() => guardarSecreto(s.nombre)}>Guardar</Button>
              </div>
            </div>
          )
        })}
        <p className="text-xs text-tenue">La firma de los enlaces de pago la generó la base y nadie la ve: {guardados.some((g) => g.nombre === 'pagos_enlaces') ? 'lista' : 'falta (vuelve a aplicar la migración)'}.</p>
      </section>
    </div>
  )
}
