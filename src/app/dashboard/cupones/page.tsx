import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { CuponesPanel, type CuponAdmin, type EmitidoAdmin } from '@/components/modulos/cupones-panel'

export default async function CuponesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: perfil } = await supabase.from('profiles').select('rol').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador') redirect('/dashboard')

  const [cup, usos, emitidos, categorias] = await Promise.all([
    supabase.from('cupones')
      .select('id, nombre, tipo, disparador, codigo, descuento_pct, minimo_compra, monto_disparo, dias_vigencia, desde, hasta, usos_max, categorias, descripcion, activo, creado_en')
      .order('creado_en', { ascending: false }),
    supabase.from('cupones_usos').select('cupon_id, descuento').eq('anulado', false).limit(10000),
    supabase.from('cupones_emitidos')
      .select('id, cupon_id, codigo, telefono, descuento_pct, vence, anulado, creado_en, cupones_usos(anulado)')
      .order('creado_en', { ascending: false })
      .limit(100),
    supabase.from('categorias_producto').select('id, nombre').order('nombre'),
  ])

  const usosPor = new Map<string, { usos: number; descontado: number }>()
  for (const u of usos.data ?? []) {
    const r = usosPor.get(u.cupon_id) ?? { usos: 0, descontado: 0 }
    r.usos += 1
    r.descontado += Number(u.descuento)
    usosPor.set(u.cupon_id, r)
  }

  const cupones: CuponAdmin[] = (cup.data ?? []).map(c => ({
    id: c.id,
    nombre: c.nombre,
    tipo: c.tipo as CuponAdmin['tipo'],
    disparador: c.disparador as CuponAdmin['disparador'],
    codigo: c.codigo,
    descuento_pct: Number(c.descuento_pct),
    minimo_compra: Number(c.minimo_compra),
    monto_disparo: c.monto_disparo == null ? null : Number(c.monto_disparo),
    dias_vigencia: c.dias_vigencia,
    desde: c.desde,
    hasta: c.hasta,
    usos_max: c.usos_max,
    categorias: c.categorias ?? [],
    descripcion: c.descripcion,
    activo: c.activo,
    usos: usosPor.get(c.id)?.usos ?? 0,
    descontado: usosPor.get(c.id)?.descontado ?? 0,
  }))

  const nombres = new Map(cupones.map(c => [c.id, c.nombre]))
  const lista: EmitidoAdmin[] = (emitidos.data ?? []).map(e => ({
    id: e.id,
    cupon: nombres.get(e.cupon_id) ?? 'Cupón',
    codigo: e.codigo,
    telefono: e.telefono,
    descuento_pct: Number(e.descuento_pct),
    vence: e.vence,
    anulado: e.anulado,
    usado: (e.cupones_usos ?? []).some(u => !u.anulado),
  }))

  return (
    <CuponesPanel
      cupones={cupones}
      emitidos={lista}
      categorias={(categorias.data ?? []).map(c => ({ id: c.id, nombre: c.nombre }))}
      errorCarga={cup.error ? 'No se pudieron cargar los cupones. Si la base todavía no tiene la tabla, hay que aplicar sql/cupones.sql.' : null}
    />
  )
}
