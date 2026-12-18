'use client'

// Configuración de la factura electrónica (solo administrador): conector, datos fiscales del negocio, numeraciones de
// la DIAN, datos del software y del certificado (se guardan en Vault y nunca se vuelven a mostrar) y Siigo.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, CircleAlert, KeyRound, Loader2, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { confirmar } from '@/components/ui/confirmar'
import { toast } from '@/lib/avisos'
import { hoyBogota } from '@/lib/fechas'
import { MUNICIPIOS, RESPONSABILIDADES, digitoVerificacion, separarNit } from '@/lib/facturacion/documento'
import { ETIQUETA_CONECTOR, type ConfigFacturacion, type Conector, type EmisorConfig, type ResolucionFila } from '@/lib/facturacion/motor'

interface Props {
  config: ConfigFacturacion & { emitir_al_vender?: boolean }
  resoluciones: ResolucionFila[]
  guardados: { nombre: string; actualizado: string }[]
  negocio: { nombre: string; nit: string | null; direccion: string | null; telefono: string | null; email: string | null } | null
  estado: Record<Conector, { disponible: boolean; falta: string[] }>
  simuladas: number
}

const SECRETOS: { nombre: string; etiqueta: string; ayuda: string; archivo?: boolean }[] = [
  { nombre: 'fe_software_pin', etiqueta: 'PIN del software', ayuda: 'El que escogiste al registrar el software propio en el portal de habilitación de la DIAN.' },
  { nombre: 'fe_clave_tecnica_pruebas', etiqueta: 'Clave técnica (pruebas)', ayuda: 'La del set de pruebas, en el portal de habilitación.' },
  { nombre: 'fe_clave_tecnica_produccion', etiqueta: 'Clave técnica (producción)', ayuda: 'La de la resolución de numeración del software, en el portal de la DIAN.' },
  { nombre: 'fe_certificado', etiqueta: 'Certificado de firma digital (.p12 o .pfx)', ayuda: 'El que vende una entidad acreditada por ONAC.', archivo: true },
  { nombre: 'fe_certificado_clave', etiqueta: 'Clave del certificado', ayuda: 'La contraseña con la que se descargó el certificado.' },
  { nombre: 'siigo_usuario', etiqueta: 'Usuario de la API de Siigo', ayuda: 'Siigo Nube > Alianzas > Mis credenciales.' },
  { nombre: 'siigo_llave', etiqueta: 'Llave de acceso de la API de Siigo', ayuda: 'Siigo Nube > Alianzas > Mis credenciales.' },
]

const campo = 'h-12 min-w-0 w-full rounded-xl border border-linea-fuerte bg-superficie-2 px-3 text-base text-tinta'

function Seccion({ titulo, children, descripcion }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-linea bg-superficie p-4 sm:p-5 [&_label]:leading-snug [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal [&_button]:py-2">
      <div>
        <h2 className="text-lg font-bold text-tinta">{titulo}</h2>
        {descripcion && <p className="text-sm text-suave">{descripcion}</p>}
      </div>
      {children}
    </section>
  )
}

