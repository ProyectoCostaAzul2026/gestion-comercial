'use client'

import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BadgePercent,
  BookOpen,
  Boxes,
  ChevronDown,
  Eye,
  EyeOff,
  LayoutGrid,
  MapPin,
  PanelsTopLeft,
  RotateCcw,
  Save,
  Star,
} from 'lucide-react'
import { leerInicio, secciones, temas, type Bloque, type InicioWeb, type Seccion } from '@/lib/inicio'
import { CampoImagen } from '@/components/ui/campo-imagen'
import { valorImagen, imagenVisible } from '@/lib/imagenes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'

const iconos = {
  portada: PanelsTopLeft,
  ofertas: BadgePercent,
  categorias: LayoutGrid,
  destacados: Star,
  kits: Boxes,
  guia: BookOpen,
  visita: MapPin,
}
const notas = {
  portada: 'Mensaje inicial, botones y carrusel',
  ofertas: 'Se activa con los descuentos vigentes',
  categorias: 'Selección y orden en Categorías',
  destacados: 'Elige los artículos en Productos',
  kits: 'Se muestran los kits publicados',
  guia: 'Pasos para hacer un pedido',
  visita: 'Dirección, horarios y mapa',
}
const colores = { sol: '#ffcf30', noche: '#0a243e', azul: '#0755a4' }
const campo = 'block space-y-1 text-sm font-semibold text-suave'
const control = 'grid size-11 shrink-0 place-items-center rounded-xl text-suave hover:bg-realce disabled:opacity-25'

