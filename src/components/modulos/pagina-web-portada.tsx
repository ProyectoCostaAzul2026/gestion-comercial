'use client'

import { Vista, VistaCategorias, type DatosVista } from './vista-tienda'
import { EditorInicio } from './editor-inicio'
import { useMemo, useState, useTransition } from 'react'
import { Campana, Cinta } from '@/campanas/Campana'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ChevronDown, CalendarDays, ImageIcon, Megaphone, Plus, RotateCcw, Shapes, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { CampoImagen } from '@/components/ui/campo-imagen'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { imagenVisible, valorImagen, type ValorImagen } from '@/lib/imagenes'
import type { Database, Json } from '@/lib/supabase/database.types'
import {
  CATEGORIAS_PORTADA_POR_DEFECTO, LIMITES, TONOS_AVISO, enlaceValido, estadoVigencia, leerAviso, leerBanners, leerCategoriasWeb,
  ordenarCategorias, retirarBanner, semanaDesdeHoy, revisarAviso, revisarBanners, type AvisoWeb, type BannerWeb, type TonoAviso,
} from '@/lib/portada-web'

export interface ConfigPortada {
  datosVista: DatosVista
  web_inicio?: unknown
  web_aviso: unknown
  web_banners: unknown
  web_categorias: unknown
}

export interface CategoriaConProductos { id: string; nombre: string; productos: number }

const campo = 'h-11 border-linea-fuerte bg-superficie text-[16px] text-tinta placeholder:text-tenue'
const etiqueta = 'text-sm font-semibold text-suave'

type CambiosConfig = Database['public']['Tables']['configuracion_negocio']['Update']

/** Guarda columnas de configuracion_negocio; devuelve true si salió bien. */
function useGuardarConfig(configId: string | null) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  return async (cambios: CambiosConfig, aviso: string, bannersAnteriores?: unknown) => {
    if (!configId) {
      toast.error('Primero guarda los datos del negocio en Configuración')
      return false
    }
    const escritura = createClient()
      .from('configuracion_negocio')
      .update({ ...cambios, updated_at: new Date().toISOString() })
      .eq('id', configId)
    // No sobrescribir una publicación o retirada hecha desde otra sesión.
    const { data, error } = bannersAnteriores === undefined
      ? await escritura
      : await escritura.eq('web_banners', JSON.stringify(bannersAnteriores)).select('id').maybeSingle()
    if (error) {
      toast.error('No se guardó', { description: error.message })
      return false
    }
    if (bannersAnteriores !== undefined && !data) {
      toast.error('No se guardó la lista de banners', { description: 'La lista pudo cambiar en otra sesión. Recarga la página y vuelve a intentarlo.' })
      return false
    }
    toast.success(aviso, { description: 'La tienda se actualiza en unos minutos.' })
    iniciar(() => router.refresh())
    return true
  }
}

function Seccion({ id, icono: Icono, titulo, ayuda, children }: {
  id: string
  icono: typeof Megaphone
  titulo: string
  ayuda: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="space-y-4 rounded-2xl border border-linea bg-superficie p-4">
      <div>
        <h2 id={id} className="flex items-center gap-2 text-lg font-bold text-tinta">
          <Icono className="h-5 w-5" aria-hidden /> {titulo}
        </h2>
        <p className="text-sm text-suave">{ayuda}</p>
      </div>
      {children}
    </section>
  )
}

