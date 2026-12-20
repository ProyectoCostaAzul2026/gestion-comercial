import { Switch } from '@/components/ui/switch'

type Props = {
  titulo: string
  ayuda: string
  valor: boolean
  bloqueada: boolean
  cambiar: (valor: boolean) => void
}

export function OpcionConfig({ titulo, ayuda, valor, bloqueada, cambiar }: Props) {
  return (
    <label className="flex min-h-14 items-center justify-between gap-4 rounded-xl bg-superficie-2 p-3 text-sm text-suave">
      <span><strong className="mb-0.5 block text-[15px] text-tinta">{titulo}</strong>{ayuda}</span>
      <Switch checked={valor} disabled={bloqueada} onCheckedChange={cambiar} aria-label={titulo} />
    </label>
  )
}
