'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChevronRight, CircleAlert, ExternalLink } from 'lucide-react'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { resumirWeb, type GrupoWeb } from '@/lib/pagina-web'
import { leerHorario, leerPunto, leerZonas } from '@/lib/tienda-web'
import { leerAviso, leerBanners, leerDiasEspeciales, estadoVigencia, hoyBogota, vigente } from '@/lib/portada-web'
import { DE_TERCEROS, PaginaWebProductos, noAparece, type FiltroProductos } from '@/components/modulos/pagina-web-productos'
import { PaginaWebPortada, type CategoriaConProductos, type ConfigPortada } from '@/components/modulos/pagina-web-portada'
import { TiendaWebConfig, type ConfigTiendaWeb } from '@/components/modulos/tienda-web-config'
import { DiasEspecialesWeb } from '@/components/modulos/dias-especiales-web'

export type PestanaWeb = 'resumen' | 'productos' | 'portada' | 'tienda'

export const PESTANAS: { id: PestanaWeb; etiqueta: string }[] = [
  { id: 'resumen', etiqueta: 'Resumen' },
  { id: 'productos', etiqueta: 'Productos' },
  { id: 'portada', etiqueta: 'Portada' },
  { id: 'tienda', etiqueta: 'Horario y domicilios' },
]

const cifra = (n: number) => n.toLocaleString('es-CO')

export function PaginaWebPanel({
  grupos, error, errorCatalogo, pestanaInicial, configId, tienda, ubicacion, portada, diasEspeciales, categorias, pedidosPorAtender,
}: {
  grupos: GrupoWeb[]
  error: string | null
  errorCatalogo: string | null
  pestanaInicial: PestanaWeb
  configId: string | null
  /** null si las columnas de la tienda no existen en la base */
  tienda: ConfigTiendaWeb | null
  /** undefined si la columna de ubicación no existe */
  ubicacion?: unknown
  /** null si las columnas de la portada no existen todavía */
  portada: ConfigPortada | null
  /** undefined si la columna de días especiales no existe todavía */
  diasEspeciales?: unknown
  categorias: CategoriaConProductos[]
  pedidosPorAtender: number | null
}) {
  const [pestana, setPestana] = useState<PestanaWeb>(pestanaInicial)
  const [filtroProductos, setFiltroProductos] = useState<FiltroProductos>('todos')
  // Cambia la llave del listado para que tome el filtro que se elige desde el resumen
  const [llaveProductos, setLlaveProductos] = useState(0)

  function ir(p: PestanaWeb, filtro?: FiltroProductos) {
    if (filtro) {
      setFiltroProductos(filtro)
      setLlaveProductos(k => k + 1)
    }
    setPestana(p)
    // La pestaña queda en la dirección para volver a ella al recargar, sin pedir la página otra vez
    const url = new URL(window.location.href)
    if (p === 'resumen') url.searchParams.delete('pestana')
    else url.searchParams.set('pestana', p)
    window.history.replaceState(window.history.state, '', url)
    window.scrollTo({ top: 0 })
  }

  const urlTienda = tienda?.web_url ?? ''

  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Página web"
        atras="/dashboard"
        subtitulo="Lo que ve el cliente en la tienda en línea: productos, portada, horario y domicilios."
        acciones={urlTienda ? (
          <a href={urlTienda} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-accion px-4 font-bold text-sobre-accion hover:brightness-105">
            Abrir la tienda <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        ) : undefined}
      />

      <nav aria-label="Secciones de la página web" className="-mx-1 overflow-x-auto px-1">
        <div role="tablist" className="flex min-w-max gap-1 rounded-2xl bg-superficie p-1">
          {PESTANAS.map(p => {
            const activa = pestana === p.id
            return (
              <button key={p.id} type="button" role="tab" aria-selected={activa} onClick={() => ir(p.id)}
                className={`h-10 flex-1 whitespace-nowrap rounded-xl px-4 text-sm font-semibold ${activa ? 'bg-tinta text-fondo' : 'text-suave hover:text-tinta'}`}>
                {p.etiqueta}
              </button>
            )
          })}
        </div>
      </nav>

      {error && <p className="rounded-2xl border border-brand-red/40 bg-brand-red/10 px-3 py-2 text-sm text-sale">No se pudieron leer los productos: {error}</p>}
      {errorCatalogo && <p className="rounded-2xl border border-aviso/40 bg-aviso/15 px-3 py-2 text-sm text-tinta">No se pudo leer lo que hoy muestra la página, así que los nombres son los del sistema. Detalle: {errorCatalogo}</p>}

      {pestana === 'resumen' && (
        <Resumen grupos={grupos} tienda={tienda} ubicacion={ubicacion} portada={portada} diasEspeciales={diasEspeciales}
          pedidosPorAtender={pedidosPorAtender} ir={ir} />
      )}
      {pestana === 'productos' && <PaginaWebProductos key={llaveProductos} grupos={grupos} filtroInicial={filtroProductos} />}
      {pestana === 'portada' && (portada
        ? <PaginaWebPortada configId={configId} config={portada} categorias={categorias} />
        : <NoDisponible />)}
      {pestana === 'tienda' && (
        <div className="space-y-4">
          {tienda ? <TiendaWebConfig config={tienda} ubicacion={ubicacion} /> : <NoDisponible />}
          {diasEspeciales !== undefined && <DiasEspecialesWeb configId={configId} guardado={diasEspeciales} />}
        </div>
      )}
    </div>
  )
}