function EstadoChip({ x }: { x: { activo: boolean; desde: string | null; hasta: string | null } }) {
  const e = estadoVigencia(x)
  const tono = e.tono === 'activo' ? 'bg-entra/15 text-entra' : e.tono === 'espera' ? 'bg-aviso/15 text-tinta' : 'bg-realce text-suave'
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tono}`}>{e.texto}</span>
}

function Fechas({ id, desde, hasta, alCambiar }: {
  id: string
  desde: string
  hasta: string
  alCambiar: (desde: string, hasta: string) => void
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="flex flex-wrap items-center gap-1 sm:col-span-2">
        {[5, 7, 15, 30].map(d => <Button key={d} type="button" variant="outline" className="h-11 px-3" onClick={() => {
          const rango = semanaDesdeHoy(new Date(), d)
          alCambiar(rango.desde, rango.hasta)
        }}>
          {d === 5 && <CalendarDays aria-hidden />} {d} días
        </Button>)}
        {(desde || hasta) && (
          <Button type="button" variant="ghost" className="h-11 px-2" onClick={() => alCambiar('', '')}>Borrar fechas</Button>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-desde`} className="text-xs text-suave">Desde (opcional)</Label>
        <Input id={`${id}-desde`} type="date" className={campo} value={desde} onChange={e => alCambiar(e.target.value, hasta)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-hasta`} className="text-xs text-suave">Hasta (opcional)</Label>
        <Input id={`${id}-hasta`} type="date" className={campo} value={hasta} onChange={e => alCambiar(desde, e.target.value)} />
      </div>
    </div>
  )
}

export function PaginaWebPortada({ configId, config, categorias }: {
  configId: string | null
  config: ConfigPortada
  categorias: CategoriaConProductos[] | null
}) {
  const [vista, ver] = useState('Diseño')
  const guardar = useGuardarConfig(configId)
  return (
    <div className="space-y-4">
      <nav aria-label="Editar portada" className="mx-auto flex max-w-4xl border-b border-linea">
        {['Diseño', 'Banners', 'Franja', 'Categorías'].map(t =>
          <button type="button" key={t} id={t === 'Diseño' ? 'portada-diseno' : undefined} onClick={() => ver(t)} aria-pressed={vista === t}
            className="h-11 flex-1 border-b-2 border-transparent text-xs font-semibold text-suave hover:text-tinta aria-pressed:border-accion aria-pressed:text-tinta sm:text-sm">{t}</button>)}
      </nav>
      <div hidden={vista !== 'Diseño'}>
        <EditorInicio datos={config.datosVista} valor={config.web_inicio} guardar={web_inicio => guardar({ web_inicio: web_inicio as unknown as Json }, 'Diseño guardado')} />
      </div>
      <div hidden={vista !== 'Franja'} className="mx-auto max-w-4xl">
        <FranjaAviso configId={configId} guardado={leerAviso(config.web_aviso)} />
      </div>
      <div hidden={vista !== 'Banners'}>
        <Banners configId={configId} iniciales={config.web_banners} />
        <div className="mt-4 rounded-2xl border border-linea bg-superficie p-4 text-sm text-suave">
          <h3 className="font-bold text-tinta">Banners automáticos</h3>
          <p className="mt-1">En Diseño, usa el ojo junto a «Ofertas del día» y guarda. En Kits, elige «Retirar banner» en el kit correspondiente.</p>
          <div className="mt-2 flex flex-wrap gap-x-5 font-semibold text-enlace">
            <button type="button" className="min-h-11" onClick={() => {
              ver('Diseño')
              document.getElementById('portada-diseno')?.focus()
            }}>Ir a Diseño</button>
            <Link className="inline-flex min-h-11 items-center" href="/dashboard/kits">Ir a Kits</Link>
          </div>
        </div>
      </div>
      <div hidden={vista !== 'Categorías'} className="mx-auto max-w-4xl">
      {categorias ? (
        <CategoriasPortada key={categorias.map(c => c.id + c.productos).join('|')}
          configId={configId} categorias={categorias} guardado={config.web_categorias} />
      ) : (
        <p role="alert" className="rounded-xl bg-aviso/10 p-4 text-sm text-tinta">
          Faltan datos del catálogo. Guarda tus cambios y recarga la página para ordenar las categorías.
        </p>
      )}
      </div>
    </div>
  )
}

// ── Franja de aviso ────────────────────────────────────────────────────────────────────────────────────────────────

function FranjaAviso({ configId, guardado }: { configId: string | null; guardado: AvisoWeb | null }) {
  const guardarConfig = useGuardarConfig(configId)
  const [mensaje, setMensaje] = useState(guardado?.mensaje ?? '')
  const [enlace, setEnlace] = useState(guardado?.enlace ?? '')
  const [tono, setTono] = useState<TonoAviso>(guardado?.tono ?? 'info')
  const [desde, setDesde] = useState(guardado?.desde ?? '')
  const [hasta, setHasta] = useState(guardado?.hasta ?? '')
  const [activo, setActivo] = useState(guardado?.activo ?? true)
  const [guardando, setGuardando] = useState(false)

  const aviso: AvisoWeb = {
    mensaje: mensaje.trim().replace(/\s+/g, ' '),
    enlace: enlace.trim() || null,
    tono,
    desde: desde || null,
    hasta: hasta || null,
    activo,
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const problema = revisarAviso(aviso)
    if (problema) {
      toast.error(problema)
      return
    }
    setGuardando(true)
    await guardarConfig({ web_aviso: aviso as unknown as Json }, 'Franja de aviso guardada')
    setGuardando(false)
  }

  async function quitar() {
    const ok = await confirmar({ titulo: 'Quitar la franja de aviso', mensaje: 'La tienda deja de mostrarla.', textoConfirmar: 'Quitar' })
    if (!ok) return
    setGuardando(true)
    const listo = await guardarConfig({ web_aviso: null }, 'Franja de aviso quitada')
    setGuardando(false)
    if (listo) {
      setMensaje('')
      setEnlace('')
      setDesde('')
      setHasta('')
      setActivo(true)
    }
  }

  return (
    <Seccion id="franja-titulo" icono={Megaphone} titulo="Franja de aviso"
      ayuda="Un mensaje corto arriba de todas las páginas de la tienda: horarios de fin de año, envíos, una oferta.">
      {guardado && <div><EstadoChip x={guardado} /></div>}
      <form onSubmit={guardar} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="aviso-mensaje" className={etiqueta}>Mensaje</Label>
          <Textarea id="aviso-mensaje" value={mensaje} maxLength={LIMITES.mensaje} rows={2}
            onChange={e => setMensaje(e.target.value)} placeholder="Ej.: El 24 y el 31 de diciembre cerramos a las 2 p. m." />
          <p className="text-right text-xs text-suave">{mensaje.length}/{LIMITES.mensaje}</p>
        </div>

        <div className="space-y-2">
          <p className={etiqueta}>Color</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Color de la franja">
            {TONOS_AVISO.map(t => (
              <button key={t.id} type="button" aria-pressed={tono === t.id} onClick={() => setTono(t.id)}
                className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ${t.muestra} ${tono === t.id ? 'ring-2 ring-tinta ring-offset-2 ring-offset-superficie' : ''}`}>
                {t.etiqueta}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="aviso-enlace" className={etiqueta}>Enlace (opcional)</Label>
          <Input id="aviso-enlace" className={campo} value={enlace} onChange={e => setEnlace(e.target.value)}
            autoComplete="off" spellCheck={false} placeholder="/contacto" />
          <p className="text-xs text-suave">Una página de la tienda, como /contacto o /catalogo, o una dirección que empiece por https://.</p>
        </div>

        <Fechas id="aviso" desde={desde} hasta={hasta} alCambiar={(d, h) => { setDesde(d); setHasta(h) }} />

        <label className="flex items-center gap-2 text-sm font-semibold text-tinta">
          <Switch checked={activo} onCheckedChange={setActivo} /> Mostrar en la tienda
        </label>

        {aviso.mensaje && (
          <div className="space-y-1">
            <p className="text-xs text-suave">Vista previa{activo ? '' : ' · franja apagada'}</p>
            <div className="overflow-hidden rounded-xl">
              <Cinta tono={tono}>{aviso.mensaje}{aviso.enlace && <b> Ver más</b>}</Cinta>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={guardando} className="h-11 flex-1 rounded-xl bg-accion font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
            {guardando ? 'Guardando…' : 'Guardar franja'}
          </Button>
          {guardado && (
            <Button type="button" variant="outline" className="h-11" disabled={guardando} onClick={quitar}>Quitar franja</Button>
          )}
        </div>
      </form>
    </Seccion>
  )
}

