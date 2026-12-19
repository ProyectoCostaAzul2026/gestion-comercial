import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { CuentasClientesConfig } from '@/components/modulos/cuentas-clientes-config'
import { leerCuentasClientes } from '@/lib/cuentas-clientes'
import { SUPABASE_URL } from '@/lib/supabase/claves'

export default async function CuentasClientesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  // Columna de la migración integraciones_configurables: sin ella se avisa en vez de romper la página
  const { data, error } = await supabase.from('configuracion_negocio').select('id, cuentas_clientes').limit(1).maybeSingle()
  return (
    <div className="max-w-2xl space-y-4">
      <EncabezadoPagina titulo="Cuentas de clientes" subtitulo="Ingreso de clientes en la tienda (proyecto de Supabase aparte)" atras="/dashboard/configuracion" />
      <p className="text-sm text-suave">La cuenta es opcional para el cliente: le sirve para pagar en línea apenas envía el pedido y para ver sus pedidos. Los pasos para crear el proyecto de cuentas, el correo y la protección contra robots están en la guía de pruebas reales.</p>
      {error
        ? <p className="rounded-2xl bg-superficie p-4 text-sm text-suave">Esta configuración se activa con la migración integraciones_configurables.</p>
        : <CuentasClientesConfig configId={(data as { id?: string } | null)?.id ?? null} inicial={leerCuentasClientes((data as { cuentas_clientes?: unknown } | null)?.cuentas_clientes)} urlSistema={SUPABASE_URL} />}
    </div>
  )
}
