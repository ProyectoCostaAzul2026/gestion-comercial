// Tutorial "Completar un producto del catálogo" (1920x1080): cada paso muestra la captura de la app en un celular, con
// el campo marcado y un acercamiento suave, y al lado el título, las reglas y un ejemplo. Las capturas salen de
// demo/capturar-tutorial.js (datos ficticios) y quedan en public/tutorial con sus marcas en capturas.json.

import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import capturas from '../../public/tutorial/capturas.json'
import { C, LETRA } from '../tema'
import { COMPLETO, PASOS, SECCIONES, type Paso } from './pasos'

const FPS = 30
const INTRO = 7 * FPS
const TITULO_SECCION = 3 * FPS
const CIERRE = 18 * FPS
const NAVY = '#0c2340'

/** Segundos de un paso según lo que hay que leer (unas 2,6 palabras por segundo, más el tiempo de mirar la pantalla) */
export function duracionPaso(p: Paso): number {
  const palabras = [p.titulo, ...p.puntos, p.ejemplo ?? ''].join(' ').split(/\s+/).filter(Boolean).length
  return Math.round((4 + palabras / 2.6) * FPS)
}

type Tramo = { tipo: 'intro' } | { tipo: 'seccion'; nombre: string; indice: number } | { tipo: 'paso'; paso: Paso; numero: number } | { tipo: 'cierre' }

export const TRAMOS: { inicio: number; dur: number; t: Tramo }[] = (() => {
  const out: { inicio: number; dur: number; t: Tramo }[] = []
  let f = 0
  const poner = (dur: number, t: Tramo) => { out.push({ inicio: f, dur, t }); f += dur }
  poner(INTRO, { tipo: 'intro' })
  let numero = 0
  SECCIONES.forEach((s, i) => {
    poner(TITULO_SECCION, { tipo: 'seccion', nombre: s, indice: i })
    for (const p of PASOS.filter((x) => x.seccion === s)) { numero += 1; poner(duracionPaso(p), { tipo: 'paso', paso: p, numero }) }
  })
  poner(CIERRE, { tipo: 'cierre' })
  return out
})()

export const DURACION_TUTORIAL = TRAMOS.reduce((s, t) => s + t.dur, 0)

const marcas = Object.fromEntries((capturas as { id: string; marca: Paso['marca'] | null }[]).map((c) => [c.id, c.marca]))

function Celular({ id, marca }: { id: string; marca: Paso['marca'] | null | undefined }) {
  const f = useCurrentFrame()
  const alto = 930
  const ancho = Math.round((alto * 412) / 915)
  const cx = marca ? marca.x + marca.w / 2 : 0.5
  const cy = marca ? marca.y + marca.h / 2 : 0.5
  // Solo se acerca cuando la marca es angosta: con una marca de lado a lado, acercar recortaría los bordes
  const zoom = marca && marca.w < 0.7 ? interpolate(f, [20, 55], [1, 1.15], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1
  const luz = interpolate(f, [12, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const pulso = 4 + 2 * Math.sin(f / 7)
  return (
    <div style={{ position: 'absolute', left: 110, top: 75, width: ancho + 28, height: alto + 28, borderRadius: 56, background: '#0b0f14', padding: 14, boxShadow: '0 30px 80px rgba(0,0,0,0.35)' }}>
      <div style={{ position: 'relative', width: ancho, height: alto, borderRadius: 44, overflow: 'hidden', background: C.fondo }}>
        <div style={{ position: 'absolute', inset: 0, transform: `scale(${zoom})`, transformOrigin: `${cx * 100}% ${cy * 100}%` }}>
          <Img src={staticFile(`tutorial/${id}.png`)} style={{ width: ancho, height: alto, display: 'block' }} />
          {marca && (
            <div style={{
              position: 'absolute', left: marca.x * ancho, top: marca.y * alto, width: marca.w * ancho, height: marca.h * alto,
              borderRadius: 14, border: `${pulso}px solid ${C.amarillo}`, opacity: luz,
              boxShadow: `0 0 0 4000px rgba(8, 22, 38, ${0.42 * luz}), 0 0 24px rgba(254, 219, 3, 0.8)`,
            }} />
          )}
        </div>
      </div>
    </div>
  )
}

function Barra({ desde }: { desde: number }) {
  const f = useCurrentFrame()
  const actual = desde + f
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: 'rgba(255,255,255,0.15)' }}>
      <div style={{ width: `${(actual / DURACION_TUTORIAL) * 100}%`, height: '100%', background: C.amarillo }} />
    </div>
  )
}

