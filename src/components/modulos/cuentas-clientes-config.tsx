'use client'

// Cuentas de clientes de la tienda (proyecto de Supabase aparte): datos públicos que la tienda usa para el ingreso de
// clientes. Se guardan en configuracion_negocio.cuentas_clientes y la base los copia a web.negocio.cuentas. La clave
// secreta de Turnstile, el SMTP y Google se configuran en el panel del proyecto de cuentas, nunca aquí.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/lib/avisos'
import { revisarCuentasClientes, type CuentasClientes } from '@/lib/cuentas-clientes'

export function CuentasClientesConfig({ configId, inicial, urlSistema }: { configId: string | null; inicial: CuentasClientes; urlSistema: string }) {
  const router = useRouter()
  const supabase = createClient()
  const [c, setC] = useState<CuentasClientes>(inicial)
  const [guardando, setGuardando] = useState(false)
  const activas = !!(inicial.url && inicial.clave_publicable)

  async function guardar() {
    const r = revisarCuentasClientes(c, urlSistema)
    if (!r.ok) return toast.error('Revisa los datos', { description: r.mensaje })
    if (!configId) return toast.error('No encontré la configuración del negocio')
    setGuardando(true)
    const { error } = await supabase.from('configuracion_negocio').update({ cuentas_clientes: r.valor } as never).eq('id', configId)
    setGuardando(false)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Guardado', { description: 'La tienda lo usa en unos segundos.' })
    router.refresh()
  }

  return (
    <section className="space-y-4 rounded-2xl bg-superficie p-4">
      {activas
        ? <p className="flex items-center gap-2 text-sm text-entra"><CheckCircle2 className="size-4" aria-hidden />Cuentas encendidas en la tienda.</p>
        : <p className="flex gap-2 text-sm text-aviso"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Cuentas apagadas: la tienda funciona sin ellas.</p>}
      <div className="space-y-1">
        <Label htmlFor="cc-url">Dirección del proyecto de cuentas</Label>
        <Input id="cc-url" value={c.url ?? ''} onChange={(e) => setC((x) => ({ ...x, url: e.target.value.trim() }))} placeholder="https://xxxxxxxx.supabase.co" />
        <p className="text-xs text-tenue">Supabase › el proyecto de cuentas › Project Settings › API (no el del sistema).</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cc-clave">Clave publicable</Label>
        <Input id="cc-clave" value={c.clave_publicable ?? ''} onChange={(e) => setC((x) => ({ ...x, clave_publicable: e.target.value.trim() }))} placeholder="sb_publishable_..." />
        <p className="text-xs text-tenue">La que empieza por sb_publishable_. Nunca la secreta: el sistema la rechaza.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cc-turnstile">Clave de sitio de Turnstile (opcional)</Label>
        <Input id="cc-turnstile" value={c.turnstile_sitio ?? ''} onChange={(e) => setC((x) => ({ ...x, turnstile_sitio: e.target.value.trim() }))} placeholder="0x4AAAA..." />
        <p className="text-xs text-tenue">Cloudflare › Turnstile › tu sitio. La clave secreta va en el proyecto de cuentas (Authentication › Bot protection).</p>
      </div>
      <label className="flex items-start gap-2 text-sm text-tinta">
        <input type="checkbox" className="mt-1" checked={!!c.google} onChange={(e) => setC((x) => ({ ...x, google: e.target.checked }))} />
        <span><span className="font-semibold">Ofrecer «Entrar con Google».</span> Enciéndelo cuando Google esté configurado en el proyecto de cuentas.</span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={guardando} onClick={() => setC({})}>Vaciar (apagar cuentas)</Button>
        <Button disabled={guardando} onClick={guardar}>{guardando && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar</Button>
      </div>
    </section>
  )
}
