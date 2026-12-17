import { traerParaTotal } from '@/lib/supabase/traer-todo'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { DashboardAdmin } from '@/components/modulos/dashboard-admin'
import { DashboardEmpleado } from '@/components/modulos/dashboard-empleado'
import { sumarDias } from '@/lib/permisos'
import { bogotaEnDias, hoyBogota } from '@/lib/fechas'
import { empleadosEnTurno } from '@/lib/turnos'
import { totalNetoVenta } from '@/lib/costo-venta'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    venta_desde?: string
    venta_hasta?: string
    nomina_desde?: string
    nomina_hasta?: string
  }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, nombre_completo, rol, telefono, salario_base, activo, foto_url, email')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) redirect('/acceso?motivo=consulta')
  if (!profile) redirect('/acceso?motivo=perfil')

  const esAdmin = profile.rol === 'administrador'
  const hoy = hoyBogota()

  // Tareas pendientes que le tocan a quien entra (si la tabla aún no existe, no se muestra el número)
  const { count: tareasPendientes } = await supabase.from('tareas')
    .select('id', { count: 'exact', head: true }).eq('estado', 'pendiente')

  const { data: config } = await supabase
    .from('configuracion_negocio')
    .select('nombre, logo_url')
    .maybeSingle()

  if (esAdmin) {
    // Pedidos y cotizaciones de la página que nadie ha revisado (si la tabla aún no existe, no se muestra)
    const { count: pedidosWebNuevos } = await supabase.from('pedidos_web')
      .select('id', { count: 'exact', head: true }).in('estado', ['recibido', 'venta_anulada'])

    // Permisos de hoy a 7 días: el empleado no asiste ese día
    const [
      { data: ventasHoy },
      { data: pagosHoy },
      { data: nominasHoy },
      { data: empleadosActivos },
      { data: ultimasVentas },
      { data: productosAgotados },
      { data: facturasPendientes },
      { data: pagosProgramados },
      { data: cajaMayor },
      { data: permisosProximos },
      { data: porCompletar },
    ] = await Promise.all([
      // Ventas de hoy como en Reportes: todas menos las anuladas (también las de crédito) y sin lo devuelto
      traerParaTotal((desde, hasta) =>
        supabase.from('ventas').select('id, total, monto_devolucion, estado')
          .eq('fecha', hoy).in('estado', ['completada', 'modificada', 'credito'])
          .order('id').range(desde, hasta)
      ),
      traerParaTotal((desde, hasta) =>
        supabase.from('venta_pagos').select('metodo, monto, ventas!inner(fecha, estado)')
          .eq('ventas.fecha', hoy).neq('ventas.estado', 'anulada')
          .order('id').range(desde, hasta)
      ),
      supabase.from('nominas').select('id, empleado_id')
        .eq('periodo_inicio', hoy).eq('estado', 'pagada'),
      empleadosEnTurno(supabase, hoy).then(ids => ({ data: ids })),
      supabase.from('ventas').select(`
        id, numero_ticket, hora, total, tipo_pago, estado,
        clientes(nombre), profiles!empleado_id(nombre_completo)
      `).eq('fecha', hoy).in('estado', ['completada', 'modificada'])
        .order('hora', { ascending: false }).limit(5),
      supabase.from('productos').select('id, codigo, nombre, imagen_url, stock_actual, stock_minimo')
        .eq('activo', true).lte('stock_actual', 0),
      supabase.from('facturas_proveedor')
        .select('id, numero_factura, saldo_pendiente, fecha_vencimiento, proveedores(id, nombre)')
        .in('estado', ['pendiente', 'parcial'])
        .lte('fecha_vencimiento', bogotaEnDias(7))
        .order('fecha_vencimiento'),
      supabase.from('pagos_programados_proveedor')
        .select('id, monto, fecha_programada, nota, factura_id, facturas_proveedor(proveedores(id, nombre))')
        .eq('pagado', false)
        .lte('fecha_programada', bogotaEnDias(3))
        .order('fecha_programada'),
      supabase.from('caja_mayor').select('saldo_actual').maybeSingle(),
      supabase.from('permisos_empleado')
        .select('id, fecha, motivo, profiles!permisos_empleado_empleado_id_fkey(nombre_completo)')
        .gte('fecha', hoy)
        .lte('fecha', sumarDias(hoy, 7))
        .order('fecha'),
      supabase.from('productos').select('id, nombre, imagen_url')
        .eq('por_completar', true).eq('activo', true).order('created_at', { ascending: false }).limit(50),
    ])

    const totalVentasHoy = (ventasHoy ?? []).reduce((s: number, v: any) => s + totalNetoVenta(v), 0)
    const numTicketsHoy = ventasHoy?.length ?? 0
    const ticketPromedio = numTicketsHoy > 0 ? totalVentasHoy / numTicketsHoy : 0
    const desglosePago: Record<string, number> = {}
    for (const p of pagosHoy ?? []) {
      desglosePago[(p as any).metodo] = (desglosePago[(p as any).metodo] ?? 0) + Number((p as any).monto)
    }

    return (
      <DashboardAdmin
        tareasPendientes={tareasPendientes ?? null}
        pedidosWebNuevos={pedidosWebNuevos ?? 0}
        profile={profile as any}
        config={config as any}
        fechaHoy={hoy}
        kpisHoy={{
          totalVentas: totalVentasHoy,
          numTickets: numTicketsHoy,
          ticketPromedio,
          desglosePago,
          nominasPagadas: nominasHoy?.length ?? 0,
          // Los que trabajan hoy (turno y sin permiso), más quien ya recibió pago sin tener turno
          empleadosActivos: new Set([...(empleadosActivos ?? []), ...(nominasHoy ?? []).map(n => n.empleado_id)]).size,
          cajaMayor: Number((cajaMayor as any)?.saldo_actual ?? 0),
        }}
        ultimasVentas={(ultimasVentas as any) ?? []}
        alertas={{
          productosAgotados: (productosAgotados as any) ?? [],
          facturasPendientes: (facturasPendientes as any) ?? [],
          pagosProgramados: (pagosProgramados as any) ?? [],
          permisos: (permisosProximos ?? []).map(p => ({
            id: p.id, fecha: p.fecha, motivo: p.motivo, nombre: p.profiles?.nombre_completo ?? 'Empleado',
          })),
          porCompletar: porCompletar ?? [],
        }}
        fechaHoyBogota={hoy}
      />
    )
  }

  // Empleado
  const ventaDesde = sp.venta_desde ?? hoy.slice(0, 8) + '01'
  const ventaHasta = sp.venta_hasta ?? hoy
  const nominaDesde = sp.nomina_desde ?? hoy.slice(0, 8) + '01'
  const nominaHasta = sp.nomina_hasta ?? hoy

  const [
    { data: ventasEmpleado },
    { data: nominasEmpleado },
    { data: turnosEmpleado },
  ] = await Promise.all([
    traerParaTotal((desde, hasta) =>
      supabase.from('ventas')
        .select('id, numero_ticket, fecha, hora, total, monto_devolucion, tipo_pago, estado, clientes(nombre)')
        .eq('empleado_id', user.id)
        .gte('fecha', ventaDesde)
        .lte('fecha', ventaHasta)
        .in('estado', ['completada', 'modificada', 'credito'])
        .order('fecha', { ascending: false })
        .order('id').range(desde, hasta)
    ),
    supabase.from('nominas')
      .select('id, periodo_inicio, total_pago, horas_trabajadas, salario_base, bonificaciones, deducciones, estado')
      .eq('empleado_id', user.id)
      .gte('periodo_inicio', nominaDesde)
      .lte('periodo_inicio', nominaHasta)
      .order('periodo_inicio', { ascending: false }),
    supabase.from('horario_laboral')
      .select('dia_semana, hora_inicio, hora_fin')
      .eq('empleado_id', user.id)
      .eq('activo', true),
  ])

  const totalVentas = (ventasEmpleado ?? []).reduce((s: number, v: any) => s + totalNetoVenta(v), 0)
  const numVentas = ventasEmpleado?.length ?? 0

  return (
    <DashboardEmpleado
      tareasPendientes={tareasPendientes ?? null}
      profile={profile as any}
      config={config as any}
      fechaHoy={hoy}
      ventas={(ventasEmpleado as any) ?? []}
      nominas={(nominasEmpleado as any) ?? []}
      turnos={(turnosEmpleado as any) ?? []}
      kpis={{
        totalVentas,
        numVentas,
        ventaPromedio: numVentas > 0 ? totalVentas / numVentas : 0,
      }}
      filtros={{
        ventaDesde, ventaHasta, nominaDesde, nominaHasta,
      }}
    />
  )
}