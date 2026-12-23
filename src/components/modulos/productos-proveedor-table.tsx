'use client'

import { MiniaturaProducto, ProductoConFoto, EnlaceA } from '@/components/ui/producto-miniatura'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Trash2, ShoppingCart, FileDown, Search, X } from 'lucide-react'
import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { toast } from '@/lib/avisos'
import { cantidadSugerida } from '@/lib/pedido'
import { hoyBogota } from '@/lib/fechas'
import { enlaceWhatsApp, textoPedido } from '@/lib/whatsapp'

interface ProductoProveedor {
  id: string
  referencia_proveedor: string | null
  precio_costo: number
  es_proveedor_principal: boolean
  producto: {
    id: string
    nombre: string
    imagen_url?: string | null
    codigo: string | null
    activo: boolean
    stock_actual: number
    stock_minimo: number
    marca: string | null
    unidad_medida: string | null
    posicion?: number
    familiaId: string | null
    familiaNombre: string | null
  }
}

interface FamiliaOpcion { id: string; nombre: string }
const SIN_FAMILIA = '__sin_familia__'

interface ItemPedido {
  id: string
  producto_id?: string
  imagen_url?: string | null
  referencia_proveedor: string | null
  nombre: string
  marca: string | null
  unidad_medida: string | null
  stock_actual: number
  stock_minimo: number
  cantidad_pedir: number
  rotacion_diaria: number
  posicion: number
}

