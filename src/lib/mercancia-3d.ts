// Lo que guarda cada mueble, dibujado por tipo según su nombre («Pinturas» lleva tarros, «Tornillos» montones de tornillo,
// «Cemento» bultos): así el estante del dibujo se reconoce al llegar. No dice qué producto hay en cada casilla.

import * as THREE from 'three'
import type { Pincel } from '@/lib/malla-3d'
import type { FormaNivel, Ubicacion } from '@/lib/mapa'

export type Clase =
  | 'cajas' | 'cintas' | 'latas' | 'aerosoles' | 'frascos' | 'tornillos' | 'accesorios' | 'laminas' | 'bolsas' | 'rollos' | 'ruedas' | 'herramienta' | 'canastas'

export interface Hueco { u0: number; u1: number; v: number; h: number; w0: number; w1: number }

const tonos = (...c: string[]) => c.map(x => new THREE.Color(x))
const PALETA = {
  electrico: tonos('#1f3b73', '#2a86c4', '#1d2f55', '#3aa0d8', '#e8ecef', '#d9682f'),
  carton: tonos('#b98d5c', '#a97d4e', '#c49a69', '#e9e6df', '#2f5f9e', '#c9482f'),
  tarros: tonos('#c0322b', '#23407a', '#e7e4da', '#2b2b2b', '#e0b92a', '#2f7a46'),
  aerosol: tonos('#c0322b', '#2b2b2b', '#e9ebec', '#3c7d3f', '#e0b92a', '#6a3f8f'),
  frasco: tonos('#d8c66a', '#e9ebec', '#d8c66a', '#cfd9dd', '#c0322b'),
  bolsa: tonos('#2f8fc0', '#1f6fa0', '#cfdbe2', '#3aa0d0', '#e4e6e7'),
  blister: tonos('#e0b92a', '#e4e6e7', '#e0b92a', '#2b2b2b', '#c0322b', '#cfdbe2'),
  manguera: tonos('#23272b', '#c0322b', '#2456a6', '#e07b20', '#3a7d4a', '#cfd4d6'),
}
const C = {
  metal: new THREE.Color('#a9b1b6'), metalOscuro: new THREE.Color('#6d7478'), negro: new THREE.Color('#25282b'), pvc: new THREE.Color('#e6dcae'),
  blanco: new THREE.Color('#f1f2f0'), rojo: new THREE.Color('#b9302a'), amarillo: new THREE.Color('#e3b505'), naranja: new THREE.Color('#e0702a'),
  limon: new THREE.Color('#c9d83a'), azul: new THREE.Color('#2456a6'), carton: new THREE.Color('#b98d5c'), cartonClaro: new THREE.Color('#cda873'),
  cemento: new THREE.Color('#c3c6c4'), saco: new THREE.Color('#a88a63'), plata: new THREE.Color('#c9ced1'), verde: new THREE.Color('#2c6b45'),
  teja: new THREE.Color('#8d2334'), agua: new THREE.Color('#9fd0e4'),
}

export const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** «Estante 7 - Pinturas» → «pinturas» */
export const queGuarda = (m: Pick<Ubicacion, 'nombre'>) => sinTildes(m.nombre.includes(' - ') ? m.nombre.slice(m.nombre.indexOf(' - ') + 3) : m.nombre)

/** Qué se dibuja en un nivel. Si el mueble guarda varias cosas («Cable, tubos LED, rieles y soportes»), se reparten por niveles. */
export function claseDe(m: Pick<Ubicacion, 'nombre'>, forma: FormaNivel, nivel = 1): Clase {
  const todo = queGuarda(m), partes = todo.split(/, | y | e /)
  const t = forma === 'entrepano' || forma === 'vidrio' || forma === 'canasta' ? partes[(nivel - 1) % partes.length] : todo
  if (/rueda|rodachina/.test(t)) return forma === 'entrepano' ? 'cajas' : 'ruedas'
  if (forma === 'gavetas' || forma === 'bandeja') return 'tornillos'
  if (/lija/.test(todo)) return forma === 'entrepano' ? 'laminas' : 'accesorios'
  if (/pvc|galvaniz|tee|yee|union|codo|sifon/.test(t)) return 'accesorios'
  if (/tornillo|tuerca|perno|brocado|bisagra|chazo|clavo|puntilla/.test(t) && forma === 'casillas') return 'tornillos'
  if (/silicona|aerosol|lubricante|adhesivo/.test(t)) return 'aerosoles'
  if (/cinta/.test(t)) return 'cintas'
  if (/pintura|boquilla|tapagotera|caucho|esmalte/.test(t)) return 'latas'
  if (/quimico|thinner|solvente|limpiador|frasco|colorante|pegante/.test(t)) return 'frascos'
  if (/llana|palustre|espatula|electrica|candado/.test(t)) return 'herramienta'
  if (/rollo|cable|manguera/.test(t) && forma !== 'casillas') return 'rollos'
  if (/registro|repuesto|plastico|amarre|guante|paquete/.test(t)) return 'bolsas'
  return 'cajas'
}

