import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { esRutaSoloAdmin } from '@/lib/permissions'
import { SUPABASE_CLAVE_PUBLICA, SUPABASE_URL } from '@/lib/supabase/claves'

export async function proxy(request: NextRequest) {
  // Enlace de un correo de Supabase (recuperar contraseña, invitación) que llegó a otra página, por ejemplo a la raíz
  // cuando la dirección de destino no está permitida en Supabase: se pasa a la ruta que lo procesa.
  const sp = request.nextUrl.searchParams
  if (request.nextUrl.pathname !== '/auth/confirm' && (sp.has('token_hash') || (sp.has('code') && !request.nextUrl.pathname.startsWith('/dashboard')))) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/confirm'
    return NextResponse.redirect(url)
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_CLAVE_PUBLICA,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Las redirecciones también deben entregar las cookies renovadas o eliminadas.
  function redirigir(destino: string) {
    const respuesta = NextResponse.redirect(new URL(destino, request.url))
    for (const cookie of supabaseResponse.cookies.getAll()) respuesta.cookies.set(cookie)
    respuesta.headers.set('Cache-Control', 'private, no-store')
    return respuesta
  }

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  if (!user && pathname.startsWith('/dashboard')) return redirigir('/login')
  if (user && pathname === '/login') return redirigir('/dashboard')

  if (user && pathname.startsWith('/dashboard')) {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('rol, activo')
      .eq('id', user.id)
      .maybeSingle()

    // No conceder acceso si falta el perfil o no pudo comprobarse el rol.
    if (error) return redirigir('/acceso?motivo=consulta')
    if (!profile) return redirigir('/acceso?motivo=perfil')
    if (!profile.activo) {
      const { error: falloSalida } = await supabase.auth.signOut()
      return redirigir(falloSalida ? '/acceso?motivo=desactivada' : '/login?motivo=cuenta_desactivada')
    }
    if (profile.rol !== 'administrador' && profile.rol !== 'empleado') {
      return redirigir('/acceso?motivo=perfil')
    }
    if (esRutaSoloAdmin(pathname) && profile.rol !== 'administrador') {
      return redirigir('/dashboard/ventas')
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}