export function ProductosProveedorTable({
  productos,
  proveedorNombre,
  proveedorTelefono,
}: {
  productos: ProductoProveedor[]
  proveedorNombre: string
  proveedorTelefono?: string | null
}) {
  const supabase = createClient()
  const [modoPedido, setModoPedido] = useState(false)
  const [pedido, setPedido] = useState<ItemPedido[]>([])
  const [diasPedido, setDiasPedido] = useState(30)
  const [calculando, setCalculando] = useState(false)
  const [calculado, setCalculado] = useState(false)

  // ── Filtro de familia (buscador con sugerencias, para cuando hay muchas) ──
  const [queryFamilia, setQueryFamilia] = useState('')
  const [familiaSeleccionada, setFamiliaSeleccionada] = useState<FamiliaOpcion | null>(null)
  const [mostrarOpcionesFamilia, setMostrarOpcionesFamilia] = useState(false)

  const familiasDisponibles = useMemo(() => {
    const mapa = new Map<string, string>()
    let haySinFamilia = false
    for (const pp of productos) {
      if (pp.producto.familiaId && pp.producto.familiaNombre) {
        mapa.set(pp.producto.familiaId, pp.producto.familiaNombre)
      } else {
        haySinFamilia = true
      }
    }
    const lista: FamiliaOpcion[] = Array.from(mapa, ([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
    if (haySinFamilia) lista.push({ id: SIN_FAMILIA, nombre: 'Sin familia asignada' })
    return lista
  }, [productos])

  const opcionesFamiliaFiltradas = useMemo(() => {
    if (!queryFamilia.trim()) return familiasDisponibles
    const q = queryFamilia.trim().toLowerCase()
    return familiasDisponibles.filter(f => f.nombre.toLowerCase().includes(q))
  }, [familiasDisponibles, queryFamilia])

  const productosFiltrados = useMemo(() => {
    if (!familiaSeleccionada) return productos
    if (familiaSeleccionada.id === SIN_FAMILIA) return productos.filter(pp => !pp.producto.familiaId)
    return productos.filter(pp => pp.producto.familiaId === familiaSeleccionada.id)
  }, [productos, familiaSeleccionada])

  const calcularYMostrarPedido = async () => {
    setCalculando(true)
    try {
      const productoIds = productosFiltrados
        .filter(pp => pp.producto.activo)
        .map(pp => pp.producto.id)

      const { data: rotaciones, error } = await supabase.rpc('calcular_rotacion_productos', {
        p_producto_ids: productoIds,
        p_dias: 90,
      })

      if (error) throw error

      const rotacionMap: Record<string, number> = {}
      for (const r of (rotaciones as any[]) ?? []) {
        rotacionMap[r.producto_id] = Number(r.rotacion_diaria)
      }

      const items: ItemPedido[] = productosFiltrados
        .filter(pp => pp.producto.activo)
        .map((pp, idx) => {
          const rotacion = rotacionMap[pp.producto.id] ?? 0
          const stockTotal = pp.producto.stock_actual ?? 0
          const sugerida = cantidadSugerida({ rotacionDiaria: rotacion, dias: diasPedido, stock: stockTotal, stockMinimo: pp.producto.stock_minimo ?? 0 })
          return {
            id: pp.id,
            referencia_proveedor: pp.referencia_proveedor,
            nombre: pp.producto.nombre,
            producto_id: pp.producto.id,
            imagen_url: pp.producto.imagen_url,
            marca: pp.producto.marca,
            unidad_medida: pp.producto.unidad_medida,
            stock_actual: pp.producto.stock_actual,
            stock_minimo: pp.producto.stock_minimo,
            cantidad_pedir: Math.max(sugerida, 0),
            rotacion_diaria: rotacion,
            posicion: pp.producto.posicion ?? 1,
          }
        })
        .sort((a, b) => a.posicion - b.posicion)

      setPedido(items)
      setCalculado(true)
    } catch (err: any) {
      toast.error('No se pudo calcular la rotación', { description: err.message })
    } finally {
      setCalculando(false)
    }
  }

  const enviarWhatsApp = () => {
    if (!pedido.some(p => p.cantidad_pedir > 0)) { toast.error('No hay cantidades por pedir'); return }
    const texto = textoPedido('Ferreléctricos Costa Azul', pedido.map(p => ({
      codigo: p.referencia_proveedor ?? '', nombre: p.nombre, medida: p.unidad_medida, marca: p.marca, cantidad: p.cantidad_pedir,
    })))
    const enlace = enlaceWhatsApp(proveedorTelefono, texto)
    if (!enlace) { toast.error('Este proveedor no tiene un teléfono válido: agrégalo en "Editar"'); return }
    window.open(enlace, '_blank')
  }

  const generarPDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(14)
    doc.text(`Lista de Pedido — ${proveedorNombre}`, 14, 15)
    doc.setFontSize(9)
    doc.text(`Generado: ${new Date().toLocaleDateString('es-CO')}`, 14, 21)
    autoTable(doc, {
      startY: 28,
      head: [['Cód. proveedor', 'Nombre', 'Marca', 'Medida', 'Cant. a pedir']],
      body: pedido
        .filter(p => p.cantidad_pedir > 0)
        .map(p => [
          p.referencia_proveedor ?? '—',
          p.nombre,
          p.marca ?? '—',
          p.unidad_medida ?? '—',
          String(p.cantidad_pedir),
        ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [24, 34, 43] },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 60 },
        2: { cellWidth: 25 },
        3: { cellWidth: 20 },
        4: { cellWidth: 18 },
        5: { cellWidth: 22 },
      },
    })

    doc.save(`pedido-${proveedorNombre.toLowerCase().replace(/ /g, '-')}-${hoyBogota()}.pdf`)
  }

  return (
    <div className="space-y-4 rounded-2xl bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-tinta">
          Productos asociados ({productosFiltrados.length}{familiaSeleccionada ? ` de ${productos.length}` : ''})
        </h2>
        {!modoPedido && (
          <Button type="button" variant="outline" size="sm" className="border-brand-yellow/60 bg-transparent font-semibold text-brand-yellow hover:bg-brand-yellow/10 hover:text-brand-yellow" onClick={() => setModoPedido(true)}>
            <ShoppingCart className="mr-1 h-4 w-4" />
            Hacer pedido
          </Button>
        )}
      </div>

      {familiasDisponibles.length > 0 && (
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-500" />
          <Input
            value={familiaSeleccionada ? familiaSeleccionada.nombre : queryFamilia}
            onChange={e => { setQueryFamilia(e.target.value); setFamiliaSeleccionada(null); setMostrarOpcionesFamilia(true) }}
            onFocus={() => setMostrarOpcionesFamilia(true)}
            placeholder="Filtrar por familia…"
            className="h-9 border-linea bg-superficie-2 pl-9 pr-8 text-sm text-tinta placeholder:text-tenue"
          />
          {(familiaSeleccionada || queryFamilia) && (
            <button type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-steel-500 hover:text-tinta"
              onClick={() => { setFamiliaSeleccionada(null); setQueryFamilia(''); setMostrarOpcionesFamilia(false) }}>
              <X className="h-4 w-4" />
            </button>
          )}
          {mostrarOpcionesFamilia && opcionesFamiliaFiltradas.length > 0 && (
            <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-linea bg-superficie shadow-xl">
              {opcionesFamiliaFiltradas.map(op => (
                <button key={op.id} type="button"
                  className="block w-full px-3 py-2 text-left text-sm text-tinta hover:bg-velo/5"
                  onClick={() => { setFamiliaSeleccionada(op); setQueryFamilia(''); setMostrarOpcionesFamilia(false) }}>
                  {op.nombre}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tabla de productos */}
      {!modoPedido && (
        <>
          {productosFiltrados.length === 0 ? (
            <p className="text-sm text-steel-500">
              {familiaSeleccionada ? 'Ningún producto de esta familia con este proveedor.' : 'Sin productos asociados.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-linea text-xs text-steel-300">
                    <th className="hidden pb-2 pr-3 text-left sm:table-cell">Cód. proveedor</th>
                    <th className="pb-2 pr-3 text-left">Nombre</th>
                    <th className="pb-2 pr-3 text-right">Stock</th>
                    <th className="pb-2 text-right">Costo</th>
                  </tr>
                </thead>
                <tbody>
                  {productosFiltrados.map(pp => {
                    const stockBajo = pp.producto.stock_actual <= pp.producto.stock_minimo
                    return (
                      <tr key={pp.id} className="border-b border-linea last:border-0">
                        <td className="hidden py-2 pr-3 font-mono text-xs text-brand-yellow sm:table-cell">
                          {pp.referencia_proveedor ?? '—'}
                        </td>
                        <td className="py-2 pr-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 max-sm:[&>a]:flex-1 max-sm:[&>a]:basis-28">
                            <MiniaturaProducto url={pp.producto.imagen_url} nombre={pp.producto.nombre} tam="xs" />
                            {pp.producto.id ? (
                              // Sin prefetch: un proveedor puede tener cientos de productos en esta lista
                              <Link
                                href={`/dashboard/inventario/${pp.producto.id}`}
                                prefetch={false}
                                className={`underline-offset-2 hover:text-brand-yellow hover:underline ${!pp.producto.activo ? 'text-steel-500' : 'text-tinta'}`}
                              >
                                {pp.producto.nombre}
                              </Link>
                            ) : (
                              <span className={!pp.producto.activo ? 'text-steel-500' : 'text-tinta'}>
                                {pp.producto.nombre}
                              </span>
                            )}
                            {pp.es_proveedor_principal && (
                              <span className="inline-flex items-center rounded-full border border-brand-yellow/30 bg-brand-yellow/20 px-2 py-0.5 text-xs font-semibold text-brand-yellow">Principal</span>
                            )}
                            {!pp.producto.activo && (
                              <span className="text-xs text-steel-500">(inactivo)</span>
                            )}
                          </div>
                          {/* Marca y medida: varios productos comparten nombre y solo cambian en esto */}
                          {(pp.producto.marca || pp.producto.unidad_medida || pp.referencia_proveedor) && (
                            <p className="mt-0.5 text-xs text-steel-500">
                              {pp.referencia_proveedor && <span className="mr-1.5 font-mono text-brand-yellow sm:hidden">{pp.referencia_proveedor}</span>}
                              {[pp.producto.marca, pp.producto.unidad_medida].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <span className={stockBajo ? 'font-medium text-sale' : 'text-tinta'}>
                            {pp.producto.stock_actual}
                          </span>
                          {stockBajo && (
                            <span className="ml-2 inline-flex items-center whitespace-nowrap rounded-full border border-brand-red/30 bg-brand-red/20 px-2 py-0.5 text-xs font-semibold text-sale max-sm:ml-0 max-sm:mt-1">Stock bajo</span>
                          )}
                        </td>
                        <td className="py-2 text-right text-steel-300">
                          ${pp.precio_costo.toLocaleString('es-CO')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modo pedido */}
      {modoPedido && (
        <div className="space-y-4">
          {/* Configuración días */}
          <div className="space-y-3 rounded-xl border border-linea bg-superficie-2 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-sm font-semibold text-suave">
                  Días hasta el próximo pedido
                </label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={diasPedido || ''}
                  onChange={e => {
                    setDiasPedido(parseInt(e.target.value) || 0)
                    setCalculado(false)
                  }}
                  className="h-8 w-24 border-linea bg-superficie text-sm text-tinta"
                />
              </div>
              <Button
                type="button"
                size="sm"
                className="bg-brand-yellow font-bold text-steel-900 hover:brightness-105"
                onClick={calcularYMostrarPedido}
                disabled={calculando || diasPedido <= 0}
              >
                {calculando ? 'Calculando…' : calculado ? 'Recalcular' : 'Calcular cantidades'}
              </Button>
            </div>
            <p className="text-xs text-steel-500">
              Las cantidades sugeridas se calculan con base en la rotación promedio de los últimos 3 meses.
            </p>
          </div>

          {/* Lista de productos */}
          {calculado && (
            <div className="space-y-2">
              {pedido.length === 0 ? (
                <p className="py-4 text-center text-sm text-steel-500">
                  Sin productos activos para este proveedor.
                </p>
              ) : (
                <>
                  <div className="hidden grid-cols-12 gap-2 border-b border-linea px-2 pb-1 text-xs text-steel-300 sm:grid">
                    <span className="col-span-1">Pos.</span>
                    <span className="col-span-3">Cód. proveedor</span>
                    <span className="col-span-4">Nombre</span>
                    <span className="col-span-2 text-right">Rotación/día</span>
                    <span className="col-span-1 text-right">Pedir</span>
                    <span className="col-span-1"></span>
                  </div>
                  {pedido.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2 rounded-xl border border-linea bg-superficie-2 p-2 sm:grid sm:grid-cols-12">
                      <span className="col-span-1 hidden text-center text-xs text-steel-500 sm:block">{item.posicion}</span>
                      <span className="col-span-3 hidden truncate font-mono text-xs text-brand-yellow sm:block">
                        {item.referencia_proveedor ?? '—'}
                      </span>
                      <div className="col-span-4 flex min-w-0 flex-1 items-center gap-2">
                        <MiniaturaProducto url={item.imagen_url} nombre={item.nombre} tam="xs" />
                        <div className="min-w-0">
                        <p className="text-sm font-medium text-tinta sm:truncate">{item.nombre}</p>
                        <p className="text-xs text-steel-500">
                          {item.marca ?? ''}{item.unidad_medida ? ` · ${item.unidad_medida}` : ''}
                          {' · '}Stock: <span className={item.stock_actual <= item.stock_minimo ? 'text-sale' : 'text-steel-300'}>{item.stock_actual}</span>
                          <span className="sm:hidden">{item.rotacion_diaria > 0 ? ` · Vende ${item.rotacion_diaria.toLocaleString('es-CO', { maximumFractionDigits: 2 })} al día` : ' · Sin ventas'}</span>
                        </p>
                        </div>
                      </div>
                      <span className="col-span-2 hidden text-right text-xs text-steel-300 sm:block">
                        {item.rotacion_diaria > 0 ? item.rotacion_diaria.toFixed(2) : '—'}
                      </span>
                      <div className="col-span-1 w-16 shrink-0 sm:w-auto">
                        <Input
                          aria-label={`Cantidad a pedir de ${item.nombre}${item.unidad_medida ? ` ${item.unidad_medida}` : ''}`}
                          type="number"
                          min={0}
                          value={item.cantidad_pedir === 0 ? 0 : item.cantidad_pedir}
                          onFocus={e => e.target.select()}
                          onChange={e => setPedido(prev => prev.map((it, i) =>
                            i === idx ? { ...it, cantidad_pedir: parseInt(e.target.value) || 0 } : it
                          ))}
                          className="h-10 w-full border-linea bg-superficie text-center text-base text-tinta sm:h-7 sm:text-right sm:text-xs"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPedido(prev => prev.filter((_, i) => i !== idx))}
                          aria-label={`Quitar ${item.nombre} del pedido`}
                          className="p-1.5 text-steel-300 hover:text-sale sm:p-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {calculado && pedido.some(p => p.cantidad_pedir > 0) && (
              <Button type="button" size="sm" className="bg-brand-yellow font-bold text-steel-900 hover:brightness-105" onClick={generarPDF}>
                <FileDown className="mr-1 h-4 w-4" />
                Descargar PDF
              </Button>
            )}
            {calculado && pedido.some(p => p.cantidad_pedir > 0) && (
              <Button type="button" size="sm" variant="outline" className="border-emerald-500/40 bg-transparent font-bold text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-400" onClick={enviarWhatsApp}>
                Enviar por WhatsApp
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-linea bg-transparent text-tinta hover:bg-velo/5 hover:text-tinta"
              onClick={() => { setModoPedido(false); setPedido([]); setCalculado(false) }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}