import { BadgePercent, Boxes, Ticket } from 'lucide-react'
import { CabeceraAjustes } from '@/components/ui/cabecera-ajustes'

const iconos = { Promociones: BadgePercent, Kits: Boxes, Cupones: Ticket }

export function CabeceraOfertas({
  titulo,
  detalle,
  children,
  secundaria,
}: {
  titulo: keyof typeof iconos
  detalle: string
  children: React.ReactNode
  secundaria?: boolean
}) {
  return (
    <CabeceraAjustes contexto="Tienda y caja" titulo={titulo} icono={iconos[titulo]} secundaria={secundaria}>
      <p className="my-3 max-w-md text-sm text-blue-100">{detalle}</p>
      <div className="flex flex-wrap gap-2 [&>button]:min-h-11 [&>button:first-child]:bg-[#ffdf16] [&>button:first-child]:text-[#092844]">{children}</div>
    </CabeceraAjustes>
  )
}