function NoDisponible() {
  return (
    <p className="rounded-2xl border border-aviso/40 bg-aviso/15 px-3 py-3 text-sm text-tinta">
      Esta sección todavía no está lista en la base de datos.
    </p>
  )
}

interface Pendiente {
  listo: boolean
  titulo: string
  detalle: string
  accion?: { texto: string; ir?: [PestanaWeb, FiltroProductos?]; href?: string }
}

function Resumen({ grupos, tienda, ubicacion, portada, diasEspeciales, pedidosPorAtender, ir }: {
  grupos: GrupoWeb[]
  tienda: ConfigTiendaWeb | null
  ubicacion?: unknown
  portada: ConfigPortada | null
  diasEspeciales?: unknown
  pedidosPorAtender: number | null
  ir: (p: PestanaWeb, filtro?: FiltroProductos) => void
}) {
  const resumen = useMemo(() => resumirWeb(grupos), [grupos])
  const terceros = DE_TERCEROS.reduce((s, o) => s + resumen.porOrigen[o], 0)
  const sinAparecer = useMemo(() => grupos.filter(noAparece).length, [grupos])
  const hoy = hoyBogota()

  const pendientes: Pendiente[] = []
  if (pedidosPorAtender !== null) {
    pendientes.push({
      listo: pedidosPorAtender === 0,
      titulo: pedidosPorAtender === 0 ? 'Sin pedidos por atender' : `${cifra(pedidosPorAtender)} ${pedidosPorAtender === 1 ? 'pedido por atender' : 'pedidos por atender'}`,
      detalle: pedidosPorAtender === 0 ? 'Todos los pedidos de la página están revisados.' : 'Pedidos o cotizaciones de la página que nadie ha revisado.',
      accion: pedidosPorAtender > 0 ? { texto: 'Ver pedidos', href: '/dashboard/pedidos-web' } : undefined,
    })
  }
  if (tienda) {
    const horario = leerHorario(tienda.web_horario)
    pendientes.push({
      listo: !!horario,
      titulo: horario ? 'Horario guardado' : 'Falta el horario',
      detalle: horario ? 'La tienda dice si el local está abierto.' : 'Sin horario, la tienda no dice cuándo atienden.',
      accion: horario ? undefined : { texto: 'Poner horario', ir: ['tienda'] },
    })
    const zonas = leerZonas(tienda.web_domicilios).length
    pendientes.push({
      listo: zonas > 0,
      titulo: zonas > 0 ? `${zonas} ${zonas === 1 ? 'zona' : 'zonas'} de domicilio` : 'Sin zonas de domicilio',
      detalle: zonas > 0 ? 'La tienda calcula el costo del domicilio.' : 'Por ahora la tienda solo ofrece recoger en el local.',
      accion: zonas > 0 ? undefined : { texto: 'Agregar zonas', ir: ['tienda'] },
    })
    if (ubicacion !== undefined) {
      const punto = leerPunto(ubicacion)
      pendientes.push({
        listo: !!punto,
        titulo: punto ? 'Ubicación del local guardada' : 'Falta la ubicación del local',
        detalle: punto ? 'El domicilio se calcula por distancia.' : 'Sin ella, el cliente elige la zona de domicilio a mano.',
        accion: punto ? undefined : { texto: 'Guardar ubicación', ir: ['tienda'] },
      })
    }
  }
  pendientes.push({
    listo: resumen.destacados > 0,
    titulo: resumen.destacados > 0 ? `${cifra(resumen.destacados)} destacados` : 'Sin productos destacados',
    detalle: resumen.destacados > 0 ? 'Salen en el carrusel de la portada.' : 'La portada elige sola los destacados. Puedes escoger los que quieres mostrar.',
    accion: { texto: resumen.destacados > 0 ? 'Ver destacados' : 'Elegir destacados', ir: ['productos', resumen.destacados > 0 ? 'destacados' : 'en_web'] },
  })
  if (sinAparecer > 0) {
    pendientes.push({
      listo: false,
      titulo: `${cifra(sinAparecer)} productos marcados que no aparecen`,
      detalle: 'Están para publicar, pero les falta precio o están por completar.',
      accion: { texto: 'Ver cuáles', ir: ['productos', 'no_aparece'] },
    })
  }
  const sinFoto = resumen.porOrigen.sin_foto
  pendientes.push({
    listo: terceros + sinFoto === 0,
    titulo: terceros + sinFoto === 0 ? 'Todas las fotos son propias' : `${cifra(terceros)} fotos de terceros y ${cifra(sinFoto)} sin foto`,
    detalle: 'Antes de abrir la página al público, las fotos deben ser propias. Se toman con el botón de foto de cada producto en Inventario.',
    accion: terceros > 0 ? { texto: 'Ver cuáles', ir: ['productos', 'terceros'] } : sinFoto > 0 ? { texto: 'Ver cuáles', ir: ['productos', 'sin_foto'] } : undefined,
  })

  const aviso = portada ? leerAviso(portada.web_aviso) : null
  const banners = portada ? leerBanners(portada.web_banners) : []
  const bannersHoy = banners.filter(b => vigente(b, hoy)).length
  const proximos = diasEspeciales !== undefined ? leerDiasEspeciales(diasEspeciales).filter(d => d.fecha >= hoy) : []

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Cifras">
        <Cifra etiqueta="Productos en la web" valor={cifra(resumen.gruposEnWeb)} detalle={`de ${cifra(resumen.grupos)}, con ${cifra(resumen.medidasEnWeb)} medidas`} />
        <Cifra etiqueta="Destacados" valor={cifra(resumen.destacados)} detalle="salen primero en la página" />
        <Cifra etiqueta="Fotos propias" valor={cifra(resumen.porOrigen.propia)} detalle="subidas desde el sistema" />
        <Cifra etiqueta="Fotos de terceros" valor={cifra(terceros)} detalle={`y ${cifra(sinFoto)} sin foto`} />
      </section>

      <section aria-labelledby="revisar-titulo" className="space-y-2">
        <h2 id="revisar-titulo" className="text-lg font-bold text-tinta">Para revisar</h2>
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
          {pendientes.map(p => <FilaPendiente key={p.titulo} p={p} ir={ir} />)}
        </ul>
      </section>

      {portada && (
        <section aria-labelledby="portada-hoy" className="space-y-2">
          <h2 id="portada-hoy" className="text-lg font-bold text-tinta">Portada hoy</h2>
          <ul className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-superficie">
            <FilaPendiente ir={ir} p={{
              listo: !!aviso && vigente(aviso, hoy),
              titulo: aviso ? `Franja de aviso: ${estadoVigencia(aviso, hoy).texto.toLowerCase()}` : 'Sin franja de aviso',
              detalle: aviso ? aviso.mensaje : 'Sirve para avisar horarios especiales, envíos u ofertas.',
              accion: { texto: aviso ? 'Cambiar' : 'Poner franja', ir: ['portada'] },
            }} />
            <FilaPendiente ir={ir} p={{
              listo: bannersHoy > 0,
              titulo: banners.length === 0 ? 'Sin banners' : `${bannersHoy} de ${banners.length} banners se ven hoy`,
              detalle: banners.length === 0 ? 'La portada sale como hasta ahora, sin imágenes grandes.' : 'Los demás están apagados o fuera de sus fechas.',
              accion: { texto: banners.length === 0 ? 'Agregar banners' : 'Cambiar', ir: ['portada'] },
            }} />
            {diasEspeciales !== undefined && (
              <FilaPendiente ir={ir} p={{
                listo: proximos.length > 0,
                titulo: proximos.length === 0 ? 'Sin días especiales' : `${proximos.length} ${proximos.length === 1 ? 'día especial próximo' : 'días especiales próximos'}`,
                detalle: proximos.length === 0 ? 'Agrega el 24 y el 31 de diciembre si cambia el horario.' : proximos.slice(0, 3).map(d => d.nota ?? d.fecha).join(', '),
                accion: { texto: proximos.length === 0 ? 'Agregar' : 'Ver', ir: ['tienda'] },
              }} />
            )}
          </ul>
        </section>
      )}

      <p className="text-xs text-suave">Lo que guardes aquí se ve en la tienda en unos minutos.</p>
    </div>
  )
}

