'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/avisos'
import { cantidadSugerida } from '@/lib/pedido'
import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { hoyBogota } from '@/lib/fechas'
import { enlaceWhatsApp, textoPedido } from '@/lib/whatsapp'

export interface ProductoAgotado {
  id: string
  nombre: string
  imagen_url?: string | null
  codigo: string
  marca: string | null
  unidad_medida: string | null
  prioridad: number
  stock_actual: number
  stock_minimo: number
  stock_bodega: number
  stock_almacen: number
  proveedor1: string | null
  proveedor2: string | null
}

const PRIORIDAD_LABEL: Record<number, string> = {
  1: '1 - Crítico',
  2: '2 - Alta',
  3: '3 - Media',
  4: '4 - Baja',
  5: '5 - Mínima',
}

interface Props {
  productos: ProductoAgotado[]
  proveedores: { id: string; nombre: string; telefono?: string | null }[]
}

export function AgotadosTable({ productos, proveedores }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [filtroPrioridad, setFiltroPrioridad] = useState('todas')
  const [filtroProveedor, setFiltroProveedor] = useState('todos')
  const [diasPedido, setDiasPedido] = useState(30)
  const [calculando, setCalculando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  const [listaPedido, setListaPedido] = useState<{
    id: string
    codigo: string
    nombre: string
    marca: string | null
    unidad_medida: string | null
    proveedor1: string | null
    proveedor2: string | null
    stock_actual: number
    stock_bodega: number
    stock_almacen: number
    stock_minimo: number
    rotacion_diaria: number
    cantidad_pedir: number
  }[]>([])

  const filtrados = useMemo(() => {
    return productos.filter((p) => {
      const estado = p.stock_actual <= 0 ? 'agotado' : 'bajo'
      if (filtroEstado !== 'todos' && estado !== filtroEstado) return false
      if (filtroPrioridad !== 'todas' && String(p.prioridad) !== filtroPrioridad) return false
      if (filtroProveedor !== 'todos') {
        const provNombre = proveedores.find(pr => pr.id === filtroProveedor)?.nombre
        if (p.proveedor1 !== provNombre && p.proveedor2 !== provNombre) return false
      }
      return true
    })
  }, [productos, filtroEstado, filtroPrioridad, filtroProveedor, proveedores])

  const handleCalcularPedido = async () => {
    setCalculando(true)
    try {
      const ids = filtrados.map(p => p.id)
      const { data: rotaciones, error } = await supabase.rpc('calcular_rotacion_productos', {
        p_producto_ids: ids,
        p_dias: 90,
      })
      if (error) throw error

      const rotacionMap: Record<string, number> = {}
      for (const r of (rotaciones as any[]) ?? []) {
        rotacionMap[r.producto_id] = Number(r.rotacion_diaria)
      }

      const lista = filtrados.map(p => ({
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        marca: p.marca,
        unidad_medida: p.unidad_medida,
        proveedor1: p.proveedor1,
        proveedor2: p.proveedor2,
        stock_actual: p.stock_actual,
        stock_bodega: p.stock_bodega,
        stock_almacen: p.stock_almacen,
        stock_minimo: p.stock_minimo,
        rotacion_diaria: rotacionMap[p.id] ?? 0,
        cantidad_pedir: cantidadSugerida({ rotacionDiaria: rotacionMap[p.id] ?? 0, dias: diasPedido, stock: p.stock_almacen + p.stock_bodega, stockMinimo: p.stock_minimo }),
      }))

      setListaPedido(lista)
      setConfirmando(true)
    } catch (err: any) {
      toast.error('No se pudo calcular', { description: err.message })
    } finally {
      setCalculando(false)
    }
  }

  const handleImprimir = () => {
    const doc = new jsPDF()
    doc.setFontSize(14)
    const nombreProveedor = proveedores.find(p => p.id === filtroProveedor)?.nombre ?? 'Proveedor'
    doc.text(`Lista de Pedido — ${nombreProveedor}`, 14, 15)
    doc.setFontSize(9)
    doc.text(`Generado: ${new Date().toLocaleDateString('es-CO')}`, 14, 21)

    autoTable(doc, {
      startY: 28,
      head: [['Cód. proveedor', 'Nombre', 'Marca', 'Medida', 'Cant. a pedir']],
      body: listaPedido.filter(p => p.cantidad_pedir > 0).map(p => [
        p.codigo,
        p.nombre,
        p.marca ?? '—',
        p.unidad_medida ?? '—',
        String(p.cantidad_pedir),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [24, 34, 43] },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 70 },
        2: { cellWidth: 30 },
        3: { cellWidth: 25 },
        4: { cellWidth: 25 },
      },
    })

    doc.save(`lista-pedido-${hoyBogota()}.pdf`)
    setConfirmando(false)
  }

  const handleWhatsApp = () => {
    const proveedor = proveedores.find(p => p.id === filtroProveedor)
    const texto = textoPedido('Ferroeléctricos Costa Azul', listaPedido.map(p => ({
      codigo: p.codigo, nombre: p.nombre, medida: p.unidad_medida, marca: p.marca, cantidad: p.cantidad_pedir,
    })))
    if (!listaPedido.some(p => p.cantidad_pedir > 0)) { toast.error('No hay cantidades por pedir'); return }
    const enlace = enlaceWhatsApp(proveedor?.telefono, texto)
    if (!enlace) { toast.error('Este proveedor no tiene un teléfono válido: agrégalo en su ficha'); return }
    window.open(enlace, '_blank')
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="rejilla-2 w-full md:flex md:w-auto md:flex-wrap md:gap-3">
          <Select
            items={[
              { value: 'todos', label: 'Todos los estados' },
              { value: 'agotado', label: 'Agotado' },
              { value: 'bajo', label: 'Stock bajo' },
            ]}
            onValueChange={(v) => v && setFiltroEstado(v)}
            value={filtroEstado}
          >
            <SelectTrigger aria-label="Estado" className="h-11 w-full border-linea bg-superficie-2 text-tinta md:w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los estados</SelectItem>
              <SelectItem value="agotado">Agotado</SelectItem>
              <SelectItem value="bajo">Stock bajo</SelectItem>
            </SelectContent>
          </Select>

          <Select
            items={[
              { value: 'todas', label: 'Todas las prioridades' },
              ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: PRIORIDAD_LABEL[n] })),
            ]}
            onValueChange={(v) => v && setFiltroPrioridad(v)}
            value={filtroPrioridad}
          >
            <SelectTrigger aria-label="Prioridad" className="h-11 w-full border-linea bg-superficie-2 text-tinta md:w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las prioridades</SelectItem>
              {[1, 2, 3, 4, 5].map((n) => (
                <SelectItem key={n} value={String(n)}>{PRIORIDAD_LABEL[n]}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={[
              { value: 'todos', label: 'Todos los proveedores' },
              ...proveedores.map((p) => ({ value: p.id, label: p.nombre })),
            ]}
            onValueChange={(v) => v && setFiltroProveedor(v)}
            value={filtroProveedor}
          >
            <SelectTrigger aria-label="Proveedor" className="col-span-2 h-11 w-full border-linea bg-superficie-2 text-tinta md:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los proveedores</SelectItem>
              {proveedores.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <label className="text-sm font-semibold text-suave">Días próximo pedido</label>
            <input
              type="number"
              min={1}
              aria-label="Días próximo pedido" value={diasPedido || ''}
              onFocus={e => e.target.select()}
              onChange={e => setDiasPedido(parseInt(e.target.value) || 0)}
              className="h-9 w-20 rounded-xl border border-linea bg-superficie-2 px-2 text-sm text-tinta"
            />
          </div>
          {filtroProveedor === 'todos' ? (
            <p className="self-center text-xs text-brand-yellow">
              Elige un proveedor para armar el pedido
            </p>
          ) : (
            <button
              type="button"
              onClick={handleCalcularPedido}
              disabled={calculando || diasPedido <= 0}
              className="inline-flex items-center justify-center rounded-xl border border-brand-yellow/60 px-4 py-2 text-sm font-semibold text-brand-yellow hover:bg-brand-yellow/10 disabled:opacity-50"
            >
              {calculando ? 'Calculando…' : 'Armar pedido'}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-superficie">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-superficie-2 hover:bg-superficie-2 [&_th]:text-sm [&_th]:font-semibold [&_th]:text-suave">
                <TableHead>Código</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Medida</TableHead>
                <TableHead>Marca</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Prioridad</TableHead>
                <TableHead>Proveedor 1</TableHead>
                <TableHead>Proveedor 2</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((producto) => (
                <TableRow
                  key={producto.id}
                  className="cursor-pointer border-linea hover:bg-velo/5"
                  onClick={() => router.push(`/dashboard/inventario/${producto.id}`)}
                >
                  <TableCell className="font-mono text-xs text-brand-yellow">{producto.codigo}</TableCell>
                  <TableCell><span className="flex items-center gap-2.5"><MiniaturaProducto url={producto.imagen_url} nombre={producto.nombre} tam="xs" /><span className="text-sm font-semibold text-tinta">{producto.nombre}</span></span></TableCell>
                  <TableCell className="text-xs text-steel-300">{producto.unidad_medida ?? '—'}</TableCell>
                  <TableCell className="text-xs text-steel-300">{producto.marca ?? '—'}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${producto.stock_actual <= 0 ? 'border-brand-red/30 bg-brand-red/20 text-sale' : 'border-brand-yellow/30 bg-brand-yellow/20 text-brand-yellow'}`}>
                      {producto.stock_actual <= 0 ? 'Agotado' : 'Stock bajo'}
                    </span>
                  </TableCell>
                  <TableCell className={`text-right font-display text-sm font-bold ${producto.stock_actual <= 0 ? 'text-sale' : 'text-brand-yellow'}`}>{producto.stock_actual}</TableCell>
                  <TableCell className="text-xs text-steel-300">{PRIORIDAD_LABEL[producto.prioridad] ?? producto.prioridad}</TableCell>
                  <TableCell className="text-xs text-steel-300">{producto.proveedor1 ?? '—'}</TableCell>
                  <TableCell className="text-xs text-steel-300">{producto.proveedor2 ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {filtrados.length === 0 && (
          <p className="p-8 text-center text-sm text-steel-500">No hay productos en bajo stock con estos filtros.</p>
        )}
      </div>

      {/* Panel confirmación pedido */}
      {confirmando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="mx-4 max-h-[80vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-superficie p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-tinta">
              Vista previa — Lista de Pedido · {proveedores.find(p => p.id === filtroProveedor)?.nombre ?? ''}
            </h3>
            <p className="text-xs text-steel-300">
              Días proyectados: {diasPedido}. Se sugiere lo que se vendería en esos días (ventas de los últimos 90) y, como mínimo, reponer hasta el doble del stock mínimo. Puedes cambiar cada cantidad.
            </p>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-linea text-steel-300">
                  <th className="pb-1 text-left">Cód. proveedor</th>
                  <th className="pb-1 text-left">Nombre</th>
                  <th className="pb-1 text-left">Marca</th>
                  <th className="pb-1 text-left">Medida</th>
                  <th className="pb-1 text-right">
                    <input
                      type="number"
                      className="w-16 rounded border border-linea bg-superficie-2 px-1 text-right text-tinta"
                      aria-label="Días próximo pedido" value={diasPedido || ''}
                      onFocus={e => e.target.select()}
                      onChange={e => {
                        const d = parseInt(e.target.value) || 0
                        setDiasPedido(d)
                        setListaPedido(prev => prev.map(p => ({
                          ...p,
                          cantidad_pedir: cantidadSugerida({ rotacionDiaria: p.rotacion_diaria, dias: d, stock: p.stock_almacen + p.stock_bodega, stockMinimo: p.stock_minimo }),
                        })))
                      }}
                    />
                    {' '}días
                  </th>
                </tr>
              </thead>
              <tbody>
                {listaPedido.map((p, idx) => (
                  <tr key={p.id} className="border-b border-linea last:border-0">
                    <td className="py-1 font-mono text-brand-yellow">{p.codigo}</td>
                    <td className="py-1 font-medium text-tinta">{p.nombre}</td>
                    <td className="py-1 text-steel-300">{p.marca ?? '—'}</td>
                    <td className="py-1 text-steel-300">{p.unidad_medida ?? '—'}</td>
                    <td className="py-1 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Cantidad para pedir de ${p.nombre}`} value={p.cantidad_pedir}
                        onFocus={e => e.target.select()}
                        onChange={e => setListaPedido(prev => prev.map((it, i) =>
                          i === idx ? { ...it, cantidad_pedir: parseInt(e.target.value) || 0 } : it
                        ))}
                        className="w-16 rounded border border-linea bg-superficie-2 px-1 text-right text-tinta"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleImprimir}
                className="inline-flex items-center rounded-xl bg-brand-yellow px-4 py-2 text-sm font-bold text-steel-900 hover:brightness-105"
              >
                Descargar PDF
              </button>
              <button
                type="button"
                onClick={handleWhatsApp}
                className="inline-flex items-center rounded-xl border border-emerald-500/40 px-4 py-2 text-sm font-bold text-emerald-400 hover:bg-emerald-500/10"
              >
                Enviar por WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                className="inline-flex items-center rounded-xl border border-linea bg-superficie-2 px-4 py-2 text-sm font-medium text-tinta hover:bg-velo/5"
              >
                Volver a editar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}