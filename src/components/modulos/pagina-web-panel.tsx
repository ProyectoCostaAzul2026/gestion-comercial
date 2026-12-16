'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Search, Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Dialogo, PieDialogo } from '@/components/ui/dialogo'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { toast } from '@/lib/avisos'
import { ORIGEN_FOTO, resumirWeb, sinTildes, type GrupoWeb, type OrigenFoto } from '@/lib/pagina-web'

type Filtro = 'todos' | 'en_web' | 'fuera' | 'destacados' | 'terceros' | 'sin_foto'

const FILTROS: { id: Filtro; etiqueta: string }[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'en_web', etiqueta: 'En la web' },
  { id: 'fuera', etiqueta: 'Fuera de la web' },
  { id: 'destacados', etiqueta: 'Destacados' },
  { id: 'terceros', etiqueta: 'Fotos de terceros' },
  { id: 'sin_foto', etiqueta: 'Sin foto' },
]

/** Fotos que no son nuestras: sirven para las pruebas, pero antes del lanzamiento hay que cambiarlas por propias. */
const DE_TERCEROS: OrigenFoto[] = ['tienda', 'proveedor', 'libre', 'otra']

const POR_PAGINA = 60

const cumple = (g: GrupoWeb, filtro: Filtro) => {
  switch (filtro) {
    case 'en_web': return g.publicadas > 0
    case 'fuera': return g.publicadas === 0
    case 'destacados': return g.destacado
    case 'terceros': return DE_TERCEROS.includes(g.origen)
    case 'sin_foto': return g.origen === 'sin_foto'
    default: return true
  }
}

const cifra = (n: number) => n.toLocaleString('es-CO')

