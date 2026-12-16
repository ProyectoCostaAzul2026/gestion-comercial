'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ExternalLink, LocateFixed, MapPin, Plus, Store, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/lib/avisos'
import type { Json } from '@/lib/supabase/database.types'
import {
  enlaceMapa, leerHorario, leerPunto, leerZonas, puntoDeTexto, revisarConfiguracion, textoHorario, textoPunto,
  type Franja, type HorarioWeb, type ZonaDomicilio,
} from '@/lib/tienda-web'

export interface ConfigTiendaWeb {
  id: string | null
  web_url: string | null
  web_horario: unknown
  web_domicilios: unknown
}

interface Dia { abierto: boolean; abre: string; cierra: string }
interface FilaZona { hasta_km: string; costo: string; minimo: string }

// Horario que dio el dueño el 16 de diciembre: se propone mientras no haya uno guardado.
const PROPUESTO: HorarioWeb = {
  lunes_sabado: { abre: '08:00', cierra: '19:00' },
  domingo_festivo: { abre: '09:00', cierra: '17:00' },
}

const aDia = (f: Franja | null, respaldo: Franja): Dia =>
  f ? { abierto: true, ...f } : { abierto: false, ...respaldo }
const aFranja = (d: Dia): Franja | null => (d.abierto ? { abre: d.abre, cierra: d.cierra } : null)

/**
 * ubicacion: lo guardado en configuracion_negocio.web_ubicacion. undefined quiere decir que la columna aún no existe
 * en la base (migración sin aplicar): entonces el campo no sale y no se intenta guardar.
 */
