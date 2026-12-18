import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { EncabezadoPagina } from '@/components/ui/encabezado-pagina'
import { VERSION_POLITICAS_SISTEMA } from '@/lib/legal'

// Políticas del sistema: tratamiento de los datos del equipo, uso del sistema y confidencialidad, y el aviso de
// privacidad para los clientes del mostrador (Ley 1581 de 2012 y Decreto 1377 de 2013). Los datos del responsable salen
// de Configuración, nunca del código.
export default async function LegalPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: c } = await supabase.from('configuracion_negocio').select('*').limit(1).maybeSingle()
  const n = (c ?? {}) as Record<string, string | null>
  const responsable = n.razon_social || n.nombre || 'el titular del negocio'
  const datos = [
    responsable,
    n.nit ? `NIT ${n.nit}` : null,
    [n.direccion, n.ciudad].filter(Boolean).join(', ') || null,
    n.telefono ? `teléfono ${n.telefono}` : null,
    (n.correo_pqr || n.email) ? `correo ${n.correo_pqr || n.email}` : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="max-w-3xl space-y-6">
      <EncabezadoPagina titulo="Políticas y términos" subtitulo={`Versión ${VERSION_POLITICAS_SISTEMA.replace('sistema-', '')}`} />
      <p className="text-sm text-suave">Responsable del tratamiento de los datos: {datos}.</p>

      <section className="space-y-3 rounded-2xl bg-superficie p-4 text-sm leading-relaxed text-tinta" id="datos-equipo">
        <h2 className="text-lg font-bold">1. Tratamiento de los datos del equipo</h2>
        <p>Usamos los datos de cada persona del equipo (nombre, documento, teléfono, correo, foto, cargo, salario, turnos, permisos, nómina y lo que hace en el sistema) para la relación laboral: pagar la nómina, organizar horarios, dar acceso al sistema, cuidar la seguridad del dinero y del inventario, y cumplir las normas laborales, tributarias y contables.</p>
        <p>Cada acción importante queda en la bitácora con quién la hizo y cuándo. Los datos se guardan en Supabase (servidores en Brasil) y la aplicación se sirve desde Vercel; ambos actúan como encargados con medidas de seguridad. No vendemos ni cedemos tus datos.</p>
        <p>Tienes derecho a conocer, actualizar y rectificar tus datos, pedir prueba de esta autorización, saber cómo se usan, revocar la autorización o pedir que se borren cuando no haya un deber legal de conservarlos, y quejarte ante la Superintendencia de Industria y Comercio. Las consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles, por el correo del responsable o en el local. Los datos de nómina y contables se conservan el tiempo que exigen las normas.</p>
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4 text-sm leading-relaxed text-tinta" id="uso-sistema">
        <h2 className="text-lg font-bold">2. Uso del sistema y confidencialidad</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>La cuenta es personal: no compartas tu contraseña ni dejes la sesión abierta en un celular ajeno. Lo que se hace con tu cuenta queda a tu nombre.</li>
          <li>Precios de costo, márgenes, proveedores, saldos de caja, nómina y datos de clientes son confidenciales. No se copian, fotografían ni envían fuera del sistema, ni durante ni después de trabajar aquí.</li>
          <li>Los datos de los clientes se usan solo para atenderlos (ventas, créditos, garantías, pedidos y facturas). Antes de guardar más que el nombre, pide su autorización y márcala en su ficha.</li>
          <li>Un pago solo se da por recibido cuando lo confirma el sistema o lo ves en la cuenta del negocio; nunca por un pantallazo. Las confirmaciones manuales quedan a tu nombre.</li>
          <li>Las conversaciones de WhatsApp con clientes se atienden solo desde el sistema y quedan a nombre de quien las toma. No se pasan a tu WhatsApp personal, no se piden claves, códigos ni datos de tarjetas, y no se escribe a quien pidió la baja.</li>
          <li>Si pierdes el celular, sospechas que alguien entró con tu cuenta o ves un error que expone datos, avísale de inmediato a un administrador. Un incidente con datos personales se informa a la Superintendencia de Industria y Comercio en los 15 días hábiles siguientes a su detección.</li>
          <li>El incumplimiento de estas reglas puede tener consecuencias laborales y legales.</li>
        </ul>
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4 text-sm leading-relaxed text-tinta" id="cookies">
        <h2 className="text-lg font-bold">3. Cookies y lo que guarda el navegador</h2>
        <p>El sistema usa solo lo necesario para funcionar, sin publicidad ni rastreadores de terceros:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Cookies de sesión de Supabase: mantienen tu sesión abierta de forma segura. Se borran al cerrar sesión.</li>
          <li>Cookie de tema: recuerda si prefieres el modo claro u oscuro.</li>
          <li>Almacenamiento del navegador: el recorrido de páginas para el botón Atrás, los borradores de conteo de inventario y las ventas abiertas, para no perder trabajo si se cae la señal, y si activaste los avisos por voz (se borra al cerrar la pestaña).</li>
          <li>Avisos al celular (si los activas): una suscripción del navegador para mandarte los avisos de pedidos. Se quita desde Mi perfil.</li>
        </ul>
      </section>

      <section className="space-y-3 rounded-2xl bg-superficie p-4 text-sm leading-relaxed text-tinta" id="aviso-clientes">
        <h2 className="text-lg font-bold">4. Aviso de privacidad para los clientes del mostrador</h2>
        <p className="text-suave">Léeselo o muéstraselo al cliente antes de guardar sus datos, y marca su autorización en la ficha.</p>
        <blockquote className="border-l-4 border-linea pl-3">
          {responsable}{n.nit ? `, NIT ${n.nit},` : ''} usará su nombre, documento, teléfono, correo y dirección para venderle, facturarle, llevar su crédito, atender garantías y pedidos y contactarlo sobre ellos. No vendemos ni cedemos sus datos. Puede conocerlos, actualizarlos, corregirlos, pedir que los borremos o revocar esta autorización{(n.correo_pqr || n.email) ? ` escribiendo a ${n.correo_pqr || n.email}` : ''} o en el local. La política completa está en la página web de la tienda, en Tratamiento de datos personales. ¿Nos autoriza?
        </blockquote>
      </section>
    </div>
  )
}
