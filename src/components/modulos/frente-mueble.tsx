'use client'

// El mueble visto de frente, como se ve al pararse delante: sus niveles y casillas a escala, con la casilla que se busca
// resaltada. Sirve de mapa cercano: el 3D lleva hasta el mueble y esto dice en qué hueco mirar.

import { anchoFrente, muebleDe, type Ubicacion } from '@/lib/mapa'

const FONDO: Partial<Record<NonNullable<Ubicacion['forma']>, string>> = { gavetas: '#c9382e', cajones: '#6b7a8a', ganchos: 'none', vidrio: '#bfe3ee' }

export function FrenteMueble({ mueble, hijos, resaltadas, cuantos, onElegir, className }: {
  mueble: Ubicacion
  hijos: Map<string | null, Ubicacion[]>
  resaltadas: string[]
  /** Productos en cada nivel o casilla: los huecos vacíos se ven más claros */
  cuantos?: (id: string) => number
  onElegir?: (u: Ubicacion) => void
  className?: string
}) {
  const niveles = (hijos.get(mueble.id) ?? []).filter(n => n.tipo === 'nivel')
  if (niveles.length === 0) return null
  const W = Math.max(anchoFrente(mueble), 0.2)
  const H = Math.max(Number(mueble.alto ?? 1), ...niveles.map(n => Number(n.z) + Number(n.alto ?? 0.3)))
  const desde = Math.min(...niveles.map(n => Number(n.z)))
  const base = desde > 1.2 ? desde - 0.15 : 0 // un mueble colgado se dibuja sin el vacío de abajo
  // Escala por ejes: un mueble muy alto y angosto, o muy largo y bajo, igual se deja leer
  const ancho = 320, margen = 26, alto = Math.min(340, Math.max(110, ((H - base) / W) * ancho, niveles.length * 22))
  const ex = (ancho - margen - 4) / W, ey = (alto - 4) / (H - base)
  const marca = new Set(resaltadas)

  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className={`w-full text-tinta ${className ?? ''}`} role="group" aria-label={`${mueble.nombre}, visto de frente`}>
      <rect x={margen} y={2} width={W * ex} height={alto - 4} rx={3} fill={mueble.color ?? '#8aa4bd'} fillOpacity={0.14} stroke="currentColor" strokeOpacity={0.45} />
      {niveles.map(n => {
        const h = Math.max(Number(n.alto ?? 0.3) * ey, 9), y = alto - 2 - (Number(n.z) - base) * ey - h
        const casillas = (hijos.get(n.id) ?? []).filter(c => c.tipo === 'casilla')
        const partes: (Ubicacion | null)[] = casillas.length ? casillas : [null]
        const w = (W * ex) / partes.length
        const nivelMarcado = marca.has(n.id)
        return (
          <g key={n.id}>
            <text x={margen - 4} y={y + h / 2 + 3.5} textAnchor="end" fontSize={10} fontWeight={nivelMarcado || casillas.some(c => marca.has(c.id)) ? 800 : 500} fill="currentColor">N{n.orden}</text>
            {partes.map((c, i) => {
              const u = c ?? n, marcada = nivelMarcado || marca.has(u.id), vacio = cuantos ? cuantos(u.id) === 0 : false
              const relleno = marcada ? '#ffd21f' : FONDO[n.forma ?? 'entrepano'] ?? mueble.color ?? '#8aa4bd'
              return (
                <g key={u.id} onClick={onElegir ? () => onElegir(u) : undefined} className={onElegir ? 'cursor-pointer' : undefined}
                  role={onElegir ? 'button' : undefined} aria-label={onElegir ? `${n.nombre}${c ? `, ${c.nombre.toLowerCase()}` : ''}` : undefined}>
                  <rect x={margen + i * w + 0.8} y={y + 0.8} width={Math.max(w - 1.6, 1)} height={h - 1.6} rx={1.5} fill={relleno} fillOpacity={marcada ? 1 : vacio ? 0.12 : 0.42}
                    stroke={marcada ? '#b27a00' : 'currentColor'} strokeOpacity={marcada ? 1 : 0.3} strokeWidth={marcada ? 2 : 0.7} />
                  {c && w > 13 && h > 10 && (
                    <text x={margen + (i + 0.5) * w} y={y + h / 2 + 3} textAnchor="middle" fontSize={8.5} fontWeight={marcada ? 800 : 500} fill={marcada ? '#12263a' : 'currentColor'} pointerEvents="none">{c.orden}</text>
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

/** Los muebles de una lista de ubicaciones, sin repetir */
export function mueblesDe(ids: string[], porId: Map<string, Ubicacion>): Ubicacion[] {
  const vistos = new Map<string, Ubicacion>()
  for (const id of ids) {
    const u = porId.get(id), m = u && muebleDe(u, porId)
    if (m) vistos.set(m.id, m)
  }
  return [...vistos.values()]
}
