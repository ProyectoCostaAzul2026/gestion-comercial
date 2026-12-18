import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { BotonAtras } from '@/components/ui/boton-atras'
import { ClienteForm } from '@/components/modulos/cliente-form'

export default async function EditarClientePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Con los datos fiscales si la base ya los tiene (migración factura_electronica_emision); si no, sin ellos
  const fiscales = await supabase
    .from('clientes')
    .select('id, nombre, telefono, email, nit_cc, direccion, notas, es_cliente_generico, tipo_documento, dv, tipo_persona, responsabilidad_fiscal, municipio_codigo')
    .eq('id', id)
    .single()
  const conDatosFiscales = !fiscales.error
  // Autorización de datos (migración legal_tienda_y_sistema), leída aparte para no romper la ficha sin esa migración
  const autorizacion = conDatosFiscales
    ? await supabase.from('clientes').select('autoriza_datos_en').eq('id', id).single()
    : { error: true, data: null }
  const { data: cliente, error } = conDatosFiscales
    ? fiscales
    : await supabase.from('clientes').select('id, nombre, telefono, email, nit_cc, direccion, notas, es_cliente_generico').eq('id', id).single()

  if (error || !cliente) notFound()

  return (
    <div className="-m-4 md:-m-6">
      <div className="sticky top-[calc(var(--alto-barra,3.5rem)+env(safe-area-inset-top))] z-20 bg-fondo/95 px-2 py-2 backdrop-blur lg:top-0 md:px-4">
        <div className="flex items-center gap-3">
          <BotonAtras href={`/dashboard/clientes/${id}`} />
          <div>
            <h1 className="text-xl font-bold text-tinta">Editar cliente</h1>
            <p className="text-xs text-steel-300">{cliente.nombre}</p>
          </div>
        </div>
      </div>
      <div className="max-w-md p-4">
        {cliente.es_cliente_generico ? (
          <p className="rounded-2xl border border-brand-yellow/30 bg-brand-yellow/10 p-4 text-sm text-brand-yellow">
            El cliente de mostrador es un registro del sistema y no se puede editar.
          </p>
        ) : (
          <ClienteForm cliente={{ ...cliente, ...(autorizacion.error ? {} : autorizacion.data) }} conDatosFiscales={conDatosFiscales} conAutorizacion={!autorizacion.error} />
        )}
      </div>
    </div>
  )
}