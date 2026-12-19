'use client'

// Cuentas de clientes de la tienda (proyecto de Supabase aparte): datos públicos que la tienda usa para el ingreso de
// clientes. Se guardan en configuracion_negocio.cuentas_clientes y la base los copia a web.negocio.cuentas. La clave
// secreta de Turnstile, el SMTP y Google se configuran en el panel del proyecto de cuentas, nunca aquí.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Switch } from '@/components/ui/switch'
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
    <section className="space-y-5 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
      <div className="border-b border-linea pb-4">
        <h2 className="mb-1 text-lg font-bold text-tinta">Proyecto de cuentas</h2>
        {activas
          ? <p className="flex items-center gap-2 text-sm text-entra"><CheckCircle2 className="size-4" aria-hidden />Conexión configurada en Gestión</p>
          : <p className="flex items-center gap-2 text-sm text-suave"><CircleAlert className="size-4" aria-hidden />Sin conexión guardada en Gestión</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor="cc-url">Dirección del proyecto de cuentas</Label>
        <Input id="cc-url" inputMode="url" autoCapitalize="none" spellCheck={false} value={c.url ?? ''} onChange={(e) => setC((x) => ({ ...x, url: e.target.value.trim() }))} placeholder="https://xxxxxxxx.supabase.co" />
        <p className="text-xs text-tenue">Supabase › el proyecto de cuentas › Project Settings › API (no el del sistema).</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cc-clave">Clave publicable</Label>
        <Input id="cc-clave" autoCapitalize="none" spellCheck={false} value={c.clave_publicable ?? ''} onChange={(e) => setC((x) => ({ ...x, clave_publicable: e.target.value.trim() }))} placeholder="sb_publishable_..." />
        <p className="text-xs text-tenue">Usa solo la clave que empieza por sb_publishable_.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cc-turnstile">Clave de sitio de Turnstile (opcional)</Label>
        <Input id="cc-turnstile" value={c.turnstile_sitio ?? ''} onChange={(e) => setC((x) => ({ ...x, turnstile_sitio: e.target.value.trim() }))} placeholder="0x4AAAA..." />
        <p className="text-xs text-tenue">Cloudflare › Turnstile › tu sitio. La clave secreta va en el proyecto de cuentas (Authentication › Bot protection).</p>
      </div>
      <label className="flex cursor-pointer items-center gap-4 rounded-xl bg-superficie-2 p-3">
        <span className="flex-1">
          <span className="block text-sm font-semibold text-tinta">Entrar con Google</span>
          <span className="block text-sm text-suave">Actívalo cuando hayas configurado Google en el proyecto de cuentas.</span>
        </span>
        <Switch aria-label="Entrar con Google" checked={!!c.google} onCheckedChange={google => setC(x => ({ ...x, google }))} />
      </label>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button className="h-12 flex-auto" disabled={guardando} onClick={guardar}>{guardando && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar cambios</Button>
        <Button className="h-12" variant="outline" disabled={guardando} onClick={() => setC({})}>Vaciar para desactivar</Button>
      </div>
    </section>
  )
}
