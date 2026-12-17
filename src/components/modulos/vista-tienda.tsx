import { ArrowRight, BadgePercent, MapPin } from 'lucide-react'
import { Campana, Cinta } from '@/campanas/Campana'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { leerInicio, secciones, type Bloque, type InicioWeb } from '@/lib/inicio'
import { leerAviso, leerBanners, vigente } from '@/lib/portada-web'

export type TarjetaWeb = {
  nombre: string
  imagen?: string | null
  precio?: number | null
  normal?: number
  campana?: string
  banner?: boolean
}
export type DatosVista = {
  categorias: TarjetaWeb[]
  ofertas: TarjetaWeb[]
  kits: TarjetaWeb[]
  destacados: TarjetaWeb[]
  direccion: string
  horario: string
  anuncios: unknown
  aviso: unknown
}
const fondo = { sol: '#ffcf30', noche: '#0a243e', azul: '#0755a4' }
const pesos = (n: number) => '$' + n.toLocaleString('es-CO')

export function Vista({ children }: { children: React.ReactNode }) {
  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="flex items-center gap-2 text-xs font-semibold text-suave">
        <span className="size-2 rounded-full bg-entra" />
        Vista previa en vivo
      </figcaption>
      <div className="overflow-hidden rounded-2xl bg-[#f4f7fa] p-2 text-left text-[#0a243e]">{children}</div>
    </figure>
  )
}

