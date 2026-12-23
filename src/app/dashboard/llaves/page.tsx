import { KeyRound } from 'lucide-react'
import { redirect } from 'next/navigation'
import { LlavesPanel } from '@/components/modulos/llaves-panel'
import { bogotaEnDias } from '@/lib/fechas'
import { porRegistrar, type DuplicadoLlave, type EstadoLlave, type PasoRegistrado } from '@/lib/llaves'
import { esAdmin } from '@/lib/permissions'
import { createClient } from '@/lib/supabase/server'
import { traerTodo } from '@/lib/supabase/traer-todo'

const DIAS_POR_REGISTRAR = 8

export default async function LlavesPage({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const { ticket } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: perfiles }, { data: modelos, error: errorModelos }, { data: filas, error }] = await Promise.all([
    supabase.from('profiles').select('id, nombre_completo, foto_url, rol, activo').order('nombre_completo'),
    supabase.from('productos').select('id, nombre, unidad_medida, imagen_url, stock_actual, precio_venta, producto_familias!inner(es_llave)')
      .eq('producto_familias.es_llave', true).eq('activo', true).order('nombre').limit(500),
    traerTodo((desde, hasta) => supabase.from('duplicados_llaves')
      .select('id, numero, venta_id, producto_id, nombre_modelo, cantidad, cantidad_devuelta, cliente_id, cliente_nombre, cliente_telefono, hecha_por, estado, notas, created_at, ventas(numero_ticket), venta_items(subtotal_linea, cantidad), productos(imagen_url), duplicados_llaves_pasos(id, tipo, cantidad, producto_id, costo_unitario, hecho_por, monto, medio, nota, created_at)')
      .gte('created_at', `${bogotaEnDias(-183)}T00:00:00-05:00`)
      .order('created_at', { ascending: false }).order('id').range(desde, hasta)),
  ])

  const duplicados: DuplicadoLlave[] = filas.map(d => ({
    id: d.id, numero: d.numero, venta_id: d.venta_id, ticket: d.ventas?.numero_ticket ?? null, producto_id: d.producto_id,
    nombre_modelo: d.nombre_modelo, imagen_url: d.productos?.imagen_url ?? null, cantidad: d.cantidad, cantidad_devuelta: d.cantidad_devuelta,
    cliente_id: d.cliente_id, cliente_nombre: d.cliente_nombre, cliente_telefono: d.cliente_telefono, hecha_por: d.hecha_por,
    estado: d.estado as EstadoLlave, notas: d.notas, created_at: d.created_at,
    precio: d.venta_items ? Number(d.venta_items.subtotal_linea) / d.venta_items.cantidad : null,
    pasos: (d.duplicados_llaves_pasos ?? [])
      .map(p => ({ ...p, tipo: p.tipo as PasoRegistrado['tipo'], costo_unitario: Number(p.costo_unitario), monto: Number(p.monto) }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
  }))

  // Llaves vendidas en la última semana, para anotar las que falten
  const { data: vendidas } = (modelos ?? []).length > 0
    ? await supabase.from('venta_items')
      .select('cantidad, producto_id, nombre_producto, productos(imagen_url, unidad_medida), ventas!inner(id, numero_ticket, fecha, estado, clientes(nombre, es_cliente_generico))')
      .in('producto_id', (modelos ?? []).map(m => m.id)).eq('es_fraccionado', false)
      .in('ventas.estado', ['completada', 'credito']).gte('ventas.fecha', bogotaEnDias(-DIAS_POR_REGISTRAR)).limit(200)
    : { data: [] }
  const pendientes = porRegistrar((vendidas ?? []).flatMap(v => (v.producto_id ? [{
    venta_id: v.ventas.id, ticket: v.ventas.numero_ticket, fecha: v.ventas.fecha, producto_id: v.producto_id,
    nombre: [v.nombre_producto, v.productos?.unidad_medida].filter(Boolean).join(' '), imagen_url: v.productos?.imagen_url ?? null, cantidad: v.cantidad,
    cliente: v.ventas.clientes && !v.ventas.clientes.es_cliente_generico ? v.ventas.clientes.nombre : null,
  }] : [])), duplicados).sort((a, b) => (b.ticket ?? 0) - (a.ticket ?? 0)).slice(0, 20)

  const falla = error ?? errorModelos
  return (
    <div className="max-w-3xl space-y-4">
      <header className="flex items-start gap-3 rounded-2xl bg-linear-to-br from-[#10598d] to-[#092541] p-4 text-blue-50">
        <KeyRound className="mt-1 size-6 shrink-0 text-letrero" aria-hidden />
        <div>
          <h1 className="text-2xl leading-tight font-bold text-white">Duplicados de llaves</h1>
          <p className="mt-1.5 text-sm leading-snug"><strong className="text-letrero">Garantía del 100 %.</strong> Si la llave no abre, se repasa. Si sigue igual, se hace otra. Si tampoco funciona, se devuelve el dinero.</p>
        </div>
      </header>
      {falla ? (
        <p className="rounded-2xl border border-brand-yellow/30 bg-brand-yellow/10 p-4 text-sm text-tinta">
          La garantía de llaves todavía no está activada en la base de datos (migración garantia_llaves).
          <span className="mt-1 block text-xs text-suave">Detalle: {falla.message}</span>
        </p>
      ) : (
        <LlavesPanel duplicados={duplicados} buscar={ticket && /^\d+$/.test(ticket) ? `ticket #${ticket}` : ''} pendientes={pendientes} usuarioId={user.id}
          esAdmin={esAdmin(perfiles?.find(p => p.id === user.id)?.rol)} desde30={`${bogotaEnDias(-30)}T05:00:00+00:00`}
          modelos={(modelos ?? []).map(m => ({ id: m.id, nombre: [m.nombre, m.unidad_medida].filter(Boolean).join(' '), imagen_url: m.imagen_url, stock: m.stock_actual, precio: Number(m.precio_venta) }))}
          personas={(perfiles ?? []).map(p => ({ id: p.id, nombre: p.nombre_completo, foto: p.foto_url, activo: p.activo }))} />
      )}
    </div>
  )
}
