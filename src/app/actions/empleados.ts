'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { clienteServicio } from '@/lib/avisos/enviar'
import { DIAS_CAMBIO, DIAS_NUEVO, crearAcceso, problemaClave } from '@/lib/acceso-empleado'
import { duenoDelEnlace } from '@/lib/acceso-empleado-servidor'

// Los errores se devuelven en vez de lanzarse: en producción Next oculta el mensaje de los que se lanzan.
type Resultado<T = object> = ({ error: string } & Partial<T>) | ({ error?: undefined } & T)

/** Solo si quien llama es un administrador activo: su sesión (los perfiles se escriben con ella, así la bitácora dice quién) y la clave de servicio */
async function comoAdministrador() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Tu sesión se cerró: vuelve a entrar' }
  const { data: perfil } = await supabase.from('profiles').select('rol, activo').eq('id', user.id).single()
  if (perfil?.rol !== 'administrador' || !perfil.activo) return { error: 'Solo un administrador puede hacer esto' }
  const admin = clienteServicio()
  return admin ? { admin, supabase } : { error: 'Falta la clave de servicio de Supabase en el servidor' }
}

/** Dirección de la app que está atendiendo (sirve en producción y en vistas previas); si falta, la de la variable */
async function origenApp(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  if (host) return `${h.get('x-forwarded-proto') ?? 'https'}://${host}`
  return process.env.NEXT_PUBLIC_SITE_URL ?? ''
}

type Admin = NonNullable<ReturnType<typeof clienteServicio>>

/** Deja en el usuario la huella del enlace (reemplaza al anterior) y lo devuelve listo para mandar */
async function enlaceDeIngreso(admin: Admin, usuarioId: string, dias: number): Promise<Resultado<{ enlace: string }>> {
  const { codigo, acceso } = crearAcceso(usuarioId, dias)
  const { error } = await admin.auth.admin.updateUserById(usuarioId, { app_metadata: { acceso } })
  if (error) return { error: error.message }
  return { enlace: `${await origenApp()}/entrar/${codigo}` }
}

export async function invitarEmpleado(data: {
  email: string
  nombre_completo: string
  telefono: string | null
  rol: string
  salario_base: number | null
  foto_subida?: string | null
  foto_enlace?: string | null
}): Promise<Resultado<{ id: string; enlace: string }>> {
  const { admin, supabase, error } = await comoAdministrador()
  if (!admin) return { error }

  // El correo queda confirmado: lo respalda el administrador que lo escribe. No se manda ningún correo.
  const email = data.email.trim().toLowerCase()
  const { data: creado, error: errCrear } = await admin.auth.admin.createUser({
    email, email_confirm: true, user_metadata: { nombre_completo: data.nombre_completo },
  })
  if (errCrear) {
    return { error: errCrear.code === 'email_exists'
      ? 'Ya hay un usuario con ese correo. Búscalo en Equipo y genera su enlace desde la ficha.'
      : errCrear.message }
  }

  const { error: errPerfil } = await supabase.from('profiles').upsert({
    id: creado.user.id,
    nombre_completo: data.nombre_completo,
    telefono: data.telefono,
    email,
    rol: data.rol,
    salario_base: data.salario_base,
    foto_subida: data.foto_subida || null,
    foto_enlace: data.foto_enlace || null,
    activo: true,
  })
  if (errPerfil) {
    // Sin perfil no podría entrar, y con el correo ocupado no se podría volver a crear
    await admin.auth.admin.deleteUser(creado.user.id)
    return { error: errPerfil.message }
  }

  const r = await enlaceDeIngreso(admin, creado.user.id, DIAS_NUEVO)
  return r.error !== undefined ? { error: r.error } : { id: creado.user.id, enlace: r.enlace }
}

/** Enlace para que un empleado cree su contraseña o la cambie. Quien nunca ha entrado tiene el mismo plazo que uno nuevo. */
export async function enlaceNuevaContrasena(empleadoId: string): Promise<Resultado<{ enlace: string; dias: number }>> {
  const { admin, error } = await comoAdministrador()
  if (!admin) return { error }
  const { data, error: errUsuario } = await admin.auth.admin.getUserById(empleadoId)
  if (errUsuario || !data.user?.email) return { error: 'Este empleado no tiene un correo de acceso' }
  const dias = data.user.last_sign_in_at ? DIAS_CAMBIO : DIAS_NUEVO
  const r = await enlaceDeIngreso(admin, empleadoId, dias)
  return r.error !== undefined ? { error: r.error } : { enlace: r.enlace, dias }
}

/** Guarda la contraseña del empleado, gasta el enlace y lo deja dentro del sistema */
export async function crearContrasena(codigo: string, _anterior: { error: string } | null, datos: FormData): Promise<{ error: string }> {
  const clave = String(datos.get('clave') ?? ''), repetida = String(datos.get('repetida') ?? '')
  const problema = problemaClave(clave, repetida)
  if (problema) return { error: problema }
  const dueno = await duenoDelEnlace(codigo)
  const admin = clienteServicio()
  if (!dueno || !admin) return { error: 'El enlace venció o ya se usó. Pídele a tu administrador uno nuevo.' }

  const { error } = await admin.auth.admin.updateUserById(dueno.id, { password: clave, email_confirm: true, app_metadata: { acceso: null } })
  if (error) return { error: `No se pudo guardar la contraseña: ${error.message}` }

  // Si en este celular había otra sesión abierta, la reemplaza la del empleado
  const supabase = await createClient()
  const { error: errEntrar } = await supabase.auth.signInWithPassword({ email: dueno.email, password: clave })
  redirect(errEntrar ? '/login' : '/dashboard')
}

/** Desactivar (no puede iniciar sesión, el enlace pendiente deja de servir) o reactivar */
async function cambiarActivo(empleadoId: string, activo: boolean): Promise<Resultado> {
  const { admin, supabase, error } = await comoAdministrador()
  if (!admin) return { error }
  const { error: errAuth } = await admin.auth.admin.updateUserById(empleadoId, activo
    ? { ban_duration: 'none' }
    : { ban_duration: '876600h', app_metadata: { acceso: null } }) // unos 100 años
  if (errAuth) return { error: errAuth.message }
  const { error: errPerfil } = await supabase.from('profiles').update({ activo }).eq('id', empleadoId)
  return errPerfil ? { error: errPerfil.message } : {}
}

export async function desactivarEmpleado(empleadoId: string) { return cambiarActivo(empleadoId, false) }
export async function reactivarEmpleado(empleadoId: string) { return cambiarActivo(empleadoId, true) }
