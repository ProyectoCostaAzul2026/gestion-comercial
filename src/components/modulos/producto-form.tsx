'use client'

import { MiniaturaProducto } from '@/components/ui/producto-miniatura'
import { CampoImagen } from '@/components/ui/campo-imagen'
import { imagenVisible, valorImagen, type ValorImagen } from '@/lib/imagenes'
import { useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { marcarRevisados } from '@/lib/supabase/marcar-revisados'
import { faltantesRevision } from '@/lib/revision'
import { SelectorUbicaciones, type DatosSelectorUbicaciones } from '@/components/modulos/selector-ubicaciones'
import { indexar, textoUbicaciones } from '@/lib/mapa'
import { calcularPrecioVentaSugerido, calcularMargenCalculado } from '@/lib/precio-utils'
import { margenResultante, redondearPrecio } from '@/lib/escala-precios'
import { datosFraccion, enPlural, erroresTramos, ordenarTramos, type TramoPrecio } from '@/lib/precios-cantidad'
import { CalculadoraPesoUnitario, ContarPorPeso } from './peso-por-unidad'
import { EditorTramos, ListaPreciosCantidad } from './precios-cantidad'
import { esAdmin, type Rol } from '@/lib/permissions'
import { separarNombre } from '@/lib/inventario-arbol'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Plus, Trash2, ArrowLeftRight, AlertTriangle, CheckCheck } from 'lucide-react'
import { toast } from '@/lib/avisos'
import { useRouter } from 'next/navigation'
import { useNavegacion } from '@/lib/navegacion'
import { confirmar } from '@/components/ui/confirmar'

// La medida acepta el mismo texto libre que el panel de Familias (enteros, fracciones, decimales,
// varias dimensiones o rangos: 50, 3/4, 1-1/4, 2.5, 1/2x1/2x40, 4 A 32). Antes se exigía un formato
// más estricto y los productos creados desde una familia con, por ejemplo, decimales no se podían guardar.
// Lo único que se exige es una sola medida por producto (sin ";", que en Familias separa varias).
export const MEDIDA_REGEX = /^[^;]+$/

export const INPUT_CLS = 'border-linea bg-superficie-2 text-tinta placeholder:text-tenue focus:border-accion focus:ring-3 focus:ring-accion/25'
export const LABEL_CLS = 'text-sm font-semibold text-suave'

interface ProveedorForm {
  id?: string
  proveedor_id: string
  precio_costo: number
  referencia_proveedor: string
  notas: string
  esCostoBaseManual: boolean
}

interface ProductoFormState {
  nombre: string
  descripcion: string
  codigo: string
  categoria_id: string
  marca: string
  ubicacion: string
  medida: string
  unidad_medida_select: string
  precio_venta: number
  margen_deseado: number
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  stock_bodega: number
  stock_almacen: number
  stock_minimo: number
  prioridad: number
  imagen_url: string
  vender_por_fraccion: boolean
  medida_venta: string
  cantidad_total_unidad: number
  cantidad_minima_venta: number
  precio_por_unidad_medida: number
  /** El producto se cuenta por peso (check "Peso por unidad") */
  usa_peso: boolean
  /** Peso de una unidad en gramos (solo cuenta si usa_peso) */
  peso_unitario_g: number
  proveedores: ProveedorForm[]
}

interface Categoria {
  id: string
  nombre: string
}

interface Proveedor {
  id: string
  nombre: string
}

export interface ProductoExistente {
  id: string
  precio_costo_base: number
  activo: boolean
  familia_id: string | null
  nombre: string
  descripcion: string | null
  codigo: string | null
  categoria_id: string | null
  marca: string | null
  ubicacion: string | null
  precio_venta: number
  tiene_iva: boolean
  iva_incluido: boolean
  porcentaje_iva: number
  stock_bodega: number
  stock_almacen: number
  stock_minimo: number
  prioridad: number
  unidad_medida: string | null
  imagen_url: string | null
  imagen_subida?: string | null
  imagen_enlace?: string | null
  vender_por_fraccion: boolean
  medida_venta: string | null
  cantidad_total_unidad: number | null
  cantidad_minima_venta: number | null
  precio_por_unidad_medida: number | null
  peso_unitario_g: number | null
  proveedores: {
    id: string
    proveedor_id: string
    precio_costo: number
    referencia_proveedor: string | null
    notas: string | null
    es_costo_base_manual: boolean
  }[]
}

interface ProductoFormProps {
  categorias: Categoria[]
  proveedores: Proveedor[]
  unidades: string[]
  empleadoId: string
  rol: Rol
  producto?: ProductoExistente
  onSuccess?: () => void
  isSheet?: boolean
  margenDefault?: number
  rutaVolver?: string
  forzarActivacion?: boolean
  /** Precios por cantidad que ya tiene el producto (solo un administrador los cambia) */
  preciosCantidad?: TramoPrecio[]
  /** Precios por cantidad de la venta por fracción (desde tantos metros o kilos) */
  preciosFraccion?: TramoPrecio[]
  /** Datos con los que empieza un producto nuevo (por ejemplo, el de un renglón de la recepción de mercancía) */
  nuevoInicial?: NuevoInicial
  /** Al crear: se llama con el id del producto nuevo; devuelve un mensaje si algo falla (el producto ya quedó creado) */
  alCrear?: (productoId: string) => Promise<string | null>
  /**
   * Al crear desde el inventario: categoría, familia, grupo (característica) y marca ya elegidos. El nombre, la marca y
   * la categoría quedan fijos (vienen en nuevoInicial) y solo se escriben la medida, los precios, el stock y lo demás.
   */
  contexto?: { categoria: string; familia: string; caracteristica: string; marca: string }
  /**
   * Revisión del catálogo: el botón «Revisado» va al final del formulario (no fijo abajo), así hay que recorrer todas
   * las secciones para llegar a él. Al tocarlo guarda y deja el producto revisado hoy a nombre de quien lo toca.
   */
  revision?: boolean
  /** Mapa del local: con él, la ubicación se elige de la lista en vez de escribirse (sin la migración mapa_local, null) */
  mapa?: DatosSelectorUbicaciones | null
}

export interface NuevoInicial {
  nombre?: string
  proveedorId?: string
  precioCosto?: number
  referencia?: string
  /** El stock no se escribe aquí: entra con el conteo de la recepción de mercancía */
  stockDesdeRecepcion?: boolean
  /** Datos que hereda al agregarse desde una categoría, una familia o un grupo de medidas del inventario */
  categoriaId?: string
  marca?: string
  ubicacion?: string
  imagenUrl?: string
  tieneIva?: boolean
  ivaIncluido?: boolean
  porcentajeIva?: number
}

export function parseUnidadMedida(value: string | null): { medida: string; unidad: string } {
  if (!value) return { medida: '', unidad: '' }
  // La unidad siempre es la última palabra (ninguna unidad de la lista tiene espacios internos);
  // todo lo anterior es la medida, sin importar qué contenga (números, decimales, texto libre).
  const texto = value.trim()
  const idx = texto.lastIndexOf(' ')
  if (idx === -1) return { medida: '', unidad: texto }
  return { medida: texto.slice(0, idx), unidad: texto.slice(idx + 1) }
}

