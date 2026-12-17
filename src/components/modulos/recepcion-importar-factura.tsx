'use client'

import { useMemo, useState } from 'react'
import { toast } from '@/lib/avisos'
import { FileUp, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { INPUT_CLS, LABEL_CLS } from './producto-form'
import { useNavegacion } from '@/lib/navegacion'
import { pesos } from './recepcion-tipos'
import {
  MAXIMO_ARCHIVO_FACTURA, leerArchivoFactura, nombreUnidad, proveedorPorNit, type FacturaLeida,
} from '@/lib/factura-electronica'
import {
  ETIQUETA_COMO, armarRenglones, datosParaGuardar, problemasRenglones, renglonesParaImportar, unirRepetidos,
  type Emparejamiento, type RenglonImportar,
} from '@/lib/factura-recepcion'
import { esZip, listarZip } from '@/lib/zip-lectura'
import { subirAdjuntoRecepcion } from '@/lib/adjuntos-factura-subida'

export interface ProveedorImportar { id: string; nombre: string; nit_ruc: string | null }

const NUEVO = 'nuevo'
const SIN_PROVEEDOR = '00000000-0000-0000-0000-000000000000'

/** El PDF que viene dentro del ZIP de la factura, para dejarlo como adjunto de la recepción */
async function pdfDelZip(bytes: Uint8Array): Promise<File | null> {
  if (!esZip(bytes)) return null
  for (const entrada of await listarZip(bytes)) {
    if (!entrada.nombre.toLowerCase().endsWith('.pdf')) continue
    const contenido = await entrada.leer()
    const nombre = entrada.nombre.split('/').pop() || 'factura.pdf'
    return new File([contenido.slice()], nombre, { type: 'application/pdf' })
  }
  return null
}

/**
 * Abre una recepción desde la factura electrónica del proveedor: lee el XML (o el ZIP que lo trae), reconoce al
 * proveedor por el NIT y los productos por la referencia del proveedor, el código o el nombre, y deja pendientes los
 * que no existen, con la descripción y el costo de la factura para crearlos desde la recepción. Gratis, sin IA.
 * Las fotos y los PDF escaneados irían por la lectura con IA, que está detenida (ver factura-ia.ts).
 */
export function RecepcionImportarFactura({ proveedores, onCerrar }: { proveedores: ProveedorImportar[]; onCerrar: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const { reemplazar } = useNavegacion()
  const [leyendo, setLeyendo] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [factura, setFactura] = useState<FacturaLeida | null>(null)
  const [adjunto, setAdjunto] = useState<File | null>(null)
  const [proveedorId, setProveedorId] = useState('')
  const [renglones, setRenglones] = useState<RenglonImportar[]>([])
  const [numero, setNumero] = useState('')
  const [fecha, setFecha] = useState('')
  const [vence, setVence] = useState('')
  const [total, setTotal] = useState('')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  const finales = useMemo(() => unirRepetidos(renglones), [renglones])
  const problemas = useMemo(() => problemasRenglones(finales), [finales])
  const pendientes = finales.filter(r => !r.productoId).length

  const emparejar = async (f: FacturaLeida, idProveedor: string) => {
    const { data, error } = await supabase.rpc('emparejar_productos_factura', {
      p_proveedor_id: idProveedor && idProveedor !== NUEVO ? idProveedor : SIN_PROVEEDOR,
      p_renglones: f.renglones.map(r => ({
        linea: r.linea, descripcion: r.descripcion, referencia: r.referencia, codigo: r.codigoEstandar,
      })),
    })
    if (error) {
      toast.error(error.code === 'PGRST202'
        ? 'Falta activar la importación en la base de datos (migración recepcion_factura_electronica)'
        : error.message)
      setRenglones(armarRenglones(f.renglones, []))
      return
    }
    setRenglones(armarRenglones(f.renglones, (data ?? []) as Emparejamiento[]))
  }

  const leer = async (archivo: File) => {
    setMensaje(null)
    setFactura(null)
    if (archivo.size > MAXIMO_ARCHIVO_FACTURA) { setMensaje('El archivo pesa más de 10 MB.'); return }
    setLeyendo(true)
    try {
      // Fotos y PDF: irían por la lectura con IA, que hoy responde que no está disponible
      const nombre = archivo.name.toLowerCase()
      if (archivo.type.startsWith('image/') || archivo.type === 'application/pdf' || nombre.endsWith('.pdf')) {
        const r = await fetch('/dashboard/recepcion/factura-ia', { method: 'POST' })
        const cuerpo = await r.json().catch(() => ({})) as { error?: string }
        setMensaje(cuerpo.error ?? 'La lectura de fotos y PDF no está disponible todavía.')
        return
      }
      const bytes = new Uint8Array(await archivo.arrayBuffer())
      const f = await leerArchivoFactura(bytes)
      const proveedor = proveedorPorNit(proveedores, f.proveedor.nit)
      const id = proveedor?.id ?? (f.proveedor.nit ? NUEVO : '')
      setFactura(f)
      setProveedorId(id)
      setNumero(f.numero)
      setFecha(f.fechaEmision)
      setVence(f.fechaVence ?? '')
      setTotal(String(f.totales.total))
      setNotas('')
      setAdjunto(await pdfDelZip(bytes).catch(() => null))
      await emparejar(f, id)
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    } finally {
      setLeyendo(false)
    }
  }

  const cambiarProveedor = (id: string) => {
    setProveedorId(id)
    if (factura) void emparejar(factura, id)
  }

  const cambiar = (linea: number, cambio: Partial<RenglonImportar>) =>
    setRenglones(rs => rs.map(r => (r.linea === linea ? { ...r, ...cambio } : r)))

  const importar = async () => {
    if (!factura) return
    const monto = Number(total)
    if (!proveedorId) { toast.error('Elige el proveedor'); return }
    if (!(monto > 0)) { toast.error('Escribe el total de la factura'); return }
    if (!fecha) { toast.error('Escribe la fecha de la factura'); return }
    if (problemas.length > 0) { toast.error(problemas[0]); return }
    setGuardando(true)
    try {
      let idProveedor = proveedorId
      if (idProveedor === NUEVO) {
        const p = factura.proveedor
        const { data, error } = await supabase.from('proveedores').insert({
          nombre: p.nombre || `Proveedor ${p.nit}`,
          nit_ruc: p.dv ? `${p.nit}-${p.dv}` : p.nit,
          telefono: p.telefono,
          email: p.correo,
          direccion: p.direccion,
          activo: true,
        }).select('id').single()
        if (error) throw new Error(`No se pudo crear el proveedor: ${error.message}`)
        idProveedor = data.id
        setProveedorId(data.id)
      }
      const { data: recepcionId, error } = await supabase.rpc('importar_factura_recepcion', {
        p_proveedor_id: idProveedor,
        p_fecha_emision: fecha,
        p_monto_total: monto,
        p_numero_factura: numero.trim() || undefined,
        p_fecha_vencimiento: vence || undefined,
        p_notas: notas.trim() || undefined,
        p_datos: datosParaGuardar(factura),
        p_renglones: renglonesParaImportar(finales),
      })
      if (error) {
        throw new Error(error.code === 'PGRST202'
          ? 'Falta activar la importación en la base de datos (migración recepcion_factura_electronica)'
          : error.message)
      }
      if (adjunto) {
        try {
          await subirAdjuntoRecepcion(supabase, recepcionId, adjunto, 1)
        } catch {
          toast.warning('La recepción quedó abierta, pero el PDF de la factura no se pudo adjuntar. Súbelo desde la recepción.')
        }
      }
      toast.success(pendientes > 0
        ? `Recepción abierta. ${pendientes} ${pendientes === 1 ? 'producto queda' : 'productos quedan'} por crear o elegir.`
        : 'Recepción abierta con todos los productos reconocidos')
      reemplazar(`/dashboard/recepcion/${recepcionId}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo importar la factura')
    } finally {
      setGuardando(false)
    }
  }

  const opcionesProveedor = [
    ...(factura?.proveedor.nit && !proveedorPorNit(proveedores, factura.proveedor.nit)
      ? [{ value: NUEVO, label: `Crear "${factura.proveedor.nombre || factura.proveedor.nit}" (NIT ${factura.proveedor.nit})` }]
      : []),
    ...proveedores.map(p => ({ value: p.id, label: p.nombre })),
  ]

  return (
    <div className="space-y-4 rounded-2xl bg-superficie p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-tinta">Recepción desde factura electrónica</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-steel-300 hover:text-tinta"><X className="h-5 w-5" /></button>
      </div>
      <p className="text-xs text-steel-300">
        Sube el XML o el ZIP que manda el proveedor con la factura electrónica. Se reconocen el proveedor y los productos;
        los que no existan quedan pendientes con los datos de la factura para crearlos desde la recepción.
      </p>

      <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-linea bg-superficie-2 text-sm font-semibold text-tinta hover:border-accion">
        <FileUp className="h-4 w-4" />
        {leyendo ? 'Leyendo…' : factura ? 'Cambiar archivo' : 'Elegir XML o ZIP'}
        <input type="file" accept=".xml,.zip,text/xml,application/xml,application/zip,.pdf,application/pdf,image/*" className="sr-only"
          disabled={leyendo} onChange={e => { const a = e.target.files?.[0]; e.target.value = ''; if (a) void leer(a) }} />
      </label>

      {mensaje && <p className="rounded-xl bg-aviso/10 p-3 text-sm text-tinta">{mensaje}</p>}

      {factura && (
        <>
          <div className="space-y-1">
            <Label className={LABEL_CLS}>Proveedor</Label>
            <Select value={proveedorId} onValueChange={v => v && cambiarProveedor(v)} items={opcionesProveedor}>
              <SelectTrigger aria-label="Proveedor" className="h-11 w-full border-linea bg-superficie-2 text-tinta"><SelectValue placeholder="Elige el proveedor…" /></SelectTrigger>
              <SelectContent>{opcionesProveedor.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
            {proveedorId === NUEVO && (
              <p className="text-xs text-suave">El NIT {factura.proveedor.nit} no está en Proveedores: se crea con los datos de la factura al importar.</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="importar-numero" className={LABEL_CLS}>N° factura</Label>
              <Input id="importar-numero" value={numero} onChange={e => setNumero(e.target.value)} className={`h-11 ${INPUT_CLS}`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="importar-total" className={LABEL_CLS}>Total de la factura</Label>
              <Input id="importar-total" type="number" inputMode="decimal" min={0} step="0.01" value={total} onChange={e => setTotal(e.target.value)} className={`h-11 ${INPUT_CLS}`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="importar-fecha" className={LABEL_CLS}>Fecha</Label>
              <Input id="importar-fecha" type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={`h-11 ${INPUT_CLS}`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="importar-vence" className={LABEL_CLS}>Vence</Label>
              <Input id="importar-vence" type="date" value={vence} onChange={e => setVence(e.target.value)} className={`h-11 ${INPUT_CLS}`} />
            </div>
          </div>
          <p className="text-xs text-suave">
            Subtotal {pesos(factura.totales.subtotal)}, IVA {pesos(factura.totales.iva)}. Los costos de los renglones van sin IVA.
          </p>

          {factura.avisos.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-aviso/10 p-3 text-sm text-tinta">
              {factura.avisos.map(a => <li key={a}>{a}</li>)}
            </ul>
          )}

          <div className="space-y-2">
            <p className="text-sm font-semibold text-tinta">
              {renglones.length} {renglones.length === 1 ? 'renglón' : 'renglones'}
              {pendientes > 0 && <span className="text-aviso">, {pendientes} sin producto</span>}
            </p>
            <ul className="divide-y divide-linea overflow-hidden rounded-xl border border-linea">
              {renglones.map(r => {
                const original = factura.renglones.find(x => x.linea === r.linea)
                return (
                  <li key={r.linea} className="space-y-2 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-tinta">{r.descripcion}</p>
                        <p className="text-xs text-suave">
                          {r.referencia ? `Ref. ${r.referencia}, ` : ''}{pesos(r.costo)} c/u sin IVA
                          {original && original.unidad !== '94' ? `, ${nombreUnidad(original.unidad)}` : ''}
                        </p>
                      </div>
                      <div className="w-24 shrink-0">
                        <Label htmlFor={`importar-cant-${r.linea}`} className="sr-only">Cantidad del renglón {r.linea}</Label>
                        <Input id={`importar-cant-${r.linea}`} type="number" inputMode="numeric" min={1} step={1} value={r.cantidad}
                          onChange={e => cambiar(r.linea, { cantidad: Number(e.target.value) })} className={`h-10 text-right ${INPUT_CLS}`} />
                      </div>
                    </div>
                    {r.productoId ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-entra">{r.productoNombre}{r.como ? `, ${ETIQUETA_COMO[r.como].toLowerCase()}` : ''}</span>
                        <button type="button" className="text-suave underline" onClick={() => cambiar(r.linea, { productoId: null, productoNombre: null, como: null })}>
                          No es este
                        </button>
                      </div>
                    ) : r.sugerencia ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-tinta">¿Es {r.sugerencia.nombre}?</span>
                        <button type="button" className="rounded-lg bg-entra/15 px-2 py-1 font-semibold text-tinta"
                          onClick={() => cambiar(r.linea, { productoId: r.sugerencia!.producto_id, productoNombre: r.sugerencia!.nombre, como: 'nombre', sugerencia: null })}>
                          Sí
                        </button>
                        <button type="button" className="rounded-lg bg-realce px-2 py-1 font-semibold text-tinta" onClick={() => cambiar(r.linea, { sugerencia: null })}>
                          No, es otro
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-aviso">Producto nuevo: queda pendiente para crearlo o elegirlo desde la recepción.</p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>

          {problemas.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-sale/10 p-3 text-sm text-sale">
              {problemas.map(p => <li key={p}>{p}</li>)}
            </ul>
          )}

          <div className="space-y-1">
            <Label htmlFor="importar-notas" className={LABEL_CLS}>Notas</Label>
            <Textarea id="importar-notas" rows={2} value={notas} onChange={e => setNotas(e.target.value)}
              className="border-linea bg-superficie-2 text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25" />
          </div>
          {adjunto && <p className="text-xs text-suave">El PDF que venía en el ZIP ({adjunto.name}) queda adjunto a la recepción.</p>}
          <Button type="button" onClick={importar} disabled={guardando || problemas.length > 0}
            className="h-12 w-full bg-brand-yellow text-base font-bold text-steel-900 hover:bg-brand-yellow hover:brightness-105">
            {guardando ? 'Importando…' : 'Abrir recepción con esta factura'}
          </Button>
        </>
      )}
    </div>
  )
}