export function FacturaElectronicaConfig({ config, resoluciones, guardados, negocio, estado, simuladas }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [guardando, setGuardando] = useState<string | null>(null)
  const [conector, setConector] = useState<Conector>(config.conector)
  const [ambiente, setAmbiente] = useState(config.ambiente)
  const [emitirAlVender, setEmitirAlVender] = useState(!!config.emitir_al_vender)
  const nitNegocio = separarNit(negocio?.nit ?? '')
  const [emisor, setEmisor] = useState<EmisorConfig>({
    razon_social: config.emisor.razon_social ?? negocio?.nombre ?? '',
    nombre_comercial: config.emisor.nombre_comercial ?? negocio?.nombre ?? '',
    nit: config.emisor.nit ?? nitNegocio.numero,
    dv: config.emisor.dv ?? nitNegocio.dv ?? '',
    tipo_persona: config.emisor.tipo_persona ?? 'natural',
    responsabilidades: config.emisor.responsabilidades ?? 'R-99-PN',
    responsable_iva: config.emisor.responsable_iva ?? false,
    direccion: config.emisor.direccion ?? negocio?.direccion ?? '',
    municipio_codigo: config.emisor.municipio_codigo ?? '11001',
    correo: config.emisor.correo ?? negocio?.email ?? '',
    telefono: config.emisor.telefono ?? negocio?.telefono ?? '',
    matricula: config.emisor.matricula ?? '',
  })
  const [softwareId, setSoftwareId] = useState(config.software_id ?? '')
  const [testSetId, setTestSetId] = useState(config.test_set_id ?? '')
  const [siigo, setSiigo] = useState<Record<string, string>>(() => {
    const s = config.siigo ?? {}
    return {
      comprobanteFactura: String(s.comprobanteFactura ?? ''), comprobanteNota: String(s.comprobanteNota ?? ''),
      vendedor: String(s.vendedor ?? ''), impuestoIva: String(s.impuestoIva ?? ''), grupoInventario: String(s.grupoInventario ?? ''),
      pago_efectivo: String(s.formasPago?.efectivo ?? ''), pago_tarjeta: String(s.formasPago?.tarjeta ?? ''),
      pago_transferencia: String(s.formasPago?.transferencia ?? ''), pago_credito: String(s.formasPago?.credito ?? ''),
    }
  })
  const [secretos, setSecretos] = useState<Record<string, string>>({})
  const guardado = (n: string) => guardados.find((g) => g.nombre === n)
  const dvCalculado = emisor.nit ? digitoVerificacion(emisor.nit) : ''
  const municipioEnLista = MUNICIPIOS.some((m) => m.codigo === emisor.municipio_codigo)

  const numero = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : null)

  async function guardarConfig() {
    setGuardando('config')
    const { error } = await supabase.from('facturacion_config').update({
      conector, ambiente, emitir_al_vender: emitirAlVender,
      emisor: { ...emisor, nit: (emisor.nit ?? '').replace(/\D/g, ''), dv: emisor.dv || dvCalculado } as never,
      software_id: softwareId.trim() || null,
      test_set_id: testSetId.trim() || null,
      siigo: {
        comprobanteFactura: numero(siigo.comprobanteFactura), comprobanteNota: numero(siigo.comprobanteNota),
        vendedor: numero(siigo.vendedor), impuestoIva: numero(siigo.impuestoIva), grupoInventario: numero(siigo.grupoInventario),
        formasPago: {
          efectivo: numero(siigo.pago_efectivo), tarjeta: numero(siigo.pago_tarjeta),
          transferencia: numero(siigo.pago_transferencia), credito: numero(siigo.pago_credito),
        },
      } as never,
      actualizado_en: new Date().toISOString(),
    }).eq('id', true)
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    toast.success('Configuración guardada')
    router.refresh()
  }

  async function guardarSecreto(nombre: string, valor: string) {
    setGuardando(nombre)
    const { error } = await supabase.rpc('guardar_secreto_facturacion', { p_nombre: nombre, p_valor: valor })
    setGuardando(null)
    if (error) return toast.error('No se guardó', { description: error.message })
    setSecretos((s) => ({ ...s, [nombre]: '' }))
    toast.success(valor ? 'Guardado' : 'Borrado', { description: 'El dato queda guardado cifrado y no se vuelve a mostrar.' })
    router.refresh()
  }

  async function leerArchivo(nombre: string, archivo: File | undefined) {
    if (!archivo) return
    if (archivo.size > 14_000) return toast.error('El archivo es muy grande', { description: 'Un certificado .p12 pesa unos pocos KB.' })
    const bytes = new Uint8Array(await archivo.arrayBuffer())
    let s = ''
    for (const b of bytes) s += String.fromCharCode(b)
    setSecretos((x) => ({ ...x, [nombre]: btoa(s) }))
  }

  // Numeración nueva
  const hoy = hoyBogota()
  const [nueva, setNueva] = useState({ ambiente: 'pruebas', tipo: 'factura', prefijo: '', resolucion: '', fecha_resolucion: hoy, vigente_desde: hoy, vigente_hasta: '', desde: '1', hasta: '', siguiente: '' })
  async function crearResolucion(datos = nueva) {
    setGuardando('resolucion')
    const desde = Number(datos.desde)
    // Primero la nueva inactiva (si falla, la activa sigue igual); después se cambia cuál está activa
    const { data: creada, error } = await supabase.from('facturacion_resoluciones').insert({
      ambiente: datos.ambiente, tipo: datos.tipo, prefijo: datos.prefijo.trim().toUpperCase(),
      resolucion: datos.tipo === 'factura' ? datos.resolucion.trim() || null : null,
      fecha_resolucion: datos.tipo === 'factura' ? datos.fecha_resolucion || null : null,
      vigente_desde: datos.tipo === 'factura' ? datos.vigente_desde || null : null,
      vigente_hasta: datos.tipo === 'factura' ? datos.vigente_hasta || null : null,
      desde, hasta: Number(datos.hasta), siguiente: Number(datos.siguiente || datos.desde), activa: false,
    }).select('id').single()
    let e2 = error
    if (!e2 && creada) {
      ({ error: e2 } = await supabase.from('facturacion_resoluciones').update({ activa: false })
        .eq('ambiente', datos.ambiente).eq('tipo', datos.tipo).eq('activa', true))
      if (!e2) ({ error: e2 } = await supabase.from('facturacion_resoluciones').update({ activa: true }).eq('id', creada.id))
    }
    setGuardando(null)
    if (e2) return toast.error('No se guardó la numeración', { description: e2.message })
    toast.success('Numeración guardada')
    router.refresh()
  }

  async function numeracionDePrueba() {
    const hasta = `${Number(hoy.slice(0, 4)) + 5}${hoy.slice(4)}`
    if (!resoluciones.some((r) => r.ambiente === 'pruebas' && r.tipo === 'factura' && r.activa)) {
      await crearResolucion({ ambiente: 'pruebas', tipo: 'factura', prefijo: 'PRUE', resolucion: 'PRUEBA', fecha_resolucion: hoy, vigente_desde: hoy, vigente_hasta: hasta, desde: '1', hasta: '1000000', siguiente: '1' })
    }
    if (!resoluciones.some((r) => r.ambiente === 'pruebas' && r.tipo === 'nota_credito' && r.activa)) {
      await crearResolucion({ ambiente: 'pruebas', tipo: 'nota_credito', prefijo: 'NCP', resolucion: '', fecha_resolucion: '', vigente_desde: '', vigente_hasta: '', desde: '1', hasta: '1000000', siguiente: '1' })
    }
  }

  async function borrarSimuladas() {
    const ok = await confirmar({
      titulo: 'Borrar las facturas de prueba',
      mensaje: `Se borran ${simuladas} documentos del conector simulado y la numeración de pruebas vuelve a empezar. Las facturas reales no se tocan.`,
      tono: 'peligro', textoConfirmar: 'Borrar',
    })
    if (!ok) return
    const { data, error } = await supabase.rpc('borrar_facturas_simuladas')
    if (error) return toast.error('No se borraron', { description: error.message })
    toast.success(`${data} facturas de prueba borradas`)
    router.refresh()
  }

  const setE = (k: keyof EmisorConfig) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setEmisor((x) => ({ ...x, [k]: e.target.value }))

  return (
    <div className="space-y-6">
      <Seccion titulo="Cómo se emite" descripcion="El modo simulado crea facturas de prueba sin validez fiscal. Para emitir con la DIAN o Siigo, completa los requisitos del conector.">
        <fieldset className="min-w-0 space-y-2">
          <legend className="sr-only">Conector de facturación</legend>
          {(['simulado', 'dian', 'siigo'] as Conector[]).map((c) => (
            <label key={c} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-linea p-3 has-checked:border-accion has-checked:bg-accion/5">
              <input type="radio" name="conector" className="size-5 shrink-0 accent-accion" checked={conector === c} onChange={() => setConector(c)} />
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-1.5">
                <span className="text-sm font-semibold text-tinta">{ETIQUETA_CONECTOR[c]}</span>
                {estado[c].disponible
                  ? <span className="flex items-center gap-1 text-xs font-semibold text-entra"><CheckCircle2 className="size-4" aria-hidden /> Listo</span>
                  : <span className="flex items-center gap-1 text-xs font-semibold text-aviso"><CircleAlert className="size-4" aria-hidden />{estado[c].falta.length} {estado[c].falta.length === 1 ? 'pendiente' : 'pendientes'}</span>}
              </span>
            </label>
          ))}
        </fieldset>
        {!estado[conector].disponible && (
          <details key={conector} className="rounded-xl bg-superficie-2 px-3 text-sm">
            <summary className="cursor-pointer py-3 font-semibold text-tinta">Ver requisitos pendientes</summary>
            <ul className="list-disc space-y-1 pb-3 pl-5 text-suave wrap-anywhere">
              {estado[conector].falta.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </details>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ambiente">Ambiente de la DIAN</Label>
            <select id="ambiente" className={campo} value={ambiente} onChange={(e) => setAmbiente(e.target.value as typeof ambiente)}>
              <option value="pruebas">Pruebas (habilitación)</option>
              <option value="produccion">Producción</option>
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-tinta">
            <input className="size-5 shrink-0 accent-accion" type="checkbox" checked={emitirAlVender} onChange={(e) => setEmitirAlVender(e.target.checked)} />
            Emitir sola al vender, cuando se marca la casilla de factura
          </label>
        </div>
      </Seccion>

      <Seccion titulo="Datos del negocio" descripcion="Como aparecen en el RUT. El negocio no es responsable de IVA: las facturas salen sin IVA discriminado.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="razon">Razón social o nombre del titular</Label><Input id="razon" value={emisor.razon_social} onChange={setE('razon_social')} /></div>
          <div><Label htmlFor="comercial">Nombre comercial</Label><Input id="comercial" value={emisor.nombre_comercial} onChange={setE('nombre_comercial')} /></div>
          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <div><Label htmlFor="nit">NIT (sin dígito)</Label><Input id="nit" inputMode="numeric" value={emisor.nit} onChange={setE('nit')} /></div>
            <div><Label htmlFor="dv">DV</Label><Input id="dv" inputMode="numeric" maxLength={1} value={emisor.dv} placeholder={dvCalculado} onChange={setE('dv')} /></div>
          </div>
          {emisor.dv && dvCalculado && emisor.dv !== dvCalculado && <p className="text-sm text-sale sm:col-span-2">El dígito de verificación de ese NIT es {dvCalculado}.</p>}
          <div>
            <Label htmlFor="persona">Tipo de persona</Label>
            <select id="persona" className={campo} value={emisor.tipo_persona} onChange={setE('tipo_persona')}>
              <option value="natural">Persona natural</option>
              <option value="juridica">Persona jurídica</option>
            </select>
          </div>
          <div>
            <Label htmlFor="resp">Responsabilidad fiscal (RUT casilla 53)</Label>
            <select id="resp" className={campo} value={emisor.responsabilidades} onChange={setE('responsabilidades')}>
              {RESPONSABILIDADES.map((r) => <option key={r.codigo} value={r.codigo}>{r.codigo} · {r.nombre}</option>)}
            </select>
          </div>
          <div><Label htmlFor="dir">Dirección</Label><Input id="dir" value={emisor.direccion} onChange={setE('direccion')} /></div>
          <div>
            <Label htmlFor="mun">Municipio</Label>
            <select id="mun" className={campo} value={municipioEnLista ? emisor.municipio_codigo : 'otro'}
              onChange={(e) => setEmisor((x) => ({ ...x, municipio_codigo: e.target.value === 'otro' ? '' : e.target.value }))}>
              {MUNICIPIOS.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
              <option value="otro">Otro (código DANE)</option>
            </select>
            {!municipioEnLista && <Input className="mt-2" placeholder="Código DANE de 5 dígitos" value={emisor.municipio_codigo} onChange={setE('municipio_codigo')} />}
          </div>
          <div><Label htmlFor="correo">Correo de facturación</Label><Input id="correo" type="email" value={emisor.correo} onChange={setE('correo')} /></div>
          <div><Label htmlFor="tel">Teléfono</Label><Input id="tel" value={emisor.telefono} onChange={setE('telefono')} /></div>
          <div><Label htmlFor="mat">Matrícula mercantil (opcional)</Label><Input id="mat" value={emisor.matricula} onChange={setE('matricula')} /></div>
        </div>
      </Seccion>

      <Seccion titulo="Software propio en la DIAN" descripcion="Los da el portal de habilitación al registrar el software propio.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="sw">Identificador del software</Label><Input id="sw" value={softwareId} onChange={(e) => setSoftwareId(e.target.value)} /></div>
          <div><Label htmlFor="ts">Identificador del set de pruebas (TestSetId)</Label><Input id="ts" value={testSetId} onChange={(e) => setTestSetId(e.target.value)} /></div>
        </div>
      </Seccion>

      <Seccion titulo="Siigo Nube (respaldo)" descripcion="Identificadores que da la API de Siigo (comprobantes, vendedor, formas de pago). Se llenan cuando haya credenciales.">
        <div className="grid gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3">
          {([
            ['comprobanteFactura', 'Comprobante de factura'], ['comprobanteNota', 'Comprobante de nota crédito'], ['vendedor', 'Vendedor'],
            ['pago_efectivo', 'Pago en efectivo'], ['pago_tarjeta', 'Pago con tarjeta'], ['pago_transferencia', 'Pago por transferencia'],
            ['pago_credito', 'Pago a crédito'], ['impuestoIva', 'Impuesto IVA (si aplica)'], ['grupoInventario', 'Grupo de inventario'],
          ] as const).map(([k, etiqueta]) => (
            <div key={k}><Label htmlFor={k}>{etiqueta}</Label><Input id={k} inputMode="numeric" value={siigo[k]} onChange={(e) => setSiigo((s) => ({ ...s, [k]: e.target.value }))} /></div>
          ))}
        </div>
      </Seccion>

      <div className="sticky bottom-[var(--abajo-nav,0px)] z-10 bg-fondo py-3">
        <Button className="w-full" disabled={guardando === 'config'} onClick={guardarConfig}>
          {guardando === 'config' && <Loader2 className="size-4 animate-spin" aria-hidden />} Guardar configuración
        </Button>
      </div>

      <Seccion titulo="Datos secretos" descripcion="Se guardan cifrados en la base (Vault). Nadie los vuelve a ver: solo el servidor los usa para firmar y enviar.">
        <div className="space-y-3">
          {SECRETOS.map((s) => {
            const g = guardado(s.nombre)
            return (
              <div key={s.nombre} className="space-y-1">
                <Label htmlFor={s.nombre}><KeyRound className="mr-1 inline size-4" aria-hidden />{s.etiqueta}</Label>
                <p className="text-xs text-tenue">{s.ayuda} {g ? `Guardado el ${g.actualizado.slice(0, 10)}.` : 'Sin guardar.'}</p>
                <div className="flex gap-2">
                  {s.archivo
                    ? <Input id={s.nombre} type="file" accept=".p12,.pfx" onChange={(e) => leerArchivo(s.nombre, e.target.files?.[0])} />
                    : <Input id={s.nombre} type="password" autoComplete="off" value={secretos[s.nombre] ?? ''} onChange={(e) => setSecretos((x) => ({ ...x, [s.nombre]: e.target.value }))} />}
                  <Button variant="outline" disabled={!secretos[s.nombre] || guardando === s.nombre} onClick={() => guardarSecreto(s.nombre, secretos[s.nombre])}>Guardar</Button>
                  {g && <Button variant="outline" aria-label={`Borrar ${s.etiqueta}`} disabled={guardando === s.nombre} onClick={() => guardarSecreto(s.nombre, '')}><Trash2 className="size-4" aria-hidden /></Button>}
                </div>
              </div>
            )
          })}
        </div>
      </Seccion>

      <Seccion titulo="Numeración" descripcion="La resolución de facturación que da la DIAN (prefijo, rango y vigencia) y el consecutivo de las notas crédito. Solo una activa por tipo y ambiente.">
        <div className="divide-y divide-linea">
          {resoluciones.length === 0 && <p className="text-sm text-suave">Todavía no hay numeraciones.</p>}
          {resoluciones.map((r) => (
            <div key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
              <span className="text-tinta">
                {r.tipo === 'factura' ? 'Facturas' : 'Notas crédito'} · {r.ambiente === 'pruebas' ? 'pruebas' : 'producción'} · {r.prefijo || '(sin prefijo)'} {r.desde} a {r.hasta}
                {r.resolucion ? ` · resolución ${r.resolucion}` : ''}{r.vigente_hasta ? ` · vence ${r.vigente_hasta}` : ''}
              </span>
              <span className={r.activa ? 'text-entra' : 'text-tenue'}>{r.activa ? `Activa · sigue ${r.prefijo}${r.siguiente}` : 'Inactiva'}</span>
            </div>
          ))}
        </div>
        <Button variant="outline" disabled={guardando === 'resolucion'} onClick={numeracionDePrueba}>Crear numeración de prueba (PRUE y NCP)</Button>
        <div className="grid gap-3 rounded-xl border border-linea p-3 min-[480px]:grid-cols-2 sm:grid-cols-3">
          <div><Label htmlFor="n-amb">Ambiente</Label>
            <select id="n-amb" className={campo} value={nueva.ambiente} onChange={(e) => setNueva((n) => ({ ...n, ambiente: e.target.value }))}>
              <option value="pruebas">Pruebas</option><option value="produccion">Producción</option>
            </select></div>
          <div><Label htmlFor="n-tipo">Tipo</Label>
            <select id="n-tipo" className={campo} value={nueva.tipo} onChange={(e) => setNueva((n) => ({ ...n, tipo: e.target.value }))}>
              <option value="factura">Facturas</option><option value="nota_credito">Notas crédito</option>
            </select></div>
          <div><Label htmlFor="n-pre">Prefijo (hasta 4)</Label><Input id="n-pre" maxLength={4} value={nueva.prefijo} onChange={(e) => setNueva((n) => ({ ...n, prefijo: e.target.value.toUpperCase() }))} /></div>
          {nueva.tipo === 'factura' && <>
            <div><Label htmlFor="n-res">Número de resolución</Label><Input id="n-res" value={nueva.resolucion} onChange={(e) => setNueva((n) => ({ ...n, resolucion: e.target.value }))} /></div>
            <div><Label htmlFor="n-fr">Fecha de la resolución</Label><Input id="n-fr" type="date" value={nueva.fecha_resolucion} onChange={(e) => setNueva((n) => ({ ...n, fecha_resolucion: e.target.value }))} /></div>
            <div><Label htmlFor="n-vd">Vigente desde</Label><Input id="n-vd" type="date" value={nueva.vigente_desde} onChange={(e) => setNueva((n) => ({ ...n, vigente_desde: e.target.value }))} /></div>
            <div><Label htmlFor="n-vh">Vigente hasta</Label><Input id="n-vh" type="date" value={nueva.vigente_hasta} onChange={(e) => setNueva((n) => ({ ...n, vigente_hasta: e.target.value }))} /></div>
          </>}
          <div><Label htmlFor="n-d">Desde</Label><Input id="n-d" inputMode="numeric" value={nueva.desde} onChange={(e) => setNueva((n) => ({ ...n, desde: e.target.value }))} /></div>
          <div><Label htmlFor="n-h">Hasta</Label><Input id="n-h" inputMode="numeric" value={nueva.hasta} onChange={(e) => setNueva((n) => ({ ...n, hasta: e.target.value }))} /></div>
          <div><Label htmlFor="n-s">Siguiente número</Label><Input id="n-s" inputMode="numeric" placeholder={nueva.desde} value={nueva.siguiente} onChange={(e) => setNueva((n) => ({ ...n, siguiente: e.target.value }))} /></div>
          <Button className="col-span-full" disabled={guardando === 'resolucion' || !nueva.hasta} onClick={() => crearResolucion()}>Guardar numeración (reemplaza la activa)</Button>
        </div>
      </Seccion>

      <Seccion titulo="Facturas de prueba" descripcion="Las que hizo el conector simulado. Bórralas cuando el personal termine de probar.">
        <Button variant="outline" disabled={simuladas === 0} onClick={borrarSimuladas}><Trash2 className="size-4" aria-hidden /> Borrar {simuladas} facturas de prueba</Button>
      </Seccion>
    </div>
  )
}
