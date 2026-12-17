'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { traerTodo } from '@/lib/supabase/traer-todo'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import type { ProductoPromocion } from './promociones-panel'

type Opcion = Omit<ProductoPromocion, 'precio' | 'porcentaje' | 'centenar'> & { categoria_id: string | null }
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const pesos = (n: number) => '$' + n.toLocaleString('es-CO')

export function SelectorPromocion({
  ids,
  agregar,
  quitar,
}: {
  ids: string[]
  agregar: (productos: Opcion[]) => void
  quitar: (id: string) => void
}) {
  const [datos, setDatos] = useState<Opcion[] | null>(null)
  const [categorias, setCategorias] = useState<{ id: string; nombre: string }[]>([])
  const [error, setError] = useState(false)
  const [categoria, setCategoria] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [limite, setLimite] = useState(35)
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    let cancelado = false
    const db = createClient()
    async function cargar() {
      const [cats, filas] = await Promise.all([
        db.from('categorias_producto').select('id, nombre').order('nombre'),
        traerTodo<Opcion>((i, j) =>
          db
            .from('productos')
            .select(
              'id,nombre,unidad_medida,codigo,categoria_id,imagen_url,precio_venta,costo:precio_costo_base,tiene_iva,iva_incluido,porcentaje_iva',
            )
            .eq('activo', true)
            .order('nombre')
            .order('id')
            .range(i, j),
        ),
      ])
      if (cancelado) return
      if (filas.error || cats.error) setError(true)
      else {
        setDatos(filas.data)
        setCategorias(cats.data)
      }
    }
    void cargar()
    return () => {
      cancelado = true
    }
  }, [intento])
  const seleccion = new Set(ids)
  const opciones = useMemo(() => {
    const partes = normal(busqueda).trim().split(/\s+/)
    return (datos ?? []).filter(
      (p) =>
        (!categoria || p.categoria_id === categoria) &&
        partes.every((t) => normal(p.nombre + ' ' + p.unidad_medida + ' ' + (p.codigo ?? '')).includes(t)),
    )
  }, [datos, categoria, busqueda])
  const nuevos = opciones.filter((p) => !seleccion.has(p.id))
  const caben = nuevos.length + ids.length <= 500
  if (error)
    return (
      <Button
        onClick={() => {
          setIntento((x) => x + 1)
          setError(false)
        }}
      >
        Reintentar carga
      </Button>
    )
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-4 left-3 size-4 text-suave" />
          <Input
            className="pl-9"
            value={busqueda}
            aria-label="Buscar producto"
            placeholder="Nombre o código"
            onChange={(e) => {
              setBusqueda(e.target.value)
              setLimite(35)
            }}
          />
        </div>
        <select
          aria-label="Categoría"
          className="h-12 min-w-0 rounded-xl border border-linea bg-superficie-2 px-3 text-tinta"
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value)
            setLimite(35)
          }}
        >
          <option value="">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      {datos && (categoria || busqueda.trim()) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-suave">
          {opciones.length === 1 ? '1 resultado' : `${opciones.length} resultados`}
          {!nuevos.length ? (
            opciones.length > 0 && <span className="font-semibold text-entra">Selección completa</span>
          ) : caben ? (
            <Button variant="outline" onClick={() => agregar(nuevos)}>
              {nuevos.length === 1 ? 'Agregar producto' : `Agregar ${nuevos.length} productos`}
            </Button>
          ) : (
            'Filtra hasta 500 productos'
          )}
        </div>
      )}
      {(!datos || opciones.length > 0) && (
        <div className="max-h-64 divide-y divide-linea overflow-y-auto overscroll-contain rounded-xl border border-linea">
          {!datos && <p className="p-4 text-sm text-suave">Cargando productos…</p>}
          {opciones.slice(0, limite).map((p) => {
            const activo = seleccion.has(p.id)
            return (
              <button
                type="button"
                data-opcion
                key={p.id}
                aria-pressed={activo}
                disabled={!activo && ids.length >= 500}
                onClick={() => (activo ? quitar(p.id) : agregar([p]))}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm text-tinta hover:bg-realce aria-pressed:bg-accion/10"
              >
                <span
                  className={`grid size-5 shrink-0 place-items-center rounded-md border border-linea-fuerte ${activo ? 'bg-accion text-sobre-accion' : ''}`}
                >
                  {activo && <Check className="size-4" />}
                </span>
                <span className="min-w-0 flex-1 font-semibold">
                  {p.nombre} · {p.unidad_medida}
                  <small className="block text-suave">{p.codigo}</small>
                </span>
                <span className="cifra">{pesos(p.precio_venta)}</span>
              </button>
            )
          })}
          {opciones.length > limite && (
            <Button variant="ghost" className="w-full" onClick={() => setLimite((n) => n + 35)}>
              Ver más
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