function paletaDe(m: Pick<Ubicacion, 'nombre'>) {
  return /ilumina|led|bombillo|breaker|electric|interruptor|toma|extractor|candado|paneles/.test(queGuarda(m)) ? PALETA.electrico : PALETA.carton
}

/** Llena un hueco. `fino` agrega etiquetas, tapas y piezas sueltas (vista de cerca); en el mapa basta el bulto. */
export function llenar(p: Pincel, m: Ubicacion, clase: Clase, { u0, u1, v, h, w0, w1 }: Hueco, azar: () => number, fino: boolean) {
  const ancho = u1 - u0
  if (ancho < 0.03 || h < 0.04) return
  const entre = (a: number, b: number) => a + azar() * (b - a)
  const de = <T>(lista: T[]) => lista[Math.floor(azar() * lista.length)]
  const lados = fino ? 12 : 6
  /** Una fila de cosas del mismo ancho, con huecos sueltos */
  const fila = (paso: number, falta: number, cada: (u: number) => void) => {
    const n = Math.max(1, Math.floor(ancho / paso)), borde = (ancho - n * paso) / 2
    for (let i = 0; i < n; i++) if (azar() > falta) cada(u0 + borde + (i + 0.5) * paso)
  }

  switch (clase) {
    case 'cajas': {
      const paleta = paletaDe(m)
      for (let u = u0; u < u1 - 0.04;) {
        const a = Math.min(entre(0.09, fino ? 0.2 : 0.32), u1 - u), total = h * entre(0.4, 0.88), capas = fino ? Math.max(1, Math.round(total / entre(0.045, 0.12))) : 1
        const c = de(paleta), otro = de(paleta)
        for (let k = 0; k < capas; k++) {
          const y = v + (total * k) / capas, y1 = v + (total * (k + 1)) / capas - (fino ? 0.003 : 0), x = fino ? entre(0, 0.006) : 0, w = w0 + entre(0, 0.03)
          p.caja(u + 0.003 + x, u + a - 0.004, y, y1, w, w1, k % 4 === 3 ? otro : c)
          if (fino) p.caja(u + a * 0.16, u + a * 0.62, y + (y1 - y) * 0.28, y + (y1 - y) * 0.72, w - 0.001, w, C.blanco)
        }
        u += a + (azar() < 0.12 ? 0.05 : 0.004)
      }
      break
    }
    case 'cintas': {
      const r = Math.min(0.05, ancho / 2.2), alto = 0.026
      for (const w of fino ? [w0 + r, w0 + r * 3.2] : [w0 + r]) fila(r * 2.15, 0.08, u => {
        const n = Math.max(1, Math.floor((h * entre(0.35, 0.8)) / alto)), c = de(PALETA.aerosol)
        if (!fino) p.tubo([u, v, w], [u, v + n * alto, w], r, c, lados)
        else for (let k = 0; k < n; k++) p.tubo([u, v + k * alto, w], [u, v + (k + 0.9) * alto, w], r, k % 5 === 4 ? de(PALETA.aerosol) : c, lados, C.cartonClaro)
      })
      break
    }
    case 'canastas': {
      // Canastas plásticas grandes, con sus ranuras
      const n = Math.max(1, Math.round(ancho / 0.5)), a = ancho / n, alto = Math.min(h * 0.85, 0.3)
      for (let i = 0; i < n; i++) {
        const x = u0 + i * a + 0.01, y = x + a - 0.02
        p.caja(x, y, v, v + alto, w0, w1, C.verde); p.caja(x - 0.006, y + 0.006, v + alto * 0.86, v + alto, w0 - 0.008, w1, C.verde)
        if (fino) for (let u = x + 0.04; u < y - 0.03; u += 0.045) for (const [b, c] of [[0.1, 0.4], [0.5, 0.78]]) p.caja(u, u + 0.018, v + alto * b, v + alto * c, w0 - 0.002, w0, C.negro)
      }
      break
    }
    case 'latas': {
      const r = Math.min(0.055, h * 0.28, ancho / 2.2), alto = Math.min(h * 0.44, r * 2.3), pisos = h > alto * 2.15 ? 2 : 1
      for (const w of fino ? [w0 + r, w0 + r * 3.2] : [w0 + r]) fila(r * 2.12, 0.08, u => {
        for (let k = 0; k < pisos; k++) {
          if (k && azar() < 0.35) return
          const y = v + k * alto, c = de(PALETA.tarros)
          p.tubo([u, y, w], [u, y + alto * 0.97, w], r, C.metal, lados)
          if (fino) p.tubo([u, y + alto * 0.12, w], [u, y + alto * 0.86, w], r * 1.02, c, lados)
          else p.tubo([u, y + alto * 0.05, w], [u, y + alto * 0.9, w], r * 1.03, c, lados)
        }
      })
      break
    }
    case 'aerosoles': {
      const r = Math.min(0.032, ancho / 2.2), alto = Math.min(h * 0.82, 0.21)
      for (const w of fino ? [w0 + r, w0 + r * 3.4] : [w0 + r]) fila(r * 2.15, 0.07, u => {
        const c = de(PALETA.aerosol)
        p.tubo([u, v, w], [u, v + alto * 0.78, w], r, c, lados)
        p.tubo([u, v + alto * 0.78, w], [u, v + alto, w], r * 0.68, azar() < 0.5 ? C.blanco : c, lados)
        if (fino) p.tubo([u, v + alto * 0.22, w], [u, v + alto * 0.5, w], r * 1.02, C.blanco, lados)
      })
      break
    }
    case 'frascos': {
      const r = Math.min(0.042, h * 0.2, ancho / 2.2), alto = Math.min(h * 0.85, r * 5.4)
      for (const w of fino ? [w0 + r, w0 + r * 3.3] : [w0 + r]) fila(r * 2.2, 0.08, u => {
        const c = de(PALETA.frasco)
        p.tubo([u, v, w], [u, v + alto * 0.68, w], r, c, lados)
        p.tubo([u, v + alto * 0.68, w], [u, v + alto * 0.86, w], r * 0.55, c, lados)
        p.tubo([u, v + alto * 0.84, w], [u, v + alto, w], r * 0.42, C.negro, lados)
        if (fino) p.tubo([u, v + alto * 0.16, w], [u, v + alto * 0.5, w], r * 1.02, azar() < 0.6 ? C.blanco : C.amarillo, lados)
      })
      break
    }
    case 'tornillos': {
      // Un montón que baja hacia el frente, con tornillos sueltos encima
      const base = /drywall/.test(queGuarda(m)) ? C.negro : C.metal, c = base.clone().lerp(C.metalOscuro, azar() * 0.5), d = w1 - w0
      p.perfil(u0, u1, [[w0, v], [w1, v], [w1, v + h * 0.62], [w0 + d * 0.5, v + h * 0.56], [w0, v + h * 0.22]], c)
      if (fino) {
        const n = Math.min(16, Math.round(ancho / 0.012))
        for (let i = 0; i < n; i++) {
          const q = azar(), w = w0 + d * q * 0.6, y = v + h * (0.24 + 0.32 * Math.min(1, q * 1.2)), u = entre(u0 + 0.008, u1 - 0.008), l = entre(-0.018, 0.018)
          p.tubo([Math.max(u0, u - l), y, w], [Math.min(u1, u + l), y + 0.012, w + 0.02], 0.0028, i % 3 ? c.clone().lerp(C.blanco, 0.35) : c.clone().lerp(C.negro, 0.3), 4)
        }
      }
      break
    }
    case 'accesorios': {
      if (ancho > 0.6 && h > 0.2) {
        // Cajas abiertas rotuladas a mano, con las piezas asomadas
        const n = Math.round(ancho / 0.38), a = ancho / n, alto = h * 0.55
        for (let i = 0; i < n; i++) {
          const x = u0 + i * a + 0.012, y = x + a - 0.024
          p.caja(x, y, v, v + alto, w0, w1, i % 2 ? C.carton : C.cartonClaro)
          for (let k = 0; k < (fino ? 6 : 2); k++) { const u = entre(x + 0.07, y - 0.07), w = entre(w0 + 0.05, Math.min(w1, w0 + 0.22)); p.tubo([u - 0.04, v + alto + 0.02, w], [u + 0.04, v + alto + entre(0.03, 0.08), w], 0.036, C.pvc, 10, C.negro) }
          if (fino) for (const [b, c, d, e] of [[0.2, 0.48, 0.66, 0.74], [0.31, 0.37, 0.28, 0.7], [0.58, 0.8, 0.62, 0.7], [0.74, 0.8, 0.28, 0.66]]) p.caja(x + (y - x) * b, x + (y - x) * c, v + alto * d, v + alto * e, w0 - 0.002, w0, C.azul)
        }
        break
      }
      const t = queGuarda(m), c = /galvaniz|abrazadera|herraje/.test(t) ? C.metal : /pvc|tees|codo|sifon/.test(t) ? C.pvc : C.metalOscuro
      const r = Math.min(0.045, h * 0.19, ancho * 0.16), n = Math.max(1, Math.round(ancho / 0.24)) * (fino ? 6 : 2)
      for (let i = 0; i < n; i++) {
        const u = entre(u0 + r * 1.3, u1 - r * 1.3), y = v + r + (i % 2) * r * 1.7, w = w0 + r + entre(0, 0.05), l = r * entre(0.7, 1.15), color = c.clone().lerp(C.blanco, azar() * 0.25)
        // Tee, codo o unión: un tramo y, a veces, su boca hacia el frente
        if (i % 3 === 0) p.tubo([u, y, w - r * 0.5], [u, y, w + r * 2], r, color, lados, C.negro)
        else p.tubo([u - l, y, w], [u + l, y + (i % 2 ? r * 0.8 : 0), w], r * 0.85, color, lados)
      }
      break
    }
    case 'laminas': {
      const n = Math.max(1, Math.round(ancho / 0.3)), a = ancho / n
      for (let i = 0; i < n; i++) {
        const alto = h * entre(0.35, 0.7), x = u0 + i * a
        p.caja(x + 0.008, x + a - 0.008, v, v + alto * 0.35, w0, w1, i % 2 ? C.rojo : C.amarillo)
        p.caja(x + 0.012, x + a - 0.012, v + alto * 0.35, v + alto, w0 + 0.008, w1, C.negro)
      }
      break
    }
    case 'bolsas': {
      for (let u = u0; u < u1 - 0.06;) {
        const a = Math.min(entre(0.16, 0.26), u1 - u), capas = Math.max(1, Math.floor((h * entre(0.45, 0.85)) / 0.055)), c = de(PALETA.bolsa)
        for (let k = 0; k < (fino ? capas : 1); k++) {
          const alto = fino ? 0.05 : capas * 0.05, y = v + k * 0.053, x = entre(0, 0.012), tono = k % 3 === 2 ? de(PALETA.bolsa) : c
          p.perfil(u + x + 0.004, u + a - 0.008, [[w0 + 0.005, y + alto * 0.25], [w0 + 0.02, y], [w1, y], [w1, y + alto], [w0 + 0.03, y + alto], [w0 + 0.005, y + alto * 0.7]], tono)
        }
        u += a
      }
      break
    }
    case 'rollos': {
      const r = Math.min(h * 0.4, 0.13, ancho / 2.1)
      fila(r * 2.08, 0.05, u => {
        const c = de([C.negro, C.negro, C.blanco, C.metalOscuro])
        p.tubo([u, v + r, w0], [u, v + r, w1], r, c, fino ? 18 : 8, c.clone().lerp(C.blanco, 0.12))
        if (fino) p.tubo([u, v + r, w0 - 0.002], [u, v + r, w0], r * 0.28, C.cartonClaro, 12, C.negro)
      })
      break
    }
    case 'ruedas': {
      const r = Math.min(h * 0.3, 0.05, ancho * 0.2), n = fino ? 7 : 3
      for (let i = 0; i < n; i++) {
        const u = entre(u0 + r, u1 - r), y = v + r * (1 + 1.2 * (i % 2)), w = w0 + r + entre(0, 0.08), goma = de([C.negro, C.limon, C.naranja, C.negro])
        p.tubo([u - r * 0.35, y, w], [u + r * 0.35, y + r * 0.2, w], r, goma, lados, C.negro)
      }
      break
    }
    case 'herramienta': {
      if (/candado/.test(queGuarda(m))) {
        fila(0.07, 0.08, u => {
          const x = entre(0.016, 0.026), c = de([C.amarillo, C.metal, C.negro, C.amarillo])
          for (const w of fino ? [w0 + 0.03, w0 + 0.13] : [w0 + 0.03]) { p.caja(u - x, u + x, v, v + x * 1.7, w - 0.01, w + 0.01, c); p.aro([u, v + x * 1.7, w], [0, 0, 1], x * 0.68, x * 0.16, C.plata, fino ? 14 : 8, 1.4) }
        })
        break
      }
      if (/electrica/.test(queGuarda(m))) {
        // Taladros y pulidoras, con su caja al lado
        fila(0.24, 0.05, u => {
          const c = de([C.amarillo, C.azul, C.rojo, C.verde]), r = Math.min(0.032, h * 0.14), y = v + Math.min(h * 0.62, 0.17), w = w0 + 0.07
          p.tubo([u - 0.08, y, w], [u + 0.035, y, w], r, c, lados, C.negro)
          p.tubo([u + 0.035, y, w], [u + 0.07, y, w], r * 0.55, C.metalOscuro, lados)
          p.caja(u - 0.07, u - 0.035, v, y, w - 0.018, w + 0.018, c)
          p.caja(u - 0.085, u - 0.015, v, v + 0.03, w - 0.024, w + 0.024, C.negro)
          if (azar() < 0.6) p.caja(u - 0.09, u + 0.09, v, v + h * entre(0.45, 0.7), w + 0.07, Math.max(w + 0.09, w1), de(PALETA.electrico))
        })
        break
      }
      if (/llana|palustre/.test(queGuarda(m))) {
        // Acostadas unas sobre otras, con el mango hacia afuera
        fila(0.13, 0.05, u => {
          const n = Math.max(1, Math.floor((h * entre(0.4, 0.8)) / 0.055))
          for (let k = 0; k < (fino ? n : 1); k++) {
            const y = v + 0.02 + k * 0.055, x = u + entre(-0.02, 0.02)
            p.caja(x - 0.055, x + 0.055, y - 0.012, y - 0.006, w0 + 0.08, w1, C.metal)
            p.tubo([x, y + 0.012, w0 - 0.03], [x, y + 0.006, w0 + 0.11], 0.017, de([C.amarillo, C.amarillo, C.naranja, C.rojo]), lados)
          }
          if (!fino) p.caja(u - 0.055, u + 0.055, v, v + n * 0.045, w0 + 0.08, w1, C.metalOscuro)
        })
        break
      }
      const paleta = PALETA.blister
      fila(0.085, 0.1, u => {
        const alto = h * entre(0.45, 0.8), c = de(paleta)
        p.caja(u - 0.036, u + 0.036, v, v + alto * 0.55, w0, w0 + 0.05, C.metal)
        p.tubo([u, v + alto * 0.5, w0 + 0.025], [u, v + alto, w0 + 0.025], 0.014, c, lados)
      })
      if (!fino) p.caja(u0, u1, v, v + h * 0.3, w0 + 0.06, w1, C.metalOscuro)
      break
    }
  }
}