function FilaPendiente({ p, ir }: { p: Pendiente; ir: (pestana: PestanaWeb, filtro?: FiltroProductos) => void }) {
  const Icono = p.listo ? CheckCircle2 : CircleAlert
  const clasesBoton = 'inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-fondo px-3 text-xs font-semibold text-tinta hover:bg-realce'
  const destino = p.accion?.ir
  return (
    <li className="flex items-center gap-3 px-3 py-3">
      <Icono className={`h-5 w-5 shrink-0 ${p.listo ? 'text-entra' : 'text-aviso'}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-tinta">{p.titulo}</p>
        <p className="text-xs text-suave">{p.detalle}</p>
      </div>
      {p.accion?.href && (
        <Link href={p.accion.href} className={clasesBoton}>{p.accion.texto} <ChevronRight className="h-3.5 w-3.5" aria-hidden /></Link>
      )}
      {destino && (
        <button type="button" className={clasesBoton} onClick={() => ir(destino[0], destino[1])}>
          {p.accion!.texto} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </li>
  )
}

function Cifra({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle: string }) {
  return (
    <div className="rounded-2xl border border-linea bg-superficie px-3 py-2.5">
      <p className="text-xs text-suave">{etiqueta}</p>
      <p className="text-2xl font-bold text-tinta">{valor}</p>
      <p className="text-xs text-suave">{detalle}</p>
    </div>
  )
}
