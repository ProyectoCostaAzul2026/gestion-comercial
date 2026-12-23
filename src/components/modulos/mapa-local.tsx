'use client'

// Mapa del local: visor 3D o por plantas, buscador de productos y ubicaciones, y un panel con lo que hay en cada mueble,
// dónde está un producto y el camino hasta él, desde el almacén o desde la ubicación que se elija. Al tocar un mueble se abre
// solo, en 3D (mueble-abierto.tsx); el camino sale al buscar un producto o con «Cómo llegar». El estado va en la dirección
// (?producto=&u=&ruta=&desde=&planta=&vista=) sin volver a pedir la página: los datos del mapa llegan una sola vez.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Box, Flag, Footprints, Layers, MapPin, Pencil, Search, X } from 'lucide-react'
import { MapaVisor } from './mapa-visor'
import type { VistaMapa } from './mapa-3d'
import { createClient } from '@/lib/supabase/client'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import {
  NOMBRE_AREA, NOMBRE_TIPO, buscarUbicaciones, esMueble, filtrosPorPalabra, hijosPorPadre, indexar, lugarCorto, muebleDe, rutaUbicacion,
  type Ubicacion,
} from '@/lib/mapa'
import { cargarConteos, expandirMapa, recordarMapa, type DatosMapa, type MapaCompacto } from '@/lib/mapa-servidor'
import { MuebleAbierto } from './mueble-abierto'
import { FrenteMueble, mueblesDe } from './frente-mueble'
import { Recorrido, useRecorrido } from './recorrido-mapa'
import { ProductosUbicacion } from './productos-ubicacion'
import { EditarUbicacion, FotoMueble, SubirFotosMapa } from './editar-ubicacion'

export interface ProductoMapa {
  id: string
  nombre: string
  unidad_medida: string | null
  marca: string | null
  imagen_url: string | null
  ubicaciones: { ubicacion_id: string; estado: string }[]
}

const CHIP = (activo: boolean) =>
  `min-h-11 shrink-0 grow rounded-xl px-3 text-sm font-semibold transition-colors ${activo ? 'bg-tinta text-fondo' : 'bg-superficie text-suave hover:text-tinta'}`

const NINGUNA: string[] = []