/** Lo que cuelga de los ganchos de un panel: cada cosa cubre un gancho, con su punta en (u, v) y el tablero en w */
export function colgar(p: Pincel, m: Ubicacion, { u, v, w, a, h, i }: { u: number; v: number; w: number; a: number; h: number; i: number }, azar: () => number, fino: boolean) {
  const t = queGuarda(m), de = <T>(lista: T[]) => lista[Math.floor(azar() * lista.length)]
  if (azar() < 0.05) return
  if (/llaves en bruto/.test(t)) {
    const c = de([C.metal, C.plata, C.metal, C.metalOscuro, C.amarillo, C.rojo, C.azul])
    p.tubo([u, v - 0.014, w - 0.024], [u, v - 0.014, w - 0.012], 0.017, c, fino ? 12 : 6)
    p.caja(u - 0.005, u + 0.005, v - 0.075, v - 0.028, w - 0.022, w - 0.014, C.metal)
  } else if (/muestras de paneles/.test(t)) {
    const r = Math.min(a, h) * 0.42
    if (i % 2) p.tubo([u, v - r, w - 0.03], [u, v - r, w], r, C.blanco, fino ? 24 : 10)
    else p.caja(u - r, u + r, v - r * 2, v, w - 0.03, w, C.blanco)
  } else if (/manguera|alambre|piola/.test(t)) {
    const larga = /gas/.test(t), r = larga ? Math.min(0.07, a * 0.4) : Math.min(a * 0.46, h * 0.44, 0.26), alarga = larga ? Math.min(6, (h * 0.42) / r) : 1.12
    const c = larga ? C.amarillo : /alambre/.test(t) ? C.plata : de(PALETA.manguera)
    for (let k = 0; k < (fino ? 3 : 1); k++) p.aro([u + k * 0.006, v - r * alarga, w - 0.03 - k * 0.022], [0, 0, 1], r * (1 - k * 0.05), larga ? 0.009 : Math.min(0.022, r * 0.12), c, fino ? 26 : 12, alarga)
  } else if (/espatula|brocha/.test(t)) {
    const alto = Math.min(h * 0.86, 0.24), x = Math.min(a * 0.4, 0.05)
    p.tubo([u, v, w - 0.03], [u, v - alto * 0.45, w - 0.03], 0.013, de([C.amarillo, C.amarillo, C.rojo, C.negro]), 8)
    p.caja(u - x, u + x, v - alto, v - alto * 0.45, w - 0.036, w - 0.026, C.metal)
  } else if (/griferia|sanitario|guante|repuesto/.test(t)) {
    const alto = Math.min(h * 0.95, 0.32), x = Math.min(a * 0.47, 0.1), c = de(PALETA.bolsa)
    for (let k = 0; k < (fino ? 2 : 1); k++) {
      p.caja(u - x + k * 0.008, u + x + k * 0.008, v - alto, v - alto * 0.12, w - 0.045 - k * 0.022, w - 0.03 - k * 0.022, k ? c.clone().lerp(C.blanco, 0.25) : c)
      p.caja(u - x + k * 0.008, u + x + k * 0.008, v - alto * 0.12, v + 0.01, w - 0.045 - k * 0.022, w - 0.03 - k * 0.022, C.blanco)
    }
    if (fino) p.aro([u + 0.008, v - alto * 0.5, w - 0.07], [0, 0, 1], x * 0.5, 0.006, C.metal, 14)
  } else {
    // Tarjetas con la herramienta: discos, llaves, brocas
    const alto = Math.min(h * 0.88, 0.2), x = Math.min(a * 0.45, 0.075), c = de(PALETA.blister)
    p.caja(u - x, u + x, v - alto, v + 0.01, w - 0.03, w - 0.018, c)
    if (!fino) return
    const otro = c === PALETA.blister[1] ? C.negro : C.blanco
    if (i % 3 === 0) p.tubo([u, v - alto * 0.55, w - 0.04], [u, v - alto * 0.55, w - 0.03], x * 0.72, C.metalOscuro, 16, C.metalOscuro)
    else p.caja(u - x * 0.18, u + x * 0.18, v - alto * 0.88, v - alto * 0.25, w - 0.042, w - 0.03, C.metal)
    p.caja(u - x * 0.8, u + x * 0.8, v - alto * 0.17, v - alto * 0.05, w - 0.032, w - 0.03, otro)
  }
}