function estadoInicial(producto: ProductoExistente | undefined, margenDefault = 40, proveedoresDisponibles: Proveedor[] = [], nuevoInicial?: NuevoInicial): ProductoFormState {
  if (!producto) {
    // Si solo hay un proveedor cargado en el sistema, se preselecciona para agilizar la creación rápida.
    const proveedorPorDefecto = nuevoInicial?.proveedorId
      ?? (proveedoresDisponibles.length === 1 ? proveedoresDisponibles[0].id : '')
    return {
      nombre: nuevoInicial?.nombre ?? '',
      descripcion: '',
      codigo: '',
      categoria_id: nuevoInicial?.categoriaId ?? 'none',
      marca: nuevoInicial?.marca ?? '',
      ubicacion: nuevoInicial?.ubicacion ?? '',
      medida: '',
      unidad_medida_select: '',
      precio_venta: 0,
      margen_deseado: margenDefault,
      tiene_iva: nuevoInicial?.tieneIva ?? true,
      iva_incluido: nuevoInicial?.ivaIncluido ?? false,
      porcentaje_iva: nuevoInicial?.porcentajeIva ?? 19,
      stock_bodega: 0,
      stock_almacen: 0,
      stock_minimo: 0,
      prioridad: 3,
      imagen_url: nuevoInicial?.imagenUrl ?? '',
      vender_por_fraccion: false,
      medida_venta: '',
      cantidad_total_unidad: 0,
      cantidad_minima_venta: 0,
      precio_por_unidad_medida: 0,
      usa_peso: false,
      peso_unitario_g: 0,
      proveedores: [{
        proveedor_id: proveedorPorDefecto,
        precio_costo: nuevoInicial?.precioCosto ?? 0,
        referencia_proveedor: nuevoInicial?.referencia ?? '',
        notas: '',
        esCostoBaseManual: false,
      }],
    }
  }
  const { medida, unidad } = parseUnidadMedida(producto.unidad_medida)
  return {
    nombre: producto.nombre,
    descripcion: producto.descripcion ?? '',
    codigo: producto.codigo ?? '',
    categoria_id: producto.categoria_id ?? 'none',
    marca: producto.marca ?? '',
    ubicacion: producto.ubicacion ?? '',
    medida,
    unidad_medida_select: unidad,
    precio_venta: producto.precio_venta,
    margen_deseado: (() => {
      const costo = producto.proveedores.length > 0
        ? Math.min(...producto.proveedores.map(p => p.precio_costo))
        : (producto.precio_costo_base ?? 0)
      if (!costo || !producto.precio_venta) return 0
      return calcularMargenCalculado(costo, producto.precio_venta, producto.tiene_iva, producto.iva_incluido, producto.porcentaje_iva) ?? 0
    })(),
    tiene_iva: producto.tiene_iva,
    iva_incluido: producto.iva_incluido,
    porcentaje_iva: producto.porcentaje_iva,
    stock_bodega: producto.stock_bodega,
    stock_almacen: producto.stock_almacen,
    stock_minimo: producto.stock_minimo,
    prioridad: producto.prioridad,
    imagen_url: producto.imagen_url ?? '',
    vender_por_fraccion: producto.vender_por_fraccion,
    medida_venta: producto.medida_venta ?? '',
    cantidad_total_unidad: producto.cantidad_total_unidad ?? 0,
    cantidad_minima_venta: producto.cantidad_minima_venta ?? 0,
    precio_por_unidad_medida: producto.precio_por_unidad_medida ?? 0,
    usa_peso: producto.peso_unitario_g != null,
    peso_unitario_g: producto.peso_unitario_g ?? 0,
    proveedores: producto.proveedores.length > 0
      ? producto.proveedores.map((p) => ({
          id: p.id,
          proveedor_id: p.proveedor_id,
          precio_costo: p.precio_costo,
          referencia_proveedor: p.referencia_proveedor ?? '',
          notas: p.notas ?? '',
          esCostoBaseManual: p.es_costo_base_manual,
        }))
      : [{ proveedor_id: '', precio_costo: producto.precio_costo_base ?? 0, referencia_proveedor: '', notas: '', esCostoBaseManual: false }],
  }
}

// Separa el nombre base de la familia y la característica en el nombre de cada producto ("Codo - PVC Presion").
export const SEPARADOR_FAMILIA = ' - '