function PasoVista({ paso, numero, desde }: { paso: Paso; numero: number; desde: number }) {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const entra = spring({ frame: f, fps, config: { damping: 18 } })
  const total = PASOS.length
  return (
    <AbsoluteFill style={{ background: `linear-gradient(120deg, ${NAVY} 0%, #123a63 100%)`, fontFamily: LETRA }}>
      <Celular id={paso.id} marca={paso.marca ?? marcas[paso.id]} />
      <div style={{ position: 'absolute', left: 640, right: 90, top: 110, color: C.blanco, opacity: entra, transform: `translateX(${(1 - entra) * 40}px)` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 28, fontWeight: 600 }}>
          <span style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 999, padding: '8px 22px' }}>{paso.seccion}</span>
          <span style={{ opacity: 0.75 }}>Paso {numero} de {total}</span>
          {paso.admin && <span style={{ background: C.amarillo, color: NAVY, borderRadius: 999, padding: '8px 22px', fontWeight: 800 }}>Solo administrador</span>}
        </div>
        <h1 style={{ fontSize: 70, fontWeight: 800, lineHeight: 1.05, margin: '34px 0 34px' }}>{paso.titulo}</h1>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          {paso.puntos.map((t, i) => {
            const a = interpolate(f, [18 + i * 26, 34 + i * 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
            return (
              <div key={i} style={{ display: 'flex', gap: 22, alignItems: 'flex-start', opacity: a, transform: `translateY(${(1 - a) * 14}px)` }}>
                <span style={{ flex: '0 0 auto', width: 48, height: 48, borderRadius: 24, background: C.amarillo, color: NAVY, fontSize: 28, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>{i + 1}</span>
                <span style={{ fontSize: 38, lineHeight: 1.3, fontWeight: 500 }}>{t}</span>
              </div>
            )
          })}
        </div>
        {paso.ejemplo && (
          <div style={{
            marginTop: 40, borderLeft: `10px solid ${C.amarillo}`, background: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: '20px 28px',
            fontSize: 34, lineHeight: 1.35, opacity: interpolate(f, [30 + paso.puntos.length * 26, 46 + paso.puntos.length * 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>
            <span style={{ fontWeight: 800, color: C.amarillo }}>Ejemplo: </span>{paso.ejemplo}
          </div>
        )}
      </div>
      <Barra desde={desde} />
    </AbsoluteFill>
  )
}

function SeccionVista({ nombre, indice, desde }: { nombre: string; indice: number; desde: number }) {
  const f = useCurrentFrame()
  const a = interpolate(f, [0, 12], [0, 1], { extrapolateRight: 'clamp' })
  const pasos = PASOS.filter((p) => p.seccion === nombre)
  return (
    <AbsoluteFill style={{ background: NAVY, color: C.blanco, fontFamily: LETRA, justifyContent: 'center', paddingLeft: 160 }}>
      <div style={{ opacity: a }}>
        <div style={{ fontSize: 34, fontWeight: 700, color: C.amarillo }}>Parte {indice + 1} de {SECCIONES.length}</div>
        <div style={{ fontSize: 100, fontWeight: 800, margin: '12px 0 30px' }}>{nombre}</div>
        <div style={{ fontSize: 34, opacity: 0.85, maxWidth: 1500 }}>{pasos.map((p) => p.titulo).join('  ·  ')}</div>
      </div>
      <Barra desde={desde} />
    </AbsoluteFill>
  )
}

function IntroVista() {
  const f = useCurrentFrame()
  const a = interpolate(f, [0, 20], [0, 1], { extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill style={{ background: `linear-gradient(120deg, ${NAVY} 0%, #123a63 100%)`, color: C.blanco, fontFamily: LETRA, justifyContent: 'center', paddingLeft: 160 }}>
      <div style={{ opacity: a, display: 'flex', flexDirection: 'column', gap: 26 }}>
        <Img src={staticFile('logo.webp')} style={{ width: 150, height: 150, objectFit: 'contain' }} />
        <div style={{ fontSize: 40, fontWeight: 700, color: C.amarillo }}>Tutorial para el equipo</div>
        <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.02 }}>Cómo completar un producto<br />del catálogo</div>
        <div style={{ fontSize: 38, opacity: 0.85, maxWidth: 1400 }}>
          Paso a paso, todos los campos y funciones de un producto, con las reglas para que el catálogo quede completo y
          uniforme. Los datos del video son de ejemplo.
        </div>
      </div>
    </AbsoluteFill>
  )
}

function CierreVista() {
  const f = useCurrentFrame()
  return (
    <AbsoluteFill style={{ background: NAVY, color: C.blanco, fontFamily: LETRA, padding: '90px 140px' }}>
      <div style={{ fontSize: 40, fontWeight: 700, color: C.amarillo }}>Antes de pasar al siguiente</div>
      <div style={{ fontSize: 80, fontWeight: 800, margin: '10px 0 44px' }}>Un producto está completo cuando tiene:</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px 70px' }}>
        {COMPLETO.map((t, i) => (
          <div key={t} style={{ display: 'flex', gap: 20, alignItems: 'center', fontSize: 38, opacity: interpolate(f, [10 + i * 12, 22 + i * 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
            <span style={{ width: 46, height: 46, borderRadius: 10, background: C.amarillo, color: NAVY, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>✓</span>
            {t}
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 140, bottom: 80, fontSize: 32, opacity: 0.8 }}>
        Lo marcado «Solo administrador» se lo pides al administrador. Ante la duda, pregunta antes de crear algo nuevo.
      </div>
    </AbsoluteFill>
  )
}

export const TutorialProducto: React.FC = () => (
  <AbsoluteFill style={{ background: NAVY }}>
    {TRAMOS.map(({ inicio, dur, t }, i) => (
      <Sequence key={i} from={inicio} durationInFrames={dur}>
        {t.tipo === 'intro' && <IntroVista />}
        {t.tipo === 'seccion' && <SeccionVista nombre={t.nombre} indice={t.indice} desde={inicio} />}
        {t.tipo === 'paso' && <PasoVista paso={t.paso} numero={t.numero} desde={inicio} />}
        {t.tipo === 'cierre' && <CierreVista />}
      </Sequence>
    ))}
  </AbsoluteFill>
)