export function TiendaWebConfig({ config, ubicacion }: { config: ConfigTiendaWeb | null; ubicacion?: unknown }) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  const guardado = leerHorario(config?.web_horario)
  const base = guardado ?? PROPUESTO
  const [url, setUrl] = useState(config?.web_url ?? '')
  const [semana, setSemana] = useState<Dia>(aDia(base.lunes_sabado, PROPUESTO.lunes_sabado!))
  const [domingo, setDomingo] = useState<Dia>(aDia(base.domingo_festivo, PROPUESTO.domingo_festivo!))
  const [zonas, setZonas] = useState<FilaZona[]>(() =>
    leerZonas(config?.web_domicilios).map(z => ({
      hasta_km: String(z.hasta_km), costo: String(z.costo), minimo: String(z.minimo),
    })),
  )
  const conUbicacion = ubicacion !== undefined
  const puntoGuardado = leerPunto(ubicacion)
  const [punto, setPunto] = useState(puntoGuardado ? textoPunto(puntoGuardado) : '')
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const urlGuardada = config?.web_url ?? ''

  function usarUbicacionActual() {
    if (!('geolocation' in navigator)) {
      toast.error('Este navegador no deja leer la ubicación. Pega las coordenadas desde Google Maps.')
      return
    }
    setBuscando(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setBuscando(false)
        const p = puntoDeTexto(`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`)
        if (p) setPunto(textoPunto(p))
        if (pos.coords.accuracy > 100) {
          toast.warning(`La ubicación tiene un margen de unos ${Math.round(pos.coords.accuracy)} m`, {
            description: 'Si no es exacta, pega las coordenadas del local desde Google Maps.',
          })
        }
      },
      () => {
        setBuscando(false)
        toast.error('No se pudo leer la ubicación', {
          description: 'Revisa el permiso de ubicación del navegador o pega las coordenadas desde Google Maps.',
        })
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  function cambiarZona(i: number, campo: keyof FilaZona, valor: string) {
    setZonas(zs => zs.map((z, j) => (j === i ? { ...z, [campo]: valor } : z)))
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!config?.id) {
      toast.error('Primero guarda los datos del negocio en Configuración')
      return
    }
    const limpia = url.trim()
    const horario: HorarioWeb = { lunes_sabado: aFranja(semana), domingo_festivo: aFranja(domingo) }
    const lista: ZonaDomicilio[] = zonas.map(z => ({
      hasta_km: Number(z.hasta_km.replace(',', '.')),
      costo: Number(z.costo.replace(/\D/g, '')),
      minimo: Number(z.minimo.replace(/\D/g, '')),
    }))
    const problema = revisarConfiguracion(limpia, horario, lista)
    if (problema) {
      toast.error(problema)
      return
    }
    const sinHorario = !horario.lunes_sabado && !horario.domingo_festivo
    const textoUbicacion = punto.trim()
    const puntoNuevo = textoUbicacion ? puntoDeTexto(textoUbicacion) : null
    if (conUbicacion && textoUbicacion && !puntoNuevo) {
      toast.error('Revisa la ubicación del local: deben ser dos números con punto, como 4.711000, -74.072100.')
      return
    }
    setGuardando(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('configuracion_negocio')
      .update({
        web_url: limpia || null,
        web_horario: sinHorario ? null : (horario as unknown as Json),
        web_domicilios: lista as unknown as Json,
        horario_atencion: sinHorario ? null : textoHorario(horario),
        ...(conUbicacion ? { web_ubicacion: puntoNuevo as unknown as Json } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', config.id)
    setGuardando(false)
    if (error) {
      toast.error('No se guardó la configuración', { description: error.message })
      return
    }
    toast.success('Configuración de la tienda guardada')
    iniciar(() => router.refresh())
  }

  const campo = 'h-11 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue'
  const etiqueta = 'text-sm font-semibold text-suave'

  return (
    <section aria-labelledby="tienda-titulo" className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="tienda-titulo" className="flex items-center gap-2 text-lg font-bold text-tinta">
            <Store className="h-5 w-5" aria-hidden /> Tienda en línea
          </h2>
          <p className="text-sm text-suave">Horario, domicilios y dirección que usa la página.</p>
        </div>
        {urlGuardada ? (
          <a href={urlGuardada} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-accion px-4 font-bold text-sobre-accion hover:brightness-105">
            Abrir la tienda <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        ) : (
          <p className="text-sm text-suave">Escribe la dirección de la tienda abajo para tener el botón.</p>
        )}
      </div>

      <details className="group rounded-xl border border-linea bg-superficie-2 open:pb-4">
        <summary className="cursor-pointer list-none px-4 py-3 font-semibold text-tinta">
          Configuración de la tienda
        </summary>
        <form onSubmit={guardar} className="space-y-5 px-4">
          <div className="space-y-2">
            <Label htmlFor="web_url" className={etiqueta}>Dirección de la tienda</Label>
            <Input id="web_url" type="url" inputMode="url" autoComplete="off" spellCheck={false} className={campo}
              value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" />
            <p className="text-xs text-suave">Es la que abre el botón. No se muestra en la página.</p>
          </div>

          <fieldset className="space-y-3">
            <legend className="mb-1 font-bold text-tinta">Horario de atención</legend>
            {!guardado && (
              <p className="text-xs text-suave">
                Aún no hay horario guardado: la página no muestra horario hasta que lo guardes. Te propongo el que nos diste.
              </p>
            )}
            <FilaDia nombre="Lunes a sábado" id="ls" dia={semana} onCambio={setSemana} campo={campo} />
            <FilaDia nombre="Domingos y festivos" id="df" dia={domingo} onCambio={setDomingo} campo={campo} />
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-1 font-bold text-tinta">Domicilios</legend>
            <p className="text-xs text-suave">
              De la zona más cercana a la más lejana. Sin zonas, la página solo ofrece recoger en el local. Más allá de la
              última zona no hay domicilio.
            </p>
            {zonas.map((z, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor={`km-${i}`} className="text-xs text-suave">Hasta (km)</Label>
                  <Input id={`km-${i}`} inputMode="decimal" className={campo} value={z.hasta_km}
                    onChange={e => cambiarZona(i, 'hasta_km', e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`costo-${i}`} className="text-xs text-suave">Costo ($)</Label>
                  <Input id={`costo-${i}`} inputMode="numeric" className={campo} value={z.costo}
                    onChange={e => cambiarZona(i, 'costo', e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`min-${i}`} className="text-xs text-suave">Pedido mínimo ($)</Label>
                  <Input id={`min-${i}`} inputMode="numeric" className={campo} value={z.minimo}
                    onChange={e => cambiarZona(i, 'minimo', e.target.value)} />
                </div>
                <Button type="button" variant="ghost" aria-label={`Quitar la zona ${i + 1}`} className="h-11 w-11"
                  onClick={() => setZonas(zs => zs.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" className="h-10"
              onClick={() => setZonas(zs => [...zs, { hasta_km: '', costo: '', minimo: '' }])}>
              <Plus className="h-4 w-4" aria-hidden /> Agregar zona
            </Button>
          </fieldset>

          {conUbicacion && (
            <fieldset className="space-y-3">
              <legend className="mb-1 font-bold text-tinta">Ubicación del local</legend>
              <p className="text-xs text-suave">
                Con ella la página mide la distancia hasta el cliente que comparte su ubicación y le asigna la zona y el
                costo del domicilio. Sin ella, el cliente elige la zona a mano.
              </p>
              <div className="space-y-1">
                <Label htmlFor="web_ubicacion" className="text-xs text-suave">Coordenadas (latitud, longitud)</Label>
                <Input id="web_ubicacion" inputMode="decimal" autoComplete="off" spellCheck={false} className={campo}
                  value={punto} onChange={e => setPunto(e.target.value)} placeholder="4.711000, -74.072100" />
              </div>
              <p className="text-xs text-suave">
                En Google Maps, mantén presionado el local y copia los números que aparecen. También puedes pegar el
                enlace del lugar si trae las coordenadas.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="h-10" disabled={buscando} onClick={usarUbicacionActual}>
                  <LocateFixed className="h-4 w-4" aria-hidden />
                  {buscando ? 'Buscando…' : 'Usar mi ubicación actual'}
                </Button>
                {puntoDeTexto(punto) && (
                  <a href={enlaceMapa(puntoDeTexto(punto)!)} target="_blank" rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-linea px-3 text-sm font-semibold text-tinta hover:bg-superficie">
                    <MapPin className="h-4 w-4" aria-hidden /> Ver en el mapa
                  </a>
                )}
              </div>
              <p className="text-xs text-suave">Usa “Usar mi ubicación actual” solo si estás en el local.</p>
            </fieldset>
          )}

          <Button type="submit" disabled={guardando}
            className="h-12 w-full rounded-xl bg-accion text-base font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
            {guardando ? 'Guardando…' : 'Guardar configuración de la tienda'}
          </Button>
        </form>
      </details>
    </section>
  )
}

function FilaDia({ nombre, id, dia, onCambio, campo }: {
  nombre: string
  id: string
  dia: Dia
  onCambio: (d: Dia) => void
  campo: string
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex min-w-44 items-center gap-2 pb-2.5 text-sm font-semibold text-tinta">
        <Switch checked={dia.abierto} onCheckedChange={v => onCambio({ ...dia, abierto: v })} />
        {nombre}
      </label>
      {dia.abierto ? (
        <>
          <div className="space-y-1">
            <Label htmlFor={`${id}-abre`} className="text-xs text-suave">Abre</Label>
            <Input id={`${id}-abre`} type="time" className={`${campo} w-32`} value={dia.abre}
              onChange={e => onCambio({ ...dia, abre: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-cierra`} className="text-xs text-suave">Cierra</Label>
            <Input id={`${id}-cierra`} type="time" className={`${campo} w-32`} value={dia.cierra}
              onChange={e => onCambio({ ...dia, cierra: e.target.value })} />
          </div>
        </>
      ) : (
        <p className="pb-2.5 text-sm text-suave">Cerrado</p>
      )}
    </div>
  )
}
