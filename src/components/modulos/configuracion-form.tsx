'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/avisos'
import { CampoImagen } from '@/components/ui/campo-imagen'
import { imagenVisible, valorImagen, type ValorImagen } from '@/lib/imagenes'

interface ConfigNegocio {
  id: string
  margen_default: number | null
  nombre: string
  nit: string | null
  direccion: string | null
  telefono: string | null
  email: string | null
  ciudad: string | null
  regimen: string | null
  mensaje_pie: string | null
  logo_url: string | null
  logo_subido?: string | null
  logo_enlace?: string | null
  monto_base_caja_menor: number | null
  monto_inicial_monedas: number | null
  monto_inicial_sencillo: number | null
  max_descuento_porcentaje: number | null
  /** Datos legales para la tienda (migración legal_tienda_y_sistema) */
  razon_social?: string | null
  matricula_mercantil?: string | null
  correo_pqr?: string | null
  whatsapp_negocio: string | null
}

export function ConfiguracionForm({ config }: { config: ConfigNegocio | null }) {
  const supabase = createClient()
  const [form, setForm] = useState({
    nombre: config?.nombre ?? '',
    nit: config?.nit ?? '',
    razon_social: config?.razon_social ?? '',
    matricula_mercantil: config?.matricula_mercantil ?? '',
    correo_pqr: config?.correo_pqr ?? '',
    margen_default: config?.margen_default != null ? config.margen_default * 100 : 40,
    direccion: config?.direccion ?? '',
    telefono: config?.telefono ?? '',
    email: config?.email ?? '',
    ciudad: config?.ciudad ?? '',
    regimen: config?.regimen ?? 'Régimen Simplificado',
    mensaje_pie: config?.mensaje_pie ?? 'Gracias por su compra',
    logo_url: config?.logo_url ?? '',
    monto_base_caja_menor: config?.monto_base_caja_menor ?? 300000,
    monto_inicial_monedas: config?.monto_inicial_monedas ?? 400000,
    monto_inicial_sencillo: config?.monto_inicial_sencillo ?? 800000,
    max_descuento_porcentaje: config?.max_descuento_porcentaje != null
      ? config.max_descuento_porcentaje * 100
      : 10,
    whatsapp_negocio: config?.whatsapp_negocio ?? '',
  })
  const [saving, setSaving] = useState(false)
  // La base ya tiene los datos legales de la tienda (migración legal_tienda_y_sistema)
  const conDatosLegales = !!config && 'razon_social' in config
  // Logo subido y enlace por aparte: el subido tiene prioridad y el enlace queda de respaldo
  const [logo, setLogo] = useState<ValorImagen>(() => valorImagen(config?.logo_url, config?.logo_subido, config?.logo_enlace))

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.nombre.trim()) { toast.error('El nombre del negocio es obligatorio'); return }
    setSaving(true)
    try {
      const datos = {
        nombre: form.nombre,
        margen_default: (Number(form.margen_default) || 40) / 100,
        nit: form.nit || null,
        ...(conDatosLegales ? {
          razon_social: form.razon_social.trim() || null,
          matricula_mercantil: form.matricula_mercantil.trim() || null,
          correo_pqr: form.correo_pqr.trim() || null,
        } : {}),
        direccion: form.direccion || null,
        telefono: form.telefono || null,
        email: form.email || null,
        ciudad: form.ciudad || null,
        regimen: form.regimen || null,
        mensaje_pie: form.mensaje_pie || null,
        logo_url: imagenVisible(logo) || null,
        logo_subido: logo.subida.trim() || null,
        logo_enlace: logo.enlace.trim() || null,
        monto_base_caja_menor: Number(form.monto_base_caja_menor) || 0,
        monto_inicial_monedas: Number(form.monto_inicial_monedas) || 0,
        monto_inicial_sencillo: Number(form.monto_inicial_sencillo) || 0,
        max_descuento_porcentaje: (Number(form.max_descuento_porcentaje) || 10) / 100,
        whatsapp_negocio: form.whatsapp_negocio || null,
        updated_at: new Date().toISOString(),
      }
      const { error } = config?.id
        ? await supabase.from('configuracion_negocio').update(datos as any).eq('id', config.id)
        : await supabase.from('configuracion_negocio').insert(datos as any)
      if (error) throw error
      toast.success('Configuración guardada')
    } catch (err: any) {
      toast.error('No se pudo guardar', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const inputCls = 'h-12 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25'
  const labelCls = 'text-sm font-semibold text-suave'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="nombre" className={labelCls}>Nombre del negocio *</Label>
        <Input id="nombre" className={inputCls} value={form.nombre} onChange={e => handleChange('nombre', e.target.value)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="nit" className={labelCls}>NIT</Label>
          <Input id="nit" className={inputCls} value={form.nit} onChange={e => handleChange('nit', e.target.value)} placeholder="123456789-0" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="regimen" className={labelCls}>Régimen</Label>
          <Input id="regimen" className={inputCls} value={form.regimen} onChange={e => handleChange('regimen', e.target.value)} />
        </div>
      </div>

      {conDatosLegales && (
        <fieldset className="space-y-3 rounded-xl border border-linea p-3">
          <legend className="px-1 text-sm font-semibold text-suave">Datos legales que se publican en la tienda</legend>
          <p className="text-xs text-tenue">La ley (Ley 1480 de 2011, artículo 50) exige mostrar en la tienda el nombre o razón social, el NIT, la dirección, el teléfono y el correo del vendedor. Se toman de aquí.</p>
          <div className="space-y-2">
            <Label htmlFor="razon_social" className={labelCls}>Razón social o nombre del titular (como en el RUT)</Label>
            <Input id="razon_social" className={inputCls} value={form.razon_social} onChange={e => handleChange('razon_social', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="matricula_mercantil" className={labelCls}>Matrícula mercantil</Label>
              <Input id="matricula_mercantil" className={inputCls} value={form.matricula_mercantil} onChange={e => handleChange('matricula_mercantil', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="correo_pqr" className={labelCls}>Correo para peticiones y datos</Label>
              <Input id="correo_pqr" type="email" className={inputCls} value={form.correo_pqr} onChange={e => handleChange('correo_pqr', e.target.value)} placeholder="Si se deja vacío, el Email" />
            </div>
          </div>
        </fieldset>
      )}

      <div className="space-y-2">
        <Label htmlFor="direccion" className={labelCls}>Dirección</Label>
        <Input id="direccion" className={inputCls} value={form.direccion} onChange={e => handleChange('direccion', e.target.value)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ciudad" className={labelCls}>Ciudad</Label>
          <Input id="ciudad" className={inputCls} value={form.ciudad} onChange={e => handleChange('ciudad', e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="telefono" className={labelCls}>Teléfono</Label>
          <Input id="telefono" className={inputCls} value={form.telefono} onChange={e => handleChange('telefono', e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="email" className={labelCls}>Email</Label>
        <Input id="email" type="email" className={inputCls} value={form.email} onChange={e => handleChange('email', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="whatsapp_negocio" className={labelCls}>WhatsApp del negocio</Label>
        <Input
          id="whatsapp_negocio"
          className={inputCls}
          value={form.whatsapp_negocio}
          onChange={e => handleChange('whatsapp_negocio', e.target.value)}
          placeholder="573101234567 (con código de país, sin +)"
        />
        <p className="text-xs text-steel-500">Se usa para enviar recibos de factura electrónica</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="mensaje_pie" className={labelCls}>Mensaje al pie del recibo</Label>
        <Textarea id="mensaje_pie" className="border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25" value={form.mensaje_pie}
          onChange={e => handleChange('mensaje_pie', e.target.value)} rows={2} />
      </div>

      <CampoImagen etiqueta="Logo del negocio" carpeta="negocio" forma="logo" valor={logo} onCambio={setLogo}
        placeholderEnlace="https://ejemplo.com/logo.png" claseCampo={inputCls} claseEtiqueta={labelCls}
        ayudaEnlace="Sale en los recibos y cotizaciones. O pega el enlace de una imagen de otra web." />

      <div className="space-y-3 rounded-2xl border border-linea bg-superficie-2 p-4">
        <p className="flex items-center gap-2 text-lg font-bold text-tinta">
          Configuración de caja y descuentos
        </p>
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="monto_base_caja_menor" className={labelCls}>Base caja menor</Label>
            <Input id="monto_base_caja_menor" type="number" className="h-12 border-linea bg-superficie text-[16px] text-tinta"
              value={form.monto_base_caja_menor ?? 300000}
              onChange={e => handleChange('monto_base_caja_menor', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="monto_inicial_monedas" className={labelCls}>Monto monedas</Label>
            <Input id="monto_inicial_monedas" type="number" className="h-12 border-linea bg-superficie text-[16px] text-tinta"
              value={form.monto_inicial_monedas ?? 400000}
              onChange={e => handleChange('monto_inicial_monedas', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="monto_inicial_sencillo" className={labelCls}>Monto sencillo</Label>
            <Input id="monto_inicial_sencillo" type="number" className="h-12 border-linea bg-superficie text-[16px] text-tinta"
              value={form.monto_inicial_sencillo ?? 800000}
              onChange={e => handleChange('monto_inicial_sencillo', e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="margen_default" className={labelCls}>Margen por defecto %</Label>
            <Input id="margen_default" type="number" min={0} max={100} step={0.1} className="h-12 border-linea bg-superficie text-[16px] text-tinta"
              value={(form as any).margen_default ?? 40}
              onChange={e => handleChange('margen_default' as any, e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="max_descuento_porcentaje" className={labelCls}>Descuento máximo %</Label>
            <Input id="max_descuento_porcentaje" type="number" min={0} max={100} step={0.1} className="h-12 border-linea bg-superficie text-[16px] text-tinta"
              value={form.max_descuento_porcentaje}
              onChange={e => handleChange('max_descuento_porcentaje', e.target.value)} />
          </div>
        </div>
      </div>

      <div className="sticky bottom-[var(--abajo-nav,0px)] z-10 -mx-3 bg-gradient-to-t from-fondo via-fondo/95 to-transparent px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5 sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:bg-none lg:p-0">
<Button type="submit" disabled={saving} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
        {saving ? 'Guardando…' : 'Guardar configuración'}
      </Button>
</div>
    </form>
  )
}