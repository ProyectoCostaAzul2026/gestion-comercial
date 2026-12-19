'use client'

import { useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, ShieldCheck } from 'lucide-react'
import { TEMAS_AYUDA } from '@/lib/temas-ayuda'

export function InstruccionesPanel({ esAdmin }: { esAdmin: boolean }) {
  const temas = TEMAS_AYUDA.filter(t => esAdmin || !t.soloAdmin)
  const [temaId, setTemaId] = useState(temas[0]?.id)
  const tema = temas.find(t => t.id === temaId) ?? temas[0]
  if (!tema) return null

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-6">
      <label className="relative flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-linea-fuerte bg-superficie p-3 focus-within:ring-2 focus-within:ring-accion lg:hidden">
        <BookOpen aria-hidden className="size-5 shrink-0 text-enlace" />
        <span aria-hidden className="flex-1">
          <span className="block text-xs font-semibold text-suave">Elige un tema</span>
          <span className="font-semibold text-tinta">{tema.titulo}</span>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-suave" />
        <select aria-label="Elige un tema" className="absolute inset-0 size-full cursor-pointer opacity-0" value={tema.id} onChange={e => setTemaId(e.target.value)}>
          {temas.map(t => <option key={t.id} value={t.id}>{t.categoria} — {t.titulo}</option>)}
        </select>
      </label>

      <nav aria-label="Temas" className="sticky top-20 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-linea bg-superficie p-2 lg:block">
        {temas.map((t, i) => (
          <div key={t.id}>
            {temas[i-1]?.categoria !== t.categoria && <p className="px-3 pt-4 pb-2 text-xs font-bold tracking-wide text-enlace uppercase">{t.categoria}</p>}
            <button type="button" aria-pressed={tema.id === t.id} onClick={() => setTemaId(t.id)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-tinta hover:bg-enlace/10 aria-pressed:bg-accion aria-pressed:font-bold aria-pressed:text-sobre-accion">
              {t.titulo}
              {tema.id === t.id && <ChevronRight className="size-4 shrink-0" aria-hidden />}
            </button>
          </div>
        ))}
      </nav>

      <article aria-labelledby="tema" className="space-y-5 rounded-2xl border border-linea bg-superficie p-4 sm:p-6">
        <header className="border-b border-linea pb-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-enlace">
            {tema.soloAdmin && <ShieldCheck className="size-4" aria-label="Solo administradores" />}
            {tema.categoria}
          </div>
          <h2 id="tema" className="mt-1 text-xl leading-tight font-bold text-tinta md:text-2xl">{tema.titulo}</h2>
        </header>
        {tema.secciones.map((sec, i) => (
          <section key={i} className="space-y-3">
            {sec.subtitulo && <h3 className="font-bold text-tinta">{sec.subtitulo}</h3>}
            <ol>
              {sec.pasos.map((paso, j) => (
                <li key={j} className="relative flex gap-3 pb-4 text-[15px] leading-relaxed text-suave before:absolute before:top-7 before:bottom-0 before:left-3.5 before:border-l before:border-linea-fuerte last:pb-0 last:before:hidden">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-enlace/10 text-sm font-bold text-enlace">{j + 1}</span>
                  <span className="pt-0.5 wrap-anywhere">{paso}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </article>
    </div>
  )
}
