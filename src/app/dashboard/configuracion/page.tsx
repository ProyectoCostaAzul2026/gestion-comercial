import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ConfiguracionForm } from '@/components/modulos/configuracion-form'
import { BonosVentasForm } from '@/components/modulos/bonos-ventas-form'
import { CategoriasGastoForm } from '@/components/modulos/categorias-gasto-form'
import { ServiciosGestion } from '@/components/modulos/servicios-gestion'
import { UnidadesMedidaForm } from '@/components/modulos/unidades-medida-form'

export default async function ConfiguracionPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles').select('rol').eq('id', user.id).single()
  if ((profile as any)?.rol !== 'administrador') redirect('/dashboard')

  const [{ data: config }, { data: categorias }, { data: servicios }, { data: unidades }] = await Promise.all([
    supabase.from('configuracion_negocio').select('*').single(),
    supabase.from('categorias_gasto').select('*').order('nombre'),
    supabase.from('servicios').select('id, nombre, descripcion, precio, activo').order('nombre'),
    supabase.from('unidades_medida').select('*').order('orden'),
  ])

  return (
    <div className="max-w-2xl space-y-8">
      <div className="relative py-1">
        <h1 className="text-2xl font-bold text-tinta md:text-3xl">Configuración</h1>
        <p className="mt-0.5 text-xs text-steel-300">Solo visible para administradores.</p>
      </div>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-tinta">Datos del negocio</h2>
        <ConfiguracionForm config={config as any} />
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-tinta">Factura electrónica</h2>
        <p className="mb-3 text-sm text-suave">Datos fiscales, numeración de la DIAN, certificado y conexión directa o por Siigo.</p>
        <Link href="/dashboard/configuracion/factura-electronica" className="text-enlace underline-offset-2 hover:underline">Configurar la factura electrónica</Link>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-tinta">Correo del sistema</h2>
        <p className="mb-3 text-sm text-suave">La cuenta (por ejemplo Gmail) con la que salen las facturas electrónicas al correo del cliente.</p>
        <Link href="/dashboard/configuracion/correo" className="text-enlace underline-offset-2 hover:underline">Configurar el correo</Link>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-tinta">Pago en línea</h2>
        <p className="mb-3 text-sm text-suave">Wompi para que los clientes paguen los pedidos de la tienda (en pruebas no mueve dinero).</p>
        <Link href="/dashboard/configuracion/pagos-en-linea" className="text-enlace underline-offset-2 hover:underline">Configurar el pago en línea</Link>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-tinta">WhatsApp</h2>
        <p className="mb-3 text-sm text-suave">Conexión con Meta (número, token y webhook), cómo responde el asistente y su simulador.</p>
        <Link href="/dashboard/whatsapp/asistente" className="text-enlace underline-offset-2 hover:underline">Configurar WhatsApp y el asistente</Link>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-tinta">Cuentas de clientes de la tienda</h2>
        <p className="mb-3 text-sm text-suave">El proyecto aparte donde los clientes crean su cuenta para pagar en línea y ver sus pedidos.</p>
        <Link href="/dashboard/configuracion/cuentas-clientes" className="text-enlace underline-offset-2 hover:underline">Configurar las cuentas de clientes</Link>
      </section>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-tinta">Bonos por ventas</h2>
        <BonosVentasForm configId={(config as any)?.id ?? null} inicial={(config as any)?.bonos_ventas} />
      </section>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-tinta">Categorías de gastos</h2>
        <CategoriasGastoForm categorias={categorias ?? []} />
      </section>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-tinta">Servicios</h2>
        <ServiciosGestion servicios={servicios ?? []} />
      </section>

      <section>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-tinta">Unidades de medida</h2>
        <UnidadesMedidaForm unidades={unidades ?? []} />
      </section>
    </div>
  )
}