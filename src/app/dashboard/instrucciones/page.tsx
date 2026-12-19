import { BookOpen } from 'lucide-react'
import { CabeceraAjustes } from '@/components/ui/cabecera-ajustes'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { InstruccionesPanel } from '@/components/modulos/instrucciones-panel'

export default async function InstruccionesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  const esAdmin = (profile as any)?.rol === 'administrador'

  return (
    <div className="max-w-6xl space-y-4">
      <CabeceraAjustes titulo="Instrucciones" contexto="Guías paso a paso" icono={BookOpen} />
      <InstruccionesPanel esAdmin={esAdmin} />
    </div>
  )
}