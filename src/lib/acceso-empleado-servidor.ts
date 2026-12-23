// Solo servidor: usa la clave de servicio.
import { clienteServicio } from '@/lib/avisos/enviar'
import { accesoVigente, leerCodigo } from '@/lib/acceso-empleado'

/** A quién pertenece un enlace de ingreso, si todavía sirve: su usuario existe, tiene perfil activo y no lo ha usado */
export async function duenoDelEnlace(codigo: string): Promise<{ id: string; nombre: string; email: string } | null> {
  const partes = leerCodigo(codigo)
  const admin = clienteServicio()
  if (!partes || !admin) return null
  const { data } = await admin.auth.admin.getUserById(partes.usuarioId)
  if (!data.user?.email || !accesoVigente(data.user.app_metadata?.acceso, partes.secreto)) return null
  const { data: perfil } = await admin.from('profiles').select('nombre_completo, activo').eq('id', partes.usuarioId).maybeSingle()
  return perfil?.activo ? { id: data.user.id, nombre: perfil.nombre_completo, email: data.user.email } : null
}
