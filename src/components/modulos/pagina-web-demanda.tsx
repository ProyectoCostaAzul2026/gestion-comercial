'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, EyeOff, RotateCcw, SearchX, PackageX } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/avisos'
import {
  ESTADOS_BUSQUEDA, NOTA_MAXIMA, contarPorEstado, filtrarBusquedas, haceCuanto, limpiarNota, resumenDemanda,
  type AgotadoPedido, type BusquedaSinResultado, type EstadoBusqueda,
} from '@/lib/demanda-web'

/**
 * Lo que la gente busca en la tienda sin encontrarlo y lo agotado que más piden. Dice qué traer y qué nombres o
 * fotos corregir. Las búsquedas las guarda la base sin datos de nadie (sin correos, teléfonos ni enlaces).
 */
export function PaginaWebDemanda({ busquedas, agotados }: {
  /** null si la migración de búsquedas todavía no está aplicada */
  busquedas: BusquedaSinResultado[] | null
  /** null si la función de agotados todavía no existe */
  agotados: AgotadoPedido[] | null
}) {
  return (
    <div className="space-y-6">
      <Busquedas inicial={busquedas} />
      <Agotados lista={agotados} />
    </div>
  )
}

function FaltaMigracion() {
  return (
    <p className="rounded-2xl border border-aviso/40 bg-aviso/15 px-3 py-3 text-sm text-tinta">
      Esta sección todavía no está lista en la base de datos. Falta aplicar la migración de búsquedas.
    </p>
  )
}