export function EditorInicio({ valor, guardar }: { valor: unknown; guardar: (c: InicioWeb) => Promise<boolean> }) {
  const [c, set] = useState(() => leerInicio(valor))
  const [activo, abrir] = useState<Seccion | null>(null)
  const [espera, esperar] = useState(false)
  const [base, setBase] = useState(() => JSON.stringify(c))
  const cambios = JSON.stringify(c) !== base
  function editar(id: Seccion, cambio: Partial<Bloque>) {
    set({ ...c, bloques: c.bloques.map((b) => (b.id === id ? { ...b, ...cambio } : b)) })
  }
  function mover(i: number, paso: number) {
    const bloques = [...c.bloques]
    bloques.splice(i + paso, 0, ...bloques.splice(i, 1))
    set({ ...c, bloques })
  }
  async function publicar() {
    const inicio = leerInicio(c)
    if (c.imagen.trim() && !inicio.imagen) {
      toast.error('La imagen debe usar una dirección https')
      return
    }
    if (inicio.ruta !== c.ruta.trim()) {
      toast.error('El destino debe empezar con / y ser una página de la tienda')
      return
    }
    esperar(true)
    try {
      if (await guardar(inicio)) {
        setBase(JSON.stringify(inicio))
        set(inicio)
      }
    } finally {
      esperar(false)
    }
  }
  function interruptor(k: 'bienvenida' | 'accion' | 'contacto' | 'anuncios' | 'kitsBanner' | 'kitsPrimero', texto: string) {
    return (
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-tinta">
        {texto}
        <Switch checked={c[k]} onCheckedChange={(v) => set({ ...c, [k]: v })} />
      </label>
    )
  }
  function opciones(b: Bloque) {
    const esOferta = b.id === 'ofertas'
    const k = esOferta ? 'temaOferta' : 'tema'
    return (
      <div className="space-y-4 rounded-xl bg-superficie-2 p-3">
        {(esOferta || b.id === 'portada') && (
          <>
            <div
              className="relative isolate overflow-hidden rounded-2xl p-4"
              style={{ background: colores[c[k]], color: c[k] === 'sol' ? '#092844' : 'white' }}
            >
              <span className="absolute -top-9 -right-2 -z-10 -rotate-12 text-9xl font-black opacity-10">{esOferta ? '%' : 'CA'}</span>
              <p className="text-[10px] font-bold tracking-widest uppercase">Vista previa</p>
              <p className="my-2 text-xl leading-tight font-bold wrap-anywhere">
                {b.titulo || (esOferta ? 'Nombre de la promoción' : 'Ferretería y eléctricos en Suba')}
              </p>
              {!esOferta && (
                <p className="mb-3 text-sm wrap-anywhere">{c.texto || 'Cotiza en línea. Recoge en tienda o pide a domicilio.'}</p>
              )}
              {(esOferta || c.accion) && (
                <span className="inline-block rounded-lg bg-white px-3 py-2 text-sm font-bold wrap-anywhere text-[#092844]">
                  {esOferta ? c.etiqueta || 'Ver todas' : c.boton || 'Ver catálogo'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {temas.map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={c[k] === t}
                  onClick={() => set({ ...c, [k]: t })}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-linea-fuerte px-2 text-sm text-tinta capitalize aria-pressed:ring-2 aria-pressed:ring-tinta"
                >
                  <span className="size-4 rounded-full border border-white/30" style={{ background: colores[t] }} />
                  {t}
                </button>
              ))}
            </div>
          </>
        )}
        <label className={campo}>
          Título de {secciones[b.id].toLowerCase()}
          <Input
            value={b.titulo}
            maxLength={64}
            placeholder={esOferta ? 'Automático según las promociones' : 'Usar título original'}
            onChange={(e) => editar(b.id, { titulo: e.target.value })}
          />
        </label>
        {b.limite > 0 && (
          <label className={campo}>
            Cantidad máxima en portada
            <select
              className="block h-11 w-full rounded-xl border border-linea-fuerte bg-superficie px-3 text-base text-tinta"
              value={b.limite}
              onChange={(e) => editar(b.id, { limite: Number(e.target.value) })}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
        )}
        {esOferta && (
          <>
            <label className={campo}>
              Botón para ver ofertas
              <Input
                value={c.etiqueta}
                maxLength={32}
                placeholder="Ver todas"
                onChange={(e) => set({ ...c, etiqueta: e.target.value })}
              />
            </label>
            <p className="text-sm text-suave">
              Gestiona los precios y las fechas en Ofertas. Ocultar el banner mantiene los descuentos vigentes.
            </p>
          </>
        )}
        {b.id === 'portada' && (
          <>
            {interruptor('bienvenida', 'Mostrar bienvenida')}
            <label className={campo}>
              Descripción
              <textarea
                className="block w-full rounded-xl border border-linea-fuerte bg-superficie p-3 text-base text-tinta"
                value={c.texto}
                maxLength={150}
                placeholder="Usar descripción original"
                onChange={(e) => set({ ...c, texto: e.target.value })}
              />
            </label>
            <CampoImagen
              carpeta="banners"
              forma="logo"
              etiqueta="Foto de bienvenida"
              enlaceDeRespaldo={false}
              valor={valorImagen(c.imagen)}
              onCambio={(v) => set({ ...c, imagen: imagenVisible(v) })}
              ayudaEnlace="Foto horizontal con el motivo a la derecha. Quita la foto para volver al fondo del tema."
            />
            {interruptor('contacto', 'Dirección y estado del local')}
            {interruptor('accion', 'Botón principal')}
            <label className={campo}>
              Texto del botón
              <Input value={c.boton} placeholder="Ver catálogo" maxLength={32} onChange={(e) => set({ ...c, boton: e.target.value })} />
            </label>
            <label className={campo}>
              Página de destino
              <Input list="rutas-inicio" value={c.ruta} onChange={(e) => set({ ...c, ruta: e.target.value })} />
            </label>
            <datalist id="rutas-inicio">
              {['/catalogo', '/ofertas', '/kits', '/contacto', '/como-pedir', '/lista'].map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <div className="divide-y divide-linea border-t border-linea">
              {interruptor('anuncios', 'Banners personalizados')}
              {interruptor('kitsBanner', 'Banners de kits')}
              {interruptor('kitsPrimero', 'Mostrar los kits primero')}
            </div>
          </>
        )}
      </div>
    )
  }
  return (
    <fieldset disabled={espera} className="mx-auto min-w-0 w-full max-w-4xl space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-tinta">Orden de la portada</h2>
          <p className="text-sm text-suave">Toca una sección para editarla.</p>
        </div>
        <button
          aria-label="Restaurar diseño"
          className={control}
          onClick={async () => {
            if (
              await confirmar({
                titulo: '¿Restaurar el diseño?',
                mensaje: 'Se recuperarán el orden, los títulos y los colores originales. Conservas tus banners y promociones.',
                textoConfirmar: 'Restaurar',
              })
            )
              set(leerInicio({}))
          }}
        >
          <RotateCcw size={18} />
        </button>
      </div>
      <ol className="space-y-2">
        {c.bloques.map((b, i) => {
          const Icono = iconos[b.id]
          return (
            <li key={b.id} className={`rounded-2xl border bg-superficie p-1 ${activo === b.id ? 'border-accion' : 'border-linea'}`}>
              <div className="flex items-center">
                <button
                  type="button"
                  className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-2 text-left"
                  aria-expanded={activo === b.id}
                  onClick={() => abrir(activo === b.id ? null : b.id)}
                >
                  <span
                    className={`hidden size-9 shrink-0 place-items-center rounded-xl min-[360px]:grid ${b.visible ? 'bg-accion/15 text-tinta' : 'bg-realce text-suave'}`}
                  >
                    <Icono size={18} />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-bold text-tinta">
                    {secciones[b.id]}
                    <small className="mt-0.5 block text-xs leading-snug font-normal text-suave">
                      {b.visible ? b.titulo || notas[b.id] : 'Oculta'}
                    </small>
                  </span>
                  <ChevronDown className={`hidden size-4 text-suave sm:block ${activo === b.id ? 'rotate-180' : ''}`} />
                </button>
                <button className={control} aria-label={`Subir ${secciones[b.id]}`} disabled={!i} onClick={() => mover(i, -1)}>
                  <ArrowUp size={17} />
                </button>
                <button
                  className={control}
                  aria-label={`Bajar ${secciones[b.id]}`}
                  disabled={i === c.bloques.length - 1}
                  onClick={() => mover(i, 1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  className={control}
                  aria-label={`${b.visible ? 'Ocultar' : 'Mostrar'} ${secciones[b.id]}`}
                  onClick={() => editar(b.id, { visible: !b.visible })}
                >
                  {b.visible ? <Eye className="text-entra" size={19} /> : <EyeOff size={19} />}
                </button>
              </div>
              {activo === b.id && opciones(b)}
            </li>
          )
        })}
      </ol>
      <Button className="h-12 w-full" disabled={!cambios || espera} onClick={publicar}>
        <Save />
        {espera ? 'Guardando…' : 'Guardar diseño'}
      </Button>
    </fieldset>
  )
}
