'use client'

import { useEffect, useMemo, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

export interface DatosLlavesVenta {
  registrar: boolean
  hechaPor: string
  nombre: string
  telefono: string
  /** Productos del carrito que son modelos de llave */
  modelos: string[]
}
export const LLAVES_VACIO: DatosLlavesVenta = { registrar: true, hechaPor: '', nombre: '', telefono: '', modelos: [] }

const CAMPO = 'h-12 border-linea bg-superficie-2 text-tinta placeholder:text-tenue'
const ETIQUETA = 'text-sm font-semibold text-suave'

/**
 * En Nueva venta, cuando se vende un modelo de llave: quién la duplicó y a quién, para la garantía. Aparece sola; al
 * registrar la venta, los duplicados quedan anotados (registrar_duplicados_llave).
 */
export function LlavesEnVenta({ productos, conCliente, valor, onCambio }: {
  /** Ids de los productos del carrito (por unidad) */
  productos: string[]
  /** La venta ya tiene un cliente: no hace falta escribirlo */
  conCliente: string | null
  valor: DatosLlavesVenta
  onCambio: (cambio: Partial<DatosLlavesVenta>) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [personas, setPersonas] = useState<{ id: string; nombre: string }[]>([])
  const clave = [...new Set(productos)].sort().join(',')

  useEffect(() => {
    let vigente = true
    if (!clave) { onCambio({ modelos: [] }); return }
    // Si falta la migración garantia_llaves la consulta falla y la sección no aparece
    supabase.from('productos').select('id, producto_familias!inner(es_llave)').in('id', clave.split(',')).eq('producto_familias.es_llave', true)
      .then(({ data }) => { if (vigente) onCambio({ modelos: (data ?? []).map(p => p.id) }) })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, clave])

  const hayLlaves = valor.modelos.length > 0
  useEffect(() => {
    if (!hayLlaves || personas.length > 0) return
    let vigente = true
    Promise.all([
      supabase.from('profiles').select('id, nombre_completo').eq('activo', true).order('nombre_completo'),
      supabase.auth.getSession(),
    ]).then(([{ data }, { data: s }]) => {
      if (!vigente) return
      setPersonas((data ?? []).map(p => ({ id: p.id, nombre: p.nombre_completo })))
      if (!valor.hechaPor && s.session) onCambio({ hechaPor: s.session.user.id })
    })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, hayLlaves, personas.length])

  if (!hayLlaves) return null
  return (
    <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accion/12 text-enlace"><KeyRound className="size-5" strokeWidth={1.75} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-tinta">Duplicado de llave</h2>
          <p className="text-sm text-suave">Queda anotado para la garantía.</p>
        </div>
        <Switch checked={valor.registrar} aria-label="Anotar el duplicado para la garantía" onCheckedChange={v => onCambio({ registrar: v })} />
      </div>
      {valor.registrar && (
        <>
          <div className="space-y-1">
            <label htmlFor="llave-hecha-por" className={ETIQUETA}>Quién la hizo</label>
            <select id="llave-hecha-por" value={valor.hechaPor} onChange={e => onCambio({ hechaPor: e.target.value })} className={`w-full rounded-lg border px-3 text-base ${CAMPO}`}>
              {personas.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
          {conCliente ? (
            <p className="text-[15px] text-suave">Cliente: <span className="font-semibold text-tinta">{conCliente}</span></p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="llave-nombre" className={ETIQUETA}>Nombre del cliente</label>
                <Input id="llave-nombre" autoComplete="off" maxLength={120} placeholder="Opcional" value={valor.nombre} onChange={e => onCambio({ nombre: e.target.value })} className={CAMPO} />
              </div>
              <div className="space-y-1">
                <label htmlFor="llave-telefono" className={ETIQUETA}>Celular</label>
                <Input id="llave-telefono" type="tel" inputMode="tel" autoComplete="off" maxLength={30} placeholder="Opcional" value={valor.telefono} onChange={e => onCambio({ telefono: e.target.value })} className={CAMPO} />
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