export function PaginaWebPanel({ grupos, error, errorCatalogo, tienda }: {
  grupos: GrupoWeb[]
  error: string | null
  errorCatalogo: string | null
  tienda?: React.ReactNode
}) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  const [buscar, setBuscar] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [limite, setLimite] = useState(POR_PAGINA)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [editando, setEditando] = useState<GrupoWeb | null>(null)
  const [nombre, setNombre] = useState('')

  const resumen = useMemo(() => resumirWeb(grupos), [grupos])
  const lista = useMemo(() => {
    const q = sinTildes(buscar.trim())
    const palabras = q ? q.split(/\s+/) : []
    return grupos.filter(g => cumple(g, filtro) && palabras.every(p => g.busqueda.includes(p)))
  }, [grupos, buscar, filtro])

  async function guardar(g: GrupoWeb, cambios: { web_publicar?: boolean; web_destacado?: boolean; web_nombre?: string | null }, aviso: string) {
    setOcupado(g.clave)
    const supabase = createClient()
    const { error } = await supabase.from('productos').update(cambios).in('id', g.ids)
    setOcupado(null)
    if (error) {
      toast.error('No se guardó el cambio', { description: error.message })
      return false
    }
    toast.success(aviso)
    iniciar(() => router.refresh())
    return true
  }

  function abrirNombre(g: GrupoWeb) {
    setEditando(g)
    setNombre(g.nombrePropio ?? g.nombreWeb ?? g.nombreSistema)
  }

  async function guardarNombre(volverAlSugerido: boolean) {
    if (!editando) return
    const limpio = nombre.trim().replace(/\s+/g, ' ')
    if (!volverAlSugerido && !limpio) {
      toast.error('Escribe un nombre o vuelve al sugerido')
      return
    }
    const ok = await guardar(
      editando,
      { web_nombre: volverAlSugerido ? null : limpio },
      volverAlSugerido ? 'Vuelve a usar el nombre sugerido' : 'Nombre para la web guardado',
    )
    if (ok) setEditando(null)
  }

  const terceros = DE_TERCEROS.reduce((s, o) => s + resumen.porOrigen[o], 0)

  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Página web"
        atras="/dashboard"
        subtitulo="Qué productos salen en la página, con qué nombre y cuáles van destacados."
      />

      {tienda}

      {error && <p className="rounded-2xl border border-brand-red/40 bg-brand-red/10 px-3 py-2 text-sm text-sale">No se pudieron leer los productos: {error}</p>}
      {errorCatalogo && <p className="rounded-2xl border border-aviso/40 bg-aviso/15 px-3 py-2 text-sm text-tinta">No se pudo leer lo que hoy muestra la página, así que los nombres son los del sistema. Detalle: {errorCatalogo}</p>}

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Resumen">
        <Cifra etiqueta="Productos en la web" valor={cifra(resumen.gruposEnWeb)} detalle={`de ${cifra(resumen.grupos)}, con ${cifra(resumen.medidasEnWeb)} medidas`} />
        <Cifra etiqueta="Destacados" valor={cifra(resumen.destacados)} detalle="salen primero en la página" />
        <Cifra etiqueta="Fotos propias" valor={cifra(resumen.porOrigen.propia)} detalle="subidas desde el sistema" />
        <Cifra etiqueta="Fotos de terceros" valor={cifra(terceros)} detalle={`y ${cifra(resumen.porOrigen.sin_foto)} sin foto`} />
      </section>

      <p className="rounded-2xl border border-linea bg-superficie px-3 py-2 text-sm text-suave">
        Las fotos de tiendas, proveedores u otras páginas sirven mientras probamos. Antes de abrir la página al público hay que
        cambiarlas por fotos propias, que se toman con el botón de foto de cada producto en Inventario.
      </p>

      <div className="space-y-2">
        <label className="relative block">
          <span className="sr-only">Buscar producto</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-suave" aria-hidden />
          <Input value={buscar} onChange={e => { setBuscar(e.target.value); setLimite(POR_PAGINA) }}
            placeholder="Buscar por nombre, marca o código" className="h-10 pl-9" />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar">
          {FILTROS.map(f => {
            const activo = filtro === f.id
            return (
              <button key={f.id} type="button" aria-pressed={activo} onClick={() => { setFiltro(f.id); setLimite(POR_PAGINA) }}
                className={`h-9 rounded-full px-3.5 text-sm font-semibold ${activo ? 'bg-tinta text-fondo' : 'bg-superficie text-suave hover:text-tinta'}`}>
                {f.etiqueta}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-suave">{cifra(lista.length)} productos</p>
      </div>

      <ul className="space-y-2">
        {lista.slice(0, limite).map(g => (
          <Fila key={g.clave} g={g} ocupado={ocupado === g.clave}
            alPublicar={v => guardar(g, { web_publicar: v }, v ? 'Ahora sale en la página' : 'Ya no sale en la página')}
            alDestacar={v => guardar(g, { web_destacado: v }, v ? 'Marcado como destacado' : 'Ya no es destacado')}
            alEditar={() => abrirNombre(g)} />
        ))}
      </ul>
      {lista.length > limite && (
        <Button variant="outline" className="w-full" onClick={() => setLimite(l => l + POR_PAGINA)}>
          Ver más ({cifra(lista.length - limite)} restantes)
        </Button>
      )}
      {lista.length === 0 && <p className="py-8 text-center text-sm text-suave">No hay productos con ese filtro.</p>}

      <Dialogo abierto={!!editando} alCambiar={v => { if (!v) setEditando(null) }}
        titulo="Nombre en la página"
        descripcion="Solo cambia lo que ve el público. El nombre del sistema sigue igual.">
        {editando && (
          <div className="space-y-3">
            <p className="text-xs text-suave">En el sistema: <span className="text-tinta">{editando.nombreSistema}</span></p>
            <Input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={120} autoFocus aria-label="Nombre para la página" />
            <PieDialogo>
              {editando.nombrePropio && (
                <Button variant="ghost" disabled={ocupado === editando.clave} onClick={() => guardarNombre(true)}>
                  Volver al nombre sugerido
                </Button>
              )}
              <Button disabled={ocupado === editando.clave} onClick={() => guardarNombre(false)}>Guardar</Button>
            </PieDialogo>
          </div>
        )}
      </Dialogo>
    </div>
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

function Fila({ g, ocupado, alPublicar, alDestacar, alEditar }: {
  g: GrupoWeb
  ocupado: boolean
  alPublicar: (v: boolean) => void
  alDestacar: (v: boolean) => void
  alEditar: () => void
}) {
  const origen = ORIGEN_FOTO[g.origen]
  const publicado = g.publicadas > 0
  const titulo = g.nombrePropio ?? g.nombreWeb ?? g.nombreSistema
  // Marcado para publicar pero sin ninguna medida en la página: le falta precio o está por completar
  const noAparece = publicado && g.enWeb === 0
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-linea bg-superficie p-3">
      <MiniaturaProducto url={g.imagenUrl} nombre={titulo} tam="md" className="rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <p className="min-w-0 flex-1 text-sm font-semibold text-tinta">{titulo}</p>
          <button type="button" onClick={alEditar} className="shrink-0 rounded-lg p-1 text-suave hover:text-tinta" aria-label={`Cambiar el nombre de ${titulo} en la página`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
        {titulo !== g.nombreSistema && <p className="text-xs text-suave">En el sistema: {g.nombreSistema}</p>}
        <p className="text-xs text-suave">
          {[g.categoria, g.marca, `${g.medidas} ${g.medidas === 1 ? 'medida' : 'medidas'}`].filter(Boolean).join(' · ')}
          {publicado && g.publicadas < g.medidas && ` · ${g.publicadas} publicadas`}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span title={origen.detalle} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${origen.tono}`}>{origen.etiqueta}</span>
          {g.nombrePropio && <span className="rounded-full bg-velo px-2 py-0.5 text-xs font-semibold text-tinta">Nombre escrito a mano</span>}
          {noAparece && <span className="rounded-full bg-aviso/15 px-2 py-0.5 text-xs font-semibold text-tinta">No aparece: le falta precio o está por completar</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2.5">
        <label className="flex items-center gap-2 text-xs text-suave">
          En la web
          <Switch checked={publicado} disabled={ocupado} onCheckedChange={v => alPublicar(v)} aria-label={`Publicar ${titulo}`} />
        </label>
        <button type="button" disabled={ocupado || !publicado} aria-pressed={g.destacado} onClick={() => alDestacar(!g.destacado)}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold disabled:opacity-40 ${g.destacado ? 'bg-brand-yellow/20 text-tinta' : 'bg-fondo text-suave hover:text-tinta'}`}>
          <Star className={`h-3.5 w-3.5 ${g.destacado ? 'fill-brand-yellow text-brand-yellow' : ''}`} aria-hidden />
          {g.destacado ? 'Destacado' : 'Destacar'}
        </button>
      </div>
    </li>
  )
}