// ── Banners ────────────────────────────────────────────────────────────────────────────────────────────────────────

interface BannerEditable extends Omit<BannerWeb, 'imagen_url' | 'texto' | 'enlace' | 'desde' | 'hasta'> {
  texto: string
  enlace: string
  desde: string
  hasta: string
  imagen: ValorImagen
}

const aEditable = (b: BannerWeb): BannerEditable => ({
  id: b.id,
  estilo: b.estilo,
  boton: b.boton,
  titulo: b.titulo,
  texto: b.texto ?? '',
  enlace: b.enlace ?? '',
  desde: b.desde ?? '',
  hasta: b.hasta ?? '',
  activo: b.activo,
  imagen: valorImagen(b.imagen_url),
})

const aBanner = (b: BannerEditable): BannerWeb => ({
  id: b.id,
  estilo: b.estilo,
  boton: b.boton?.trim() || null,
  titulo: b.titulo.trim().replace(/\s+/g, ' '),
  texto: b.texto.trim().replace(/\s+/g, ' ') || null,
  imagen_url: imagenVisible(b.imagen) || null,
  enlace: b.enlace.trim() || null,
  desde: b.desde || null,
  hasta: b.hasta || null,
  activo: b.activo,
})

const idNuevo = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const ESTILOS = [
  { id: 'sol', nombre: 'Sol', color: '#ffdc14' },
  { id: 'azul', nombre: 'Azul', color: '#0156a1' },
  { id: 'noche', nombre: 'Noche', color: '#09233c' },
] as const

