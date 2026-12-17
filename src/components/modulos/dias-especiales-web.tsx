'use client'

import { Vista } from './vista-tienda'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/lib/avisos'
import type { Json } from '@/lib/supabase/database.types'
import { horaLegible } from '@/lib/tienda-web'
import { LIMITES, fechaConDia, hoyBogota, leerDiasEspeciales, revisarDias, type DiaEspecial } from '@/lib/portada-web'

interface FilaDia { fecha: string; abierto: boolean; abre: string; cierra: string; nota: string }

const campo = 'h-11 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue'

/** Día siguiente al último de la lista (o mañana), para proponer la fecha de un día nuevo. */
function siguienteFecha(lista: FilaDia[]): string {
  const fechas = lista.map(d => d.fecha).filter(Boolean).sort()
  const ultima = fechas[fechas.length - 1]
  const base = ultima && ultima >= hoyBogota() ? ultima : hoyBogota()
  const d = new Date(`${base}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * Días con otro horario o cerrados (24 y 31 de diciembre, inventario, puentes). La tienda los usa para decir si el
 * local está abierto y los muestra en Contacto. Los días que ya pasaron se quitan al guardar.
 */
export function DiasEspecialesWeb({ configId, guardado }: { configId: string | null; guardado: unknown }) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  const hoy = hoyBogota()
  const [lista, setLista] = useState<FilaDia[]>(() =>
    leerDiasEspeciales(guardado).map(d => ({
      fecha: d.fecha,
      abierto: !!d.abre,
      abre: d.abre ?? '08:00',
      cierra: d.cierra ?? '14:00',
      nota: d.nota ?? '',
    })),
  )
  const [guardando, setGuardando] = useState(false)

  const cambiar = (i: number, cambios: Partial<FilaDia>) => setLista(l => l.map((d, j) => (j === i ? { ...d, ...cambios } : d)))

  async function guardar() {
    if (!configId) {
      toast.error('Primero guarda los datos del negocio en Configuración')
      return
    }
    const dias: DiaEspecial[] = lista
      .filter(d => d.fecha >= hoy)
      .map(d => ({
        fecha: d.fecha,
        abre: d.abierto ? d.abre : null,
        cierra: d.abierto ? d.cierra : null,
        nota: d.nota.trim().replace(/\s+/g, ' ').slice(0, LIMITES.nota) || null,
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
    if (lista.some(d => !d.fecha)) {
      toast.error('A uno de los días le falta la fecha')
      return
    }
    const problema = revisarDias(dias)
    if (problema) {
      toast.error(problema)
      return
    }
    setGuardando(true)
    const { error } = await createClient()
      .from('configuracion_negocio')
      .update({ web_dias_especiales: dias as unknown as Json, updated_at: new Date().toISOString() })
      .eq('id', configId)
    setGuardando(false)
    if (error) {
      toast.error('No se guardaron los días especiales', { description: error.message })
      return
    }
    setLista(l => l.filter(d => d.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)))
    toast.success('Días especiales guardados', { description: 'La tienda lo muestra en unos minutos.' })
    iniciar(() => router.refresh())
  }

  return (
    <section aria-labelledby="dias-titulo" className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
      <div>
        <h2 id="dias-titulo" className="flex items-center gap-2 text-lg font-bold text-tinta">
          <CalendarDays className="h-5 w-5" aria-hidden /> Días especiales
        </h2>
        <p className="text-sm text-suave">
          Días en que el local abre con otro horario o cierra, como el 24 y el 31 de diciembre. En esos días la tienda
          dice el horario correcto. Los días que ya pasaron se quitan solos al guardar.
        </p>
      </div>

      {lista.length > 0 && <Vista>{lista.map((d,i) => <p key={i} className="p-2 text-sm wrap-anywhere"><strong>{d.fecha}</strong> · {d.abierto ? d.abre+' – '+d.cierra : 'Cerrado'} {d.nota}</p>)}</Vista>}
      {lista.length === 0 && (
        <p className="rounded-xl border border-dashed border-linea px-3 py-4 text-center text-sm text-suave">
          No hay días especiales. La tienda usa el horario normal todos los días.
        </p>
      )}

      <ul className="space-y-3">
        {lista.map((d, i) => {
          const pasado = d.fecha && d.fecha < hoy
          return (
            <li key={i} className={`space-y-3 rounded-xl border border-linea bg-superficie-2 p-3 ${pasado ? 'border-dashed' : ''}`}>
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor={`dia-${i}`} className="text-xs text-suave">Fecha</Label>
                  <Input id={`dia-${i}`} type="date" min={hoy} className={`${campo} w-44`} value={d.fecha}
                    onChange={e => cambiar(i, { fecha: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 pb-2.5 text-sm font-semibold text-tinta">
                  <Switch checked={d.abierto} onCheckedChange={v => cambiar(i, { abierto: v })} />
                  {d.abierto ? 'Abre' : 'Cerrado'}
                </label>
                {d.abierto && (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor={`dia-${i}-abre`} className="text-xs text-suave">Abre</Label>
                      <Input id={`dia-${i}-abre`} type="time" className={`${campo} w-32`} value={d.abre}
                        onChange={e => cambiar(i, { abre: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`dia-${i}-cierra`} className="text-xs text-suave">Cierra</Label>
                      <Input id={`dia-${i}-cierra`} type="time" className={`${campo} w-32`} value={d.cierra}
                        onChange={e => cambiar(i, { cierra: e.target.value })} />
                    </div>
                  </>
                )}
                <Button type="button" variant="ghost" className="ml-auto h-11 w-11" aria-label="Quitar este día"
                  onClick={() => setLista(l => l.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`dia-${i}-nota`} className="text-xs text-suave">Nota para el cliente (opcional)</Label>
                <Input id={`dia-${i}-nota`} className={campo} maxLength={LIMITES.nota} value={d.nota}
                  onChange={e => cambiar(i, { nota: e.target.value })} placeholder="Ej.: Navidad" />
              </div>
              {d.fecha && (
                <p className="text-xs wrap-anywhere text-suave">
                  {pasado ? 'Este día ya pasó y se quitará al guardar.' : `El ${fechaConDia(d.fecha)} la tienda dirá: ${d.abierto ? `abre de ${horaLegible(d.abre)} a ${horaLegible(d.cierra)}` : 'cerrado'}${d.nota.trim() ? ` (${d.nota.trim()})` : ''}.`}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={lista.length >= LIMITES.dias}
          onClick={() => setLista(l => [...l, { fecha: siguienteFecha(l), abierto: false, abre: '08:00', cierra: '14:00', nota: '' }])}>
          <Plus className="h-4 w-4" aria-hidden /> Agregar día
        </Button>
        <Button type="button" disabled={guardando} onClick={guardar}
          className="h-11 flex-1 rounded-xl bg-accion font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
          {guardando ? 'Guardando…' : 'Guardar días especiales'}
        </Button>
      </div>
    </section>
  )
}
