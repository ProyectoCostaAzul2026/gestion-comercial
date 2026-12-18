'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/avisos'
import { useNavegacion } from '@/lib/navegacion'
import { confirmar } from '@/components/ui/confirmar'
import { MUNICIPIOS, RESPONSABILIDADES, TIPOS_DOCUMENTO, digitoVerificacion, separarNit } from '@/lib/facturacion/documento'

interface ClienteFormState {
  nombre: string
  telefono: string
  email: string
  nit_cc: string
  direccion: string
  notas: string
  tipo_documento: string
  dv: string
  tipo_persona: string
  responsabilidad_fiscal: string
  municipio_codigo: string
}

/** Datos para la factura electrónica (columnas de la migración factura_electronica_emision) */
export interface DatosFiscalesCliente {
  tipo_documento: string | null
  dv: string | null
  tipo_persona: string | null
  responsabilidad_fiscal: string | null
  municipio_codigo: string | null
}

export interface ClienteExistente extends Partial<DatosFiscalesCliente> {
  /** Autorización de datos (migración legal_tienda_y_sistema) */
  autoriza_datos_en?: string | null
  id: string
  nombre: string
  telefono: string | null
  email: string | null
  nit_cc: string | null
  direccion: string | null
  notas: string | null
}

interface ClienteFormProps {
  cliente?: ClienteExistente
  onSuccess?: () => void
  /** La base ya tiene los datos fiscales (migración factura_electronica_emision) */
  conDatosFiscales?: boolean
  /** La base ya guarda la autorización de datos (migración legal_tienda_y_sistema) */
  conAutorizacion?: boolean
}

function estadoInicial(cliente?: ClienteExistente): ClienteFormState {
  if (!cliente) {
    return { nombre: '', telefono: '', email: '', nit_cc: '', direccion: '', notas: '', tipo_documento: '13', dv: '', tipo_persona: 'natural', responsabilidad_fiscal: 'R-99-PN', municipio_codigo: '11001' }
  }
  return {
    nombre: cliente.nombre,
    telefono: cliente.telefono ?? '',
    email: cliente.email ?? '',
    nit_cc: cliente.nit_cc ?? '',
    direccion: cliente.direccion ?? '',
    notas: cliente.notas ?? '',
    tipo_documento: cliente.tipo_documento ?? '13',
    dv: cliente.dv ?? '',
    tipo_persona: cliente.tipo_persona ?? 'natural',
    responsabilidad_fiscal: cliente.responsabilidad_fiscal ?? 'R-99-PN',
    municipio_codigo: cliente.municipio_codigo ?? '',
  }
}