function VistaBanner({ banner }: { banner: BannerWeb }) {
  const url = banner.imagen_url
  const imagen = url?.startsWith('https://') && enlaceValido(url) ? url : null
  return (
    <figure className="space-y-2">
      <figcaption className="text-xs font-semibold text-suave">Vista previa en la tienda</figcaption>
      <div className="overflow-hidden rounded-2xl">
        <Campana datos={{
          ...banner, imagen, titulo: banner.titulo || 'Título del banner',
          enlace: banner.enlace && enlaceValido(banner.enlace) ? banner.enlace : null,
        }} />
      </div>
    </figure>
  )
}

function Banners({ configId, iniciales }: { configId: string | null; iniciales: unknown }) {
  const guardarConfig = useGuardarConfig(configId)
  const [base, setBase] = useState(iniciales)
  const guardados = leerBanners(base)
  const [lista, setLista] = useState<BannerEditable[]>(() => guardados.map(aEditable))
  const [guardando, setGuardando] = useState(false)

  const cambiar = (i: number, cambios: Partial<BannerEditable>) =>
    setLista(l => l.map((b, j) => (j === i ? { ...b, ...cambios } : b)))
  const mover = (i: number, d: -1 | 1) =>
    setLista(l => {
      const j = i + d
      if (j < 0 || j >= l.length) return l
      const n = [...l]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  async function publicar(banners: unknown[], aviso: string) {
    setGuardando(true)
    try {
      if (!await guardarConfig({ web_banners: banners as Json }, aviso, base)) return false
      setBase(banners)
      return true
    } finally {
      setGuardando(false)
    }
  }

  async function eliminar(b: BannerEditable, i: number) {
    const original = guardados.find(g => g.id === b.id)
    const nombre = original?.titulo || b.titulo.trim() || `Banner ${i + 1}`
    const ok = await confirmar({
      titulo: original ? '¿Eliminar este banner?' : '¿Descartar este borrador?',
      mensaje: original
        ? 'Se eliminará de la portada sin esperar al vencimiento. Las promociones seguirán vigentes. Esta acción no se puede deshacer.'
        : 'Se perderán los cambios de este borrador. La tienda seguirá igual.',
      detalle: [{ etiqueta: `Banner ${i + 1}`, valor: <span className="wrap-anywhere">{nombre}</span> }],
      tono: 'peligro',
      textoConfirmar: original ? 'Eliminar banner' : 'Descartar',
      textoCancelar: 'Cancelar',
    })
    if (!ok) return
    if (original) {
      // El resto del formulario puede incluir borradores o ediciones aún sin publicar.
      const otros = retirarBanner(base, b.id)
      if (!otros) {
        toast.error('No se pudo identificar un único banner para eliminar.')
        return
      }
      if (!await publicar(otros, 'Banner eliminado')) return
    }
    setLista(l => l.filter(item => item.id !== b.id))
  }

  async function guardar() {
    const banners = lista.map(aBanner)
    const problema = revisarBanners(banners)
    if (problema) {
      toast.error(problema)
      return
    }
    if (banners.some(b => b.imagen_url && !/^https:\/\//.test(b.imagen_url))) {
      toast.error('Las imágenes de los banners deben ser fotos subidas o enlaces que empiecen por https://')
      return
    }
    await publicar(banners, 'Banners guardados')
  }

  return (
    <fieldset disabled={guardando} aria-busy={guardando} className="min-w-0">
    <Seccion id="banners-titulo" icono={ImageIcon} titulo="Banners de la portada"
      ayuda={`Publica hasta ${LIMITES.banners} anuncios. Guarda los cambios al final. Si eliminas un banner, basta con confirmar.`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full text-sm font-bold text-tinta">Crear desde una plantilla</span>
        {[
          { titulo: 'Herramientas', enlace: '/catalogo/herramientas-manuales', estilo: 'sol', boton: 'Explorar' },
          { titulo: 'Kits', enlace: '/kits', estilo: 'azul', boton: 'Ver kits' },
          { titulo: 'Cómo pedir', enlace: '/como-pedir', estilo: 'noche', boton: 'Ver pasos' },
          { titulo: 'Visítanos', enlace: '/contacto', estilo: 'azul', boton: 'Ver ubicación' },
        ].map(t => <Button key={t.titulo} variant="outline" disabled={lista.length >= LIMITES.banners}
          onClick={() => setLista(l => [{ ...t, estilo: t.estilo as BannerWeb['estilo'], id: idNuevo(), texto: '', ...semanaDesdeHoy(new Date(), 5),
            activo: true, imagen: { subida: '', enlace: '' } }, ...l])}>
          <Plus />{t.titulo}
        </Button>)}
      </div>
      {lista.length === 0 && (
        <p className="rounded-xl border border-dashed border-linea px-3 py-4 text-center text-sm text-suave">
          Agrega un anuncio para acompañar la portada de la tienda.
        </p>
      )}
      <datalist id="destinos-banner">
        <option value="/ofertas">Ofertas</option>
        <option value="/kits">Kits</option>
        <option value="/catalogo">Catálogo</option>
        <option value="/catalogo/herramientas-manuales">Herramientas manuales</option>
        <option value="/catalogo/iluminacion">Iluminación</option>
        <option value="/como-pedir">Cómo pedir</option>
        <option value="/lista">Mi lista</option>
        <option value="/contacto">Contacto</option>
        <option value="/app">Instalar la tienda</option>
      </datalist>
      <ol className="grid items-start gap-4 xl:grid-cols-2">
        {lista.map((b, i) => (
          <li key={b.id} className="min-w-0 space-y-3 rounded-2xl border border-linea bg-superficie-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-tinta">Banner {i + 1}</span>
                <EstadoChip x={{ activo: b.activo, desde: b.desde || null, hasta: b.hasta || null }} />
              </div>
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon-sm" className="size-11" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir el banner ${i + 1}`}>
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" className="size-11" disabled={i === lista.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar el banner ${i + 1}`}>
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>

            <VistaBanner banner={aBanner(b)} />
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <button type="button" aria-label="Duplicar como borrador" disabled={lista.length >= LIMITES.banners} onClick={() => {
                const copia = { ...b, id: idNuevo(), activo: false }
                setLista(l => [...l.slice(0,i+1), copia, ...l.slice(i+1)])
              }} className="min-h-11 text-sm font-semibold text-tinta disabled:opacity-40">Duplicar<span className="max-[374px]:hidden"> como borrador</span></button>
              <Button type="button" variant="ghost" className="h-11 px-2 text-sale hover:bg-sale/10 hover:text-sale"
                onClick={() => eliminar(b, i)} aria-label={`Eliminar banner ${i + 1}`}>
                <Trash2 aria-hidden /> Eliminar
              </Button>
            </div>
            <details className="group space-y-4" open={!guardados.some(g => g.id === b.id)}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl border border-linea-fuerte bg-superficie px-3 text-sm font-semibold text-tinta">
                Editar banner {i + 1}
                <ChevronDown className="size-4 group-open:rotate-180 motion-safe:transition-transform motion-safe:duration-150" aria-hidden />
              </summary>
              <div className="space-y-1">
                <Label htmlFor={`${b.id}-titulo`} className="text-xs text-suave">Título</Label>
                <Textarea rows={1} id={`${b.id}-titulo`} className={`${campo} h-auto min-h-11`} maxLength={LIMITES.titulo} value={b.titulo}
                  onChange={e => cambiar(i, { titulo: e.target.value })} placeholder="Ej.: Todo para la instalación eléctrica" />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${b.id}-texto`} className="text-xs text-suave">Texto corto (opcional)</Label>
                <Textarea rows={2} id={`${b.id}-texto`} className={`${campo} h-auto`} maxLength={LIMITES.texto} value={b.texto}
                  onChange={e => cambiar(i, { texto: e.target.value })} placeholder="Ej.: Cables, tomas y breakers de marcas reconocidas" />
              </div>

              <fieldset className="min-w-0 space-y-2">
                <legend className="text-sm font-semibold text-tinta">Estilo del banner</legend>
                <div className="flex flex-wrap gap-2">
                  {ESTILOS.map(e => (
                    <button key={e.id} type="button" aria-pressed={b.estilo === e.id} onClick={() => cambiar(i, { estilo: e.id })}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-linea-fuerte px-3 text-sm font-semibold text-tinta aria-pressed:ring-2 aria-pressed:ring-tinta">
                      <span className="size-4 rounded-full border border-white/40" style={{ backgroundColor: e.color }} />
                      {e.nombre}
                    </button>
                  ))}
                </div>
              </fieldset>

              <CampoImagen etiqueta="Imagen" vistaPrevia={false} carpeta="banners" forma="logo" enlaceDeRespaldo={false}
                valor={b.imagen} onCambio={v => cambiar(i, { imagen: v })}
                claseCampo={campo} claseEtiqueta="text-xs text-suave"
                ayudaEnlace="Usa una foto horizontal con el motivo a la derecha. Sin foto, un enlace de categoría muestra su ilustración." />

              <div className="space-y-1">
                <Label htmlFor={`${b.id}-enlace`} className="text-xs text-suave">Al tocarlo lleva a (opcional)</Label>
                <Input id={`${b.id}-enlace`} list="destinos-banner" className={campo} value={b.enlace} autoComplete="off" spellCheck={false}
                  onChange={e => cambiar(i, { enlace: e.target.value })} placeholder="/catalogo" />
              </div>

              {b.enlace.trim() && (
                <div className="space-y-1">
                  <Label htmlFor={`${b.id}-boton`} className="text-xs text-suave">Texto del botón</Label>
                  <Input id={`${b.id}-boton`} value={b.boton ?? ''} maxLength={24} className={campo}
                    placeholder="Ver más" onChange={e => cambiar(i, { boton: e.target.value })} />
                </div>
              )}

              <Fechas id={b.id} desde={b.desde} hasta={b.hasta} alCambiar={(d, h) => cambiar(i, { desde: d, hasta: h })} />

              <label className="flex items-center gap-2 text-sm font-semibold text-tinta">
                <Switch checked={b.activo} onCheckedChange={v => cambiar(i, { activo: v })} /> Mostrar en la tienda
              </label>
            </details>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={lista.length >= LIMITES.banners}
          onClick={() => setLista(l => [...l, { id: idNuevo(), estilo: 'sol', boton: null, titulo: '', texto: '', enlace: '', desde: '', hasta: '', activo: true, imagen: { subida: '', enlace: '' } }])}>
          <Plus className="h-4 w-4" aria-hidden /> Agregar banner
        </Button>
        <Button type="button" disabled={guardando} onClick={guardar}
          className="h-11 flex-1 rounded-xl bg-accion font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
          {guardando ? 'Guardando…' : 'Guardar banners'}
        </Button>
      </div>
    </Seccion>
    </fieldset>
  )
}

// ── Categorías ─────────────────────────────────────────────────────────────────────────────────────────────────────

function CategoriasPortada({ configId, categorias, guardado }: {
  configId: string | null
  categorias: CategoriaConProductos[]
  guardado: unknown
}) {
  const guardarConfig = useGuardarConfig(configId)
  const inicial = useMemo(() => ordenarCategorias(categorias, leerCategoriasWeb(guardado)), [categorias, guardado])
  const elegidas = leerCategoriasWeb(guardado).length > 0
  const [lista, setLista] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const enPortada = lista.filter(c => c.portada).length

  const mover = (i: number, d: -1 | 1) =>
    setLista(l => {
      const j = i + d
      if (j < 0 || j >= l.length) return l
      const n = [...l]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  async function guardar() {
    if (enPortada === 0) {
      toast.error('Elige al menos una categoría para la portada')
      return
    }
    setGuardando(true)
    await guardarConfig(
      { web_categorias: lista.map(c => ({ id: c.id, portada: c.portada })) as unknown as Json },
      'Orden de las categorías guardado',
    )
    setGuardando(false)
  }

  async function volverAlAutomatico() {
    const ok = await confirmar({
      titulo: 'Volver al orden automático',
      mensaje: `Las categorías se ordenan de la que tiene más productos a la que tiene menos, y la portada muestra las primeras ${CATEGORIAS_PORTADA_POR_DEFECTO}.`,
      textoConfirmar: 'Volver al automático',
    })
    if (!ok) return
    setGuardando(true)
    const listo = await guardarConfig({ web_categorias: [] }, 'Las categorías vuelven al orden automático')
    setGuardando(false)
    if (listo) setLista(ordenarCategorias(categorias, []))
  }

  return (
    <Seccion id="categorias-titulo" icono={Shapes} titulo="Categorías"
      ayuda="El orden en que salen en la tienda y cuáles se muestran en la portada. Solo aparecen las que tienen productos en la web.">
      <p className="text-sm text-suave">
        {elegidas ? 'Orden elegido a mano.' : `Hoy el orden es automático: de la que tiene más productos a la que tiene menos, con las primeras ${CATEGORIAS_PORTADA_POR_DEFECTO} en la portada.`}
        {' '}{enPortada} en la portada.
      </p>
      <Vista>{enPortada ? <VistaCategorias items={lista.filter(t => t.portada)} /> : <p className="p-2 text-sm">Sin categorías seleccionadas.</p>}</Vista>
      {lista.length === 0 && <p className="text-sm text-suave">Aún no hay categorías con productos en la web.</p>}
      <ol className="divide-y divide-linea overflow-hidden rounded-xl border border-linea bg-superficie-2">
        {lista.map((c, i) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-2 px-2 py-2 sm:flex-nowrap sm:px-3">
            <span className="w-6 shrink-0 text-right text-xs text-suave">{i + 1}</span>
            <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-2rem)]">
              <p className="wrap-anywhere text-sm font-semibold text-tinta">{c.nombre}</p>
              <p className="text-xs text-suave">{c.productos.toLocaleString('es-CO')} productos en la web</p>
            </div>
            <label className="mr-auto flex min-h-11 items-center gap-2 text-sm text-suave">
              Portada
              <Switch checked={c.portada} aria-label={`Mostrar ${c.nombre} en la portada`}
                onCheckedChange={v => setLista(l => l.map((x, j) => (j === i ? { ...x, portada: v } : x)))} />
            </label>
            <Button type="button" variant="ghost" size="icon-sm" className="size-11" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${c.nombre}`}>
              <ArrowUp className="h-4 w-4" aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" className="size-11" disabled={i === lista.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar ${c.nombre}`}>
              <ArrowDown className="h-4 w-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {elegidas && (
          <Button type="button" variant="outline" className="h-11" disabled={guardando} onClick={volverAlAutomatico}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Orden automático
          </Button>
        )}
        <Button type="button" disabled={guardando || lista.length === 0} onClick={guardar}
          className="h-11 flex-1 rounded-xl bg-accion font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
          {guardando ? 'Guardando…' : 'Guardar orden'}
        </Button>
      </div>
    </Seccion>
  )
}
