import { BadgePercent, Boxes, Ticket } from 'lucide-react'

const iconos = { Promociones: BadgePercent, Kits: Boxes, Cupones: Ticket }

export function CabeceraOfertas({
  titulo,
  detalle,
  children,
}: {
  titulo: keyof typeof iconos
  detalle: string
  children: React.ReactNode
}) {
  const Icono = iconos[titulo]
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-[#0d477a] to-[#081e35] p-5 text-white sm:p-7">
      <Icono aria-hidden className="absolute -top-7 -right-7 -z-10 size-48 -rotate-12 text-white/10" />
      <p className="mb-2 text-xs font-bold tracking-widest text-[#ffd22f] uppercase">Tienda y caja</p>
      <h2 className="text-2xl font-bold">{titulo}</h2>
      <p className="my-3 max-w-md text-sm text-blue-100">{detalle}</p>
      <div className="flex flex-wrap gap-2 [&>button:first-child]:bg-[#ffce23] [&>button:first-child]:text-[#092844]">{children}</div>
    </section>
  )
}
