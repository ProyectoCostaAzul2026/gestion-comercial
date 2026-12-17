import type { ReactNode } from 'react'
import s from './campana.module.css'

// La misma pieza se usa en la vista previa de Gestión y en Tienda.
export type EstiloBanner = 'sol' | 'azul' | 'noche'

type Contenido = {
  titulo: string
  texto: string | null
  enlace: string | null
  imagen: string | null
  estilo: EstiloBanner
  boton: string | null
}

const categorias = new Set([
  'accesorios-para-herramienta-electrica', 'accesorios-pvc', 'automotriz', 'cerraduras-y-seguridad',
  'cerramientos', 'cintas', 'discos-y-abrasivos', 'electrico', 'electronica-audio-y-video',
  'empaque-y-amarre', 'gas', 'herrajes', 'herramientas-de-medicion', 'herramientas-electricas',
  'herramientas-manuales', 'iluminacion', 'impermeabilizacion', 'jardin-y-agropecuario',
  'llaves-y-copas', 'pegantes-y-selladores', 'pinturas-y-acabados', 'pisos-y-enchapes', 'plomeria',
  'quimicos-y-lubricantes', 'sanitarios-y-griferia', 'seguridad-industrial', 'tanques-y-recipientes',
  'tornilleria-y-fijacion', 'tuberia-y-conduit', 'varios',
])

function ilustracion(enlace: string | null) {
  const ruta = enlace?.split(/[?#]/)[0]
  if (ruta === '/catalogo') return 'herramientas-manuales'
  const categoria = ruta?.match(/^\/catalogo\/([^/]+)/)?.[1]
  return categoria && categorias.has(categoria) ? categoria : null
}

export function Campana({ datos, primera = false }: { datos: Contenido; primera?: boolean }) {
  const { titulo, texto, enlace, imagen, estilo, boton } = datos
  const categoria = ilustracion(enlace)
  const externa = enlace?.startsWith('https:')
  return (
    <span className={s.marco}>
      <span className={s.pieza} data-estilo={estilo} data-foto={imagen ? '' : undefined}>
        {imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.foto} src={imagen} alt="" loading={primera ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" />
        ) : (
          <span className={s.arte} aria-hidden="true">
            {categoria ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/categorias/${categoria}.webp`} alt="" loading={primera ? 'eager' : 'lazy'} decoding="async" />
            ) : (
              <svg viewBox="0 0 100 100" fill="currentColor">
                <path d="M50 4h33L60 38h26L29 97l14-42H17z" />
              </svg>
            )}
          </span>
        )}
        <span className={s.copy}>
          <strong>{titulo}</strong>
          {texto && <span>{texto}</span>}
          {enlace && (
            <span className={s.accion}>
              {boton || (externa ? 'Abrir enlace' : 'Ver más')}
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path transform={externa ? 'rotate(-45 12 12)' : undefined} d="M4 12h16m-7-7 7 7-7 7" />
              </svg>
            </span>
          )}
        </span>
      </span>
    </span>
  )
}

export function Cinta({ tono, children }: { tono: 'info' | 'oferta' | 'alerta'; children: ReactNode }) {
  return (
    <div className={s.cinta} data-tono={tono}>
      <p>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {tono === 'oferta' ? <path d="M5 19 19 5M9 6.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zm11 11a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" />
            : tono === 'alerta' ? <path d="M12 3 2 21h20zM12 10v4m0 3v.1" />
              : <path d="M3 10v4l16 5V5L3 10Zm3 5 2 5h3l-1-4M21 10v4" />}
        </svg>
        <span>{children}</span>
      </p>
    </div>
  )
}
