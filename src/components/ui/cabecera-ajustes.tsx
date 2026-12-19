import type { LucideIcon } from 'lucide-react'

export function CabeceraAjustes({ titulo, contexto, icono: Icono }: {
  titulo: string
  contexto: string
  icono: LucideIcon
}) {
  return (
    <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#10598d] to-[#092541] px-5 pt-5 pb-6 text-white md:px-7 md:py-7">
      <Icono aria-hidden strokeWidth={1.35} className="absolute -right-2 -bottom-4 -z-10 size-28 -rotate-12 text-white/15 md:right-4 md:size-36" />
      <p className="mb-1 text-xs font-bold tracking-widest text-[#ffdf16] uppercase">{contexto}</p>
      <h1 className="font-display text-3xl leading-tight font-bold md:text-4xl">{titulo}</h1>
      <span aria-hidden className="absolute bottom-0 left-5 h-2 w-32 bg-[repeating-linear-gradient(90deg,#ffdf16_0_2px,transparent_2px_12px)] md:left-7" />
    </header>
  )
}