export function ClienteForm({ cliente, onSuccess, conDatosFiscales = false, conAutorizacion = false }: ClienteFormProps) {
  const esEdicion = !!cliente
  const supabase = createClient()
  const { volver } = useNavegacion()
  const [form, setForm] = useState<ClienteFormState>(estadoInicial(cliente))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Ley 1581: el cliente autoriza el tratamiento de sus datos; la fecha y quién la tomó los pone la base
  const [autoriza, setAutoriza] = useState(!!cliente?.autoriza_datos_en)
  const [isDesactivando, setIsDesactivando] = useState(false)

  const handleChange = (field: keyof ClienteFormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
  }

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {}
    if (!form.nombre.trim()) newErrors.nombre = 'El nombre es obligatorio'
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      newErrors.email = 'Ingresa un correo válido'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setIsSubmitting(true)
    try {
      const datos = {
        nombre: form.nombre,
        telefono: form.telefono || null,
        email: form.email || null,
        nit_cc: form.nit_cc || null,
        direccion: form.direccion || null,
        notas: form.notas || null,
        ...(conAutorizacion ? {
          autoriza_datos_en: autoriza ? (cliente?.autoriza_datos_en ?? new Date().toISOString()) : null,
          autoriza_datos_canal: autoriza ? 'mostrador' : null,
        } : {}),
        ...(conDatosFiscales ? {
          tipo_documento: form.tipo_documento,
          dv: form.tipo_documento === '31' ? (form.dv || separarNit(form.nit_cc).dv || (separarNit(form.nit_cc).numero ? digitoVerificacion(separarNit(form.nit_cc).numero) : null)) : null,
          tipo_persona: form.tipo_persona,
          responsabilidad_fiscal: form.responsabilidad_fiscal,
          municipio_codigo: /^\d{5}$/.test(form.municipio_codigo) ? form.municipio_codigo : null,
        } : {}),
      }

      if (esEdicion) {
        const { error } = await supabase.from('clientes').update(datos).eq('id', cliente.id)
        if (error) throw error
        toast.success('Cliente actualizado')
      } else {
        const { error } = await supabase.from('clientes').insert({ ...datos, activo: true, es_cliente_generico: false })
        if (error) throw error
        toast.success('Cliente creado')
      }

      volver('/dashboard/clientes', { refrescar: true })
      onSuccess?.()
    } catch (err: any) {
      toast.error('No se pudo guardar', { description: err.message })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDesactivar = async () => {
    if (!cliente) return
    const confirmado = await confirmar({ titulo: `¿Desactivar a "${cliente.nombre}"?`, mensaje: 'Deja de aparecer al buscar clientes en Ventas. Su historial y sus créditos se conservan.', tono: 'peligro', textoConfirmar: 'Desactivar' })
    if (!confirmado) return
    setIsDesactivando(true)
    const { error } = await supabase.from('clientes').update({ activo: false }).eq('id', cliente.id)
    setIsDesactivando(false)
    if (error) {
      toast.error('No se pudo desactivar', { description: error.message })
      return
    }
    toast.success('Cliente desactivado')
    volver('/dashboard/clientes', { refrescar: true })
  }

  const inputCls = 'h-12 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25'
  const labelCls = 'text-sm font-semibold text-suave'
  const selectCls = 'h-12 w-full rounded-lg border border-linea-fuerte bg-superficie px-3 text-[16px] text-tinta focus:border-accion focus:ring-3 focus:ring-accion/25'

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="nombre" className={labelCls}>Nombre *</Label>
        <Input id="nombre" className={inputCls} value={form.nombre} onChange={(e) => handleChange('nombre', e.target.value)} />
        {errors.nombre && <p className="text-xs text-sale">{errors.nombre}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="telefono" className={labelCls}>Teléfono</Label>
          <Input id="telefono" className={inputCls} value={form.telefono} onChange={(e) => handleChange('telefono', e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email" className={labelCls}>Email</Label>
          <Input id="email" type="email" className={inputCls} value={form.email} onChange={(e) => handleChange('email', e.target.value)} />
          {errors.email && <p className="text-xs text-sale">{errors.email}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="nit_cc" className={labelCls}>NIT / CC</Label>
        <Input id="nit_cc" className={inputCls} value={form.nit_cc} onChange={(e) => handleChange('nit_cc', e.target.value)} />
      </div>

      {conAutorizacion && (
        <div className="space-y-1 rounded-xl bg-superficie-2 p-3">
          <label className="flex items-start gap-2 text-sm text-tinta">
            <input type="checkbox" className="mt-1" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} />
            <span>El cliente autorizó el tratamiento de sus datos personales: se le contó para qué los usamos y cuáles son sus derechos (Ley 1581 de 2012).</span>
          </label>
          <p className="pl-6 text-xs text-tenue">
            {cliente?.autoriza_datos_en ? `Autorizó el ${new Date(cliente.autoriza_datos_en).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}. Si la revoca, quita la marca.` : 'Sin autorización no guardes más datos que el nombre.'}{' '}
            <a href="/dashboard/legal#aviso-clientes" className="text-enlace underline">Aviso para leerle al cliente</a>
          </p>
        </div>
      )}

      {conDatosFiscales && (
        <fieldset className="space-y-3 rounded-xl border border-linea p-3">
          <legend className="px-1 text-sm font-semibold text-suave">Para la factura electrónica</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="tipo_documento" className={labelCls}>Tipo de documento</Label>
              <select id="tipo_documento" className={selectCls} value={form.tipo_documento} onChange={(e) => handleChange('tipo_documento', e.target.value)}>
                {TIPOS_DOCUMENTO.map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
              </select>
            </div>
            {form.tipo_documento === '31' && (
              <div className="space-y-2">
                <Label htmlFor="dv" className={labelCls}>Dígito de verificación</Label>
                <Input id="dv" inputMode="numeric" maxLength={1} className={inputCls} value={form.dv}
                  placeholder={separarNit(form.nit_cc).numero ? digitoVerificacion(separarNit(form.nit_cc).numero) : ''}
                  onChange={(e) => handleChange('dv', e.target.value.replace(/\D/g, ''))} />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="tipo_persona" className={labelCls}>Persona</Label>
              <select id="tipo_persona" className={selectCls} value={form.tipo_persona} onChange={(e) => handleChange('tipo_persona', e.target.value)}>
                <option value="natural">Natural</option>
                <option value="juridica">Jurídica (empresa)</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="responsabilidad_fiscal" className={labelCls}>Responsabilidad fiscal</Label>
              <select id="responsabilidad_fiscal" className={selectCls} value={form.responsabilidad_fiscal} onChange={(e) => handleChange('responsabilidad_fiscal', e.target.value)}>
                {RESPONSABILIDADES.map((r) => <option key={r.codigo} value={r.codigo}>{r.nombre}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="municipio_codigo" className={labelCls}>Municipio</Label>
              <select id="municipio_codigo" className={selectCls} value={form.municipio_codigo} onChange={(e) => handleChange('municipio_codigo', e.target.value)}>
                <option value="">Sin municipio</option>
                {MUNICIPIOS.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
                {form.municipio_codigo && !MUNICIPIOS.some((m) => m.codigo === form.municipio_codigo) && <option value={form.municipio_codigo}>Código {form.municipio_codigo}</option>}
              </select>
            </div>
          </div>
          <p className="text-xs text-tenue">Solo hace falta para el cliente que pide factura. El correo de arriba es donde se le envía.</p>
        </fieldset>
      )}

      <div className="space-y-2">
        <Label htmlFor="direccion" className={labelCls}>Dirección</Label>
        <Input id="direccion" className={inputCls} value={form.direccion} onChange={(e) => handleChange('direccion', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="notas" className={labelCls}>Notas</Label>
        <Textarea id="notas" className="border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25" value={form.notas} onChange={(e) => handleChange('notas', e.target.value)} rows={3} />
      </div>

      <div className="sticky bottom-[var(--abajo-nav,0px)] z-10 -mx-4 bg-gradient-to-t from-fondo via-fondo/95 to-transparent px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5 md:-mx-6 md:px-6 lg:static lg:mx-0 lg:bg-none lg:p-0">
<Button type="submit" disabled={isSubmitting} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
        {isSubmitting ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear cliente'}
      </Button>
</div>

      {esEdicion && (
        <button
          type="button"
          disabled={isDesactivando}
          onClick={handleDesactivar}
          className={buttonVariants({ variant: 'outline', className: 'h-12 w-full border-brand-red/30 bg-brand-red/15 text-sale hover:bg-brand-red/25 hover:text-sale' })}
        >
          {isDesactivando ? 'Desactivando...' : 'Desactivar cliente'}
        </button>
      )}
    </form>
  )
}