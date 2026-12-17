'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { calcularPagoDia, horasPagarPorFecha, esDomingoOFestivo } from '@/lib/festivos-colombia'
import { Sun } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { confirmar } from '@/components/ui/confirmar'
import { useNavegacion } from '@/lib/navegacion'

interface Empleado {
  id: string
  nombre_completo: string
  salario_base: number | null
}

interface NominaNuevaFormProps {
  empleados: Empleado[]
  inicial: {
    empleado_id: string
    fecha: string
    horas_trabajadas: number | null
    salario_base: number | null
  }
}

export function NominaNuevaForm({ empleados, inicial }: NominaNuevaFormProps) {
  const supabase = createClient()
  const { volver } = useNavegacion()

  const [empleadoId, setEmpleadoId] = useState(inicial.empleado_id)
  const [fecha, setFecha] = useState(inicial.fecha)
  const [horasTrabajadas, setHorasTrabajadas] = useState<number>(
    inicial.horas_trabajadas ?? horasPagarPorFecha(inicial.fecha)
  )
  const [salarioBase, setSalarioBase] = useState<number>(inicial.salario_base ?? 0)
  const [bonificaciones, setBonificaciones] = useState(0)
  const [conceptoBonificacion, setConceptoBonificacion] = useState('')
  const [deducciones, setDeducciones] = useState(0)
  const [conceptoDeduccion, setConceptoDeduccion] = useState('')
  const [metodoPago, setMetodoPago] = useState('efectivo')
  const [notas, setNotas] = useState('')
  const [saving, setSaving] = useState(false)

  // Cuando cambia el empleado, cargar su salario base
  useEffect(() => {
    const emp = empleados.find(e => e.id === empleadoId)
    if (emp?.salario_base) setSalarioBase(Number(emp.salario_base))
  }, [empleadoId, empleados])

  // Cuando cambia la fecha, actualizar horas estándar
  useEffect(() => {
    if (!inicial.horas_trabajadas) {
      setHorasTrabajadas(horasPagarPorFecha(fecha))
    }
  }, [fecha])

  const horasEstandar = horasPagarPorFecha(fecha)
  const esFestivo = esDomingoOFestivo(fecha)
  const pagoDia = calcularPagoDia(salarioBase, fecha, horasTrabajadas)
  const totalPago = pagoDia + bonificaciones - deducciones

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!empleadoId) { toast.error('Selecciona un empleado'); return }
    if (!fecha) { toast.error('La fecha es obligatoria'); return }
    if (salarioBase <= 0) { toast.error('El salario base debe ser mayor a 0'); return }
    if (bonificaciones > 0 && !conceptoBonificacion.trim()) { toast.error('Escribe el motivo de la bonificación'); return }
    if (deducciones > 0 && !conceptoDeduccion.trim()) { toast.error('Escribe el motivo de la deducción'); return }
    if (totalPago < 0) { toast.error('La deducción no puede ser mayor que el pago'); return }
    const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`
    const nombre = empleados.find(e => e.id === empleadoId)?.nombre_completo ?? 'el empleado'
    const ok = await confirmar({
      titulo: `¿Registrar el pago a ${nombre}?`,
      mensaje: `Nómina del ${fecha}. El dinero sale del medio elegido.`,
      detalle: [
        { etiqueta: 'Pago del día', valor: pesos(pagoDia) },
        ...(bonificaciones > 0 ? [{ etiqueta: `Bono: ${conceptoBonificacion}`, valor: `+${pesos(bonificaciones)}` }] : []),
        ...(deducciones > 0 ? [{ etiqueta: `Deducción: ${conceptoDeduccion}`, valor: `−${pesos(deducciones)}` }] : []),
        { etiqueta: 'Total a pagar', valor: pesos(totalPago), fuerte: true },
      ],
      textoConfirmar: `Pagar ${pesos(totalPago)}`,
    })
    if (!ok) return
    setSaving(true)
    try {
      const { error } = await supabase.rpc('registrar_nomina', {
        p_empleado_id: empleadoId,
        p_fecha: fecha,
        p_horas_trabajadas: horasTrabajadas,
        p_salario_base: pagoDia,
        p_bonificaciones: bonificaciones,
        p_concepto_bonificacion: conceptoBonificacion || undefined,
        p_deducciones: deducciones,
        p_concepto_deduccion: conceptoDeduccion || undefined,
        p_metodo_pago: metodoPago,
        p_notas: notas || undefined,
      })
      if (error) throw error
      toast.success(`Nómina de ${empleados.find(e => e.id === empleadoId)?.nombre_completo ?? 'empleado'} registrada`, { description: `$${Math.round(totalPago).toLocaleString('es-CO')} del ${fecha}.` })
      volver('/dashboard/empleados/nomina', { refrescar: true })
    } catch (err: any) {
      toast.error('No se pudo completar la acción', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const inputCls = 'h-12 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25'
  const labelCls = 'text-sm font-semibold text-suave'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label className={labelCls}>Empleado *</Label>
        <Select
          items={empleados.map(e => ({ value: e.id, label: e.nombre_completo }))}
          onValueChange={v => v && setEmpleadoId(v)}
          value={empleadoId}
        >
          <SelectTrigger aria-label="Empleado" className="h-12 w-full border-linea-fuerte bg-superficie text-[16px] text-tinta"><SelectValue placeholder="Selecciona empleado" /></SelectTrigger>
          <SelectContent>
            {empleados.map(e => (
              <SelectItem key={e.id} value={e.id}>{e.nombre_completo}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="fecha" className={labelCls}>Fecha *</Label>
          <Input
            id="fecha"
            type="date"
            className={inputCls}
            value={fecha}
            onChange={e => setFecha(e.target.value)}
          />
          {esFestivo && (
            <p className="flex items-center gap-1 text-xs text-brand-yellow">
              <Sun className="h-3.5 w-3.5" /> Domingo o festivo — jornada {horasEstandar}h pagadas
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="horas" className={labelCls}>Horas trabajadas</Label>
          <Input
            id="horas"
            type="number"
            step="0.5"
            min="0"
            max={horasEstandar}
            className={inputCls}
            value={horasTrabajadas}
            onChange={e => setHorasTrabajadas(parseFloat(e.target.value) || 0)}
          />
          <p className="text-xs text-steel-500">Máx: {horasEstandar}h este día</p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="salario_base" className={labelCls}>Salario base diario</Label>
        <Input
          id="salario_base"
          type="number"
          className={inputCls}
          value={salarioBase || ''}
          onChange={e => setSalarioBase(parseFloat(e.target.value) || 0)}
        />
      </div>

      {/* Resumen de pago */}
      <div className="space-y-1 rounded-2xl border border-linea bg-superficie-2 p-3 text-sm">
        <div className="flex justify-between">
          <span className="text-steel-300">
            Pago por {horasTrabajadas}h
            {horasTrabajadas < horasEstandar ? ` (${horasTrabajadas}/${horasEstandar}h)` : ' (completo)'}
          </span>
          <span className="text-tinta">${pagoDia.toLocaleString('es-CO')}</span>
        </div>
        {bonificaciones > 0 && (
          <div className="flex justify-between text-emerald-400">
            <span>Bonificación</span>
            <span>+${bonificaciones.toLocaleString('es-CO')}</span>
          </div>
        )}
        {deducciones > 0 && (
          <div className="flex justify-between text-sale">
            <span>Deducciones</span>
            <span>-${deducciones.toLocaleString('es-CO')}</span>
          </div>
        )}
        <div className="mt-1 flex justify-between border-t border-linea pt-1 font-bold text-tinta">
          <span>Total a pagar</span>
          <span className="font-display text-brand-yellow">${totalPago.toLocaleString('es-CO')}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="bonif" className={labelCls}>Bonificación</Label>
          <Input
            id="bonif"
            type="number"
            className={inputCls}
            value={bonificaciones || ''}
            onChange={e => setBonificaciones(parseFloat(e.target.value) || 0)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="deduc" className={labelCls}>Deducción</Label>
          <Input
            id="deduc"
            type="number"
            className={inputCls}
            value={deducciones || ''}
            onChange={e => setDeducciones(parseFloat(e.target.value) || 0)}
          />
        </div>
      </div>

      {bonificaciones > 0 && (
        <div className="space-y-2">
          <Label htmlFor="concepto_bonif" className={labelCls}>Concepto de bonificación</Label>
          <Input
            id="concepto_bonif"
            className={inputCls}
            value={conceptoBonificacion}
            onChange={e => setConceptoBonificacion(e.target.value)}
            placeholder="Ej: Horas extras, comisión…"
          />
        </div>
      )}

      {deducciones > 0 && (
        <div className="space-y-2">
          <Label htmlFor="concepto_deduc" className={labelCls}>Concepto de deducción</Label>
          <Input
            id="concepto_deduc"
            className={inputCls}
            value={conceptoDeduccion}
            onChange={e => setConceptoDeduccion(e.target.value)}
            placeholder="Ej: Préstamo, adelanto…"
          />
        </div>
      )}

      <div className="space-y-2">
        <Label className={labelCls}>Método de pago</Label>
        <Select
          items={[
            { value: 'efectivo', label: 'Efectivo (caja menor)' },
            { value: 'nequi', label: 'Nequi' },
            { value: 'daviplata', label: 'Daviplata' },
          ]}
          onValueChange={v => v && setMetodoPago(v)}
          value={metodoPago}
        >
          <SelectTrigger aria-label="Método de pago" className="h-12 w-full border-linea-fuerte bg-superficie text-[16px] text-tinta"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="efectivo">Efectivo (caja menor)</SelectItem>
            <SelectItem value="nequi">Nequi</SelectItem>
            <SelectItem value="daviplata">Daviplata</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notas" className={labelCls}>Notas</Label>
        <Textarea
          id="notas"
          className="border-linea bg-superficie-2 text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25"
          value={notas}
          onChange={e => setNotas(e.target.value)}
          rows={2}
          placeholder="Observaciones opcionales"
        />
      </div>

      <div className="sticky bottom-[var(--abajo-nav,0px)] z-10 -mx-4 bg-gradient-to-t from-fondo via-fondo/95 to-transparent px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5 md:-mx-6 md:px-6 lg:static lg:mx-0 lg:bg-none lg:p-0">
<Button type="submit" disabled={saving} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
        {saving ? 'Registrando…' : `Pagar $${totalPago.toLocaleString('es-CO')}`}
      </Button>
</div>
    </form>
  )
}