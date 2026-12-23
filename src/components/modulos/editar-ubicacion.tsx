'use client'

// Lo que el administrador cambia del mapa: nombre y descripción de una ubicación, posición y medidas de un mueble, el
// punto de partida del recorrido y las fotos de los muebles (bucket privado «mapa», con enlaces que vencen).

import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { extensionDeTipo, reducirImagen, validarArchivoImagen } from '@/lib/imagenes'
import { Dialogo, PieDialogo } from '@/components/ui/dialogo'
import { Button } from '@/components/ui/button'
import { codigosDeFoto, esMueble, type Frente, type Ubicacion } from '@/lib/mapa'

const CAMPO = 'h-11 w-full rounded-xl border border-linea bg-superficie-2 px-3 text-[16px] text-tinta'
const FRENTES: Record<Frente, string> = { fachada: 'A la calle', fondo: 'Al fondo', izquierda: 'A la izquierda', derecha: 'A la derecha' }
const MEDIDAS = [['x', 'Desde la izquierda'], ['y', 'Desde la calle'], ['ancho', 'Ancho'], ['fondo', 'Fondo'], ['alto', 'Alto']] as const

export function EditarUbicacion({ ubicacion, abierto, alCambiar, onGuardado }: {
  ubicacion: Ubicacion
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  onGuardado: () => void
}) {
  const [nombre, setNombre] = useState(ubicacion.nombre)
  const [descripcion, setDescripcion] = useState(ubicacion.descripcion ?? '')
  const [medidas, setMedidas] = useState(() => Object.fromEntries(MEDIDAS.map(([k]) => [k, String(ubicacion[k] ?? '')])) as Record<(typeof MEDIDAS)[number][0], string>)
  const [frente, setFrente] = useState<Frente>(ubicacion.frente ?? 'fachada')
  const [partida, setPartida] = useState(ubicacion.es_partida)
  const [guardando, setGuardando] = useState(false)
  const conMedidas = esMueble(ubicacion) && ubicacion.x != null

  const guardar = async () => {
    if (!nombre.trim() || nombre.trim().length > 60) { toast.error('El nombre debe tener entre 1 y 60 letras'); return }
    const cambios: Partial<Ubicacion> = { nombre: nombre.trim(), descripcion: descripcion.trim() || null }
    if (conMedidas) {
      for (const [k, titulo] of MEDIDAS) {
        const n = Number(medidas[k].replace(',', '.'))
        if (!medidas[k].trim() || !Number.isFinite(n) || n < 0 || (k !== 'x' && k !== 'y' && n === 0)) { toast.error(`${titulo}: escribe la medida en metros`); return }
        cambios[k] = n
      }
      cambios.frente = frente
      cambios.es_partida = partida
    }
    setGuardando(true)
    const { data, error } = await createClient().from('ubicaciones').update(cambios).eq('id', ubicacion.id).select('id')
    setGuardando(false)
    if (error || !data?.length) { toast.error('No se pudo guardar', { description: error?.message ?? 'Solo un administrador cambia el mapa.' }); return }
    toast.success('Ubicación guardada')
    alCambiar(false)
    onGuardado()
  }

  return (
    <Dialogo abierto={abierto} alCambiar={alCambiar} titulo={`Editar ${ubicacion.codigo}`} descripcion="El código no cambia: es el que está en los productos y en las etiquetas.">
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-tinta">Nombre
          <input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={60} className={`${CAMPO} mt-1 font-normal`} />
        </label>
        <label className="block text-sm font-semibold text-tinta">Descripción
          <textarea value={descripcion} onChange={e => setDescripcion(e.target.value)} maxLength={300} rows={2} className={`${CAMPO} mt-1 h-auto py-2 font-normal`} />
        </label>
        {conMedidas && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {MEDIDAS.map(([k, titulo]) => (
                <label key={k} className="text-sm font-semibold text-tinta">{titulo} (m)
                  <input value={medidas[k]} inputMode="decimal" onChange={e => setMedidas(m => ({ ...m, [k]: e.target.value }))} className={`${CAMPO} mt-1 font-normal`} />
                </label>
              ))}
              <label className="text-sm font-semibold text-tinta">Mira hacia
                <select value={frente} onChange={e => setFrente(e.target.value as Frente)} className={`${CAMPO} mt-1 font-normal`}>
                  {Object.entries(FRENTES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </label>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-[15px] text-tinta">
              <input type="checkbox" checked={partida} onChange={e => setPartida(e.target.checked)} className="size-5 accent-[var(--accion)]" />
              Los recorridos salen de aquí
            </label>
          </>
        )}
        <PieDialogo>
          <Button type="button" variant="outline" onClick={() => alCambiar(false)}>Cancelar</Button>
          <Button type="button" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
        </PieDialogo>
      </div>
    </Dialogo>
  )
}

/** Foto del mueble, con un enlace que vence en una hora */
export function FotoMueble({ mueble }: { mueble: Ubicacion }) {
  const [enlace, setEnlace] = useState<{ foto: string; url: string } | null>(null)
  const foto = mueble.foto
  useEffect(() => {
    if (!foto) return
    let vigente = true
    createClient().storage.from('mapa').createSignedUrl(foto, 3600).then(({ data }) => { if (vigente && data) setEnlace({ foto, url: data.signedUrl }) })
    return () => { vigente = false }
  }, [foto])
  if (!foto || enlace?.foto !== foto) return null
  return (
    <a href={enlace.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-superficie-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- enlace firmado y privado: no pasa por el optimizador */}
      <img src={enlace.url} alt={`Foto de ${mueble.nombre}`} className="max-h-72 w-full object-contain" />
    </a>
  )
}

/**
 * Subir fotos de muebles. Con `mueble`, una foto para ese; sin él, muchas a la vez: el nombre del archivo dice de qué
 * muebles es (0157_ALM-B-E01_ALM-B-E02.jpg). Si un mueble sale en varias, queda la que menos muebles muestra.
 */
export function SubirFotosMapa({ mueble, ubicaciones, onGuardado }: { mueble?: Ubicacion; ubicaciones: Ubicacion[]; onGuardado: () => void }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [avance, setAvance] = useState<string | null>(null)

  const subir = async (archivos: File[]) => {
    const porCodigo = new Map(ubicaciones.filter(esMueble).map(u => [u.codigo, u]))
    const trabajos = archivos
      .map(a => ({ archivo: a, muebles: mueble ? [mueble] : codigosDeFoto(a.name).map(c => porCodigo.get(c)).filter((u): u is Ubicacion => !!u) }))
      .filter(t => t.muebles.length > 0 && !validarArchivoImagen(t.archivo))
      .sort((a, b) => a.muebles.length - b.muebles.length)
    const puestas = new Set<string>()
    const supabase = createClient()
    let fallas = 0
    for (const [i, t] of trabajos.entries()) {
      const faltan = t.muebles.filter(m => !puestas.has(m.id))
      if (faltan.length === 0) continue
      setAvance(`${i + 1} de ${trabajos.length}`)
      try {
        const r = await reducirImagen(t.archivo, { lado: 1400, calidad: 0.78, transparencia: false })
        const ruta = `muebles/${faltan[0].codigo}-${crypto.randomUUID().slice(0, 8)}.${extensionDeTipo(r.tipo)}`
        const { error } = await supabase.storage.from('mapa').upload(ruta, r.blob, { contentType: r.tipo })
        if (error) throw error
        const guardada = await supabase.from('ubicaciones').update({ foto: ruta }).in('id', faltan.map(m => m.id)).select('id')
        if (guardada.error || !guardada.data?.length) throw guardada.error ?? new Error('Sin permiso')
        const viejas = [...new Set(faltan.map(m => m.foto).filter((f): f is string => !!f))]
          .filter(f => !ubicaciones.some(u => u.foto === f && !faltan.some(m => m.id === u.id)))
        if (viejas.length) await supabase.storage.from('mapa').remove(viejas)
        faltan.forEach(m => puestas.add(m.id))
      } catch { fallas++ }
    }
    setAvance(null)
    if (entrada.current) entrada.current.value = ''
    if (puestas.size) toast.success(`${puestas.size} mueble${puestas.size === 1 ? '' : 's'} con foto`, { description: fallas ? `${fallas} foto${fallas === 1 ? '' : 's'} no se pudo subir.` : undefined })
    else toast.error('No se subió ninguna foto', { description: mueble ? 'Prueba con una foto JPG o PNG.' : 'El nombre de cada archivo debe traer el código del mueble, por ejemplo ALM-B-E01.jpg.' })
    if (puestas.size) onGuardado()
  }

  return (
    <>
      <input ref={entrada} type="file" accept="image/*" multiple={!mueble} className="sr-only" tabIndex={-1} aria-hidden onChange={e => subir([...(e.target.files ?? [])])} />
      <button type="button" disabled={!!avance} onClick={() => entrada.current?.click()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 px-3 text-[15px] font-semibold text-tinta disabled:opacity-70">
        {avance ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Camera className="size-4" aria-hidden />}
        {avance ? `Subiendo ${avance}` : mueble ? (mueble.foto ? 'Cambiar la foto' : 'Agregar una foto') : 'Subir fotos de los muebles'}
      </button>
    </>
  )
}