export function MapaLocal({ mapa, esAdmin, productoInicial }: { mapa: MapaCompacto; esAdmin: boolean; productoInicial: ProductoMapa | null }) {
  const router = useRouter()
  const ruta = usePathname()
  const params = useSearchParams()
  const datos: DatosMapa = useMemo(() => expandirMapa(mapa), [mapa])
  useEffect(() => { recordarMapa(datos) }, [datos])
  const { plantas, estructura, ubicaciones } = datos
  // Después de asignar o quitar productos solo se vuelve a contar
  const [recontado, setRecontado] = useState<{ de: DatosMapa; conteos: DatosMapa['conteos'] } | null>(null)
  const conteos = recontado?.de === datos ? recontado.conteos : datos.conteos
  const porId = useMemo(() => indexar(ubicaciones), [ubicaciones])
  const porCodigo = useMemo(() => new Map(ubicaciones.map(u => [u.codigo, u])), [ubicaciones])
  const hijos = useMemo(() => hijosPorPadre(ubicaciones), [ubicaciones])

  const vista: VistaMapa = params.get('vista') === 'planta' ? 'planta' : '3d'
  const planta = params.get('planta') ?? 'todas'
  const seleccion = porCodigo.get(params.get('u') ?? '') ?? null
  const [producto, setProducto] = useState<ProductoMapa | null>(productoInicial)
  const origen = porCodigo.get(params.get('desde') ?? '') ?? null
  const conRuta = !!producto || params.get('ruta') === '1'
  const [abierto, setAbierto] = useState(!!seleccion && !conRuta)
  const [editando, setEditando] = useState(false)

  const cambiar = (cambios: Record<string, string | null>) => {
    const nuevos = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(cambios)) {
      if (v) nuevos.set(k, v)
      else nuevos.delete(k)
    }
    window.history.replaceState(null, '', `${ruta}${nuevos.size ? `?${nuevos}` : ''}`)
  }
  const refrescar = useCallback(async () => {
    const nuevos = await cargarConteos(createClient())
    if (nuevos) setRecontado({ de: datos, conteos: nuevos })
  }, [datos])
  /** Un mueble, un nivel o una casilla se abre en 3D; una zona solo se muestra en el panel */
  const elegirUbicacion = (u: Ubicacion | null) => {
    setEditando(false)
    setProducto(null)
    setAbierto(!!u && u.tipo !== 'zona')
    const cambios: Record<string, string | null> = { u: u?.codigo ?? null, producto: null, ruta: null }
    // Si la ubicación está en otro piso que el que se ve, se cambia de piso
    if (u && planta !== 'todas' && planta !== u.planta_id) cambios.planta = u.planta_id
    cambiar(cambios)
  }
  const elegirProducto = (p: ProductoMapa) => {
    setProducto(p)
    const primera = porId.get(p.ubicaciones[0]?.ubicacion_id ?? '')
    const cambios: Record<string, string | null> = { producto: p.id, u: null, ruta: null }
    if (primera && planta !== 'todas' && planta !== primera.planta_id) cambios.planta = primera.planta_id
    cambiar(cambios)
  }

  // Lo resaltado: las ubicaciones del producto o la elegida
  const resaltadas = useMemo(
    () => (producto ? producto.ubicaciones.map(x => x.ubicacion_id).filter(id => porId.has(id)) : seleccion ? [seleccion.id] : []),
    [producto, seleccion, porId],
  )
  const { destino, camino } = useRecorrido(datos, porId, conRuta ? resaltadas : NINGUNA, origen)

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
      let consulta = createClient()
        .from('productos')
        .select('id, nombre, unidad_medida, marca, imagen_url, producto_ubicaciones(ubicacion_id, estado)')
        .eq('activo', true)
      for (const f of filtrosPorPalabra(t)) consulta = consulta.or(f)
      const { data } = await consulta.order('nombre').order('unidad_medida').limit(8)
      if (vigente) setBuscados({ texto: t, lista: (data ?? []).map(p => ({ ...p, ubicaciones: p.producto_ubicaciones ?? [] })) })
    }, 300)
    return () => { vigente = false; clearTimeout(espera) }
  }, [textoBusqueda])

  if (datos.error || plantas.length === 0) {
    return (
      <p className="rounded-2xl bg-superficie p-6 text-[15px] text-suave">
        {datos.error
          ? `No se pudo cargar el mapa: ${datos.error}. Si dice que la tabla no existe, falta aplicar la migración mapa_local.`
          : 'El mapa todavía no tiene el local cargado.'}
      </p>
    )
  }

  const contarMuebles = (z: Ubicacion): number => (hijos.get(z.id) ?? []).reduce((n, h) => n + (esMueble(h) ? 1 : h.tipo === 'zona' ? contarMuebles(h) : 0), 0)
  const plantaNombre = (id: string) => plantas.find(p => p.id === id)?.nombre ?? id
  const muebles = mueblesDe(destino ? [destino.id] : seleccion && seleccion.tipo !== 'zona' ? [seleccion.id] : [], porId)
  const muebleElegido = seleccion && muebleDe(seleccion, porId)
  const elegirOrigen = (u: Ubicacion | null) => cambiar({ desde: u?.codigo ?? null })

  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-4">
      <div className="min-w-0 space-y-2 lg:col-start-2 lg:row-start-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-enlace" aria-hidden />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Producto o ubicación"
            aria-label="Buscar un producto o una ubicación"
            className="h-12 w-full rounded-xl border border-linea bg-superficie pr-10 pl-10 text-[16px] text-tinta placeholder:text-tenue" />
          {texto && (
            <button type="button" onClick={() => setTexto('')} aria-label="Limpiar búsqueda" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-suave">
              <X className="size-4" />
            </button>
          )}
        </div>

        {texto.trim().length >= 2 && (
          <ul className="max-h-[40svh] divide-y divide-linea overflow-y-auto rounded-2xl bg-superficie">
            {productosBuscados.map(p => (
              <li key={p.id}>
                <button type="button" onClick={() => { elegirProducto(p); setTexto('') }} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-superficie-2">
                  <MiniaturaProducto url={p.imagen_url} nombre={p.nombre} tam="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block wrap-anywhere text-[15px] font-semibold text-tinta">{p.nombre}</span>
                    <span className="block truncate text-sm text-suave">
                      {[p.unidad_medida, p.marca].filter(Boolean).join(', ')} · {p.ubicaciones.length ? p.ubicaciones.length === 1 ? '1 ubicación' : `${p.ubicaciones.length} ubicaciones` : 'sin ubicación'}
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
                    <span className="block wrap-anywhere text-[15px] font-semibold text-tinta">{rutaUbicacion(u, porId)}</span>
                    <span className="block text-sm text-suave">{u.codigo} · {plantaNombre(u.planta_id)}</span>
                  </span>
                </button>
              </li>
            ))}
            {productosBuscados.length === 0 && ubicacionesBuscadas.length === 0 && <li className="p-4 text-center text-sm text-suave">Sin resultados.</li>}
          </ul>
        )}
      </div>
      <div className="min-w-0 space-y-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="grid min-w-0 gap-2 sm:flex sm:items-center">
          <div className="flex shrink-0 rounded-2xl border border-linea bg-superficie p-1" role="group" aria-label="Vista">
            <button type="button" aria-pressed={vista === '3d'} onClick={() => cambiar({ vista: null })} className={CHIP(vista === '3d')}>
              <Box className="mr-1.5 inline size-4" aria-hidden />3D
            </button>
            <button type="button" aria-pressed={vista === 'planta'} onClick={() => cambiar({ vista: 'planta', planta: planta === 'todas' ? plantas[0].id : planta })} className={CHIP(vista === 'planta')}>
              <Layers className="mr-1.5 inline size-4" aria-hidden />Por plantas
            </button>
          </div>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto" role="group" aria-label="Planta">
            {vista === '3d' && <button type="button" aria-pressed={planta === 'todas'} onClick={() => cambiar({ planta: null })} className={CHIP(planta === 'todas')}>Todo</button>}
            {plantas.map(p => (
              <button key={p.id} type="button" aria-pressed={planta === p.id} onClick={() => cambiar({ planta: p.id })} className={CHIP(planta === p.id)}>{p.nombre}</button>
            ))}
          </div>
        </div>

        <div className="relative h-[48svh] min-h-[300px] overflow-hidden rounded-2xl border border-linea bg-superficie lg:h-[67vh]">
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
        </div>
        <p className="px-1 text-sm leading-snug text-suave">
          {vista === '3d' ? 'Gira con un dedo, acerca con dos. Toca un mueble para abrirlo.' : 'Mueve con un dedo, acerca con dos. Toca un mueble para abrirlo.'}
        </p>
      </div>

      <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-2">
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
            {destino && <Recorrido mapa={datos} porId={porId} destino={destino} camino={camino} origen={origen} onOrigen={elegirOrigen} />}
            {muebles.map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={resaltadas} onElegir={elegirUbicacion} />)}
          </section>
        )}

        {!producto && seleccion && (
          <section className="space-y-3 rounded-2xl bg-superficie p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-enlace">{NOMBRE_TIPO[seleccion.tipo]} · {seleccion.codigo}</p>
                <h2 className="text-lg font-bold leading-tight text-tinta wrap-anywhere">{lugarCorto(seleccion, porId)}</h2>
                <p className="text-sm text-suave">{plantaNombre(seleccion.planta_id)} · {NOMBRE_AREA[seleccion.area]}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {esAdmin && seleccion.tipo !== 'nivel' && seleccion.tipo !== 'casilla' && (
                  <button type="button" onClick={() => setEditando(true)} aria-label="Editar la ubicación" className="grid size-9 place-items-center rounded-full text-suave hover:bg-superficie-2"><Pencil className="size-4" /></button>
                )}
                <button type="button" onClick={() => elegirUbicacion(null)} aria-label="Cerrar" className="grid size-9 place-items-center rounded-full text-suave hover:bg-superficie-2"><X className="size-4" /></button>
              </div>
            </div>
            {seleccion.descripcion && <p className="text-[15px] text-suave">{seleccion.descripcion}</p>}
            {muebleElegido && (
              <div className="grid grid-cols-2 gap-2 text-[15px] font-semibold">
                <button type="button" onClick={() => setAbierto(true)} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accion px-2 text-sobre-accion">
                  <Box className="size-4" aria-hidden />{hijos.get(muebleElegido.id)?.some(h => h.tipo === 'nivel') ? 'Abrir en 3D' : 'Abrir el mueble'}
                </button>
                <button type="button" aria-pressed={conRuta} onClick={() => cambiar({ ruta: conRuta ? null : '1' })} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-superficie-2 px-2 text-tinta">
                  <Footprints className="size-4" aria-hidden />{conRuta ? 'Quitar el camino' : 'Cómo llegar'}
                </button>
              </div>
            )}
            {destino && <Recorrido mapa={datos} porId={porId} destino={destino} camino={camino} origen={origen} onOrigen={elegirOrigen} />}
            {muebles.map(m => <FrenteMueble key={m.id} mueble={m} hijos={hijos} resaltadas={resaltadas} cuantos={id => totales.get(id)?.total ?? 0} onElegir={elegirUbicacion} />)}
            {muebleElegido && <FotoMueble key={`foto-${muebleElegido.id}`} mueble={muebleElegido} />}
            {seleccion.tipo === 'zona' && (hijos.get(seleccion.id) ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(hijos.get(seleccion.id) ?? []).map(h => (
                  <button key={h.id} type="button" onClick={() => elegirUbicacion(h)} className="min-h-9 rounded-2xl bg-superficie-2 px-3 py-1.5 text-left text-sm font-semibold text-tinta">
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
            {seleccion.id !== origen?.id && seleccion.tipo !== 'zona' && (
              <button type="button" onClick={() => { elegirOrigen(muebleDe(seleccion, porId) ?? seleccion) }}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-superficie-2 text-[15px] font-semibold text-tinta">
                <Flag className="size-4" aria-hidden />Salir desde aquí a buscar algo
              </button>
            )}
            {esAdmin && esMueble(seleccion) && <SubirFotosMapa mueble={seleccion} ubicaciones={ubicaciones} onGuardado={() => router.refresh()} />}
            {!abierto && !(hijos.get(seleccion.id) ?? []).some(h => h.tipo === 'zona') && (
              <ProductosUbicacion key={seleccion.id} ubicacion={seleccion} porId={porId} ubicaciones={ubicaciones} plantas={plantas} onCambio={refrescar} />
            )}
            {muebleElegido && (
              <MuebleAbierto key={`visor-${muebleElegido.id}`} mueble={muebleElegido} elegida={seleccion} abierto={abierto} alCambiar={setAbierto} porId={porId} hijos={hijos} ubicaciones={ubicaciones} plantas={plantas}
                onElegir={u => cambiar({ u: u.codigo })} onComoLlegar={() => { setAbierto(false); cambiar({ ruta: '1' }) }} onCambio={refrescar} />
            )}
            {editando && <EditarUbicacion key={`${seleccion.id}-editar`} ubicacion={seleccion} abierto={editando} alCambiar={setEditando} onGuardado={() => router.refresh()} />}
          </section>
        )}

        {!producto && !seleccion && (
          <section className="space-y-3">
            {origen && (
              <div className="flex items-center gap-2 rounded-2xl bg-superficie p-3 text-[15px]">
                <Flag className="size-4 shrink-0 text-entra" aria-hidden />
                <p className="min-w-0 flex-1 text-tinta">Sales desde <span className="font-semibold">{lugarCorto(origen, porId)}</span>. Busca a dónde vas.</p>
                <button type="button" onClick={() => elegirOrigen(null)} aria-label="Quitar el punto de salida" className="grid size-9 shrink-0 place-items-center rounded-full text-suave hover:bg-superficie-2"><X className="size-4" /></button>
              </div>
            )}
            {plantas.map(p => (
              <div key={p.id} className="overflow-hidden rounded-2xl bg-superficie">
                <h2 className="flex items-center gap-2 border-b border-linea px-4 py-3 text-lg font-bold text-tinta"><Layers className="size-4 text-enlace" aria-hidden />{p.nombre}</h2>
                <ul className="divide-y divide-linea">
                  {(hijos.get(null) ?? []).filter(z => z.planta_id === p.id).map(z => {
                    const t = totales.get(z.id) ?? { total: 0, porConfirmar: 0 }
                    const nMuebles = contarMuebles(z)
                    return (
                      <li key={z.id}>
                        <button type="button" onClick={() => elegirUbicacion(z)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-superficie-2">
                          <span className={`size-3 shrink-0 rounded-full ${z.area === 'almacen' ? 'bg-[#2f7fd0]' : 'bg-[#d98a2b]'}`} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-semibold text-tinta">{z.nombre}</span>
                            <span className="block text-sm text-suave">{z.codigo} · {nMuebles} mueble{nMuebles === 1 ? '' : 's'} · {t.total} producto{t.total === 1 ? '' : 's'}{t.porConfirmar ? ` (${t.porConfirmar} por confirmar)` : ''}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
            {esAdmin && <SubirFotosMapa ubicaciones={ubicaciones} onGuardado={refrescar} />}
          </section>
        )}
      </div>
    </div>
  )
}
