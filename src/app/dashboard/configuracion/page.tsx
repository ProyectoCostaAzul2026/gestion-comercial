import type { ReactNode } from 'react'
import { BadgePercent, ChevronDown, ChevronRight, CreditCard, Globe, Mail, MessageCircle, ReceiptText, Ruler, Settings2, Store, Tags, Users, Wrench, type LucideIcon } from 'lucide-react'
import { CabeceraAjustes } from '@/components/ui/cabecera-ajustes'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ConfiguracionForm } from '@/components/modulos/configuracion-form'
import { BonosVentasForm } from '@/components/modulos/bonos-ventas-form'
import { CategoriasGastoForm } from '@/components/modulos/categorias-gasto-form'
import { ServiciosGestion } from '@/components/modulos/servicios-gestion'
import { UnidadesMedidaForm } from '@/components/modulos/unidades-medida-form'

const conexiones = [
  { titulo: 'Página web', detalle: 'Portada, banners y catálogo', ruta: 'pagina-web', icono: Globe },
  { titulo: 'WhatsApp', detalle: 'Conexión, asistente y simulador', ruta: 'whatsapp/asistente', icono: MessageCircle },
  { titulo: 'Cuentas de clientes', detalle: 'Ingreso a la tienda y pedidos', ruta: 'configuracion/cuentas-clientes', icono: Users },
  { titulo: 'Pago en línea', detalle: 'Wompi y cobros con QR', ruta: 'configuracion/pagos-en-linea', icono: CreditCard },
  { titulo: 'Factura electrónica', detalle: 'Numeración, DIAN y Siigo', ruta: 'configuracion/factura-electronica', icono: ReceiptText },
  { titulo: 'Correo del sistema', detalle: 'Facturas al correo del cliente', ruta: 'configuracion/correo', icono: Mail },
]

function Opcion({ icono: Icono, titulo, detalle }: { icono: LucideIcon; titulo: string; detalle: string }) {
  return <>
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-enlace/10 text-enlace group-open:bg-accion group-open:text-sobre-accion">
      <Icono className="size-5" aria-hidden />
    </span>
    <span className="flex-1">
      <span className="block font-bold text-tinta">{titulo}</span>
      <span className="block text-sm leading-snug text-suave">{detalle}</span>
    </span>
  </>
}

function Ajuste({ children, ...opcion }: { children: ReactNode; icono: LucideIcon; titulo: string; detalle: string }) {
  return (
    <details className="group min-w-0 rounded-2xl border border-linea bg-superficie open:border-enlace/50">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-enlace/5 sm:p-4 [&::-webkit-details-marker]:hidden">
        <Opcion {...opcion} />
        <ChevronDown aria-hidden className="size-5 text-suave group-open:rotate-180 motion-safe:transition-transform" />
      </summary>
      <div className="min-w-0 rounded-b-2xl border-t border-linea bg-fondo p-3 sm:p-5">{children}</div>
    </details>
  )
}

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
    <div className="max-w-6xl space-y-5">
      <CabeceraAjustes titulo="Configuración" contexto="Administración" icono={Settings2} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)]">
        <nav aria-labelledby="integraciones">
          <h2 id="integraciones" className="mb-3 text-xl font-bold text-tinta">Tienda y conexiones</h2>
          <div className="divide-y divide-linea rounded-2xl border border-linea bg-superficie">
            {conexiones.map(({ ruta, ...opcion }) => (
              <Link key={ruta} href={`/dashboard/${ruta}`} className="flex items-center gap-3 p-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-enlace/10 sm:p-4">
                <Opcion {...opcion} />
                <ChevronRight aria-hidden className="size-5 text-suave" />
              </Link>
            ))}
          </div>
        </nav>
        <section className="min-w-0">
          <h2 className="mb-3 text-xl font-bold text-tinta">Operación del negocio</h2>
          <div className="grid gap-2">
            <Ajuste icono={Store} titulo="Datos del negocio" detalle="Identidad, contacto, caja y descuentos">
              <ConfiguracionForm config={config as any} />
            </Ajuste>
            <Ajuste icono={BadgePercent} titulo="Bonos por ventas" detalle="Metas y bonificaciones del equipo">
              <BonosVentasForm configId={(config as any)?.id ?? null} inicial={(config as any)?.bonos_ventas} />
            </Ajuste>
            <Ajuste icono={Tags} titulo="Categorías de gastos" detalle="Clasificación de los gastos de caja">
              <CategoriasGastoForm categorias={categorias ?? []} />
            </Ajuste>
            <Ajuste icono={Wrench} titulo="Servicios" detalle="Descripción, precio y disponibilidad">
              <ServiciosGestion servicios={servicios ?? []} />
            </Ajuste>
            <Ajuste icono={Ruler} titulo="Unidades de medida" detalle="Unidades para los productos">
              <UnidadesMedidaForm unidades={unidades ?? []} />
            </Ajuste>
          </div>
        </section>
      </div>
    </div>
  )
}