export function ProductoForm({ categorias, proveedores, unidades, empleadoId, rol, producto, onSuccess, isSheet, margenDefault = 40, rutaVolver = '/dashboard/inventario', forzarActivacion = false, preciosCantidad = [], preciosFraccion = [], nuevoInicial, alCrear, contexto, revision = false, mapa = null }: ProductoFormProps) {
  const esEdicion = !!producto
  // Producto nuevo creado desde una categoría, familia y grupo del inventario: nombre, marca y categoría fijos
  const fijo = !esEdicion && !!contexto
  // Solo un administrador cambia precios de venta de un producto existente (la base de datos también lo exige);
  // al crear un producto, quien lo crea pone su precio
  const puedeCambiarPrecio = !esEdicion || esAdmin(rol)
  // Los precios por cantidad solo los define un administrador (guardar_precios_cantidad también lo exige)
  const puedeEditarTramos = esAdmin(rol)
  const [usaCantidad, setUsaCantidad] = useState(preciosCantidad.length > 0)
  const [tramos, setTramos] = useState<TramoPrecio[]>(preciosCantidad)
  // Los de la venta por fracción (desde 50 metros) van aparte de los de la unidad completa (desde 3 rollos)
  const [usaCantidadFraccion, setUsaCantidadFraccion] = useState(preciosFraccion.length > 0)
  const [tramosFraccion, setTramosFraccion] = useState<TramoPrecio[]>(preciosFraccion)
  const supabase = createClient()
  const router = useRouter()
  const { volver } = useNavegacion()
  const [precioSugerido, setPrecioSugerido] = useState<number | null>(null)
  const [mostrarNuevaCategoria, setMostrarNuevaCategoria] = useState(false)
  const [nuevaCategoriaNombre, setNuevaCategoriaNombre] = useState('')
  const [categoriasList, setCategoriasList] = useState<Categoria[]>(categorias)
  const [unidadesList, setUnidadesList] = useState<string[]>(() => {
    const inicial = producto ? parseUnidadMedida(producto.unidad_medida).unidad : ''
    return inicial && !unidades.includes(inicial) ? [...unidades, inicial] : unidades
  })
  const [mostrarNuevaUnidad, setMostrarNuevaUnidad] = useState(false)
  const [nuevaUnidadNombre, setNuevaUnidadNombre] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDesactivando, setIsDesactivando] = useState(false)
  const [form, setForm] = useState<ProductoFormState>(estadoInicial(producto, margenDefault, proveedores, nuevoInicial))
  // Ubicaciones del mapa elegidas para el producto (si hay mapa)
  const [ubicacionesElegidas, setUbicacionesElegidas] = useState<string[]>(() => mapa?.asignadas.map(a => a.ubicacion_id) ?? [])
  // Lo que le falta al producto, con lo que hay escrito ahora (solo se muestra en la revisión)
  const faltantes = revision ? faltantesRevision({
    imagen_url: form.imagen_url, nombre: form.nombre, marca: form.marca, medida: form.medida, unidad: form.unidad_medida_select,
    categoria_id: form.categoria_id, ubicacion: mapa ? (ubicacionesElegidas.length ? 'mapa' : '') : form.ubicacion, descripcion: form.descripcion,
    proveedores: form.proveedores, precio_venta: form.precio_venta, stock_minimo: form.stock_minimo,
    vender_por_fraccion: form.vender_por_fraccion, medida_venta: form.medida_venta,
    cantidad_total_unidad: form.cantidad_total_unidad, precio_por_unidad_medida: form.precio_por_unidad_medida,
  }) : []
  // Foto subida y enlace por aparte; al guardar va la que se muestra (la subida tiene prioridad)
  const [imagen, setImagen] = useState<ValorImagen>(() =>
    producto ? valorImagen(producto.imagen_url, producto.imagen_subida, producto.imagen_enlace) : valorImagen(nuevoInicial?.imagenUrl))
  const [proveedoresEliminados, setProveedoresEliminados] = useState<string[]>([])
  // Lugares cuyo stock se llenó con "Contar por peso": el movimiento de ajuste lo dice en su nota
  const [contadoPorPeso, setContadoPorPeso] = useState<{ bodega: boolean; almacen: boolean }>({ bodega: false, almacen: false })
  const [moverCantidad, setMoverCantidad] = useState(0)
  const [moverDireccion, setMoverDireccion] = useState<'bodega_a_almacen' | 'almacen_a_bodega'>('bodega_a_almacen')

  const handleChange = (field: keyof ProductoFormState, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }
  }

  const handleProveedorChange = (index: number, field: keyof ProveedorForm, value: any) => {
    setForm((prev) => {
      const newProveedores = [...prev.proveedores]
      newProveedores[index] = { ...newProveedores[index], [field]: value }
      return { ...prev, proveedores: newProveedores }
    })
  }

  const handleSeleccionarCostoBase = (index: number) => {
    setForm((prev) => ({
      ...prev,
      proveedores: prev.proveedores.map((p, i) => ({ ...p, esCostoBaseManual: i === index })),
    }))
  }

  const addProveedor = () => {
    setForm((prev) => ({
      ...prev,
      proveedores: [...prev.proveedores, { proveedor_id: '', precio_costo: 0, referencia_proveedor: '', notas: '', esCostoBaseManual: false }],
    }))
  }

  const removeProveedor = (index: number) => {
    const removido = form.proveedores[index]
    if (removido.id) {
      setProveedoresEliminados((prev) => [...prev, removido.id!])
    }
    setForm((prev) => ({
      ...prev,
      proveedores: prev.proveedores.filter((_, i) => i !== index),
    }))
  }

  const handleCalcularPrecio = useCallback(() => {
    if (form.proveedores.length === 0 || !form.margen_deseado) return
    const menorPrecio = Math.min(...form.proveedores.map((p) => p.precio_costo || Infinity))
    if (menorPrecio === Infinity || menorPrecio <= 0) return
    // Redondeado como en la escala de precios: a $50 bajo $1.000 y a $100 desde $1.000
    const sugerido = redondearPrecio(calcularPrecioVentaSugerido(
      menorPrecio,
      form.margen_deseado,
      form.tiene_iva,
      form.iva_incluido,
      form.porcentaje_iva
    ))
    setPrecioSugerido(sugerido)
    handleChange('precio_venta', sugerido)
  }, [form])

  const handleCrearCategoria = async () => {
    if (!nuevaCategoriaNombre.trim()) return
    const { data, error } = await supabase
      .from('categorias_producto')
      .insert({ nombre: nuevaCategoriaNombre.trim() })
      .select('id, nombre')
      .single()
    if (error) {
      toast.error('No se pudo crear categoría', { description: error.message })
      return
    }
    setCategoriasList((prev) => [...prev, data])
    handleChange('categoria_id', data.id)
    setMostrarNuevaCategoria(false)
    setNuevaCategoriaNombre('')
    toast.success('Categoría creada')
  }

  const handleCrearUnidad = async () => {
    const nombre = nuevaUnidadNombre.trim()
    if (!nombre) return
    if (!unidadesList.includes(nombre)) {
      const { error } = await supabase
        .from('unidades_medida')
        .insert({ nombre, activo: true, orden: 9999 })
      if (error && !error.message.includes('duplicate')) {
        toast.error('No se pudo guardar la unidad', { description: error.message })
      }
      setUnidadesList((prev) => [...prev, nombre])
    }
    handleChange('unidad_medida_select', nombre)
    setMostrarNuevaUnidad(false)
    setNuevaUnidadNombre('')
  }

  const handleMoverStock = () => {
    if (moverCantidad <= 0) return
    if (moverDireccion === 'bodega_a_almacen') {
      if (moverCantidad > form.stock_bodega) {
        toast.error('No hay suficiente stock en Bodega para mover esa cantidad')
        return
      }
      setForm((prev) => ({
        ...prev,
        stock_bodega: prev.stock_bodega - moverCantidad,
        stock_almacen: prev.stock_almacen + moverCantidad,
      }))
    } else {
      if (moverCantidad > form.stock_almacen) {
        toast.error('No hay suficiente stock en Almacén para mover esa cantidad')
        return
      }
      setForm((prev) => ({
        ...prev,
        stock_almacen: prev.stock_almacen - moverCantidad,
        stock_bodega: prev.stock_bodega + moverCantidad,
      }))
    }
    setMoverCantidad(0)
    toast.success('Stock movido (recuerda guardar los cambios)')
  }

  // Datos para validar los precios por cantidad, con las mismas reglas que la base: el costo es el del proveedor marcado
  // como costo base o, si no hay, el menor (como el trigger de precio_costo_base)
  const costoManual = form.proveedores.find(p => p.esCostoBaseManual)
  const costoBaseTramos = costoManual
    ? costoManual.precio_costo
    : form.proveedores.length > 0 ? Math.min(...form.proveedores.map(p => p.precio_costo)) : 0
  const datosTramos = {
    precioVenta: form.precio_venta, costo: costoBaseTramos, tieneIva: form.tiene_iva, ivaIncluido: form.iva_incluido,
    porcentajeIva: form.porcentaje_iva
  }
  const datosTramosFraccion = datosFraccion(datosTramos, form.precio_por_unidad_medida ?? 0, form.cantidad_total_unidad ?? 0, form.medida_venta)
  const margenFraccion = margenResultante(
    { costo: datosTramosFraccion.costo ?? 0, tieneIva: form.tiene_iva, ivaIncluido: form.iva_incluido, porcentajeIva: form.porcentaje_iva },
    datosTramosFraccion.precioVenta) ?? margenDefault
  const quitarErrorTramos = () => setErrors(prev => {
    // El aviso del último intento de guardar deja de valer: el editor muestra los errores al día
    if (!prev.tramos && !prev.tramosFraccion) return prev
    const resto = { ...prev }
    delete resto.tramos
    delete resto.tramosFraccion
    return resto
  })
  const margenNormal = margenResultante(
    { costo: costoBaseTramos, tieneIva: form.tiene_iva, ivaIncluido: form.iva_incluido, porcentajeIva: form.porcentaje_iva },
    form.precio_venta) ?? margenDefault

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {}
    if (!form.nombre.trim()) newErrors.nombre = 'El nombre es obligatorio'
    if (form.precio_venta <= 0) newErrors.precio_venta = 'El precio debe ser mayor a 0'
    if (form.medida.trim() && !MEDIDA_REGEX.test(form.medida.trim())) {
      newErrors.medida = 'Escribe una sola medida, sin ";" (ej: 50, 3/4, 1-1/4, 2.5, 3/8x2)'
    }
    if (form.usa_peso && !(form.peso_unitario_g > 0)) newErrors.peso_unitario_g = 'Escribe el peso de una unidad, o desactiva el peso por unidad'
    if (puedeEditarTramos && usaCantidad) {
      const erroresCantidad = erroresTramos(tramos, datosTramos)
      if (tramos.length === 0) newErrors.tramos = 'Agrega al menos un precio por cantidad, o desactiva los precios por cantidad'
      else if (erroresCantidad.length > 0) newErrors.tramos = `Precios por cantidad: ${erroresCantidad[0]}`
    }
    if (puedeEditarTramos && usaCantidadFraccion && form.vender_por_fraccion) {
      const erroresFraccion = erroresTramos(tramosFraccion, datosTramosFraccion)
      if (tramosFraccion.length === 0) newErrors.tramosFraccion = 'Agrega al menos un precio por cantidad de la fracción, o desactívalos'
      else if (erroresFraccion.length > 0) newErrors.tramosFraccion = `Precios por cantidad de la fracción: ${erroresFraccion[0]}`
    }
    if (form.proveedores.length === 0) newErrors.proveedores = 'Debes agregar al menos un proveedor'
    form.proveedores.forEach((p, i) => {
      if (!p.proveedor_id) newErrors[`proveedor_${i}`] = 'Selecciona un proveedor'
      if (p.precio_costo <= 0) newErrors[`precio_${i}`] = 'El precio debe ser mayor a 0'
    })
    setErrors(newErrors)
    if (newErrors.tramos || newErrors.tramosFraccion) toast.error(newErrors.tramos ?? newErrors.tramosFraccion)
    return Object.keys(newErrors).length === 0
  }

  // Guarda los precios por cantidad (después del producto, porque se validan contra su precio y costo ya guardados).
  // Devuelve el error, si lo hubo; no hace nada si no cambiaron o quien guarda no es administrador.
  const guardarPreciosCantidad = async (productoId: string): Promise<string | null> => {
    const nuevos = usaCantidad ? ordenarTramos(tramos) : []
    const nuevosFraccion = usaCantidadFraccion && form.vender_por_fraccion ? ordenarTramos(tramosFraccion) : []
    if (!puedeEditarTramos || (JSON.stringify(nuevos) === JSON.stringify(ordenarTramos(preciosCantidad))
      && JSON.stringify(nuevosFraccion) === JSON.stringify(ordenarTramos(preciosFraccion)))) return null
    const limpios = (lista: TramoPrecio[]) => lista.map(t => ({ cantidad_minima: t.cantidad_minima, precio_unitario: t.precio_unitario }))
    const { error } = await supabase.rpc('guardar_precios_cantidad', {
      p_productos: [{ producto_id: productoId, tramos: limpios(nuevos), tramos_fraccion: limpios(nuevosFraccion) }],
      p_origen: 'producto',
    })
    return error ? error.message : null
  }

  // Ubicaciones del mapa: reemplaza las del producto; al terminar la revisión también confirma las que estaban por confirmar
  const guardarUbicaciones = async (productoId: string): Promise<string | null> => {
    if (!mapa) return null
    const { error } = await supabase.rpc('asignar_ubicaciones_producto', { p_producto_id: productoId, p_ubicaciones: ubicacionesElegidas, p_confirmar: revision })
    return error ? error.message : null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    if (revision && faltantes.length > 0) {
      const seguir = await confirmar({
        titulo: `Le ${faltantes.length === 1 ? 'falta un dato' : `faltan ${faltantes.length} datos`}`,
        mensaje: 'Lo ideal es completarlo antes de darlo por revisado. ¿Lo marcas como revisado de todas formas?',
        detalle: faltantes.map(f => ({ etiqueta: 'Falta', valor: f })),
        textoConfirmar: 'Sí, revisado',
      })
      if (!seguir) return
    }
    setIsSubmitting(true)
    try {
      const precioCostoBase = Math.min(...form.proveedores.map((p) => p.precio_costo))
      const margenCalculado = calcularMargenCalculado(
        precioCostoBase,
        form.precio_venta,
        form.tiene_iva,
        form.iva_incluido,
        form.porcentaje_iva
      )
      const unidadMedidaFinal = form.medida.trim()
        ? `${form.medida.trim().replace(/X/g, 'x')} ${form.unidad_medida_select}`.trim()
        : form.unidad_medida_select || null

      const datosProducto = {
        nombre: form.nombre,
        descripcion: form.descripcion || null,
        codigo: form.codigo.trim() || null,
        categoria_id: form.categoria_id === 'none' ? null : form.categoria_id,
        marca: form.marca || null,
        // Con mapa, el texto lo arma la base desde las ubicaciones elegidas (asignar_ubicaciones_producto)
        ubicacion: mapa ? textoUbicaciones(ubicacionesElegidas, indexar(mapa.ubicaciones)) : form.ubicacion || null,
        precio_venta: form.precio_venta,
        margen_calculado: margenCalculado,
        tiene_iva: form.tiene_iva,
        iva_incluido: form.iva_incluido,
        porcentaje_iva: form.porcentaje_iva,
        stock_bodega: form.stock_bodega,
        stock_almacen: form.stock_almacen,
        stock_minimo: form.stock_minimo,
        prioridad: form.prioridad,
        unidad_medida: unidadMedidaFinal,
        imagen_url: form.imagen_url || null,
        vender_por_fraccion: form.vender_por_fraccion,
        medida_venta: form.vender_por_fraccion ? form.medida_venta || null : null,
        cantidad_total_unidad: form.vender_por_fraccion ? form.cantidad_total_unidad : null,
        cantidad_minima_venta: form.vender_por_fraccion ? form.cantidad_minima_venta : null,
        precio_por_unidad_medida: form.vender_por_fraccion ? form.precio_por_unidad_medida : null,
        peso_unitario_g: form.usa_peso && form.peso_unitario_g > 0 ? form.peso_unitario_g : null,
        // Nota del movimiento de ajuste si el stock cambió al editar (guardar_producto)
        ...(contadoPorPeso.bodega || contadoPorPeso.almacen ? { nota_stock: 'Conteo por peso' } : {}),
      }

      // Proveedores tal como quedan en el formulario: los que ya tienen id se actualizan y los demás se crean.
      const proveedoresPayload = form.proveedores.map((p) => ({
        id: p.id ?? null,
        proveedor_id: p.proveedor_id,
        precio_costo: p.precio_costo,
        referencia_proveedor: p.referencia_proveedor || null,
        notas: p.notas || null,
        es_costo_base_manual: p.esCostoBaseManual,
      }))

      // El producto, sus proveedores y el movimiento de stock inicial se guardan en una sola transacción
      // (función guardar_producto): si algo falla, no queda nada a medio guardar.
      if (esEdicion) {
        // Un producto de familia que aún no se ha activado, se activa solo al editarlo por primera vez.
        // (Un producto normal que un admin desactivó a propósito NO se reactiva solo con esto.)
        // También se fuerza la activación si se llegó aquí desde "Activar producto" en Desactivados,
        // sin importar si el producto pertenece o no a una familia.
        const activarAlEditar = forzarActivacion || (!!producto.familia_id && !producto.activo)
        const { error: rpcError } = await supabase.rpc('guardar_producto', {
          p_producto_id: producto.id,
          p_datos: datosProducto,
          p_activar: activarAlEditar,
          p_proveedores: proveedoresPayload,
          p_proveedores_eliminados: proveedoresEliminados,
          p_empleado_id: empleadoId,
        })
        if (rpcError) throw rpcError

        // Un producto sin familia (por ejemplo, de alta rápida) queda en su familia y grupo al nombrarlo
        // "Familia - Característica", igual que al crearlo
        const partesEdicion = !producto.familia_id ? separarNombre(form.nombre) : null
        if (partesEdicion) {
          const { error: errorFamilia } = await supabase.rpc('mover_productos', {
            p_producto_ids: [producto.id],
            p_familia: partesEdicion.familia,
            p_caracteristica: partesEdicion.caracteristica,
          })
          if (errorFamilia) toast.error(`El producto se guardó, pero no quedó en su familia: ${errorFamilia.message}. Muévelo desde el inventario.`)
        }

        const errorUbicaciones = await guardarUbicaciones(producto.id)
        if (errorUbicaciones) toast.error('El producto se guardó, pero sus ubicaciones no', { description: errorUbicaciones })
        const errorTramos = await guardarPreciosCantidad(producto.id)
        if (errorTramos) {
          // El producto ya quedó guardado: se queda en el formulario para corregir los precios por cantidad
          toast.error('El producto se guardó, pero los precios por cantidad no: ' + errorTramos)
          router.refresh()
          return
        }

        if (revision) {
          const errorRevision = await marcarRevisados(supabase, [producto.id])
          if (errorRevision) toast.error('Se guardó, pero no quedó marcado como revisado', { description: errorRevision })
          else toast.success('Producto revisado', { description: 'Quedó al día con la fecha de hoy y tu nombre.' })
        } else {
          toast.success('Producto actualizado')
        }
        volver(rutaVolver, { refrescar: true })
        onSuccess?.()
      } else {
        const { data: nuevoId, error: rpcError } = await supabase.rpc('guardar_producto', {
          p_datos: datosProducto,
          p_activar: true,
          p_proveedores: proveedoresPayload,
          p_empleado_id: empleadoId,
        })
        if (rpcError) throw rpcError

        const errorUbicacionesNuevo = nuevoId ? await guardarUbicaciones(nuevoId) : null
        if (errorUbicacionesNuevo) toast.error('El producto se creó, pero sus ubicaciones no', { description: errorUbicacionesNuevo })
        const errorTramos = nuevoId ? await guardarPreciosCantidad(nuevoId) : null
        if (errorTramos) {
          toast.error(`El producto se creó, pero los precios por cantidad no: ${errorTramos}. Edítalo para agregarlos.`)
        }
        // El producto queda en su familia y grupo de medidas según el nombre ("Familia - Característica"); si la familia
        // no existe, se crea. Sin " - " en el nombre queda en "Sin familia" y se puede mover desde el inventario.
        const partes = separarNombre(form.nombre)
        if (nuevoId && partes) {
          const { error: errorFamilia } = await supabase.rpc('mover_productos', {
            p_producto_ids: [nuevoId],
            p_familia: partes.familia,
            p_caracteristica: partes.caracteristica,
          })
          if (errorFamilia) toast.error(`El producto se creó, pero no quedó en su familia: ${errorFamilia.message}. Muévelo desde el inventario.`)
        }
        const errorAlCrear = nuevoId && alCrear ? await alCrear(nuevoId) : null
        if (errorAlCrear) toast.error(errorAlCrear)
        toast.success('Producto creado')
        router.refresh()
        if (!isSheet) volver(rutaVolver, { refrescar: true })
        onSuccess?.()
      }
    } catch (err: any) {
      if (err.code === '23505' && err.message?.includes('idx_productos_unicos_nombre_marca_medida')) {
        toast.error('Ya existe un producto activo con el mismo Nombre, Marca y Medida.')
      } else {
        toast.error('No se pudo guardar', { description: err.message })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDesactivar = async () => {
    if (!producto) return
    const confirmado = await confirmar({ titulo: `¿Desactivar "${producto.nombre}"?`, mensaje: 'Ya no aparecerá en el inventario activo ni en Ventas. Puedes activarlo de nuevo desde Desactivados.', tono: 'peligro', textoConfirmar: 'Desactivar' })
    if (!confirmado) return
    setIsDesactivando(true)
    const { error } = await supabase.from('productos').update({ activo: false }).eq('id', producto.id)
    setIsDesactivando(false)
    if (error) {
      toast.error('No se pudo desactivar', { description: error.message })
      return
    }
    toast.success('Producto desactivado')
    volver(rutaVolver, { refrescar: true })
  }

  const pendientes = revision && faltantes.length > 0 && (
    <details className="rounded-xl bg-aviso/10 px-3">
      <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-aviso">
        {faltantes.length === 1 ? '1 dato pendiente' : `${faltantes.length} datos pendientes`}
      </summary>
      <ul className="list-disc space-y-1 pb-3 pl-5 text-sm text-tinta marker:text-aviso">
        {faltantes.map(dato => <li key={dato}>{dato}</li>)}
      </ul>
    </details>
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {revision && (
        <div className="space-y-2 rounded-2xl bg-superficie p-4 text-[15px] text-tinta">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <CheckCheck className="size-5 text-enlace" aria-hidden />Revisión del producto
          </h2>
          <p className="text-suave">Compara cada sección con el producto real. Al final, toca «Revisado» para guardar los cambios.</p>
          {pendientes}
        </div>
      )}
      {fijo && contexto && (
        <div className="rounded-[14px] bg-[color-mix(in_oklab,var(--enlace)_12%,transparent)] px-4 py-3 text-[15px] text-suave">
          Se creará en <span className="font-semibold text-tinta">{contexto.categoria}</span> › familia{' '}
          <span className="font-semibold text-tinta">{contexto.familia}</span> › grupo{' '}
          <span className="font-semibold text-tinta">{contexto.caracteristica}</span> ({contexto.marca}). Escribe la medida y los
          demás datos.
        </div>
      )}
      <section className="space-y-4 rounded-2xl bg-superficie p-4">
      <h3 className="text-lg font-bold text-tinta">Datos del producto</h3>
      {/* Foto: se ve como quedará en todas partes */}
      <div className="flex items-center gap-3">
        <MiniaturaProducto url={form.imagen_url || null} nombre={form.nombre} tam="lg" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <CampoImagen etiqueta="Foto" carpeta="productos" vistaPrevia={false} enlaceDeRespaldo={false}
            valor={imagen} onCambio={v => { setImagen(v); handleChange('imagen_url', imagenVisible(v)) }}
            claseCampo={INPUT_CLS} claseEtiqueta={LABEL_CLS} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="nombre" className={LABEL_CLS}>Nombre del producto *</Label>
          <Input id="nombre" className={INPUT_CLS} value={form.nombre} readOnly={fijo} onChange={(e) => handleChange('nombre', e.target.value)} />
          {errors.nombre && <p className="text-xs text-sale">{errors.nombre}</p>}
          {(!esEdicion || !producto?.familia_id) && !fijo && (
            <p className="text-xs text-steel-500">
              {separarNombre(form.nombre)
                ? `Quedará en la familia "${separarNombre(form.nombre)!.familia}", grupo "${separarNombre(form.nombre)!.caracteristica}".`
                : 'Escribe "Familia - Característica" (ej. Codo - PVC Presion) para que quede en su familia y grupo de medidas.'}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="codigo" className={LABEL_CLS}>Código</Label>
          <Input
            id="codigo"
            className={INPUT_CLS}
            value={form.codigo}
            onChange={(e) => handleChange('codigo', e.target.value)}
            placeholder="Automático"
          />
          {!esEdicion && !form.codigo.trim() && (
            <p className="text-xs text-steel-500">Se asigna solo al guardar: 3 letras y un número (ej. COD-0012).</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="marca" className={LABEL_CLS}>Marca</Label>
          <Input id="marca" className={INPUT_CLS} value={form.marca} readOnly={fijo} onChange={(e) => handleChange('marca', e.target.value)} />
        </div>
        {mapa ? (
          <div className="space-y-2 md:col-span-2">
            <span className={LABEL_CLS}>Ubicación</span>
            <SelectorUbicaciones datos={mapa} elegidas={ubicacionesElegidas} onCambio={setUbicacionesElegidas} />
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="ubicacion" className={LABEL_CLS}>Ubicación</Label>
            <Input
              id="ubicacion"
              className={INPUT_CLS}
              value={form.ubicacion}
              onChange={(e) => handleChange('ubicacion', e.target.value)}
              placeholder="Ej: Pasillo 3, Estante B"
            />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="categoria_id" className={LABEL_CLS}>Categoría</Label>
          {!fijo && <Button type="button" variant="ghost" size="sm" className="text-brand-yellow hover:bg-brand-yellow/10 hover:text-brand-yellow" onClick={() => setMostrarNuevaCategoria(!mostrarNuevaCategoria)}>
            <Plus className="mr-1 h-4 w-4" />
            Nueva categoría
          </Button>}
        </div>
        {fijo ? (
          <Input id="categoria_id" className={INPUT_CLS} value={contexto?.categoria ?? ""} readOnly />
        ) : mostrarNuevaCategoria ? (
          <div className="flex gap-2">
            <Input
              placeholder="Nombre de la nueva categoría"
              className={INPUT_CLS}
              value={nuevaCategoriaNombre}
              onChange={(e) => setNuevaCategoriaNombre(e.target.value)}
            />
            <Button type="button" className="bg-brand-yellow font-bold text-steel-900 hover:brightness-105" onClick={handleCrearCategoria} size="sm">Guardar</Button>
            <Button type="button" variant="outline" className="border-linea bg-transparent text-tinta hover:bg-velo/5 hover:text-tinta" onClick={() => setMostrarNuevaCategoria(false)} size="sm">Cancelar</Button>
          </div>
        ) : (
          <Select
            items={[
              { value: 'none', label: 'Sin categoría' },
              ...categoriasList.map((cat) => ({ value: cat.id, label: cat.nombre })),
            ]}
            onValueChange={(v) => handleChange('categoria_id', v)}
            value={form.categoria_id}
          >
            <SelectTrigger aria-label="Categoría" className="h-12 w-full border-linea bg-superficie-2 text-[16px] text-tinta">
              <SelectValue placeholder="Selecciona una categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin categoría</SelectItem>
              {categoriasList.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>{cat.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="space-y-2">
        <Label className={LABEL_CLS}>Medida</Label>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <Input
              value={form.medida}
              className={INPUT_CLS}
              onChange={(e) => handleChange('medida', e.target.value)}
              placeholder="Ej: 50 o 1/2"
            />
            {errors.medida && <p className="text-xs text-sale">{errors.medida}</p>}
          </div>
          <div>
            {mostrarNuevaUnidad ? (
              <div className="flex gap-2">
                <Input
                  placeholder="Nueva unidad"
                  className={INPUT_CLS}
                  value={nuevaUnidadNombre}
                  onChange={(e) => setNuevaUnidadNombre(e.target.value)}
                />
                <Button type="button" className="bg-brand-yellow font-bold text-steel-900 hover:brightness-105" onClick={handleCrearUnidad} size="sm">Guardar</Button>
                <Button type="button" variant="outline" className="border-linea bg-transparent text-tinta hover:bg-velo/5 hover:text-tinta" onClick={() => setMostrarNuevaUnidad(false)} size="sm">Cancelar</Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Select
                  items={unidadesList.map((u) => ({ value: u, label: u }))}
                  onValueChange={(v) => v && handleChange('unidad_medida_select', v)}
                  value={form.unidad_medida_select}
                >
                  <SelectTrigger aria-label="Unidad de medida" className="h-12 w-full border-linea bg-superficie-2 text-[16px] text-tinta">
                    <SelectValue placeholder="Unidad de medida" />
                  </SelectTrigger>
                  <SelectContent>
                    {unidadesList.map((u) => (
                      <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" size="sm" className="border-linea bg-transparent text-tinta hover:bg-velo/5 hover:text-tinta" aria-label="Crear unidad de medida" onClick={() => setMostrarNuevaUnidad(true)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="descripcion" className={LABEL_CLS}>Descripción</Label>
        <Textarea id="descripcion" className={INPUT_CLS} value={form.descripcion} onChange={(e) => handleChange('descripcion', e.target.value)} rows={2} />
      </div>
      </section>

      <div className="space-y-4 rounded-2xl bg-superficie p-4">
        <h3 className="text-lg font-bold text-tinta">Configuración de IVA</h3>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch id="tiene_iva" checked={form.tiene_iva} onCheckedChange={(v) => handleChange('tiene_iva', v)} />
            <Label htmlFor="tiene_iva" className="text-sm text-tinta">¿Aplica IVA?</Label>
          </div>
          {form.tiene_iva && (
            <div className="flex items-center gap-2">
              <Switch id="iva_incluido" checked={form.iva_incluido} onCheckedChange={(v) => handleChange('iva_incluido', v)} />
              <Label htmlFor="iva_incluido" className="text-sm text-tinta">IVA incluido en el costo</Label>
            </div>
          )}
        </div>
        {form.tiene_iva && (
          <div className="w-32">
            <Label htmlFor="porcentaje_iva" className={LABEL_CLS}>% IVA</Label>
            <Input
              id="porcentaje_iva"
              type="number"
              step="0.01"
              className={INPUT_CLS}
              value={form.porcentaje_iva || ''}
              onFocus={e => e.target.select()}
              onChange={(e) => handleChange('porcentaje_iva', parseFloat(e.target.value))}
            />
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-2xl bg-superficie p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-tinta">Proveedores y Precios de Costo *</h3>
          <Button type="button" variant="outline" size="sm" className="border-brand-yellow/60 bg-transparent font-semibold text-brand-yellow hover:bg-brand-yellow/10 hover:text-brand-yellow" onClick={addProveedor}>
            <Plus className="mr-1 h-4 w-4" />
            Agregar proveedor
          </Button>
        </div>
        {errors.proveedores && <p className="text-xs text-sale">{errors.proveedores}</p>}
        {form.proveedores.map((proveedor, index) => (
          <div key={proveedor.id ?? index} className="grid grid-cols-1 items-end gap-3 border-b border-linea pb-3 last:border-0 md:grid-cols-12">
            <div className="space-y-1 md:col-span-4">
              <Label className={LABEL_CLS}>Proveedor</Label>
              <Select
                items={proveedores.map((p) => ({ value: p.id, label: p.nombre }))}
                onValueChange={(v) => v && handleProveedorChange(index, 'proveedor_id', v)}
                value={proveedor.proveedor_id}
              >
                <SelectTrigger aria-label="Proveedor" className="h-12 w-full border-linea bg-superficie-2 text-[16px] text-tinta">
                  <SelectValue placeholder="Selecciona proveedor" />
                </SelectTrigger>
                <SelectContent>
                  {proveedores.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors[`proveedor_${index}`] && <p className="text-xs text-sale">{errors[`proveedor_${index}`]}</p>}
            </div>
            <div className="space-y-1 md:col-span-3">
              <Label className={LABEL_CLS}>Precio de costo</Label>
              <Input
                type="number"
                step="0.01"
                className={INPUT_CLS}
                aria-label="Precio de costo" value={proveedor.precio_costo || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => handleProveedorChange(index, 'precio_costo', parseFloat(e.target.value) || 0)}
              />
              {errors[`precio_${index}`] && <p className="text-xs text-sale">{errors[`precio_${index}`]}</p>}
            </div>
            <div className="space-y-1 md:col-span-4">
              <Label className={LABEL_CLS}>Referencia del proveedor</Label>
              <Input
                className={INPUT_CLS}
                value={proveedor.referencia_proveedor}
                onChange={(e) => handleProveedorChange(index, 'referencia_proveedor', e.target.value)}
                placeholder="Código interno del proveedor"
              />
            </div>
            <div className="flex justify-end md:col-span-1">
              {form.proveedores.length > 1 && (
                <Button type="button" variant="ghost" size="icon-sm" className="text-steel-300 hover:text-sale" aria-label="Quitar proveedor" onClick={() => removeProveedor(index)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            {form.proveedores.length > 1 && (
              <label className="flex cursor-pointer items-center gap-2 md:col-span-12">
                <input
                  type="checkbox"
                  checked={proveedor.esCostoBaseManual}
                  onChange={() => handleSeleccionarCostoBase(index)}
                  className="size-4 rounded border-linea-fuerte accent-brand-yellow"
                />
                <span className="text-xs text-steel-300">Usar el precio de este proveedor como costo base (en vez del más bajo automático)</span>
              </label>
            )}
          </div>
        ))}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label className={LABEL_CLS}>Margen deseado %</Label>
            <Input
              type="number"
              aria-label="Margen deseado %" step="0.1"
              className={INPUT_CLS}
              disabled={!puedeCambiarPrecio}
              value={form.margen_deseado || ''}
              onChange={(e) => handleChange('margen_deseado', parseFloat(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="precio_venta" className={LABEL_CLS}>Precio de venta *</Label>
            <Input
              id="precio_venta"
              type="number"
              step="0.01"
              className={INPUT_CLS}
              disabled={!puedeCambiarPrecio}
              value={form.precio_venta || ''}
              onChange={(e) => handleChange('precio_venta', parseFloat(e.target.value) || 0)}
            />
            {errors.precio_venta && <p className="text-xs text-sale">{errors.precio_venta}</p>}
          </div>
        </div>
        {puedeCambiarPrecio ? (
          <Button type="button" variant="outline" onClick={handleCalcularPrecio} className="w-full border-linea bg-superficie-2 text-tinta hover:bg-velo/5 hover:text-tinta md:w-auto">
            Calcular precio sugerido
          </Button>
        ) : (
          <p className="text-xs text-steel-300">Solo un administrador puede cambiar el precio de venta.</p>
        )}
        {precioSugerido !== null && (
          <p className="text-xs text-steel-300">
            Precio sugerido: <span className="font-display font-bold text-brand-yellow">${precioSugerido.toLocaleString('es-CO')}</span>
            <span className="text-steel-500"> (redondeado a $50 bajo $1.000 y a $100 desde $1.000)</span>
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-2xl bg-superficie p-4">
        <h3 className="text-lg font-bold text-tinta">Stock</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {!esEdicion && nuevoInicial?.stockDesdeRecepcion ? (
            <p className="text-sm text-steel-300 md:col-span-2">
              El stock no se escribe aquí: lo que se contó en la recepción entra al inventario cuando el producto queda asociado al renglón.
            </p>
          ) : (<>
          <div className="space-y-2">
            <Label htmlFor="stock_bodega" className={LABEL_CLS}>Stock Bodega</Label>
            <Input
              id="stock_bodega"
              type="number"
              className={INPUT_CLS}
              value={form.stock_bodega || ''}
              onFocus={e => e.target.select()}
              onChange={(e) => handleChange('stock_bodega', parseInt(e.target.value) || 0)}
            />
            {form.usa_peso && form.peso_unitario_g > 0 && (
              <ContarPorPeso id="contar-bodega" pesoUnitario={form.peso_unitario_g} stockActual={form.stock_bodega}
                lugar="bodega" onUsar={(n) => { handleChange('stock_bodega', n); setContadoPorPeso(c => ({ ...c, bodega: true })); toast.info(`Stock de bodega: ${n}. Guarda el producto para que quede en el inventario.`) }} />
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="stock_almacen" className={LABEL_CLS}>Stock Almacén</Label>
            <Input
              id="stock_almacen"
              type="number"
              className={INPUT_CLS}
              value={form.stock_almacen || ''}
              onFocus={e => e.target.select()}
              onChange={(e) => handleChange('stock_almacen', parseInt(e.target.value) || 0)}
            />
            {form.usa_peso && form.peso_unitario_g > 0 && (
              <ContarPorPeso id="contar-almacen" pesoUnitario={form.peso_unitario_g} stockActual={form.stock_almacen}
                lugar="almacén" onUsar={(n) => { handleChange('stock_almacen', n); setContadoPorPeso(c => ({ ...c, almacen: true })); toast.info(`Stock de almacén: ${n}. Guarda el producto para que quede en el inventario.`) }} />
            )}
          </div>
          </>)}
          <div className="space-y-2">
            <Label htmlFor="stock_minimo" className={LABEL_CLS}>Stock mínimo *</Label>
            <Input
              id="stock_minimo"
              type="number"
              className={INPUT_CLS}
              value={form.stock_minimo || ''}
              onFocus={e => e.target.select()}
              onChange={(e) => handleChange('stock_minimo', parseInt(e.target.value) || 0)}
            />
          </div>
        </div>

        {esEdicion && (
          <div className="space-y-2 rounded-xl bg-superficie-2 p-3">
            <Label className="text-xs text-steel-300">Mover stock entre Bodega y Almacén</Label>
            <div className="flex flex-wrap items-end gap-2">
              <Select
                items={[
                  { value: 'bodega_a_almacen', label: 'Bodega → Almacén' },
                  { value: 'almacen_a_bodega', label: 'Almacén → Bodega' },
                ]}
                onValueChange={(v) => v && setMoverDireccion(v as typeof moverDireccion)}
                value={moverDireccion}
              >
                <SelectTrigger aria-label="Dirección del traslado" className="w-48 border-linea bg-superficie text-tinta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bodega_a_almacen">Bodega → Almacén</SelectItem>
                  <SelectItem value="almacen_a_bodega">Almacén → Bodega</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                className="w-28 border-linea bg-superficie text-tinta"
                value={moverCantidad || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => setMoverCantidad(parseInt(e.target.value) || 0)}
                placeholder="Cantidad"
              />
              <Button type="button" variant="outline" size="sm" className="border-linea bg-transparent text-tinta hover:bg-velo/5 hover:text-tinta" onClick={handleMoverStock}>
                <ArrowLeftRight className="mr-1 h-4 w-4" />
                Mover
              </Button>
            </div>
          </div>
        )}
      </div>

      <section className="space-y-3 rounded-2xl bg-superficie p-4">
      <h3 className="text-lg font-bold text-tinta">Prioridad de pedido</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="prioridad" className={LABEL_CLS}>Prioridad (1-5)</Label>
          <Select
            items={[
              { value: '1', label: '1 - Crítico' },
              { value: '2', label: '2 - Alta' },
              { value: '3', label: '3 - Media' },
              { value: '4', label: '4 - Baja' },
              { value: '5', label: '5 - Mínima' },
            ]}
            onValueChange={(v) => v && handleChange('prioridad', parseInt(v))}
            value={String(form.prioridad)}
          >
            <SelectTrigger aria-label="Prioridad" className="h-12 w-full border-linea bg-superficie-2 text-[16px] text-tinta">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1 - Crítico</SelectItem>
              <SelectItem value="2">2 - Alta</SelectItem>
              <SelectItem value="3">3 - Media</SelectItem>
              <SelectItem value="4">4 - Baja</SelectItem>
              <SelectItem value="5">5 - Mínima</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      </section>

      <div className="space-y-4 rounded-2xl bg-superficie p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-tinta">Venta por fracción</h3>
          <div className="flex items-center gap-2">
            <Switch
              id="vender_por_fraccion"
              checked={form.vender_por_fraccion}
              // Activarla exige poner un precio por fracción, que solo cambia un administrador; apagarla sí se puede
              disabled={!form.vender_por_fraccion && !puedeCambiarPrecio}
              onCheckedChange={(v) => handleChange('vender_por_fraccion', v)}
            />
            <Label htmlFor="vender_por_fraccion" className={`text-sm font-semibold ${form.vender_por_fraccion ? 'text-brand-yellow' : 'text-steel-300'}`}>
              {form.vender_por_fraccion ? 'Habilitado' : 'Deshabilitado'}
            </Label>
          </div>
        </div>

        {form.vender_por_fraccion && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="medida_venta" className={LABEL_CLS}>Unidad de venta</Label>
              <Input
                id="medida_venta"
                className={INPUT_CLS}
                value={form.medida_venta}
                onChange={(e) => handleChange('medida_venta', e.target.value)}
                placeholder="Ej: metro, kg, litro"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cantidad_total_unidad" className={LABEL_CLS}>Cantidad total por unidad completa</Label>
              <Input
                id="cantidad_total_unidad"
                type="number"
                step="0.01"
                className={INPUT_CLS}
                value={form.cantidad_total_unidad || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => handleChange('cantidad_total_unidad', parseFloat(e.target.value) || 0)}
                placeholder="Ej. 6 para un tubo de 6 m"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cantidad_minima_venta" className={LABEL_CLS}>Cantidad mínima de venta</Label>
              <Input
                id="cantidad_minima_venta"
                type="number"
                step="0.01"
                className={INPUT_CLS}
                value={form.cantidad_minima_venta || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => handleChange('cantidad_minima_venta', parseFloat(e.target.value) || 0)}
                placeholder="Ej: 0.5"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="precio_por_unidad_medida" className={LABEL_CLS}>Precio por {form.medida_venta || 'unidad de medida'}</Label>
              <Input
                id="precio_por_unidad_medida"
                type="number"
                step="0.01"
                className={INPUT_CLS}
                disabled={!puedeCambiarPrecio}
                value={form.precio_por_unidad_medida || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => handleChange('precio_por_unidad_medida', parseFloat(e.target.value) || 0)}
                placeholder="Ej. 4500"
              />
            </div>
          </div>
        )}

        {form.vender_por_fraccion && (
          <p className="text-xs text-suave">
            Se vende de las dos formas: la unidad completa con su precio de venta, o por {form.medida_venta || 'fracción'} con este precio.
          </p>
        )}

        {form.vender_por_fraccion && (puedeEditarTramos ? (
          <div className="space-y-3 border-t border-linea pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-tinta">Precio por cantidad de {enPlural(form.medida_venta || 'fracción')}</h4>
                <p className="text-xs text-suave">Quien lleva varios {enPlural(form.medida_venta || 'fracción')} paga menos por cada uno, sin tener que llevar la unidad completa.</p>
              </div>
              <Switch id="usa_cantidad_fraccion" aria-label="Precios por cantidad de la fracción" checked={usaCantidadFraccion}
                onCheckedChange={v => { setUsaCantidadFraccion(v); quitarErrorTramos() }} />
            </div>
            {usaCantidadFraccion && (
              <EditorTramos id="tramos-fraccion" inicial={tramosFraccion} datos={datosTramosFraccion} margenNormal={margenFraccion}
                onChange={t => { setTramosFraccion(t); quitarErrorTramos() }} />
            )}
            {errors.tramosFraccion && <p className="text-xs text-sale">{errors.tramosFraccion}</p>}
          </div>
        ) : preciosFraccion.length > 0 && (
          <ListaPreciosCantidad tramos={preciosFraccion} precioVenta={form.precio_por_unidad_medida ?? 0} medida={form.medida_venta} />
        ))}
      </div>

      {(puedeEditarTramos || preciosCantidad.length > 0) && (
        <div className="space-y-4 rounded-2xl bg-superficie p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-tinta">Precios por cantidad</h3>
              <p className="text-xs text-steel-500">{form.vender_por_fraccion ? 'Desde cierta cantidad de unidades completas, cada una vale menos.' : 'Desde cierta cantidad, cada unidad vale menos: un precio por paquete.'} Hasta 5.</p>
            </div>
            {puedeEditarTramos && (
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  id="usa_cantidad"
                  checked={usaCantidad}
                  onCheckedChange={(v) => setUsaCantidad(v)}
                />
                <Label htmlFor="usa_cantidad" className={`text-sm font-semibold ${usaCantidad ? 'text-brand-yellow' : 'text-steel-300'}`}>
                  {usaCantidad ? 'Habilitado' : 'Deshabilitado'}
                </Label>
              </div>
            )}
          </div>

          {puedeEditarTramos ? (
            <>
              {usaCantidad && form.vender_por_fraccion && (
                <h4 className="text-sm font-semibold text-suave">Unidades completas</h4>
              )}
              {usaCantidad && (
                <EditorTramos id="tramos" inicial={tramos} datos={datosTramos} margenNormal={margenNormal}
                  onChange={t => { setTramos(t); quitarErrorTramos() }} />
              )}
            </>
          ) : (
            <>
              {preciosCantidad.length > 0 && <ListaPreciosCantidad tramos={preciosCantidad} precioVenta={form.precio_venta} />}
              <p className="text-xs text-steel-500">Solo un administrador cambia los precios por cantidad.</p>
            </>
          )}
          {errors.tramos && <p className="text-xs text-sale">{errors.tramos}</p>}
        </div>
      )}

      <div className="space-y-4 rounded-2xl bg-superficie p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-tinta">Peso por unidad</h3>
            <p className="text-xs text-steel-500">Para contar pesando: en la venta muestra cuánto pesar y en el stock permite contar por peso.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Switch
              id="usa_peso"
              checked={form.usa_peso}
              onCheckedChange={(v) => handleChange('usa_peso', v)}
            />
            <Label htmlFor="usa_peso" className={`text-sm font-semibold ${form.usa_peso ? 'text-brand-yellow' : 'text-steel-300'}`}>
              {form.usa_peso ? 'Habilitado' : 'Deshabilitado'}
            </Label>
          </div>
        </div>

        {form.usa_peso && (
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="peso_unitario_g" className={LABEL_CLS}>Peso de una unidad (g)</Label>
              <Input
                id="peso_unitario_g"
                type="number"
                inputMode="decimal"
                step="0.001"
                min={0}
                className={INPUT_CLS}
                value={form.peso_unitario_g || ''}
                onFocus={e => e.target.select()}
                onChange={(e) => handleChange('peso_unitario_g', parseFloat(e.target.value) || 0)}
                placeholder="Ej: 2.35"
              />
              {errors.peso_unitario_g && <p className="text-xs text-sale">{errors.peso_unitario_g}</p>}
            </div>
            <CalculadoraPesoUnitario onUsar={(peso) => handleChange('peso_unitario_g', peso)} />
          </div>
        )}
      </div>

      {revision ? (
        // En la revisión el botón no flota: se llega a él después de pasar por todas las secciones
        <section className="space-y-3 rounded-2xl bg-superficie p-4">
          <h3 className="text-lg font-bold text-tinta">Terminar la revisión</h3>
          {pendientes || (
            <p className="flex gap-2 text-[15px] text-entra">
              <CheckCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>Tiene todos los datos. Si todo coincide con el producto real, toca «Revisado».</span>
            </p>
          )}
          <Button type="submit" disabled={isSubmitting} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
            <CheckCheck className="mr-2 size-5" aria-hidden />
            {isSubmitting ? 'Guardando...' : 'Revisado'}
          </Button>
          <p className="text-sm text-suave">Guarda lo que cambiaste y deja el producto revisado hoy, a tu nombre.</p>
        </section>
      ) : (
      <div className="sticky bottom-[var(--abajo-nav,0px)] z-10 -mx-4 bg-gradient-to-t from-fondo via-fondo/95 to-transparent px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5 lg:static lg:mx-0 lg:bg-none lg:p-0">
<Button type="submit" disabled={isSubmitting} className="h-14 w-full rounded-xl bg-accion text-lg font-bold text-sobre-accion hover:bg-accion hover:brightness-105">
        {isSubmitting ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear producto'}
      </Button>
</div>
      )}

      {esEdicion && esAdmin(rol) && !revision && (
        <button
          type="button"
          disabled={isDesactivando}
          onClick={handleDesactivar}
          className={buttonVariants({ variant: 'outline', className: 'h-12 w-full border-brand-red/30 bg-brand-red/15 text-sale hover:bg-brand-red/25 hover:text-sale' })}
        >
          {isDesactivando ? 'Desactivando...' : 'Desactivar producto'}
        </button>
      )}
    </form>
  )
}