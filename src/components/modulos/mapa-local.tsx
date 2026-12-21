'use client'

// Mapa del local: visor 3D o por plantas, buscador de productos y ubicaciones, y un panel con lo que hay en cada mueble,
// dónde está un producto y el camino desde la entrada. El estado va en la dirección (?producto=&u=&planta=&vista=).

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Box, Footprints, Layers, MapPin, Pencil, Search, X } from 'lucide-react'
import { MapaVisor } from './mapa-visor'
import type { VistaMapa } from './mapa-3d'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import {
  NOMBRE_AREA, NOMBRE_TIPO, buscarUbicaciones, caminoHasta, esMueble, hijosPorPadre, indexar, largoCamino, rutaUbicacion,
  type Ubicacion,
} from '@/lib/mapa'
import type { DatosMapa } from '@/lib/mapa-servidor'

export interface ProductoMapa {
  id: string
  nombre: string
  unidad_medida: string | null
  marca: string | null
  imagen_url: string | null
  ubicaciones: { ubicacion_id: string; estado: string }[]
}

type ProductoEnUbicacion = { ubicacion_id: string; estado: string; producto: Omit<ProductoMapa, 'ubicaciones'> & { codigo: string | null } }

const CHIP = (activo: boolean) =>
  `h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors ${activo ? 'bg-tinta text-fondo' : 'bg-superficie text-suave hover:text-tinta'}`