function Busquedas({ inicial }: { inicial: BusquedaSinResultado[] | null }) {
  const [lista, setLista] = useState(inicial ?? [])
  const [estado, setEstado] = useState<EstadoBusqueda>('pendiente')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState<string | null>(null)

  const cuenta = contarPorEstado(lista)
  const visibles = filtrarBusquedas(lista, estado)

  async function marcar(b: BusquedaSinResultado, nuevo: EstadoBusqueda, conNota: string | null) {
    setGuardando(b.id)
    const { error } = await createClient().rpc('marcar_busqueda', { p_id: b.id, p_estado: nuevo, p_nota: conNota ?? undefined })
    setGuardando(null)
    if (error) {
      toast.error('No se pudo guardar', { description: error.message })
      return
    }
    setLista(prev => prev.map(x => x.id === b.id
      ? { ...x, estado: nuevo, nota: nuevo === 'pendiente' ? null : conNota, revisada_en: nuevo === 'pendiente' ? null : new Date().toISOString() }
      : x))
    setAbierta(null)
    setNota('')
    const texto = { pendiente: 'Volvió a por revisar', resuelta: 'Marcada como resuelta', ignorada: 'Búsqueda ignorada' }[nuevo]
    toast.success(texto, { description: `“${b.ejemplo}”` })
  }

  return (
    <section aria-labelledby="titulo-busquedas" className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
      <div className="flex items-start gap-3">
        <SearchX className="mt-0.5 size-5 shrink-0 text-suave" aria-hidden />
        <div className="space-y-1">
          <h2 id="titulo-busquedas" className="text-base font-bold text-tinta">Búsquedas sin resultado</h2>
          <p className="text-sm text-suave">
            Lo que la gente escribió en la tienda y no encontró. Si el producto sí lo tienen, cámbiele el nombre para la
            web o agréguele la palabra; si no lo tienen y se repite, puede valer la pena traerlo.
          </p>
        </div>
      </div>

      {inicial === null ? <FaltaMigracion /> : (
        <>
          <div role="tablist" aria-label="Estado de las búsquedas" className="flex flex-wrap gap-2">
            {ESTADOS_BUSQUEDA.map(e => (
              <button key={e.id} type="button" role="tab" aria-selected={estado === e.id} onClick={() => setEstado(e.id)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${estado === e.id ? 'border-accion bg-accion text-sobre-accion' : 'border-linea text-suave hover:bg-realce hover:text-tinta'}`}>
                {e.etiqueta} ({cuenta[e.id]})
              </button>
            ))}
          </div>

          {visibles.length === 0 ? (
            <p className="py-4 text-sm text-suave">
              {estado === 'pendiente' ? 'No hay búsquedas por revisar.' : 'No hay búsquedas en esta lista.'}
            </p>
          ) : (
            <ul className="divide-y divide-linea">
              {visibles.map(b => (
                <li key={b.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="font-semibold text-tinta break-words">“{b.ejemplo}”</p>
                    <p className="text-sm text-suave">
                      {b.veces} {b.veces === 1 ? 'vez' : 'veces'} · última {haceCuanto(b.ultima)}
                    </p>
                  </div>
                  {b.nota && <p className="text-sm text-suave">Nota: {b.nota}</p>}

                  {abierta === b.id ? (
                    <div className="space-y-2">
                      <label htmlFor={`nota-${b.id}`} className="text-sm font-semibold text-tinta">Qué se hizo (opcional)</label>
                      <Textarea id={`nota-${b.id}`} value={nota} maxLength={NOTA_MAXIMA} rows={2}
                        placeholder="Por ejemplo: le puse “tubería” al nombre del tubo PVC"
                        onChange={e => setNota(e.target.value)} className="text-[16px]" />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" disabled={guardando === b.id} onClick={() => marcar(b, 'resuelta', limpiarNota(nota))}>
                          <Check className="size-4" aria-hidden /> Guardar como resuelta
                        </Button>
                        <Button type="button" variant="outline" onClick={() => { setAbierta(null); setNota('') }}>Cancelar</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {b.estado === 'pendiente' ? (
                        <>
                          <Button type="button" size="sm" variant="outline" disabled={guardando === b.id}
                            onClick={() => { setAbierta(b.id); setNota('') }}>
                            <Check className="size-4" aria-hidden /> Resuelta
                          </Button>
                          <Button type="button" size="sm" variant="ghost" disabled={guardando === b.id}
                            onClick={() => marcar(b, 'ignorada', null)}>
                            <EyeOff className="size-4" aria-hidden /> Ignorar
                          </Button>
                        </>
                      ) : (
                        <Button type="button" size="sm" variant="ghost" disabled={guardando === b.id}
                          onClick={() => marcar(b, 'pendiente', null)}>
                          <RotateCcw className="size-4" aria-hidden /> Volver a por revisar
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-tenue">
            Una búsqueda resuelta vuelve a por revisar si alguien la busca otra vez sin encontrar nada.
          </p>
        </>
      )}
    </section>
  )
}

function Agotados({ lista }: { lista: AgotadoPedido[] | null }) {
  return (
    <section aria-labelledby="titulo-agotados" className="space-y-3 rounded-2xl border border-linea bg-superficie p-4">
      <div className="flex items-start gap-3">
        <PackageX className="mt-0.5 size-5 shrink-0 text-suave" aria-hidden />
        <div className="space-y-1">
          <h2 id="titulo-agotados" className="text-base font-bold text-tinta">Agotados más pedidos</h2>
          <p className="text-sm text-suave">
            Productos sin existencias, o en el mínimo, que la gente pidió por la web o se vendieron en los últimos 90 días.
            Los primeros son los que más conviene volver a traer.
          </p>
        </div>
      </div>

      {lista === null ? <FaltaMigracion /> : lista.length === 0 ? (
        <p className="py-4 text-sm text-suave">No hay productos agotados con pedidos o ventas en los últimos 90 días.</p>
      ) : (
        <ul className="divide-y divide-linea">
          {lista.map(a => (
            <li key={a.producto_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
              <div className="min-w-0">
                <Link href={`/dashboard/inventario/${a.producto_id}`} className="font-semibold text-tinta underline-offset-2 hover:underline break-words">
                  {a.nombre}
                </Link>
                <p className="text-sm text-suave">{resumenDemanda(a)}{a.ultima_vez ? ` · última ${haceCuanto(a.ultima_vez)}` : ''}</p>
              </div>
              <p className={`text-sm font-semibold ${Number(a.stock_actual) <= 0 ? 'text-destructive' : 'text-aviso'}`}>
                {Number(a.stock_actual) <= 0 ? 'Agotado' : `Quedan ${Number(a.stock_actual).toLocaleString('es-CO')}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