export function Tarjetas({ items }: { items: TarjetaWeb[] }) {
  return (
    <div className="flex snap-x gap-2 overflow-x-auto">
      {items.map((t, i) => (
        <div
          key={i}
          className="flex min-h-20 flex-[1_0_min(93%,270px)] snap-start items-center gap-2 rounded-xl bg-white p-2 text-[#0a243e]"
        >
          {t.imagen !== undefined && <MiniaturaProducto nombre={t.nombre} tam="md" url={t.imagen} />}
          <div className="min-w-0 space-y-1 text-sm leading-tight wrap-anywhere">
            {t.normal && t.precio && t.precio < t.normal ? (
              <span className="inline-block rounded-md bg-[#ffedf0] px-2 py-1 text-xs font-bold text-[#a11723]">
                Ahorra {pesos(t.normal - t.precio)}
              </span>
            ) : null}
            <p className="font-bold">{t.nombre}</p>
            {!!t.precio && (
              <p className="flex flex-wrap items-center gap-2">
                {t.normal && t.precio < t.normal ? <s>{pesos(t.normal)}</s> : null}
                <strong className="text-base text-[#075542]">{pesos(t.precio)}</strong>
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function VistaOfertas({ inicio, titulo, items }: { inicio: InicioWeb; titulo: string; items: TarjetaWeb[] }) {
  const bloque = inicio.bloques.find((b) => b.id === 'ofertas')!
  return (
    <div
      className="rounded-xl p-2.5"
      style={{ background: fondo[inicio.temaOferta], color: inicio.temaOferta === 'sol' ? '#092844' : 'white' }}
    >
      <div className="mb-2 flex items-center gap-2">
        <BadgePercent size={22} className="shrink-0" />
        <strong className="flex-1 leading-tight wrap-anywhere">{bloque.titulo || titulo || 'Ofertas del día'}</strong>
        <span className="max-w-[38%] text-xs font-semibold wrap-anywhere">{inicio.etiqueta || 'Ver todas'}</span>
      </div>
      {items.length ? (
        <Tarjetas items={items.slice(0, bloque.limite)} />
      ) : (
        <p className="text-xs">Aquí aparecerán las medidas con descuento.</p>
      )}
    </div>
  )
}

export function VistaCategorias({ items }: { items: TarjetaWeb[] }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {items.map((t) => (
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white p-2 text-xs leading-tight font-bold" key={t.nombre}>
          {t.imagen && <MiniaturaProducto nombre="" tam="xs" url={t.imagen} />}
          <span className="min-w-16 flex-1 wrap-anywhere">{t.nombre}</span>
        </div>
      ))}
    </div>
  )
}

export function VistaBloque({ b, c, datos }: { b: Bloque; c: InicioWeb; datos: DatosVista }) {
  if (b.id === 'ofertas') {
    const nombre = datos.ofertas[0]?.campana
    return (
      <VistaOfertas
        inicio={c}
        titulo={nombre && datos.ofertas.every((t) => t.campana === nombre) ? nombre : ''}
        items={datos.ofertas}
      />
    )
  }
  if (b.id === 'portada') {
    const foto = leerInicio(c).imagen || (c.tema === 'azul' ? '/herramientas-movil.webp' : '')
    const banners = c.anuncios
      ? leerBanners(datos.anuncios)
          .filter((t) => vigente(t))
          .map((t) => <Campana key={t.id} datos={{ ...t, imagen: t.imagen_url }} />)
      : []
    const kits = c.kitsBanner
      ? datos.kits
          .filter((t) => t.banner)
          .slice(0, 3)
          .map((t, i) => (
            <Campana
              key={i}
              datos={{
                titulo: t.nombre,
                estilo: 'azul',
                texto: 'Llévalos juntos',
                boton: 'Ver kit',
                imagen: t.imagen ?? null,
                enlace: '/kits',
              }}
            />
          ))
      : []
    const piezas = c.kitsPrimero ? [...kits, ...banners] : [...banners, ...kits]
    return (
      <div className="space-y-2">
        {c.bienvenida && (
          <div className="overflow-hidden rounded-xl bg-white">
            <div
              className="relative isolate overflow-hidden p-4"
              style={{ background: fondo[c.tema], color: c.tema === 'sol' && !foto ? '#092844' : 'white' }}
            >
              {foto && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="absolute inset-0 -z-20 size-full object-cover" src={foto} referrerPolicy="no-referrer" alt="" />
                  <span className="absolute inset-0 -z-10 bg-linear-to-r from-[#081e35] via-[#081e35cc] to-transparent" />
                </>
              )}
              <h3 className="max-w-[75%] text-2xl leading-none font-bold wrap-anywhere">
                {b.titulo || 'Ferretería y eléctricos en Suba'}
              </h3>
              <p className="my-3 max-w-[75%] text-sm wrap-anywhere">
                {c.texto || 'Cotiza en línea. Recoge en tienda o pide a domicilio.'}
              </p>
              {c.accion && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-lg bg-[#ffdc14] p-2 text-sm font-bold wrap-anywhere text-[#092844]">
                  {c.boton || 'Ver catálogo'} <ArrowRight size={16} />
                </span>
              )}
            </div>
            {c.contacto && (
              <p className="flex items-center gap-1 p-2 text-xs font-semibold">
                <MapPin size={15} /> Calle 139, Suba
              </p>
            )}
          </div>
        )}
        {piezas.length > 0 && (
          <div className="flex snap-x gap-2 overflow-x-auto">
            {piezas.map((pieza, i) => (
              <div key={i} className="w-full shrink-0 snap-start overflow-hidden rounded-xl">
                {pieza}
              </div>
            ))}
          </div>
        )}
        {!piezas.length && !c.bienvenida && <p className="p-2 text-xs">Sin contenido visible</p>}
      </div>
    )
  }
  return (
    <div className="space-y-2 rounded-xl bg-[#f4f7fa] p-2 text-[#0a243e]">
      <h3 className="text-lg font-bold wrap-anywhere">{b.titulo || secciones[b.id]}</h3>
      {b.id === 'categorias' && <VistaCategorias items={datos.categorias} />}
      {(b.id === 'kits' || b.id === 'destacados') &&
        (datos[b.id].length ? (
          <Tarjetas items={datos[b.id].slice(0, b.limite)} />
        ) : (
          <p className="text-xs">Sin artículos publicados.</p>
        ))}
      {b.id === 'guia' &&
        ['Busca y elige la medida', 'Agrega a tu lista', 'Envía tu pedido'].map((t, i) => (
          <p key={t} className="text-sm font-medium">
            <span className="mr-2 inline-block size-6 rounded-full bg-[#ffdc14] text-center leading-6">{i + 1}</span>
            {t}
          </p>
        ))}
      {b.id === 'visita' && (
        <>
          <p className="text-sm">{datos.direccion}</p>
          <p className="text-sm">{datos.horario}</p>
          <span className="inline-block rounded-lg bg-[#ffdc14] p-2 text-sm font-bold">Cómo llegar</span>
        </>
      )}
    </div>
  )
}

export function VistaCompleta({ c, datos }: { c: InicioWeb; datos: DatosVista }) {
  const aviso = leerAviso(datos.aviso)
  return (
    <Vista>
      <div className="mx-auto max-h-[65svh] max-w-sm space-y-3 overflow-y-auto">
        {aviso && vigente(aviso) && <Cinta tono={aviso.tono}>{aviso.mensaje}</Cinta>}
        {c.bloques.map((b) => b.visible && <VistaBloque key={b.id} b={b} c={c} datos={datos} />)}
        {!c.bloques.some((b) => b.visible) && <p className="p-3 text-sm">Todas las secciones están ocultas.</p>}
      </div>
    </Vista>
  )
}