export function MapaLocal({ datos, esAdmin, productoInicial }: { datos: DatosMapa; esAdmin: boolean; productoInicial: ProductoMapa | null }) {
  const router = useRouter()
  const ruta = usePathname()
  const params = useSearchParams()
  const { plantas, estructura, ubicaciones, conteos } = datos
  const porId = useMemo(() => indexar(ubicaciones), [ubicaciones])
  const porCodigo = useMemo(() => new Map(ubicaciones.map(u => [u.codigo, u])), [ubicaciones])
  const hijos = useMemo(() => hijosPorPadre(ubicaciones), [ubicaciones])

  const vista: VistaMapa = params.get('vista') === 'planta' ? 'planta' : '3d'
  const planta = params.get('planta') ?? 'todas'
  const seleccion = porCodigo.get(params.get('u') ?? '') ?? null
  const [producto, setProducto] = useState<ProductoMapa | null>(productoInicial)
  const [conCamino, setConCamino] = useState(true)

  const cambiar = (cambios: Record<string, string | null>) => {
    const nuevos = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(cambios)) {
      if (v) nuevos.set(k, v)
      else nuevos.delete(k)
    }
    router.replace(`${ruta}${nuevos.size ? `?${nuevos}` : ''}`, { scroll: false })
  }
  const elegirUbicacion = (u: Ubicacion | null) => {
    setProducto(null)
    const cambios: Record<string, string | null> = { u: u?.codigo ?? null, producto: null }
    // Si la ubicación está en otro piso que el que se ve, se cambia de piso
    if (u && planta !== 'todas' && planta !== u.planta_id) cambios.planta = u.planta_id
    cambiar(cambios)
  }
  const elegirProducto = (p: ProductoMapa) => {
    setProducto(p)
    const primera = porId.get(p.ubicaciones[0]?.ubicacion_id ?? '')
    const cambios: Record<string, string | null> = { producto: p.id, u: null }
    if (primera && planta !== 'todas' && planta !== primera.planta_id) cambios.planta = primera.planta_id
    cambiar(cambios)
  }

  // Lo resaltado: las ubicaciones del producto o la elegida
  const resaltadas = useMemo(
    () => (producto ? producto.ubicaciones.map(x => x.ubicacion_id).filter(id => porId.has(id)) : seleccion ? [seleccion.id] : []),
    [producto, seleccion, porId],
  )
  // Camino a la primera (el almacén va primero)
  const destino = useMemo(() => {
    const lista = resaltadas.map(id => porId.get(id)).filter((u): u is Ubicacion => !!u && u.tipo !== 'zona')
    return lista.sort((a, b) => a.area.localeCompare(b.area))[0] ?? null
  }, [resaltadas, porId])
  const camino = useMemo(
    () => (conCamino && destino ? caminoHasta(destino, plantas, estructura, ubicaciones, porId) : null),
    [conCamino, destino, plantas, estructura, ubicaciones, porId],
  )

  // Productos por ubicación sumando lo que cuelga de ella (para las zonas y los muebles)
  const totales = useMemo(() => {
    const suma = new Map<string, { total: number; porConfirmar: number }>()
    const visitar = (u: Ubicacion): { total: number; porConfirmar: number } => {
      const propio = conteos[u.id] ?? { total: 0, porConfirmar: 0 }
      const r = { ...propio }
      for (const h of hijos.get(u.id) ?? []) { const x = visitar(h); r.total += x.total; r.porConfirmar += x.porConfirmar }
      suma.set(u.id, r)
      return r
    }
    for (const raiz of hijos.get(null) ?? []) visitar(raiz)
    return suma
  }, [conteos, hijos])

  // Buscador: ubicaciones al instante; productos en la base
  const [texto, setTexto] = useState('')
  const [buscados, setBuscados] = useState<{ texto: string; lista: ProductoMapa[] }>({ texto: '', lista: [] })
  const textoBusqueda = texto.trim().replace(/[,()%*]/g, ' ')
  const productosBuscados = textoBusqueda.length >= 2 && buscados.texto === textoBusqueda ? buscados.lista : []
  const ubicacionesBuscadas = useMemo(() => buscarUbicaciones(texto, ubicaciones, porId).slice(0, 6), [texto, ubicaciones, porId])
  useEffect(() => {
    const t = textoBusqueda
    if (t.length < 2) return
    let vigente = true
    const espera = setTimeout(async () => {
      const { data } = await createClient()
        .from('productos')
        .select('id, nombre, unidad_medida, marca, imagen_url, producto_ubicaciones(ubicacion_id, estado)')
        .eq('activo', true)
        .or(`nombre.ilike.%${t}%,codigo.ilike.%${t}%`)
        .order('nombre')
        .limit(8)
      if (vigente) setBuscados({ texto: t, lista: (data ?? []).map(p => ({ ...p, ubicaciones: p.producto_ubicaciones ?? [] })) })
    }, 300)
    return () => { vigente = false; clearTimeout(espera) }
  }, [textoBusqueda])

  // Lo que hay en la ubicación elegida y en lo que cuelga de ella
  const [cargados, setCargados] = useState<{ id: string; lista: ProductoEnUbicacion[] } | null>(null)
  const enUbicacion = seleccion && cargados?.id === seleccion.id ? cargados.lista : null
  useEffect(() => {
    if (!seleccion) return
    const ids: string[] = []
    const juntar = (u: Ubicacion) => { ids.push(u.id); for (const h of hijos.get(u.id) ?? []) juntar(h) }
    juntar(seleccion)
    let vigente = true
    createClient()
      .from('producto_ubicaciones')
      .select('ubicacion_id, estado, producto:productos(id, nombre, codigo, unidad_medida, marca, imagen_url)')
      .in('ubicacion_id', ids.slice(0, 300))
      .limit(200)
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) toast.error('No se pudieron cargar los productos', { description: error.message })
        setCargados({ id: seleccion.id, lista: ((data ?? []) as unknown as ProductoEnUbicacion[]).filter(x => x.producto) })
      })
    return () => { vigente = false }
  }, [seleccion, hijos])

  // Nombre de la ubicación (administrador)
  const [editando, setEditando] = useState<string | null>(null)
  const guardarNombre = async () => {
    if (!seleccion || editando === null) return
    const nombre = editando.trim()
    if (nombre.length < 1 || nombre.length > 60) { toast.error('El nombre debe tener entre 1 y 60 letras'); return }
    const { error } = await createClient().from('ubicaciones').update({ nombre }).eq('id', seleccion.id)
    if (error) { toast.error('No se pudo cambiar el nombre', { description: error.message }); return }
    toast.success('Nombre guardado', { description: 'Los productos de esta ubicación ya muestran el nombre nuevo.' })
    setEditando(null)
    router.refresh()
  }

  if (datos.error || plantas.length === 0) {
    return (
      <p className="rounded-2xl bg-superficie p-6 text-[15px] text-suave">
        {datos.error
          ? `No se pudo cargar el mapa: ${datos.error}. Si dice que la tabla no existe, falta aplicar la migración mapa_local.`
          : 'El mapa todavía no tiene el local cargado.'}
      </p>
    )
  }

  const plantaNombre = (id: string) => plantas.find(p => p.id === id)?.nombre ?? id
  const largo = camino ? camino.reduce((s, t) => s + largoCamino(t.puntos), 0) : 0
  const cambiaDePiso = camino && camino.length > 1

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-4 lg:space-y-0">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-superficie p-1" role="group" aria-label="Vista">
            <button type="button" aria-pressed={vista === '3d'} onClick={() => cambiar({ vista: null })} className={CHIP(vista === '3d')}>
              <Box className="mr-1.5 inline size-4" aria-hidden />3D
            </button>
            <button type="button" aria-pressed={vista === 'planta'} onClick={() => cambiar({ vista: 'planta', planta: planta === 'todas' ? plantas[0].id : planta })} className={CHIP(vista === 'planta')}>
              <Layers className="mr-1.5 inline size-4" aria-hidden />Por plantas
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto" role="group" aria-label="Planta">
            {vista === '3d' && <button type="button" aria-pressed={planta === 'todas'} onClick={() => cambiar({ planta: null })} className={CHIP(planta === 'todas')}>Todo</button>}
            {plantas.map(p => (
              <button key={p.id} type="button" aria-pressed={planta === p.id} onClick={() => cambiar({ planta: p.id })} className={CHIP(planta === p.id)}>{p.nombre}</button>
            ))}
          </div>
        </div>

        <div className="relative h-[56vh] min-h-[320px] overflow-hidden rounded-2xl bg-superficie lg:h-[70vh]">
          <MapaVisor
            className="h-full w-full"
            plantas={plantas}
            estructura={estructura}
            ubicaciones={ubicaciones}
            vista={vista}
            planta={planta}
            resaltadas={resaltadas}
            camino={camino}
            onSeleccionar={id => elegirUbicacion(id ? porId.get(id) ?? null : null)}
          />
          <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-suave">
            {vista === '3d' ? 'Gira con un dedo, acerca con dos. Toca un mueble para ver qué tiene.' : 'Mueve con un dedo, acerca con dos. Toca un mueble para ver qué tiene.'}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tenue" aria-hidden />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Producto o ubicación"
            aria-label="Buscar un producto o una ubicación"
            className="h-12 w-full rounded-xl border border-linea bg-superficie-2 pr-10 pl-9 text-[16px] text-tinta placeholder:text-tenue" />
          {texto && (
            <button type="button" onClick={() => setTexto('')} aria-label="Limpiar búsqueda" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-suave">
              <X className="size-4" />
            </button>
          )}
        </div>

        {texto.trim().length >= 2 && (
          <ul className="max-h-80 divide-y divide-linea overflow-y-auto rounded-2xl bg-superficie">
            {productosBuscados.map(p => (
              <li key={p.id}>
                <button type="button" onClick={() => { elegirProducto(p); setTexto('') }} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-superficie-2">
                  <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-tinta">{p.nombre}</span>
                    <span className="block truncate text-sm text-suave">
                      {[p.unidad_medida, p.marca].filter(Boolean).join(', ')} · {p.ubicaciones.length ? `${p.ubicaciones.length} ubicación${p.ubicaciones.length === 1 ? '' : 'es'}` : 'sin ubicación'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {ubicacionesBuscadas.map(u => (
              <li key={u.id}>
                <button type="button" onClick={() => { elegirUbicacion(u); setTexto('') }} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-superficie-2">
                  <MapPin className="size-5 shrink-0 text-enlace" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-tinta">{rutaUbicacion(u, porId)}</span>
                    <span className="block text-sm text-suave">{u.codigo} · {plantaNombre(u.planta_id)}</span>
                  </span>
                </button>
              </li>
            ))}
            {productosBuscados.length === 0 && ubicacionesBuscadas.length === 0 && <li className="p-4 text-center text-sm text-suave">Sin resultados.</li>}
          </ul>
        )}

        {producto && (
          <section className="space-y-3 rounded-2xl bg-superficie p-4">
            <div className="flex items-start gap-3">
              <MiniaturaProducto url={producto.imagen_url} nombre={producto.nombre} tam="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-enlace">¿Dónde está?</p>
                <Link href={`/dashboard/inventario/${producto.id}`} className="block text-lg font-bold leading-tight text-tinta wrap-anywhere">{producto.nombre}</Link>
                <p className="text-sm text-suave">{[producto.unidad_medida, producto.marca].filter(Boolean).join(', ')}</p>
              </div>
              <button type="button" onClick={() => { setProducto(null); cambiar({ producto: null }) }} aria-label="Quitar el producto" className="grid size-9 place-items-center rounded-full text-suave hover:bg-superficie-2"><X className="size-4" /></button>
            </div>
            {producto.ubicaciones.length === 0 ? (
              <p className="text-[15px] text-suave">Este producto todavía no tiene ubicación. Se le asigna al revisarlo.</p>
            ) : (
              <ul className="divide-y divide-linea">
                {producto.ubicaciones.map(x => {
                  const u = porId.get(x.ubicacion_id)
                  if (!u) return null
                  return (
                    <li key={x.ubicacion_id}>
                      <button type="button" onClick={() => cambiar({ planta: planta === 'todas' ? null : u.planta_id })} className="flex w-full items-center gap-2 py-2 text-left">
                        <MapPin className="size-4 shrink-0 text-aviso" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold text-tinta wrap-anywhere">{rutaUbicacion(u, porId)}</span>
                          <span className="block text-sm text-suave">{u.codigo} · {plantaNombre(u.planta_id)} · {NOMBRE_AREA[u.area]}</span>
                        </span>
                        {x.estado === 'por_confirmar' && <span className="shrink-0 rounded-full bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-2 py-0.5 text-xs font-semibold text-aviso">Por confirmar</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {destino && (
              <button type="button" onClick={() => setConCamino(v => !v)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 text-[15px] font-semibold text-tinta">
                <Footprints className="size-4" aria-hidden />
                {conCamino ? `Camino desde la entrada: unos ${Math.max(1, Math.round(largo))} m${cambiaDePiso ? ', subiendo la escalera' : ''}` : 'Ver el camino desde la entrada'}
              </button>
            )}
          </section>
        )}

        {!producto && seleccion && (
          <section className="space-y-3 rounded-2xl bg-superficie p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-enlace">{NOMBRE_TIPO[seleccion.tipo]} · {seleccion.codigo}</p>
                {editando === null ? (
                  <h2 className="text-lg font-bold leading-tight text-tinta wrap-anywhere">{rutaUbicacion(seleccion, porId)}</h2>
                ) : (
                  <div className="mt-1 flex gap-2">
                    <input value={editando} onChange={e => setEditando(e.target.value)} aria-label="Nombre de la ubicación" maxLength={60}
                      className="h-10 min-w-0 flex-1 rounded-lg border border-linea bg-superficie-2 px-3 text-[16px] text-tinta" />
                    <button type="button" onClick={guardarNombre} className="h-10 rounded-lg bg-accion px-3 text-sm font-semibold text-sobre-accion">Guardar</button>
                  </div>
                )}
                <p className="text-sm text-suave">{plantaNombre(seleccion.planta_id)} · {NOMBRE_AREA[seleccion.area]}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {esAdmin && editando === null && (
                  <button type="button" onClick={() => setEditando(seleccion.nombre)} aria-label="Cambiar el nombre" className="grid size-9 place-items-center rounded-full text-suave hover:bg-superficie-2"><Pencil className="size-4" /></button>
                )}
                <button type="button" onClick={() => elegirUbicacion(null)} aria-label="Cerrar" className="grid size-9 place-items-center rounded-full text-suave hover:bg-superficie-2"><X className="size-4" /></button>
              </div>
            </div>
            {seleccion.descripcion && <p className="text-[15px] text-suave">{seleccion.descripcion}</p>}
            {(hijos.get(seleccion.id) ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(hijos.get(seleccion.id) ?? []).map(h => (
                  <button key={h.id} type="button" onClick={() => elegirUbicacion(h)} className="h-9 rounded-full bg-superficie-2 px-3 text-sm font-semibold text-tinta">
                    {h.nombre} <span className="text-suave">({totales.get(h.id)?.total ?? 0})</span>
                  </button>
                ))}
              </div>
            )}
            {seleccion.padre_id && porId.get(seleccion.padre_id) && (
              <button type="button" onClick={() => elegirUbicacion(porId.get(seleccion.padre_id!)!)} className="text-sm font-semibold text-enlace">
                Subir a {porId.get(seleccion.padre_id)!.nombre}
              </button>
            )}
            <div>
              <h3 className="text-[15px] font-bold text-tinta">Productos aquí {enUbicacion ? `(${enUbicacion.length})` : ''}</h3>
              {enUbicacion === null ? (
                <p className="py-2 text-sm text-suave">Cargando…</p>
              ) : enUbicacion.length === 0 ? (
                <p className="py-2 text-sm text-suave">Todavía no hay productos asignados aquí.</p>
              ) : (
                <ul className="max-h-[45vh] divide-y divide-linea overflow-y-auto">
                  {enUbicacion.map(x => (
                    <li key={`${x.producto.id}-${x.ubicacion_id}`}>
                      <Link href={`/dashboard/inventario/${x.producto.id}`} className="flex items-center gap-3 py-2">
                        <MiniaturaProducto url={x.producto.imagen_url} nombre={x.producto.nombre} tam="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold text-tinta">{x.producto.nombre}</span>
                          <span className="block truncate text-sm text-suave">
                            {[x.producto.unidad_medida, x.producto.marca].filter(Boolean).join(', ')}
                            {x.ubicacion_id !== seleccion.id && porId.get(x.ubicacion_id) ? ` · ${porId.get(x.ubicacion_id)!.nombre}` : ''}
                          </span>
                        </span>
                        {x.estado === 'por_confirmar' && <span className="shrink-0 rounded-full bg-[color-mix(in_oklab,var(--aviso)_14%,transparent)] px-2 py-0.5 text-xs font-semibold text-aviso">Por confirmar</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {!producto && !seleccion && (
          <section className="space-y-3">
            {plantas.map(p => (
              <div key={p.id} className="overflow-hidden rounded-2xl bg-superficie">
                <h2 className="border-b border-linea px-4 py-3 text-[15px] font-bold text-tinta">{p.nombre}</h2>
                <ul className="divide-y divide-linea">
                  {(hijos.get(null) ?? []).filter(z => z.planta_id === p.id).map(z => {
                    const t = totales.get(z.id) ?? { total: 0, porConfirmar: 0 }
                    const muebles = (hijos.get(z.id) ?? []).filter(esMueble).length
                    return (
                      <li key={z.id}>
                        <button type="button" onClick={() => elegirUbicacion(z)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-superficie-2">
                          <span className={`size-3 shrink-0 rounded-full ${z.area === 'almacen' ? 'bg-[#2f7fd0]' : 'bg-[#d98a2b]'}`} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-semibold text-tinta">{z.nombre}</span>
                            <span className="block text-sm text-suave">{z.codigo} · {muebles} mueble{muebles === 1 ? '' : 's'} · {t.total} producto{t.total === 1 ? '' : 's'}{t.porConfirmar ? ` (${t.porConfirmar} por confirmar)` : ''}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
