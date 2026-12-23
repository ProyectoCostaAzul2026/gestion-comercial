import type { Metadata } from 'next'
import { duenoDelEnlace } from '@/lib/acceso-empleado-servidor'
import { Flexometro } from '@/app/login/flexometro'
import { CrearContrasena } from '@/components/modulos/crear-contrasena'

export const metadata: Metadata = {
  title: 'Crea tu contraseña',
  description: 'Ingreso al sistema de Ferreléctricos Costa Azul',
  robots: { index: false, follow: false },
  // El código va en la dirección: que no salga hacia otros sitios
  referrer: 'no-referrer',
}

/** Primer ingreso de un empleado (o cambio de contraseña) con el enlace que le mandó el administrador. Abrirlo no lo gasta. */
export default async function Entrar({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params
  const dueno = await duenoDelEnlace(decodeURIComponent(codigo))
  return (
    <main className="acceso">
      <div className="acceso-panel">
        <div className="acceso-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-costa-azul.webp" alt="Ferreléctricos Costa Azul" width={1200} height={400} />
        </div>
        <div className="acceso-formulario">
          <Flexometro />
          {dueno ? (
            <CrearContrasena codigo={decodeURIComponent(codigo)} nombre={dueno.nombre} email={dueno.email} />
          ) : (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-[32px] font-bold leading-tight">Este enlace ya no sirve</h1>
                <p className="text-base text-suave">Ya se usó o venció. Si ya creaste tu contraseña, entra con tu correo. Si no, pídele a tu administrador un enlace nuevo.</p>
              </div>
              <a href="/login" className="grid h-14 w-full place-items-center rounded-xl bg-accion text-lg font-bold text-sobre-accion">Ir a ingresar</a>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