/** Lo que va directo en el piso: bultos, cuñetes, cajas, rollos y tejas */
export function arrume(p: Pincel, m: Ubicacion, W: number, D: number, H: number, azar: () => number, fino: boolean) {
  const t = queGuarda(m), lados = fino ? 20 : 9
  const entre = (a: number, b: number) => a + azar() * (b - a), de = <T>(lista: T[]) => lista[Math.floor(azar() * lista.length)]
  const cunete = (u: number, v: number, w: number, r: number, alto: number, cuerpo: THREE.Color, tapa: THREE.Color) => {
    p.tubo([u, v, w], [u, v + alto * 0.9, w], r * 0.94, cuerpo, lados)
    p.tubo([u, v + alto * 0.88, w], [u, v + alto * 0.98, w], r, tapa, lados)
    if (fino) p.tubo([u, v + alto * 0.25, w], [u, v + alto * 0.62, w], r * 0.955, cuerpo === C.blanco ? (azar() < 0.5 ? C.azul : C.rojo) : tapa.clone().lerp(C.blanco, 0.1), lados)
  }
  const rejilla = (paso: number, cada: (u: number, w: number, i: number) => void) => {
    const nu = Math.max(1, Math.floor(W / paso)), nw = Math.max(1, Math.floor(D / paso))
    for (let j = nw - 1; j >= 0; j--) for (let i = 0; i < nu; i++) cada(((i + 0.5) * W) / nu, ((j + 0.5) * D) / nw, i + j)
  }
  const pila = (paso: number, colores: THREE.Color[], encima?: (u: number, w: number, v: number) => void) => rejilla(paso, (u, w) => {
    const tope = H * entre(0.5, 1), a = Math.min(paso, W) * 0.47
    for (let v = 0; v < tope - 0.05;) {
      const alto = Math.min(entre(0.2, 0.34), tope - v), x = entre(-0.02, 0.02), c = de(colores)
      p.caja(u - a + x, u + a + x, v, v + alto - 0.006, w - a, w + a, c)
      if (fino) { p.caja(u - 0.025 + x, u + 0.025 + x, v, v + alto - 0.004, w - a - 0.002, w - a, C.cartonClaro); p.caja(u + a * 0.25 + x, u + a * 0.85 + x, v + alto * 0.2, v + alto * 0.5, w - a - 0.002, w - a, C.blanco) }
      v += alto
    }
    encima?.(u, w, tope)
  })
  const estiba = () => { for (let i = 0; i < 5; i++) p.caja(0, W, 0.07, 0.1, (D * i) / 5, (D * (i + 0.72)) / 5, C.cartonClaro); for (const u of [0, W / 2 - 0.04, W - 0.08]) p.caja(u, u + 0.08, 0, 0.07, 0, D, C.carton) }

  if (/cemento|estuco|arena|bulto/.test(t)) {
    // Bultos acostados, trabados capa por capa
    const c = /cemento/.test(t) ? C.cemento : C.saco, capa = 0.12, n = Math.max(1, Math.floor((H - 0.1) / capa)), largo = 0.62
    estiba()
    const nu = Math.max(1, Math.round(W / largo)), nw = Math.max(1, Math.round(D / 0.45))
    for (let k = 0; k < n; k++) for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) {
      if (k >= n - 2 && azar() < 0.3) continue
      const v = 0.1 + k * capa, u = (W * i) / nu + entre(0, 0.02), w = (D * j) / nw + entre(0, 0.02), a = W / nu - 0.02, d = D / nw - 0.02
      p.perfil(u, u + a, [[w + 0.05, v], [w + d - 0.05, v], [w + d, v + capa * 0.5], [w + d - 0.05, v + capa - 0.004], [w + 0.05, v + capa - 0.004], [w, v + capa * 0.5]], c.clone().lerp(C.blanco, azar() * 0.25))
      if (fino && !j) p.caja(u + a * 0.2, u + a * 0.8, v + capa * 0.4, v + capa * 0.62, w - 0.001, w + 0.004, /cemento/.test(t) ? C.azul : C.carton)
    }
  } else if (/teja|malla/.test(t)) {
    for (let w = 0.02; w < D * 0.62; w += 0.045) for (let u = 0; u < W * 0.78; u += 0.09) p.tubo([u + 0.045, 0, w], [u + 0.045, H * entre(0.86, 0.9), w], 0.05, w < 0.05 ? C.teja : C.teja.clone().lerp(C.negro, 0.2), 6)
    for (const [u, r] of [[0.84, 0.07], [0.94, 0.06]]) p.tubo([W * u, 0, D * 0.3], [W * u, H, D * 0.45], Math.min(r, D * 0.3), C.negro, lados)
  } else if (/carton corrugado|rollos de plastico/.test(t)) {
    const r = /carton/.test(t) ? Math.min(W, D) * 0.42 : 0.13
    if (/carton/.test(t)) p.tubo([W / 2, 0, D / 2], [W / 2, H, D / 2], r, C.cartonClaro, fino ? 28 : 12, C.carton)
    else {
      for (const u of [0, W - 0.04]) for (const w of [0, D - 0.04]) p.caja(u, u + 0.04, 0, H * 0.75, w, w + 0.04, C.amarillo)
      for (const v of [0.12, H * 0.72]) { p.caja(0, W, v, v + 0.04, 0, 0.03, C.amarillo); p.caja(0, W, v, v + 0.04, D - 0.03, D, C.amarillo); for (const u of [0, W - 0.04]) p.caja(u, u + 0.04, v, v + 0.04, 0, D, C.amarillo) }
      rejilla(r * 2.05, (u, w, i) => p.tubo([u, 0.03, w], [u, H * entre(0.8, 1), w], r * 0.92, i % 3 === 1 ? C.agua : i % 3 ? C.negro : C.blanco, lados, C.cartonClaro))
    }
  } else if (/manguera/.test(t)) {
    const r = Math.min(W, D) * 0.4
    for (let v = 0.06, k = 0; v < H; v += 0.1, k++) p.aro([W / 2 + entre(-0.03, 0.03), v, D / 2], [0, 1, 0], r * entre(0.86, 1), 0.055, k % 4 === 3 ? C.verde : k % 4 === 1 ? C.metalOscuro : C.negro, fino ? 32 : 14)
  } else if (/tapa roja/.test(t)) {
    p.caja(0.05, W - 0.05, 0, H * 0.3, 0.05, D - 0.05, C.verde)
    p.caja(0, W, H * 0.3, H * 0.85, 0, D, C.blanco)
    p.caja(-0.01, W + 0.01, H * 0.85, H, -0.01, D + 0.01, C.rojo)
  } else if (/paquete/.test(t)) {
    rejilla(0.45, (u, w) => {
      const tope = H * entre(0.75, 1)
      for (let v = 0; v < tope; v += 0.11) p.perfil(u - Math.min(0.22, W / 2), u + Math.min(0.22, W / 2), [[w - 0.2, v + 0.03], [w - 0.17, v], [w + 0.2, v], [w + 0.22, v + 0.05], [w + 0.18, v + 0.105], [w - 0.17, v + 0.105]], de(PALETA.bolsa))
    })
  } else if (/canaleta|cortadora/.test(t)) {
    for (let u = 0, i = 0; u < W - 0.05; i++) { const a = entre(0.07, 0.12); p.caja(u, Math.min(W, u + a) - 0.004, 0, H * entre(0.75, 1), entre(0, 0.05), D * entre(0.4, 0.9), [C.amarillo, C.blanco, C.azul, C.carton][i % 4]); u += a }
  } else if (/caneca/.test(t)) {
    rejilla(0.46, (u, w, i) => cunete(u, 0, w, 0.21, H * entre(0.7, 1), i % 2 ? C.azul : C.blanco, i % 2 ? C.azul : C.negro))
  } else if (/pintura|balde|cunete|bidon/.test(t)) {
    rejilla(0.34, (u, w, i) => {
      const n = Math.max(1, Math.floor((H * entre(0.65, 1.05)) / 0.36))
      for (let k = 0; k < n; k++) cunete(u, k * 0.36, w, 0.155, 0.36, /pintura|metalizado/.test(t) ? C.blanco : i % 2 ? C.rojo : C.blanco, (i + k) % 3 === 2 ? C.negro : C.rojo)
    })
    if (/metalizado/.test(t)) p.tubo([W * 0.1, 0.42, D * 0.1], [W * 0.95, H, D * 0.5], 0.07, C.plata, lados)
    if (/canasta/.test(t)) p.caja(W * 0.55, W, 0, 0.3, 0, D * 0.4, C.rojo)
  } else {
    pila(0.42, [C.carton, C.cartonClaro, C.carton, C.cartonClaro.clone().lerp(C.blanco, 0.4)], /codo|tee/.test(t) ? (u, w, v) => {
      for (let k = 0; k < (fino ? 5 : 2); k++) p.tubo([u + entre(-0.14, 0.05), v + 0.045, w + entre(-0.12, 0.1)], [u + entre(0, 0.15), v + entre(0.045, 0.09), w + entre(-0.1, 0.12)], 0.045, C.pvc, 10, C.negro)
    } : undefined)
  }
}
