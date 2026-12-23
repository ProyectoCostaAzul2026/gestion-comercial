export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      cobros_mostrador: {
        Row: {
          ambiente: string | null
          confirmado_en: string | null
          confirmado_por: string | null
          creado_en: string
          creado_por: string
          estado: string
          id: string
          medio: string | null
          metodo: string | null
          monto: number
          nota: string | null
          referencia: string
          tipo: string
          transaccion: string | null
          vence_en: string
          venta_id: string | null
        }
        Insert: {
          ambiente?: string | null
          confirmado_en?: string | null
          confirmado_por?: string | null
          creado_en?: string
          creado_por?: string
          estado?: string
          id?: string
          medio?: string | null
          metodo?: string | null
          monto: number
          nota?: string | null
          referencia: string
          tipo: string
          transaccion?: string | null
          vence_en: string
          venta_id?: string | null
        }
        Update: {
          ambiente?: string | null
          confirmado_en?: string | null
          confirmado_por?: string | null
          creado_en?: string
          creado_por?: string
          estado?: string
          id?: string
          medio?: string | null
          metodo?: string | null
          monto?: number
          nota?: string | null
          referencia?: string
          tipo?: string
          transaccion?: string | null
          vence_en?: string
          venta_id?: string | null
        }
        Relationships: []
      }
      duplicados_llaves: {
        Row: {
          cantidad: number
          cantidad_devuelta: number
          cliente_id: string | null
          cliente_nombre: string | null
          cliente_telefono: string | null
          created_at: string
          estado: string
          hecha_por: string | null
          id: string
          nombre_modelo: string
          notas: string | null
          numero: number
          producto_id: string
          registrado_por: string | null
          venta_id: string | null
          venta_item_id: string | null
        }
        Insert: {
          cantidad?: number
          cantidad_devuelta?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          estado?: string
          hecha_por?: string | null
          id?: string
          nombre_modelo: string
          notas?: string | null
          numero?: number
          producto_id: string
          registrado_por?: string | null
          venta_id?: string | null
          venta_item_id?: string | null
        }
        Update: {
          cantidad?: number
          cantidad_devuelta?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          estado?: string
          hecha_por?: string | null
          id?: string
          nombre_modelo?: string
          notas?: string | null
          numero?: number
          producto_id?: string
          registrado_por?: string | null
          venta_id?: string | null
          venta_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "duplicados_llaves_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_hecha_por_fkey"
            columns: ["hecha_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_venta_item_id_fkey"
            columns: ["venta_item_id"]
            isOneToOne: false
            referencedRelation: "venta_items"
            referencedColumns: ["id"]
          },
        ]
      }
      duplicados_llaves_pasos: {
        Row: {
          cantidad: number
          costo_unitario: number
          created_at: string
          duplicado_id: string
          hecho_por: string | null
          id: string
          medio: string | null
          monto: number
          nota: string | null
          producto_id: string | null
          registrado_por: string | null
          tipo: string
        }
        Insert: {
          cantidad?: number
          costo_unitario?: number
          created_at?: string
          duplicado_id: string
          hecho_por?: string | null
          id?: string
          medio?: string | null
          monto?: number
          nota?: string | null
          producto_id?: string | null
          registrado_por?: string | null
          tipo: string
        }
        Update: {
          cantidad?: number
          costo_unitario?: number
          created_at?: string
          duplicado_id?: string
          hecho_por?: string | null
          id?: string
          medio?: string | null
          monto?: number
          nota?: string | null
          producto_id?: string | null
          registrado_por?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "duplicados_llaves_pasos_duplicado_id_fkey"
            columns: ["duplicado_id"]
            isOneToOne: false
            referencedRelation: "duplicados_llaves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_pasos_hecho_por_fkey"
            columns: ["hecho_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_pasos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicados_llaves_pasos_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_conexion: {
        Row: {
          actualizado_en: string
          actualizado_por: string | null
          avisos_activo: boolean
          conectado: boolean
          id: boolean
          telefono_id: string | null
        }
        Insert: {
          actualizado_en?: string
          actualizado_por?: string | null
          avisos_activo?: boolean
          conectado?: boolean
          id?: boolean
          telefono_id?: string | null
        }
        Update: {
          actualizado_en?: string
          actualizado_por?: string | null
          avisos_activo?: boolean
          conectado?: boolean
          id?: boolean
          telefono_id?: string | null
        }
        Relationships: []
      }
      asistente_config: {
        Row: {
          activo: boolean
          actualizado_en: string
          actualizado_por: string | null
          atencion_desde: string
          atencion_hasta: string
          dias_atencion: number[]
          horas_con_persona: number
          ia_activa: boolean
          ia_presupuesto_usd: number
          id: boolean
          limite_dia: number
          mensaje_fuera_horario: string | null
          opciones: Json
          palabras_asesor: string[]
          saludo: string | null
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          actualizado_por?: string | null
          atencion_desde?: string
          atencion_hasta?: string
          dias_atencion?: number[]
          horas_con_persona?: number
          ia_activa?: boolean
          ia_presupuesto_usd?: number
          id?: boolean
          limite_dia?: number
          mensaje_fuera_horario?: string | null
          opciones?: Json
          palabras_asesor?: string[]
          saludo?: string | null
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          actualizado_por?: string | null
          atencion_desde?: string
          atencion_hasta?: string
          dias_atencion?: number[]
          horas_con_persona?: number
          ia_activa?: boolean
          ia_presupuesto_usd?: number
          id?: boolean
          limite_dia?: number
          mensaje_fuera_horario?: string | null
          opciones?: Json
          palabras_asesor?: string[]
          saludo?: string | null
        }
        Relationships: []
      }
      asistente_ia_uso: {
        Row: {
          costo_usd: number
          creado_en: string
          id: number
          llamadas: number
          modelo: string
          origen: string
          resultado: string
          tokens_cache_escritura: number
          tokens_cache_lectura: number
          tokens_entrada: number
          tokens_salida: number
        }
        Insert: {
          costo_usd?: number
          creado_en?: string
          id?: never
          llamadas?: number
          modelo: string
          origen: string
          resultado: string
          tokens_cache_escritura?: number
          tokens_cache_lectura?: number
          tokens_entrada?: number
          tokens_salida?: number
        }
        Update: {
          costo_usd?: number
          creado_en?: string
          id?: never
          llamadas?: number
          modelo?: string
          origen?: string
          resultado?: string
          tokens_cache_escritura?: number
          tokens_cache_lectura?: number
          tokens_entrada?: number
          tokens_salida?: number
        }
        Relationships: []
      }
      correo_config: {
        Row: {
          activo: boolean
          actualizado_en: string
          actualizado_por: string | null
          enviar_facturas: boolean
          id: boolean
          puerto: number
          remitente_nombre: string | null
          responder_a: string | null
          servidor: string
          usuario: string | null
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          actualizado_por?: string | null
          enviar_facturas?: boolean
          id?: boolean
          puerto?: number
          remitente_nombre?: string | null
          responder_a?: string | null
          servidor?: string
          usuario?: string | null
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          actualizado_por?: string | null
          enviar_facturas?: boolean
          id?: boolean
          puerto?: number
          remitente_nombre?: string | null
          responder_a?: string | null
          servidor?: string
          usuario?: string | null
        }
        Relationships: []
      }
      asistente_conversaciones: {
        Row: {
          atendida_desde: string | null
          atendida_por: string | null
          pide_asesor_en: string | null
          ultimo_entrante_en: string | null
          baja: boolean
          baja_en: string | null
          consentimiento: boolean | null
          consentimiento_en: string | null
          consentimiento_texto: string | null
          creada_en: string
          dia: string
          estado: Json
          humano_hasta: string | null
          mensajes_dia: number
          nombre: string | null
          telefono: string
          ultimo_mensaje_en: string | null
        }
        Insert: {
          atendida_desde?: string | null
          atendida_por?: string | null
          pide_asesor_en?: string | null
          ultimo_entrante_en?: string | null
          baja?: boolean
          baja_en?: string | null
          consentimiento?: boolean | null
          consentimiento_en?: string | null
          consentimiento_texto?: string | null
          creada_en?: string
          dia?: string
          estado?: Json
          humano_hasta?: string | null
          mensajes_dia?: number
          nombre?: string | null
          telefono: string
          ultimo_mensaje_en?: string | null
        }
        Update: {
          atendida_desde?: string | null
          atendida_por?: string | null
          pide_asesor_en?: string | null
          ultimo_entrante_en?: string | null
          baja?: boolean
          baja_en?: string | null
          consentimiento?: boolean | null
          consentimiento_en?: string | null
          consentimiento_texto?: string | null
          creada_en?: string
          dia?: string
          estado?: Json
          humano_hasta?: string | null
          mensajes_dia?: number
          nombre?: string | null
          telefono?: string
          ultimo_mensaje_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asistente_conversaciones_atendida_por_fkey"
            columns: ["atendida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      asistente_mensajes: {
        Row: {
          enviado_por: string | null
          envio: string | null
          contenido: Json
          creado_en: string
          direccion: string
          id: number
          telefono: string
          whatsapp_id: string | null
        }
        Insert: {
          enviado_por?: string | null
          envio?: string | null
          contenido: Json
          creado_en?: string
          direccion: string
          id?: number
          telefono: string
          whatsapp_id?: string | null
        }
        Update: {
          enviado_por?: string | null
          envio?: string | null
          contenido?: Json
          creado_en?: string
          direccion?: string
          id?: number
          telefono?: string
          whatsapp_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asistente_mensajes_telefono_fkey"
            columns: ["telefono"]
            isOneToOne: false
            referencedRelation: "asistente_conversaciones"
            referencedColumns: ["telefono"]
          },
        ]
      }
      _prisma_migrations: {
        Row: {
          applied_steps_count: number
          checksum: string
          finished_at: string | null
          id: string
          logs: string | null
          migration_name: string
          rolled_back_at: string | null
          started_at: string
        }
        Insert: {
          applied_steps_count?: number
          checksum: string
          finished_at?: string | null
          id: string
          logs?: string | null
          migration_name: string
          rolled_back_at?: string | null
          started_at?: string
        }
        Update: {
          applied_steps_count?: number
          checksum?: string
          finished_at?: string | null
          id?: string
          logs?: string | null
          migration_name?: string
          rolled_back_at?: string | null
          started_at?: string
        }
        Relationships: []
      }
      abonos_credito: {
        Row: {
          created_at: string
          fuentes: Json
          id: string
          monto: number
          observaciones: string | null
          registrado_por: string | null
          venta_credito_id: string
        }
        Insert: {
          created_at?: string
          fuentes?: Json
          id?: string
          monto: number
          observaciones?: string | null
          registrado_por?: string | null
          venta_credito_id: string
        }
        Update: {
          created_at?: string
          fuentes?: Json
          id?: string
          monto?: number
          observaciones?: string | null
          registrado_por?: string | null
          venta_credito_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abonos_credito_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abonos_credito_venta_credito_id_fkey"
            columns: ["venta_credito_id"]
            isOneToOne: false
            referencedRelation: "ventas_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      arqueo_caja: {
        Row: {
          created_at: string
          diferencia: number
          egresos_efectivo: number
          fecha: string
          id: string
          ingresos_efectivo: number
          observacion_diferencia: string | null
          registrado_por: string | null
          saldo_sistema: number
          total_contado_base: number
          total_contado_sobrante: number
          transferido_caja_mayor: number
        }
        Insert: {
          created_at?: string
          diferencia?: number
          egresos_efectivo?: number
          fecha: string
          id?: string
          ingresos_efectivo?: number
          observacion_diferencia?: string | null
          registrado_por?: string | null
          saldo_sistema?: number
          total_contado_base?: number
          total_contado_sobrante?: number
          transferido_caja_mayor?: number
        }
        Update: {
          created_at?: string
          diferencia?: number
          egresos_efectivo?: number
          fecha?: string
          id?: string
          ingresos_efectivo?: number
          observacion_diferencia?: string | null
          registrado_por?: string | null
          saldo_sistema?: number
          total_contado_base?: number
          total_contado_sobrante?: number
          transferido_caja_mayor?: number
        }
        Relationships: [
          {
            foreignKeyName: "arqueo_caja_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arqueo_detalle: {
        Row: {
          arqueo_id: string
          cantidad: number
          denominacion: number
          es_moneda: boolean
          id: string
          subtotal: number
          tipo: string
        }
        Insert: {
          arqueo_id: string
          cantidad?: number
          denominacion: number
          es_moneda?: boolean
          id?: string
          subtotal?: number
          tipo: string
        }
        Update: {
          arqueo_id?: string
          cantidad?: number
          denominacion?: number
          es_moneda?: boolean
          id?: string
          subtotal?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "arqueo_detalle_arqueo_id_fkey"
            columns: ["arqueo_id"]
            isOneToOne: false
            referencedRelation: "arqueo_caja"
            referencedColumns: ["id"]
          },
        ]
      }
      bitacora: {
        Row: {
          accion: string
          detalle: Json | null
          numero: number
          ocurrido_en: string
          origen: string
          registro_id: string | null
          resumen: string
          rol_bd: string
          tabla: string
          usuario_id: string | null
          usuario_nombre: string | null
        }
        Insert: {
          accion: string
          detalle?: Json | null
          numero?: never
          ocurrido_en?: string
          origen: string
          registro_id?: string | null
          resumen: string
          rol_bd: string
          tabla: string
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          accion?: string
          detalle?: Json | null
          numero?: never
          ocurrido_en?: string
          origen?: string
          registro_id?: string | null
          resumen?: string
          rol_bd?: string
          tabla?: string
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      bitacora_borrados: {
        Row: {
          fecha_desde: string | null
          fecha_hasta: string | null
          forma: string
          id: number
          numero_desde: number | null
          numero_hasta: number | null
          ocurrido_en: string
          registros: number
          rol_bd: string
          usuario_id: string | null
        }
        Insert: {
          fecha_desde?: string | null
          fecha_hasta?: string | null
          forma: string
          id?: never
          numero_desde?: number | null
          numero_hasta?: number | null
          ocurrido_en?: string
          registros: number
          rol_bd: string
          usuario_id?: string | null
        }
        Update: {
          fecha_desde?: string | null
          fecha_hasta?: string | null
          forma?: string
          id?: never
          numero_desde?: number | null
          numero_hasta?: number | null
          ocurrido_en?: string
          registros?: number
          rol_bd?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      busquedas_sin_resultado: {
        Row: {
          ejemplo: string
          estado: string
          id: string
          nota: string | null
          primera: string
          revisada_en: string | null
          revisada_por: string | null
          texto: string
          ultima: string
          veces: number
        }
        Insert: {
          ejemplo: string
          estado?: string
          id?: string
          nota?: string | null
          primera?: string
          revisada_en?: string | null
          revisada_por?: string | null
          texto: string
          ultima?: string
          veces?: number
        }
        Update: {
          ejemplo?: string
          estado?: string
          id?: string
          nota?: string | null
          primera?: string
          revisada_en?: string | null
          revisada_por?: string | null
          texto?: string
          ultima?: string
          veces?: number
        }
        Relationships: []
      }
      caja_mayor: {
        Row: {
          id: string
          saldo_actual: number
          updated_at: string
        }
        Insert: {
          id?: string
          saldo_actual?: number
          updated_at?: string
        }
        Update: {
          id?: string
          saldo_actual?: number
          updated_at?: string
        }
        Relationships: []
      }
      caja_menor: {
        Row: {
          cerrada: boolean
          created_at: string
          diferencia: number | null
          egresos_efectivo: number
          fecha: string
          id: string
          ingresos_efectivo: number
          monto_base: number
          notas: string | null
          registrado_por: string | null
          saldo_calculado: number
          saldo_real: number | null
          transferido_caja_mayor: number
        }
        Insert: {
          cerrada?: boolean
          created_at?: string
          diferencia?: number | null
          egresos_efectivo?: number
          fecha: string
          id?: string
          ingresos_efectivo?: number
          monto_base: number
          notas?: string | null
          registrado_por?: string | null
          saldo_calculado: number
          saldo_real?: number | null
          transferido_caja_mayor?: number
        }
        Update: {
          cerrada?: boolean
          created_at?: string
          diferencia?: number | null
          egresos_efectivo?: number
          fecha?: string
          id?: string
          ingresos_efectivo?: number
          monto_base?: number
          notas?: string | null
          registrado_por?: string | null
          saldo_calculado?: number
          saldo_real?: number | null
          transferido_caja_mayor?: number
        }
        Relationships: [
          {
            foreignKeyName: "caja_menor_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias_gasto: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nombre: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      categorias_producto: {
        Row: {
          created_at: string
          descripcion: string | null
          id: string
          imagen_enlace: string | null
          imagen_subida: string | null
          imagen_url: string | null
          nombre: string
        }
        Insert: {
          created_at?: string
          descripcion?: string | null
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          nombre: string
        }
        Update: {
          created_at?: string
          descripcion?: string | null
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          nombre?: string
        }
        Relationships: []
      }
      cliente_listas: {
        Row: {
          asignado_en: string
          asignado_por: string | null
          cliente_id: string
          lista_id: string
        }
        Insert: {
          asignado_en?: string
          asignado_por?: string | null
          cliente_id: string
          lista_id: string
        }
        Update: {
          asignado_en?: string
          asignado_por?: string | null
          cliente_id?: string
          lista_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cliente_listas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: true
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cliente_listas_lista_id_fkey"
            columns: ["lista_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cliente_listas_asignado_por_fkey"
            columns: ["asignado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          activo: boolean
          autoriza_datos_canal: string | null
          autoriza_datos_en: string | null
          autoriza_datos_por: string | null
          created_at: string
          direccion: string | null
          dv: string | null
          email: string | null
          es_cliente_generico: boolean
          id: string
          municipio_codigo: string | null
          nit_cc: string | null
          nombre: string
          notas: string | null
          responsabilidad_fiscal: string
          responsable_iva: boolean
          telefono: string | null
          tipo_documento: string
          tipo_persona: string
        }
        Insert: {
          activo?: boolean
          autoriza_datos_canal?: string | null
          autoriza_datos_en?: string | null
          autoriza_datos_por?: string | null
          created_at?: string
          direccion?: string | null
          dv?: string | null
          email?: string | null
          es_cliente_generico?: boolean
          id?: string
          municipio_codigo?: string | null
          nit_cc?: string | null
          nombre: string
          notas?: string | null
          responsabilidad_fiscal?: string
          responsable_iva?: boolean
          telefono?: string | null
          tipo_documento?: string
          tipo_persona?: string
        }
        Update: {
          activo?: boolean
          autoriza_datos_canal?: string | null
          autoriza_datos_en?: string | null
          autoriza_datos_por?: string | null
          created_at?: string
          direccion?: string | null
          dv?: string | null
          email?: string | null
          es_cliente_generico?: boolean
          id?: string
          municipio_codigo?: string | null
          nit_cc?: string | null
          nombre?: string
          notas?: string | null
          responsabilidad_fiscal?: string
          responsable_iva?: boolean
          telefono?: string | null
          tipo_documento?: string
          tipo_persona?: string
        }
        Relationships: []
      }
      configuracion_negocio: {
        Row: {
          cuentas_clientes: Json
          bonos_ventas: Json
          ciudad: string | null
          correo_pqr: string | null
          direccion: string | null
          email: string | null
          horario_atencion: string | null
          id: string
          logo_enlace: string | null
          logo_subido: string | null
          logo_url: string | null
          margen_default: number | null
          matricula_mercantil: string | null
          max_descuento_porcentaje: number | null
          mensaje_pie: string | null
          monto_base_caja_menor: number
          monto_inicial_monedas: number
          monto_inicial_sencillo: number
          nit: string | null
          nombre: string
          razon_social: string | null
          redes_sociales: Json
          regimen: string | null
          telefono: string | null
          updated_at: string
          web_aviso: Json | null
          web_banners: Json
          web_categorias: Json
          web_dias_especiales: Json
          web_domicilios: Json
          web_horario: Json | null
          web_inicio: Json
          web_ubicacion: Json | null
          web_url: string | null
          whatsapp_negocio: string | null
        }
        Insert: {
          cuentas_clientes?: Json
          bonos_ventas?: Json
          ciudad?: string | null
          correo_pqr?: string | null
          direccion?: string | null
          email?: string | null
          horario_atencion?: string | null
          id?: string
          logo_enlace?: string | null
          logo_subido?: string | null
          logo_url?: string | null
          margen_default?: number | null
          matricula_mercantil?: string | null
          max_descuento_porcentaje?: number | null
          mensaje_pie?: string | null
          monto_base_caja_menor?: number
          monto_inicial_monedas?: number
          monto_inicial_sencillo?: number
          nit?: string | null
          nombre?: string
          razon_social?: string | null
          redes_sociales?: Json
          regimen?: string | null
          telefono?: string | null
          updated_at?: string
          web_aviso?: Json | null
          web_banners?: Json
          web_categorias?: Json
          web_dias_especiales?: Json
          web_domicilios?: Json
          web_horario?: Json | null
          web_inicio?: Json
          web_ubicacion?: Json | null
          web_url?: string | null
          whatsapp_negocio?: string | null
        }
        Update: {
          cuentas_clientes?: Json
          bonos_ventas?: Json
          ciudad?: string | null
          correo_pqr?: string | null
          direccion?: string | null
          email?: string | null
          horario_atencion?: string | null
          id?: string
          logo_enlace?: string | null
          logo_subido?: string | null
          logo_url?: string | null
          margen_default?: number | null
          matricula_mercantil?: string | null
          max_descuento_porcentaje?: number | null
          mensaje_pie?: string | null
          monto_base_caja_menor?: number
          monto_inicial_monedas?: number
          monto_inicial_sencillo?: number
          nit?: string | null
          nombre?: string
          razon_social?: string | null
          redes_sociales?: Json
          regimen?: string | null
          telefono?: string | null
          updated_at?: string
          web_aviso?: Json | null
          web_banners?: Json
          web_categorias?: Json
          web_dias_especiales?: Json
          web_domicilios?: Json
          web_horario?: Json | null
          web_inicio?: Json
          web_ubicacion?: Json | null
          web_url?: string | null
          whatsapp_negocio?: string | null
        }
        Relationships: []
      }
      conteo_billetes: {
        Row: {
          caja_menor_id: string
          cantidad: number
          denominacion: number
          id: string
          subtotal: number
          tipo: string
        }
        Insert: {
          caja_menor_id: string
          cantidad?: number
          denominacion: number
          id?: string
          subtotal: number
          tipo: string
        }
        Update: {
          caja_menor_id?: string
          cantidad?: number
          denominacion?: number
          id?: string
          subtotal?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "conteo_billetes_caja_menor_id_fkey"
            columns: ["caja_menor_id"]
            isOneToOne: false
            referencedRelation: "caja_menor"
            referencedColumns: ["id"]
          },
        ]
      }
      cupones: {
        Row: {
          activo: boolean
          actualizado_en: string
          categorias: string[] | null
          codigo: string | null
          codigo_hash: string | null
          creado_en: string
          creado_por: string | null
          descripcion: string | null
          descuento_pct: number
          desde: string | null
          dias_vigencia: number | null
          disparador: string | null
          hasta: string | null
          id: string
          minimo_compra: number
          monto_disparo: number | null
          nombre: string
          pista: string | null
          sal: string | null
          tipo: string
          usos_max: number | null
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          categorias?: string[] | null
          codigo?: string | null
          codigo_hash?: string | null
          creado_en?: string
          creado_por?: string | null
          descripcion?: string | null
          descuento_pct: number
          desde?: string | null
          dias_vigencia?: number | null
          disparador?: string | null
          hasta?: string | null
          id?: string
          minimo_compra?: number
          monto_disparo?: number | null
          nombre: string
          pista?: string | null
          sal?: string | null
          tipo: string
          usos_max?: number | null
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          categorias?: string[] | null
          codigo?: string | null
          codigo_hash?: string | null
          creado_en?: string
          creado_por?: string | null
          descripcion?: string | null
          descuento_pct?: number
          desde?: string | null
          dias_vigencia?: number | null
          disparador?: string | null
          hasta?: string | null
          id?: string
          minimo_compra?: number
          monto_disparo?: number | null
          nombre?: string
          pista?: string | null
          sal?: string | null
          tipo?: string
          usos_max?: number | null
        }
        Relationships: []
      }
      cupones_emitidos: {
        Row: {
          anulado: boolean
          categorias: string[] | null
          cliente_id: string | null
          codigo: string
          codigo_hash: string
          creado_en: string
          cupon_id: string
          descuento_pct: number
          id: string
          minimo_compra: number
          pista: string
          sal: string
          telefono: string
          vence: string
          venta_origen_id: string | null
        }
        Insert: {
          anulado?: boolean
          categorias?: string[] | null
          cliente_id?: string | null
          codigo: string
          codigo_hash: string
          creado_en?: string
          cupon_id: string
          descuento_pct: number
          id?: string
          minimo_compra?: number
          pista: string
          sal: string
          telefono: string
          vence: string
          venta_origen_id?: string | null
        }
        Update: {
          anulado?: boolean
          categorias?: string[] | null
          cliente_id?: string | null
          codigo?: string
          codigo_hash?: string
          creado_en?: string
          cupon_id?: string
          descuento_pct?: number
          id?: string
          minimo_compra?: number
          pista?: string
          sal?: string
          telefono?: string
          vence?: string
          venta_origen_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cupones_emitidos_cupon_id_fkey"
            columns: ["cupon_id"]
            isOneToOne: false
            referencedRelation: "cupones"
            referencedColumns: ["id"]
          },
        ]
      }
      cupones_usos: {
        Row: {
          anulado: boolean
          creado_en: string
          cupon_id: string
          descuento: number
          emitido_id: string | null
          id: string
          pedido_web_id: string | null
          telefono: string
          venta_id: string | null
        }
        Insert: {
          anulado?: boolean
          creado_en?: string
          cupon_id: string
          descuento?: number
          emitido_id?: string | null
          id?: string
          pedido_web_id?: string | null
          telefono: string
          venta_id?: string | null
        }
        Update: {
          anulado?: boolean
          creado_en?: string
          cupon_id?: string
          descuento?: number
          emitido_id?: string | null
          id?: string
          pedido_web_id?: string | null
          telefono?: string
          venta_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cupones_usos_cupon_id_fkey"
            columns: ["cupon_id"]
            isOneToOne: false
            referencedRelation: "cupones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cupones_usos_emitido_id_fkey"
            columns: ["emitido_id"]
            isOneToOne: false
            referencedRelation: "cupones_emitidos"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucion_items: {
        Row: {
          cantidad: number
          cantidad_fraccion: number | null
          devolucion_id: string
          id: string
          nombre_producto: string
          precio_unitario: number
          producto_id: string | null
          subtotal_devuelto: number
          venta_item_id: string | null
        }
        Insert: {
          cantidad: number
          cantidad_fraccion?: number | null
          devolucion_id: string
          id?: string
          nombre_producto: string
          precio_unitario: number
          producto_id?: string | null
          subtotal_devuelto: number
          venta_item_id?: string | null
        }
        Update: {
          cantidad?: number
          cantidad_fraccion?: number | null
          devolucion_id?: string
          id?: string
          nombre_producto?: string
          precio_unitario?: number
          producto_id?: string | null
          subtotal_devuelto?: number
          venta_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "devolucion_items_devolucion_id_fkey"
            columns: ["devolucion_id"]
            isOneToOne: false
            referencedRelation: "devoluciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucion_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucion_items_venta_item_id_fkey"
            columns: ["venta_item_id"]
            isOneToOne: false
            referencedRelation: "venta_items"
            referencedColumns: ["id"]
          },
        ]
      }
      devoluciones: {
        Row: {
          ajuste_credito: number
          created_at: string
          id: string
          monto_cobrado: number
          monto_devuelto: number
          observacion: string
          registrado_por: string | null
          tipo: string
          venta_id: string
        }
        Insert: {
          ajuste_credito?: number
          created_at?: string
          id?: string
          monto_cobrado?: number
          monto_devuelto?: number
          observacion: string
          registrado_por?: string | null
          tipo: string
          venta_id: string
        }
        Update: {
          ajuste_credito?: number
          created_at?: string
          id?: string
          monto_cobrado?: number
          monto_devuelto?: number
          observacion?: string
          registrado_por?: string | null
          tipo?: string
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devoluciones_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devoluciones_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      facturacion_config: {
        Row: {
          dian_activa: boolean
          siigo_activa: boolean
          actualizado_en: string
          ambiente: string
          conector: string
          emisor: Json
          emitir_al_vender: boolean
          id: boolean
          siigo: Json
          software_id: string | null
          test_set_id: string | null
        }
        Insert: {
          dian_activa?: boolean
          siigo_activa?: boolean
          actualizado_en?: string
          ambiente?: string
          conector?: string
          emisor?: Json
          emitir_al_vender?: boolean
          id?: boolean
          siigo?: Json
          software_id?: string | null
          test_set_id?: string | null
        }
        Update: {
          dian_activa?: boolean
          siigo_activa?: boolean
          actualizado_en?: string
          ambiente?: string
          conector?: string
          emisor?: Json
          emitir_al_vender?: boolean
          id?: boolean
          siigo?: Json
          software_id?: string | null
          test_set_id?: string | null
        }
        Relationships: []
      }
      facturacion_resoluciones: {
        Row: {
          activa: boolean
          ambiente: string
          creada_en: string
          desde: number
          fecha_resolucion: string | null
          hasta: number
          id: string
          prefijo: string
          resolucion: string | null
          siguiente: number
          tipo: string
          vigente_desde: string | null
          vigente_hasta: string | null
        }
        Insert: {
          activa?: boolean
          ambiente: string
          creada_en?: string
          desde: number
          fecha_resolucion?: string | null
          hasta: number
          id?: string
          prefijo?: string
          resolucion?: string | null
          siguiente: number
          tipo: string
          vigente_desde?: string | null
          vigente_hasta?: string | null
        }
        Update: {
          activa?: boolean
          ambiente?: string
          creada_en?: string
          desde?: number
          fecha_resolucion?: string | null
          hasta?: number
          id?: string
          prefijo?: string
          resolucion?: string | null
          siguiente?: number
          tipo?: string
          vigente_desde?: string | null
          vigente_hasta?: string | null
        }
        Relationships: []
      }
      facturas_electronicas: {
        Row: {
          correo_enviado_a: string | null
          correo_enviado_en: string | null
          correo_error: string | null
          actualizada_en: string
          ambiente: string
          conector: string
          creada_por: string | null
          cufe: string | null
          devolucion_id: string | null
          documento: Json
          emitida_en: string
          estado: string
          externo_id: string | null
          factura_id: string | null
          id: string
          intentos: number
          mensajes: Json
          motivo: string | null
          motivo_codigo: string | null
          numero: number
          numero_completo: string | null
          prefijo: string
          resolucion_id: string
          respuesta: Json | null
          tipo: string
          total: number
          venta_id: string
          xml: string | null
        }
        Insert: {
          correo_enviado_a?: string | null
          correo_enviado_en?: string | null
          correo_error?: string | null
          actualizada_en?: string
          ambiente: string
          conector: string
          creada_por?: string | null
          cufe?: string | null
          devolucion_id?: string | null
          documento: Json
          emitida_en?: string
          estado?: string
          externo_id?: string | null
          factura_id?: string | null
          id?: string
          intentos?: number
          mensajes?: Json
          motivo?: string | null
          motivo_codigo?: string | null
          numero: number
          numero_completo?: string | null
          prefijo: string
          resolucion_id: string
          respuesta?: Json | null
          tipo: string
          total: number
          venta_id: string
          xml?: string | null
        }
        Update: {
          correo_enviado_a?: string | null
          correo_enviado_en?: string | null
          correo_error?: string | null
          actualizada_en?: string
          ambiente?: string
          conector?: string
          creada_por?: string | null
          cufe?: string | null
          devolucion_id?: string | null
          documento?: Json
          emitida_en?: string
          estado?: string
          externo_id?: string | null
          factura_id?: string | null
          id?: string
          intentos?: number
          mensajes?: Json
          motivo?: string | null
          motivo_codigo?: string | null
          numero?: number
          numero_completo?: string | null
          prefijo?: string
          resolucion_id?: string
          respuesta?: Json | null
          tipo?: string
          total?: number
          venta_id?: string
          xml?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facturas_electronicas_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_electronicas_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas_electronicas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_electronicas_devolucion_id_fkey"
            columns: ["devolucion_id"]
            isOneToOne: false
            referencedRelation: "devoluciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_electronicas_resolucion_id_fkey"
            columns: ["resolucion_id"]
            isOneToOne: false
            referencedRelation: "facturacion_resoluciones"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas_proveedor: {
        Row: {
          adjuntos: Json
          created_at: string
          estado: string
          fecha_emision: string
          fecha_vencimiento: string | null
          id: string
          monto_pagado: number
          monto_total: number
          notas: string | null
          numero_factura: string | null
          proveedor_id: string
          saldo_pendiente: number
        }
        Insert: {
          adjuntos?: Json
          created_at?: string
          estado?: string
          fecha_emision: string
          fecha_vencimiento?: string | null
          id?: string
          monto_pagado?: number
          monto_total: number
          notas?: string | null
          numero_factura?: string | null
          proveedor_id: string
          saldo_pendiente: number
        }
        Update: {
          adjuntos?: Json
          created_at?: string
          estado?: string
          fecha_emision?: string
          fecha_vencimiento?: string | null
          id?: string
          monto_pagado?: number
          monto_total?: number
          notas?: string | null
          numero_factura?: string | null
          proveedor_id?: string
          saldo_pendiente?: number
        }
        Relationships: [
          {
            foreignKeyName: "facturas_proveedor_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
        ]
      }
      fondos_denominaciones: {
        Row: {
          billetes_acumulados: number
          cantidad: number
          denominacion: number
          id: string
          tipo: string
          updated_at: string
        }
        Insert: {
          billetes_acumulados?: number
          cantidad?: number
          denominacion: number
          id?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          billetes_acumulados?: number
          cantidad?: number
          denominacion?: number
          id?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      garantias: {
        Row: {
          cantidad: number
          created_at: string | null
          devolucion_id: string | null
          estado: string
          fecha_recibida: string | null
          fecha_registro: string
          id: string
          nombre_producto: string
          observaciones: string | null
          producto_id: string | null
          proveedor_id: string | null
          registrado_por: string | null
          stock_destino: string | null
          venta_id: string | null
        }
        Insert: {
          cantidad?: number
          created_at?: string | null
          devolucion_id?: string | null
          estado?: string
          fecha_recibida?: string | null
          fecha_registro?: string
          id?: string
          nombre_producto: string
          observaciones?: string | null
          producto_id?: string | null
          proveedor_id?: string | null
          registrado_por?: string | null
          stock_destino?: string | null
          venta_id?: string | null
        }
        Update: {
          cantidad?: number
          created_at?: string | null
          devolucion_id?: string | null
          estado?: string
          fecha_recibida?: string | null
          fecha_registro?: string
          id?: string
          nombre_producto?: string
          observaciones?: string | null
          producto_id?: string | null
          proveedor_id?: string | null
          registrado_por?: string | null
          stock_destino?: string | null
          venta_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "garantias_devolucion_id_fkey"
            columns: ["devolucion_id"]
            isOneToOne: false
            referencedRelation: "devoluciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantias_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantias_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantias_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantias_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      gastos: {
        Row: {
          categoria_gasto: string | null
          comprobante_url: string | null
          concepto: string
          created_at: string
          fecha: string
          id: string
          metodo_pago: string
          monto: number
          notas: string | null
          proveedor_id: string | null
          registrado_por: string | null
        }
        Insert: {
          categoria_gasto?: string | null
          comprobante_url?: string | null
          concepto: string
          created_at?: string
          fecha: string
          id?: string
          metodo_pago: string
          monto: number
          notas?: string | null
          proveedor_id?: string | null
          registrado_por?: string | null
        }
        Update: {
          categoria_gasto?: string | null
          comprobante_url?: string | null
          concepto?: string
          created_at?: string
          fecha?: string
          id?: string
          metodo_pago?: string
          monto?: number
          notas?: string | null
          proveedor_id?: string | null
          registrado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gastos_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_precios: {
        Row: {
          campo: string
          cantidad_minima: number | null
          created_at: string
          id: string
          origen: string
          precio_anterior: number | null
          precio_nuevo: number | null
          producto_id: string
          usuario_id: string | null
        }
        Insert: {
          campo: string
          cantidad_minima?: number | null
          created_at?: string
          id?: string
          origen?: string
          precio_anterior?: number | null
          precio_nuevo?: number | null
          producto_id: string
          usuario_id?: string | null
        }
        Update: {
          campo?: string
          cantidad_minima?: number | null
          created_at?: string
          id?: string
          origen?: string
          precio_anterior?: number | null
          precio_nuevo?: number | null
          producto_id?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historial_precios_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_precios_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      horario_laboral: {
        Row: {
          activo: boolean
          created_at: string
          dia_semana: string
          empleado_id: string
          fecha: string | null
          hora_fin: string
          hora_inicio: string
          horas_trabajadas: number | null
          id: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          dia_semana: string
          empleado_id: string
          fecha?: string | null
          hora_fin: string
          hora_inicio: string
          horas_trabajadas?: number | null
          id?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          dia_semana?: string
          empleado_id?: string
          fecha?: string | null
          hora_fin?: string
          hora_inicio?: string
          horas_trabajadas?: number | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "horario_laboral_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_productos: {
        Row: {
          cantidad: number
          kit_id: string
          orden: number
          producto_id: string
        }
        Insert: {
          cantidad: number
          kit_id: string
          orden?: number
          producto_id: string
        }
        Update: {
          cantidad?: number
          kit_id?: string
          orden?: number
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_productos_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_productos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      kits: {
        Row: {
          activo: boolean
          banner: boolean
          creado_por: string | null
          created_at: string
          descripcion: string | null
          descuento_pct: number
          id: string
          imagen_url: string | null
          nombre: string
          orden: number
          publicado_web: boolean
          slug: string
          updated_at: string
        }
        Insert: {
          activo?: boolean
          banner?: boolean
          creado_por?: string | null
          created_at?: string
          descripcion?: string | null
          descuento_pct?: number
          id?: string
          imagen_url?: string | null
          nombre: string
          orden?: number
          publicado_web?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          banner?: boolean
          creado_por?: string | null
          created_at?: string
          descripcion?: string | null
          descuento_pct?: number
          id?: string
          imagen_url?: string | null
          nombre?: string
          orden?: number
          publicado_web?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kits_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lista_precio_productos: {
        Row: {
          lista_id: string
          precio: number
          producto_id: string
        }
        Insert: {
          lista_id: string
          precio: number
          producto_id: string
        }
        Update: {
          lista_id?: string
          precio?: number
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lista_precio_productos_lista_id_fkey"
            columns: ["lista_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lista_precio_productos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      listas_precios: {
        Row: {
          activa: boolean
          creado_por: string | null
          created_at: string
          descuento_pct: number | null
          id: string
          nombre: string
          notas: string | null
          updated_at: string
        }
        Insert: {
          activa?: boolean
          creado_por?: string | null
          created_at?: string
          descuento_pct?: number | null
          id?: string
          nombre: string
          notas?: string | null
          updated_at?: string
        }
        Update: {
          activa?: boolean
          creado_por?: string | null
          created_at?: string
          descuento_pct?: number | null
          id?: string
          nombre?: string
          notas?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listas_precios_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      movimiento_fuentes: {
        Row: {
          created_at: string
          fuente: string
          id: string
          monto: number
          movimiento_id: string
        }
        Insert: {
          created_at?: string
          fuente: string
          id?: string
          monto: number
          movimiento_id: string
        }
        Update: {
          created_at?: string
          fuente?: string
          id?: string
          monto?: number
          movimiento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimiento_fuentes_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "movimientos_caja"
            referencedColumns: ["id"]
          },
        ]
      }
      movimientos_caja: {
        Row: {
          created_at: string
          empleado_id: string | null
          fecha: string
          hora: string
          id: string
          monto: number
          observaciones: string | null
          origen_destino: string
          referencia_id: string | null
          referencia_tipo: string | null
          tipo_movimiento: string
        }
        Insert: {
          created_at?: string
          empleado_id?: string | null
          fecha: string
          hora?: string
          id?: string
          monto: number
          observaciones?: string | null
          origen_destino: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          tipo_movimiento: string
        }
        Update: {
          created_at?: string
          empleado_id?: string | null
          fecha?: string
          hora?: string
          id?: string
          monto?: number
          observaciones?: string | null
          origen_destino?: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          tipo_movimiento?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_caja_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      movimientos_inventario: {
        Row: {
          cantidad: number
          created_at: string
          empleado_id: string | null
          id: string
          notas: string | null
          producto_id: string
          referencia_id: string | null
          referencia_tipo: string | null
          stock_anterior: number
          stock_nuevo: number
          tipo: string
        }
        Insert: {
          cantidad: number
          created_at?: string
          empleado_id?: string | null
          id?: string
          notas?: string | null
          producto_id: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          stock_anterior: number
          stock_nuevo: number
          tipo: string
        }
        Update: {
          cantidad?: number
          created_at?: string
          empleado_id?: string | null
          id?: string
          notas?: string | null
          producto_id?: string
          referencia_id?: string | null
          referencia_tipo?: string | null
          stock_anterior?: number
          stock_nuevo?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_inventario_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_inventario_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      nominas: {
        Row: {
          bonificaciones: number
          concepto_bonificacion: string | null
          concepto_deduccion: string | null
          created_at: string
          deducciones: number
          empleado_id: string
          estado: string
          fecha_pago: string | null
          horas_trabajadas: number | null
          id: string
          notas: string | null
          periodo_fin: string
          periodo_inicio: string
          salario_base: number
          total_pago: number
        }
        Insert: {
          bonificaciones?: number
          concepto_bonificacion?: string | null
          concepto_deduccion?: string | null
          created_at?: string
          deducciones?: number
          empleado_id: string
          estado?: string
          fecha_pago?: string | null
          horas_trabajadas?: number | null
          id?: string
          notas?: string | null
          periodo_fin: string
          periodo_inicio: string
          salario_base: number
          total_pago: number
        }
        Update: {
          bonificaciones?: number
          concepto_bonificacion?: string | null
          concepto_deduccion?: string | null
          created_at?: string
          deducciones?: number
          empleado_id?: string
          estado?: string
          fecha_pago?: string | null
          horas_trabajadas?: number | null
          id?: string
          notas?: string | null
          periodo_fin?: string
          periodo_inicio?: string
          salario_base?: number
          total_pago?: number
        }
        Relationships: [
          {
            foreignKeyName: "nominas_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_factura_proveedor: {
        Row: {
          created_at: string
          factura_id: string
          fecha_pago: string
          id: string
          metodo_pago: string
          monto: number
          observaciones: string | null
          registrado_por: string | null
        }
        Insert: {
          created_at?: string
          factura_id: string
          fecha_pago: string
          id?: string
          metodo_pago: string
          monto: number
          observaciones?: string | null
          registrado_por?: string | null
        }
        Update: {
          created_at?: string
          factura_id?: string
          fecha_pago?: string
          id?: string
          metodo_pago?: string
          monto?: number
          observaciones?: string | null
          registrado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_factura_proveedor_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_factura_proveedor_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_programados_proveedor: {
        Row: {
          created_at: string
          factura_id: string
          fecha_programada: string
          id: string
          monto: number
          nota: string | null
          pagado: boolean
        }
        Insert: {
          created_at?: string
          factura_id: string
          fecha_programada: string
          id?: string
          monto: number
          nota?: string | null
          pagado?: boolean
        }
        Update: {
          created_at?: string
          factura_id?: string
          fecha_programada?: string
          id?: string
          monto?: number
          nota?: string | null
          pagado?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pagos_programados_proveedor_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      permisos_empleado: {
        Row: {
          creado_por: string | null
          created_at: string
          empleado_id: string
          fecha: string
          id: string
          motivo: string | null
        }
        Insert: {
          creado_por?: string | null
          created_at?: string
          empleado_id: string
          fecha: string
          id?: string
          motivo?: string | null
        }
        Update: {
          creado_por?: string | null
          created_at?: string
          empleado_id?: string
          fecha?: string
          id?: string
          motivo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "permisos_empleado_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permisos_empleado_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      precios_cantidad: {
        Row: {
          cantidad_minima: number
          created_at: string
          id: string
          precio_unitario: number
          producto_id: string
        }
        Insert: {
          cantidad_minima: number
          created_at?: string
          id?: string
          precio_unitario: number
          producto_id: string
        }
        Update: {
          cantidad_minima?: number
          created_at?: string
          id?: string
          precio_unitario?: number
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "precios_cantidad_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      precios_fraccion: {
        Row: {
          cantidad_minima: number
          created_at: string
          id: string
          precio_unitario: number
          producto_id: string
        }
        Insert: {
          cantidad_minima: number
          created_at?: string
          id?: string
          precio_unitario: number
          producto_id: string
        }
        Update: {
          cantidad_minima?: number
          created_at?: string
          id?: string
          precio_unitario?: number
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "precios_fraccion_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_familias: {
        Row: {
          created_at: string
          es_llave: boolean
          id: string
          imagen_enlace: string | null
          imagen_subida: string | null
          imagen_url: string | null
          nombre_base: string
        }
        Insert: {
          created_at?: string
          es_llave?: boolean
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          nombre_base: string
        }
        Update: {
          created_at?: string
          es_llave?: boolean
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          nombre_base?: string
        }
        Relationships: []
      }
      producto_proveedores: {
        Row: {
          created_at: string
          es_costo_base_manual: boolean
          es_proveedor_principal: boolean
          id: string
          notas: string | null
          precio_costo: number
          producto_id: string
          proveedor_id: string
          referencia_proveedor: string | null
        }
        Insert: {
          created_at?: string
          es_costo_base_manual?: boolean
          es_proveedor_principal?: boolean
          id?: string
          notas?: string | null
          precio_costo: number
          producto_id: string
          proveedor_id: string
          referencia_proveedor?: string | null
        }
        Update: {
          created_at?: string
          es_costo_base_manual?: boolean
          es_proveedor_principal?: boolean
          id?: string
          notas?: string | null
          precio_costo?: number
          producto_id?: string
          proveedor_id?: string
          referencia_proveedor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "producto_proveedores_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_proveedores_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
        ]
      }
      mapa_plantas: {
        Row: {
          altura_m: number
          ancho_m: number
          fondo_m: number
          id: string
          nivel: number
          nombre: string
          piso_ancho: number | null
          piso_fondo: number | null
          piso_x: number | null
          piso_y: number | null
        }
        Insert: {
          altura_m?: number
          ancho_m: number
          fondo_m: number
          id: string
          nivel: number
          nombre: string
          piso_ancho?: number | null
          piso_fondo?: number | null
          piso_x?: number | null
          piso_y?: number | null
        }
        Update: {
          altura_m?: number
          ancho_m?: number
          fondo_m?: number
          id?: string
          nivel?: number
          nombre?: string
          piso_ancho?: number | null
          piso_fondo?: number | null
          piso_x?: number | null
          piso_y?: number | null
        }
        Relationships: [
        ]
      }
      mapa_estructura: {
        Row: {
          alto: number
          ancho: number
          creado_en: string
          destino_planta_id: string | null
          fondo: number
          id: string
          nombre: string | null
          planta_id: string
          rotacion: number
          tipo: string
          x: number
          y: number
        }
        Insert: {
          alto?: number
          ancho: number
          creado_en?: string
          destino_planta_id?: string | null
          fondo: number
          id?: string
          nombre?: string | null
          planta_id: string
          rotacion?: number
          tipo: string
          x: number
          y: number
        }
        Update: {
          alto?: number
          ancho?: number
          creado_en?: string
          destino_planta_id?: string | null
          fondo?: number
          id?: string
          nombre?: string | null
          planta_id?: string
          rotacion?: number
          tipo?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "mapa_estructura_destino_planta_id_fkey"
            columns: ["destino_planta_id"]
            isOneToOne: false
            referencedRelation: "mapa_plantas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mapa_estructura_planta_id_fkey"
            columns: ["planta_id"]
            isOneToOne: false
            referencedRelation: "mapa_plantas"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_ubicaciones: {
        Row: {
          asignado_en: string
          asignado_por: string | null
          estado: string
          origen: string
          producto_id: string
          ubicacion_id: string
        }
        Insert: {
          asignado_en?: string
          asignado_por?: string | null
          estado?: string
          origen?: string
          producto_id: string
          ubicacion_id: string
        }
        Update: {
          asignado_en?: string
          asignado_por?: string | null
          estado?: string
          origen?: string
          producto_id?: string
          ubicacion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "producto_ubicaciones_asignado_por_fkey"
            columns: ["asignado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_ubicaciones_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_ubicaciones_ubicacion_id_fkey"
            columns: ["ubicacion_id"]
            isOneToOne: false
            referencedRelation: "ubicaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      ubicaciones: {
        Row: {
          activo: boolean
          actualizado_en: string
          alto: number | null
          ancho: number | null
          area: string
          codigo: string
          color: string | null
          columnas: number
          creado_en: string
          cuerpo: string | null
          descripcion: string | null
          es_partida: boolean
          fondo: number | null
          forma: string | null
          foto: string | null
          frente: string | null
          id: string
          nombre: string
          orden: number
          padre_id: string | null
          planta_id: string
          rotacion: number
          tipo: string
          x: number | null
          y: number | null
          z: number
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          alto?: number | null
          ancho?: number | null
          area: string
          codigo: string
          color?: string | null
          columnas?: number
          creado_en?: string
          cuerpo?: string | null
          descripcion?: string | null
          es_partida?: boolean
          fondo?: number | null
          forma?: string | null
          foto?: string | null
          frente?: string | null
          id?: string
          nombre: string
          orden?: number
          padre_id?: string | null
          planta_id: string
          rotacion?: number
          tipo: string
          x?: number | null
          y?: number | null
          z?: number
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          alto?: number | null
          ancho?: number | null
          area?: string
          codigo?: string
          color?: string | null
          columnas?: number
          creado_en?: string
          cuerpo?: string | null
          descripcion?: string | null
          es_partida?: boolean
          fondo?: number | null
          forma?: string | null
          foto?: string | null
          frente?: string | null
          id?: string
          nombre?: string
          orden?: number
          padre_id?: string | null
          planta_id?: string
          rotacion?: number
          tipo?: string
          x?: number | null
          y?: number | null
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "ubicaciones_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: false
            referencedRelation: "ubicaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ubicaciones_planta_id_fkey"
            columns: ["planta_id"]
            isOneToOne: false
            referencedRelation: "mapa_plantas"
            referencedColumns: ["id"]
          },
        ]
      }
      productos: {
        Row: {
          activo: boolean
          cantidad_minima_venta: number | null
          cantidad_total_unidad: number | null
          caracteristica: string | null
          categoria_id: string | null
          codigo: string | null
          created_at: string
          desactivado_en: string | null
          descripcion: string | null
          familia_id: string | null
          id: string
          imagen_enlace: string | null
          imagen_subida: string | null
          imagen_url: string | null
          iva_incluido: boolean
          marca: string | null
          margen_calculado: number | null
          medida_venta: string | null
          nombre: string
          orden_medida: number | null
          peso_unitario_g: number | null
          por_completar: boolean
          porcentaje_iva: number
          precio_costo_base: number | null
          precio_por_unidad_medida: number | null
          precio_venta: number
          prioridad: number
          remanente_fraccion: number
          revisado_en: string | null
          revisado_por: string | null
          stock_actual: number
          stock_almacen: number
          stock_bodega: number
          stock_minimo: number
          tiene_iva: boolean
          ubicacion: string | null
          unidad_medida: string | null
          updated_at: string
          vender_por_fraccion: boolean
          web_destacado: boolean
          web_nombre: string | null
          web_publicar: boolean
        }
        Insert: {
          activo?: boolean
          cantidad_minima_venta?: number | null
          cantidad_total_unidad?: number | null
          caracteristica?: string | null
          categoria_id?: string | null
          codigo?: string | null
          created_at?: string
          desactivado_en?: string | null
          descripcion?: string | null
          familia_id?: string | null
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          iva_incluido?: boolean
          marca?: string | null
          margen_calculado?: number | null
          medida_venta?: string | null
          nombre: string
          orden_medida?: number | null
          peso_unitario_g?: number | null
          por_completar?: boolean
          porcentaje_iva?: number
          precio_costo_base?: number | null
          precio_por_unidad_medida?: number | null
          precio_venta: number
          prioridad?: number
          remanente_fraccion?: number
          revisado_en?: string | null
          revisado_por?: string | null
          stock_actual?: number
          stock_almacen?: number
          stock_bodega?: number
          stock_minimo?: number
          tiene_iva?: boolean
          ubicacion?: string | null
          unidad_medida?: string | null
          updated_at?: string
          vender_por_fraccion?: boolean
          web_destacado?: boolean
          web_nombre?: string | null
          web_publicar?: boolean
        }
        Update: {
          activo?: boolean
          cantidad_minima_venta?: number | null
          cantidad_total_unidad?: number | null
          caracteristica?: string | null
          categoria_id?: string | null
          codigo?: string | null
          created_at?: string
          desactivado_en?: string | null
          descripcion?: string | null
          familia_id?: string | null
          id?: string
          imagen_enlace?: string | null
          imagen_subida?: string | null
          imagen_url?: string | null
          iva_incluido?: boolean
          marca?: string | null
          margen_calculado?: number | null
          medida_venta?: string | null
          nombre?: string
          orden_medida?: number | null
          peso_unitario_g?: number | null
          por_completar?: boolean
          porcentaje_iva?: number
          precio_costo_base?: number | null
          precio_por_unidad_medida?: number | null
          precio_venta?: number
          prioridad?: number
          remanente_fraccion?: number
          revisado_en?: string | null
          revisado_por?: string | null
          stock_actual?: number
          stock_almacen?: number
          stock_bodega?: number
          stock_minimo?: number
          tiene_iva?: boolean
          ubicacion?: string | null
          unidad_medida?: string | null
          updated_at?: string
          vender_por_fraccion?: boolean
          web_destacado?: boolean
          web_nombre?: string | null
          web_publicar?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "productos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_producto"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_familia_id_fkey"
            columns: ["familia_id"]
            isOneToOne: false
            referencedRelation: "producto_familias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_config: {
        Row: {
          activo: boolean
          actualizado_en: string
          id: boolean
          llave_publica: string | null
          proveedor: string
          qr_fijos: Json
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          id?: boolean
          llave_publica?: string | null
          proveedor?: string
          qr_fijos?: Json
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          id?: boolean
          llave_publica?: string | null
          proveedor?: string
          qr_fijos?: Json
        }
        Relationships: []
      }
      pagos_eventos: {
        Row: {
          ambiente: string | null
          estado: string | null
          evento: Json
          id: number
          metodo: string | null
          monto_centavos: number | null
          proveedor: string
          recibido_en: string
          referencia: string | null
          resultado: string | null
          transaccion: string | null
          valido: boolean
        }
        Insert: {
          ambiente?: string | null
          estado?: string | null
          evento: Json
          id?: number
          metodo?: string | null
          monto_centavos?: number | null
          proveedor?: string
          recibido_en?: string
          referencia?: string | null
          resultado?: string | null
          transaccion?: string | null
          valido: boolean
        }
        Update: {
          ambiente?: string | null
          estado?: string | null
          evento?: Json
          id?: number
          metodo?: string | null
          monto_centavos?: number | null
          proveedor?: string
          recibido_en?: string
          referencia?: string | null
          resultado?: string | null
          transaccion?: string | null
          valido?: boolean
        }
        Relationships: []
      }
      pedidos_web: {
        Row: {
          actualizado_en: string
          autoriza_datos: boolean
          barrio: string | null
          cliente_lat: number | null
          cliente_lng: number | null
          codigo: string
          correo: string | null
          costo_domicilio: number
          creado_en: string
          cupon_codigo: string | null
          cupon_id: string | null
          descuento_cupon: number
          direccion: string | null
          distancia_km: number | null
          empresa: string | null
          entrega: string
          estado: string
          historial: Json
          id: string
          items: Json
          motivo: string | null
          nombre: string
          notas: string | null
          pago_actualizado_en: string | null
          pago_ambiente: string | null
          pago_estado: string
          pago_metodo: string | null
          pago_monto: number | null
          pago_referencia: string | null
          pago_transaccion: string | null
          subtotal: number
          telefono: string
          texto_autorizacion: string
          tipo: string
          total: number
          total_cliente: number | null
          venta_id: string | null
          zona_hasta_km: number | null
          zona_por: string | null
        }
        Insert: {
          actualizado_en?: string
          autoriza_datos: boolean
          barrio?: string | null
          cliente_lat?: number | null
          cliente_lng?: number | null
          codigo: string
          correo?: string | null
          costo_domicilio?: number
          creado_en?: string
          cupon_codigo?: string | null
          cupon_id?: string | null
          descuento_cupon?: number
          direccion?: string | null
          distancia_km?: number | null
          empresa?: string | null
          entrega?: string
          estado?: string
          historial?: Json
          id?: string
          items: Json
          motivo?: string | null
          nombre: string
          notas?: string | null
          pago_actualizado_en?: string | null
          pago_ambiente?: string | null
          pago_estado?: string
          pago_metodo?: string | null
          pago_monto?: number | null
          pago_referencia?: string | null
          pago_transaccion?: string | null
          subtotal: number
          telefono: string
          texto_autorizacion: string
          tipo: string
          total: number
          total_cliente?: number | null
          venta_id?: string | null
          zona_hasta_km?: number | null
          zona_por?: string | null
        }
        Update: {
          actualizado_en?: string
          autoriza_datos?: boolean
          barrio?: string | null
          cliente_lat?: number | null
          cliente_lng?: number | null
          codigo?: string
          correo?: string | null
          costo_domicilio?: number
          creado_en?: string
          cupon_codigo?: string | null
          cupon_id?: string | null
          descuento_cupon?: number
          direccion?: string | null
          distancia_km?: number | null
          empresa?: string | null
          entrega?: string
          estado?: string
          historial?: Json
          id?: string
          items?: Json
          motivo?: string | null
          nombre?: string
          notas?: string | null
          pago_actualizado_en?: string | null
          pago_ambiente?: string | null
          pago_estado?: string
          pago_metodo?: string | null
          pago_monto?: number | null
          pago_referencia?: string | null
          pago_transaccion?: string | null
          subtotal?: number
          telefono?: string
          texto_autorizacion?: string
          tipo?: string
          total?: number
          total_cliente?: number | null
          venta_id?: string | null
          zona_hasta_km?: number | null
          zona_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_web_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          activo: boolean
          created_at: string
          email: string | null
          foto_enlace: string | null
          foto_subida: string | null
          foto_url: string | null
          id: string
          nombre_completo: string
          politicas_aceptadas_en: string | null
          politicas_version: string | null
          rol: string
          salario_base: number | null
          telefono: string | null
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          email?: string | null
          foto_enlace?: string | null
          foto_subida?: string | null
          foto_url?: string | null
          id?: string
          nombre_completo: string
          politicas_aceptadas_en?: string | null
          politicas_version?: string | null
          rol?: string
          salario_base?: number | null
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          email?: string | null
          foto_enlace?: string | null
          foto_subida?: string | null
          foto_url?: string | null
          id?: string
          nombre_completo?: string
          politicas_aceptadas_en?: string | null
          politicas_version?: string | null
          rol?: string
          salario_base?: number | null
          telefono?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      promocion_productos: {
        Row: {
          centenar: boolean
          porcentaje: number | null
          precio: number | null
          producto_id: string
          promocion_id: string
        }
        Insert: {
          centenar?: boolean
          porcentaje?: number | null
          precio?: number | null
          producto_id: string
          promocion_id: string
        }
        Update: {
          centenar?: boolean
          porcentaje?: number | null
          precio?: number | null
          producto_id?: string
          promocion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promocion_productos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promocion_productos_promocion_id_fkey"
            columns: ["promocion_id"]
            isOneToOne: false
            referencedRelation: "promociones"
            referencedColumns: ["id"]
          },
        ]
      }
      promociones: {
        Row: {
          activa: boolean
          creado_por: string | null
          created_at: string
          descuento_pct: number | null
          desde: string
          hasta: string
          id: string
          nombre: string
          updated_at: string
        }
        Insert: {
          activa?: boolean
          creado_por?: string | null
          created_at?: string
          descuento_pct?: number | null
          desde: string
          hasta: string
          id?: string
          nombre: string
          updated_at?: string
        }
        Update: {
          activa?: boolean
          creado_por?: string | null
          created_at?: string
          descuento_pct?: number | null
          desde?: string
          hasta?: string
          id?: string
          nombre?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promociones_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proveedores: {
        Row: {
          activo: boolean
          contacto: string | null
          created_at: string
          direccion: string | null
          email: string | null
          id: string
          logo_enlace: string | null
          logo_subido: string | null
          logo_url: string | null
          nit_ruc: string | null
          nombre: string
          notas: string | null
          sitio_web: string | null
          telefono: string | null
          updated_at: string
        }
        Insert: {
          activo?: boolean
          contacto?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          id?: string
          logo_enlace?: string | null
          logo_subido?: string | null
          logo_url?: string | null
          nit_ruc?: string | null
          nombre: string
          notas?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          activo?: boolean
          contacto?: string | null
          created_at?: string
          direccion?: string | null
          email?: string | null
          id?: string
          logo_enlace?: string | null
          logo_subido?: string | null
          logo_url?: string | null
          nit_ruc?: string | null
          nombre?: string
          notas?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      recepcion_items: {
        Row: {
          antes: Json | null
          cantidad_almacen: number
          cantidad_averiada: number
          cantidad_contada: number | null
          cantidad_facturada: number
          contado_at: string | null
          contado_por: string | null
          costo_unitario: number
          created_at: string
          descripcion: string
          id: string
          ingresado_almacen: number
          ingresado_bodega: number
          precio_aprobado: number | null
          producto_id: string | null
          recepcion_id: string
          referencia: string | null
          stock_ingresado: number
        }
        Insert: {
          antes?: Json | null
          cantidad_almacen?: number
          cantidad_averiada?: number
          cantidad_contada?: number | null
          cantidad_facturada: number
          contado_at?: string | null
          contado_por?: string | null
          costo_unitario: number
          created_at?: string
          descripcion: string
          id?: string
          ingresado_almacen?: number
          ingresado_bodega?: number
          precio_aprobado?: number | null
          producto_id?: string | null
          recepcion_id: string
          referencia?: string | null
          stock_ingresado?: number
        }
        Update: {
          antes?: Json | null
          cantidad_almacen?: number
          cantidad_averiada?: number
          cantidad_contada?: number | null
          cantidad_facturada?: number
          contado_at?: string | null
          contado_por?: string | null
          costo_unitario?: number
          created_at?: string
          descripcion?: string
          id?: string
          ingresado_almacen?: number
          ingresado_bodega?: number
          precio_aprobado?: number | null
          producto_id?: string | null
          recepcion_id?: string
          referencia?: string | null
          stock_ingresado?: number
        }
        Relationships: [
          {
            foreignKeyName: "recepcion_items_contado_por_fkey"
            columns: ["contado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recepcion_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recepcion_items_recepcion_id_fkey"
            columns: ["recepcion_id"]
            isOneToOne: false
            referencedRelation: "recepciones"
            referencedColumns: ["id"]
          },
        ]
      }
      recepciones: {
        Row: {
          adjuntos: Json
          cerrada_at: string | null
          cerrada_por: string | null
          costos_con_iva: boolean
          creada_por: string | null
          created_at: string
          estado: string
          factura_electronica: Json | null
          factura_id: string
          fecha_factura: string
          id: string
          nota_cierre: string | null
          nota_resolucion: string | null
          numero_factura: string | null
          precios_aprobados_at: string | null
          proveedor_id: string
          resuelta_at: string | null
        }
        Insert: {
          adjuntos?: Json
          cerrada_at?: string | null
          cerrada_por?: string | null
          costos_con_iva?: boolean
          creada_por?: string | null
          created_at?: string
          estado?: string
          factura_electronica?: Json | null
          factura_id: string
          fecha_factura: string
          id?: string
          nota_cierre?: string | null
          nota_resolucion?: string | null
          numero_factura?: string | null
          precios_aprobados_at?: string | null
          proveedor_id: string
          resuelta_at?: string | null
        }
        Update: {
          adjuntos?: Json
          cerrada_at?: string | null
          cerrada_por?: string | null
          costos_con_iva?: boolean
          creada_por?: string | null
          created_at?: string
          estado?: string
          factura_electronica?: Json | null
          factura_id?: string
          fecha_factura?: string
          id?: string
          nota_cierre?: string | null
          nota_resolucion?: string | null
          numero_factura?: string | null
          precios_aprobados_at?: string | null
          proveedor_id?: string
          resuelta_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recepciones_cerrada_por_fkey"
            columns: ["cerrada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recepciones_creada_por_fkey"
            columns: ["creada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recepciones_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: true
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recepciones_proveedor_id_fkey"
            columns: ["proveedor_id"]
            isOneToOne: false
            referencedRelation: "proveedores"
            referencedColumns: ["id"]
          },
        ]
      }
      retiros: {
        Row: {
          created_at: string
          fecha: string
          id: string
          monto: number
          observaciones: string
          origen: string
          realizado_por: string
          registrado_por: string | null
        }
        Insert: {
          created_at?: string
          fecha: string
          id?: string
          monto: number
          observaciones: string
          origen: string
          realizado_por: string
          registrado_por?: string | null
        }
        Update: {
          created_at?: string
          fecha?: string
          id?: string
          monto?: number
          observaciones?: string
          origen?: string
          realizado_por?: string
          registrado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retiros_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retiros_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saldos_medios_pago: {
        Row: {
          id: string
          medio: string
          saldo_acumulado: number
          updated_at: string
        }
        Insert: {
          id?: string
          medio: string
          saldo_acumulado?: number
          updated_at?: string
        }
        Update: {
          id?: string
          medio?: string
          saldo_acumulado?: number
          updated_at?: string
        }
        Relationships: []
      }
      servicios: {
        Row: {
          activo: boolean
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
          precio: number
          updated_at: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre: string
          precio: number
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre?: string
          precio?: number
          updated_at?: string
        }
        Relationships: []
      }
      suscripciones_push: {
        Row: {
          auth: string
          creado_en: string
          dispositivo: string | null
          endpoint: string
          id: string
          p256dh: string
          ultimo_aviso: string | null
          usuario_id: string
        }
        Insert: {
          auth: string
          creado_en?: string
          dispositivo?: string | null
          endpoint: string
          id?: string
          p256dh: string
          ultimo_aviso?: string | null
          usuario_id: string
        }
        Update: {
          auth?: string
          creado_en?: string
          dispositivo?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          ultimo_aviso?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "suscripciones_push_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tareas: {
        Row: {
          asignado_a: string | null
          creado_por: string
          created_at: string
          descripcion: string | null
          estado: string
          fecha_limite: string | null
          hecha_en: string | null
          hecha_por: string | null
          id: string
          nota: string | null
          plantilla_id: string | null
          prioridad: string
          titulo: string
        }
        Insert: {
          asignado_a?: string | null
          creado_por?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          fecha_limite?: string | null
          hecha_en?: string | null
          hecha_por?: string | null
          id?: string
          nota?: string | null
          plantilla_id?: string | null
          prioridad?: string
          titulo: string
        }
        Update: {
          asignado_a?: string | null
          creado_por?: string
          created_at?: string
          descripcion?: string | null
          estado?: string
          fecha_limite?: string | null
          hecha_en?: string | null
          hecha_por?: string | null
          id?: string
          nota?: string | null
          plantilla_id?: string | null
          prioridad?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "tareas_asignado_a_fkey"
            columns: ["asignado_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tareas_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tareas_hecha_por_fkey"
            columns: ["hecha_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tareas_plantilla_id_fkey"
            columns: ["plantilla_id"]
            isOneToOne: false
            referencedRelation: "tareas_plantillas"
            referencedColumns: ["id"]
          },
        ]
      }
      tareas_plantillas: {
        Row: {
          asignado_a: string | null
          creado_por: string
          created_at: string
          descripcion: string | null
          id: string
          prioridad: string
          titulo: string
          veces_usada: number
        }
        Insert: {
          asignado_a?: string | null
          creado_por?: string
          created_at?: string
          descripcion?: string | null
          id?: string
          prioridad?: string
          titulo: string
          veces_usada?: number
        }
        Update: {
          asignado_a?: string | null
          creado_por?: string
          created_at?: string
          descripcion?: string | null
          id?: string
          prioridad?: string
          titulo?: string
          veces_usada?: number
        }
        Relationships: [
          {
            foreignKeyName: "tareas_plantillas_asignado_a_fkey"
            columns: ["asignado_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tareas_plantillas_creado_por_fkey"
            columns: ["creado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      unidades_medida: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nombre: string
          orden: number
        }
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre: string
          orden?: number
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre?: string
          orden?: number
        }
        Relationships: []
      }
      venta_items: {
        Row: {
          cantidad: number
          cantidad_fraccion: number | null
          costo_unitario: number
          descuento_habilitado: boolean
          descuento_linea: number
          descuento_porcentaje: number
          es_fraccionado: boolean
          id: string
          iva_unitario: number
          kit_id: string | null
          lista_precio_id: string | null
          nombre_producto: string
          precio_cantidad_desde: number | null
          precio_unitario: number
          producto_id: string
          promocion_id: string | null
          subtotal_linea: number
          venta_id: string
        }
        Insert: {
          cantidad?: number
          cantidad_fraccion?: number | null
          costo_unitario?: number
          descuento_habilitado?: boolean
          descuento_linea?: number
          descuento_porcentaje?: number
          es_fraccionado?: boolean
          id?: string
          iva_unitario?: number
          kit_id?: string | null
          lista_precio_id?: string | null
          nombre_producto: string
          precio_cantidad_desde?: number | null
          precio_unitario: number
          producto_id: string
          promocion_id?: string | null
          subtotal_linea: number
          venta_id: string
        }
        Update: {
          cantidad?: number
          cantidad_fraccion?: number | null
          costo_unitario?: number
          descuento_habilitado?: boolean
          descuento_linea?: number
          descuento_porcentaje?: number
          es_fraccionado?: boolean
          id?: string
          iva_unitario?: number
          kit_id?: string | null
          lista_precio_id?: string | null
          nombre_producto?: string
          precio_cantidad_desde?: number | null
          precio_unitario?: number
          producto_id?: string
          promocion_id?: string | null
          subtotal_linea?: number
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venta_items_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_lista_precio_id_fkey"
            columns: ["lista_precio_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_promocion_id_fkey"
            columns: ["promocion_id"]
            isOneToOne: false
            referencedRelation: "promociones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_items_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      venta_pagos: {
        Row: {
          created_at: string
          id: string
          metodo: string
          monto: number
          monto_recibido: number | null
          venta_id: string
          vueltas: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          metodo: string
          monto: number
          monto_recibido?: number | null
          venta_id: string
          vueltas?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          metodo?: string
          monto?: number
          monto_recibido?: number | null
          venta_id?: string
          vueltas?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "venta_pagos_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      venta_servicios: {
        Row: {
          created_at: string
          id: string
          nombre_servicio: string
          precio_aplicado: number
          servicio_id: string | null
          venta_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          nombre_servicio: string
          precio_aplicado: number
          servicio_id?: string | null
          venta_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nombre_servicio?: string
          precio_aplicado?: number
          servicio_id?: string | null
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venta_servicios_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venta_servicios_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: false
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas: {
        Row: {
          anulada_por: string | null
          cliente_id: string
          created_at: string
          descuento_global: number
          descuento_habilitado: boolean
          descuento_tipo: string | null
          descuento_total_porcentaje: number
          empleado_id: string
          estado: string
          factura_electronica: boolean
          fecha: string
          hora: string
          id: string
          monto_devolucion: number
          motivo_anulacion: string | null
          numero_ticket: number
          observaciones: string | null
          subtotal: number
          tipo_pago: string
          total: number
          total_descuentos: number
          total_iva: number
          total_redondeado: number | null
        }
        Insert: {
          anulada_por?: string | null
          cliente_id: string
          created_at?: string
          descuento_global?: number
          descuento_habilitado?: boolean
          descuento_tipo?: string | null
          descuento_total_porcentaje?: number
          empleado_id: string
          estado?: string
          factura_electronica?: boolean
          fecha?: string
          hora?: string
          id?: string
          monto_devolucion?: number
          motivo_anulacion?: string | null
          numero_ticket: number
          observaciones?: string | null
          subtotal: number
          tipo_pago: string
          total: number
          total_descuentos?: number
          total_iva?: number
          total_redondeado?: number | null
        }
        Update: {
          anulada_por?: string | null
          cliente_id?: string
          created_at?: string
          descuento_global?: number
          descuento_habilitado?: boolean
          descuento_tipo?: string | null
          descuento_total_porcentaje?: number
          empleado_id?: string
          estado?: string
          factura_electronica?: boolean
          fecha?: string
          hora?: string
          id?: string
          monto_devolucion?: number
          motivo_anulacion?: string | null
          numero_ticket?: number
          observaciones?: string | null
          subtotal?: number
          tipo_pago?: string
          total?: number
          total_descuentos?: number
          total_iva?: number
          total_redondeado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ventas_anulada_por_fkey"
            columns: ["anulada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas_credito: {
        Row: {
          cliente_id: string
          created_at: string
          estado: string
          fecha_pago_programada: string | null
          id: string
          monto_original: number
          notas: string | null
          saldo_pendiente: number
          updated_at: string
          venta_id: string
        }
        Insert: {
          cliente_id: string
          created_at?: string
          estado?: string
          fecha_pago_programada?: string | null
          id?: string
          monto_original?: number
          notas?: string | null
          saldo_pendiente?: number
          updated_at?: string
          venta_id: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          estado?: string
          fecha_pago_programada?: string | null
          id?: string
          monto_original?: number
          notas?: string | null
          saldo_pendiente?: number
          updated_at?: string
          venta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ventas_credito_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_credito_venta_id_fkey"
            columns: ["venta_id"]
            isOneToOne: true
            referencedRelation: "ventas"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas_en_curso: {
        Row: {
          actualizado_en: string
          borrador_desde: string | null
          cliente_nombre: string | null
          creado_en: string
          datos: Json
          estado: string
          id: string
          lineas: number
          nota: string | null
          total: number
          transferida_en: string | null
          transferida_por: string | null
          vendedor_id: string
        }
        Insert: {
          actualizado_en?: string
          borrador_desde?: string | null
          cliente_nombre?: string | null
          creado_en?: string
          datos?: Json
          estado?: string
          id?: string
          lineas?: number
          nota?: string | null
          total?: number
          transferida_en?: string | null
          transferida_por?: string | null
          vendedor_id: string
        }
        Update: {
          actualizado_en?: string
          borrador_desde?: string | null
          cliente_nombre?: string | null
          creado_en?: string
          datos?: Json
          estado?: string
          id?: string
          lineas?: number
          nota?: string | null
          total?: number
          transferida_en?: string | null
          transferida_por?: string | null
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ventas_en_curso_transferida_por_fkey"
            columns: ["transferida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ventas_en_curso_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancelar_cobro_mostrador: { Args: { p_id: string }; Returns: undefined }
      confirmar_cobro_manual: {
        Args: { p_id: string; p_nota?: string | null }
        Returns: undefined
      }
      crear_cobro_mostrador: {
        Args: { p_medio?: string | null; p_monto: number; p_tipo: string }
        Returns: {
          ambiente: string | null
          confirmado_en: string | null
          confirmado_por: string | null
          creado_en: string
          creado_por: string
          estado: string
          id: string
          medio: string | null
          metodo: string | null
          monto: number
          nota: string | null
          referencia: string
          tipo: string
          transaccion: string | null
          vence_en: string
          venta_id: string | null
        }
      }
      eliminar_recepcion: {
        Args: { p_recepcion_id: string }
        Returns: Json
      }
      garantia_duplicado_llave: {
        Args: {
          p_cantidad?: number
          p_duplicado_id: string
          p_hecho_por?: string
          p_medio?: string
          p_monto?: number
          p_nota?: string
          p_producto_id?: string
          p_tipo: string
        }
        Returns: Json
      }
      personal_activo: { Args: never; Returns: boolean }
      registrar_duplicados_llave: {
        Args: { p_llaves: Json }
        Returns: string[]
      }
      vincular_venta_cobro: {
        Args: { p_id: string; p_venta_id: string }
        Returns: undefined
      }
      aceptar_politicas_sistema: {
        Args: { p_version: string }
        Returns: undefined
      }
      guardar_secreto_pagos: {
        Args: { p_nombre: string; p_valor: string }
        Returns: undefined
      }
      preparar_pago_pedido: {
        Args: { p_ambiente: string; p_codigo: string }
        Returns: Json
      }
      registrar_evento_pago: {
        Args: {
          p_ambiente: string | null
          p_estado: string
          p_evento: Json
          p_metodo: string | null
          p_monto_centavos: number
          p_referencia: string
          p_transaccion: string
          p_valido: boolean
        }
        Returns: string
      }
      secretos_pagos: { Args: never; Returns: Json }
      secretos_pagos_guardados: {
        Args: never
        Returns: { actualizado: string; nombre: string }[]
      }
      abrir_turno_asistente: {
        Args: {
          p_entrada: Json
          p_limite_dia?: number
          p_nombre: string | null
          p_telefono: string
          p_whatsapp_id: string
        }
        Returns: Json
      }
      estado_pedidos_cliente: {
        Args: { p_pedidos: Json }
        Returns: Json
      }
      verificar_pago_cliente: {
        Args: { p_clave: string; p_codigo: string }
        Returns: Json
      }
      gasto_asistente_ia_mes: { Args: never; Returns: number }
      guardar_secreto_correo: { Args: { p_valor: string }; Returns: undefined }
      guardar_secreto_whatsapp: {
        Args: { p_nombre: string; p_valor: string }
        Returns: undefined
      }
      secretos_whatsapp: {
        Args: never
        Returns: Json
      }
      secretos_correo: { Args: never; Returns: Json }
      secretos_correo_guardados: {
        Args: never
        Returns: { actualizado: string; nombre: string }[]
      }
      secretos_whatsapp_guardados: {
        Args: never
        Returns: { actualizado: string; nombre: string }[]
      }
      tomar_conversacion: {
        Args: { p_telefono: string }
        Returns: Database["public"]["Tables"]["asistente_conversaciones"]["Row"]
      }
      devolver_conversacion: {
        Args: { p_telefono: string }
        Returns: undefined
      }
      preparar_respuesta_asesor: {
        Args: { p_telefono: string; p_texto: string }
        Returns: number
      }
      marcar_envio_asesor: {
        Args: { p_id: number; p_ok: boolean; p_whatsapp_id?: string }
        Returns: undefined
      }
      borrar_conversacion_asistente: {
        Args: { p_telefono: string }
        Returns: undefined
      }
      cerrar_turno_asistente: {
        Args: { p_acciones: Json; p_estado: Json; p_salidas: Json; p_telefono: string }
        Returns: undefined
      }
      borrar_facturas_simuladas: { Args: never; Returns: number }
      guardar_secreto_facturacion: {
        Args: { p_nombre: string; p_valor: string }
        Returns: undefined
      }
      preparar_factura_electronica: {
        Args: { p_venta_id: string }
        Returns: string
      }
      preparar_nota_credito: {
        Args: { p_devolucion_id?: string; p_factura_id: string }
        Returns: string
      }
      registrar_resultado_factura: {
        Args: {
          p_cufe: string | null
          p_emitida_en: string | null
          p_externo_id?: string | null
          p_estado: string
          p_id: string
          p_mensajes: Json
          p_respuesta: Json
          p_xml: string | null
        }
        Returns: undefined
      }
      secretos_facturacion: { Args: never; Returns: Json }
      secretos_facturacion_guardados: {
        Args: never
        Returns: { actualizado: string; nombre: string }[]
      }
      abrir_caja: { Args: { p_monto_base: number }; Returns: string }
      aceptar_venta_en_curso: { Args: { p_id: string }; Returns: undefined }
      actualizar_denominaciones: {
        Args: { p_denominaciones: Json; p_tipo: string }
        Returns: undefined
      }
      actualizar_fecha_pago_credito: {
        Args: {
          p_fecha_pago: string
          p_notas?: string
          p_venta_credito_id: string
        }
        Returns: undefined
      }
      adjuntar_archivo_recepcion: {
        Args: {
          p_nombre: string
          p_peso: number
          p_recepcion_id: string
          p_ruta: string
          p_tipo: string
        }
        Returns: Json
      }
      avisos_clave_valida: { Args: { p_clave: string }; Returns: boolean }
      agotados_mas_pedidos: {
        Args: { p_dias?: number }
        Returns: {
          codigo: string
          nombre: string
          pedidos_web: number
          producto_id: string
          stock_actual: number
          stock_minimo: number
          ultima_vez: string
          unidades_pedidas: number
          unidades_vendidas: number
        }[]
      }
      anular_cupon_emitido: {
        Args: { p_id: string }
        Returns: undefined
      }
      anular_venta: {
        Args: {
          p_medio_devolucion?: string
          p_motivo: string
          p_venta_id: string
        }
        Returns: undefined
      }
      aplicar_escala_precios: { Args: { p_precios: Json }; Returns: number }
      aprobar_precios_recepcion: {
        Args: { p_precios: Json; p_recepcion_id: string }
        Returns: number
      }
      asignar_lista_cliente: {
        Args: { p_cliente_id: string; p_lista_id: string | null }
        Returns: undefined
      }
      buscar_clientes: {
        Args: { p_query: string }
        Returns: {
          email: string
          es_cliente_generico: boolean
          id: string
          nit_cc: string
          nombre: string
          similitud: number
          telefono: string
        }[]
      }
      buscar_productos: {
        Args: { p_query: string }
        Returns: {
          cantidad_minima_venta: number
          cantidad_total_unidad: number
          codigo: string
          descripcion: string
          id: string
          imagen_url: string
          iva_incluido: boolean
          marca: string
          medida_venta: string
          nombre: string
          peso_unitario_g: number
          porcentaje_iva: number
          precio_por_unidad_medida: number
          precio_venta: number
          precios_cantidad: Json
          precios_fraccion: Json
          promocion: Json
          remanente_fraccion: number
          similitud: number
          stock_almacen: number
          stock_bodega: number
          tiene_iva: boolean
          ubicacion: string
          unidad_medida: string
          vender_por_fraccion: boolean
        }[]
      }
      calcular_rotacion_productos: {
        Args: { p_dias?: number; p_producto_ids: string[] }
        Returns: {
          dias_con_datos: number
          producto_id: string
          rotacion_diaria: number
          unidades_vendidas: number
        }[]
      }
      claves_vapid: {
        Args: never
        Returns: {
          privada: string
          publica: string
        }[]
      }
      cambiar_estado_pedido_web: {
        Args: { p_estado: string; p_id: string; p_motivo?: string }
        Returns: undefined
      }
      cambiar_productos: {
        Args: {
          p_items_agregar: Json
          p_items_retirar: Json
          p_medio_pago?: string
          p_observacion: string
          p_venta_id: string
        }
        Returns: Json
      }
      canjear_cupon_venta: {
        Args: { p_codigo: string; p_venta_id: string }
        Returns: Json
      }
      cerrar_caja: {
        Args: {
          p_conteo_cierre?: Json
          p_notas?: string
          p_observacion_inconsistencia?: string
        }
        Returns: undefined
      }
      cerrar_caja_arqueo: {
        Args: {
          p_conteo_base: Json
          p_conteo_sobrante: Json
          p_observacion_diferencia?: string
        }
        Returns: Json
      }
      cerrar_recepcion: {
        Args: { p_nota?: string; p_recepcion_id: string }
        Returns: string
      }
      contar_renglon_recepcion: {
        Args: {
          p_cantidad_almacen?: number
          p_cantidad_averiada?: number
          p_cantidad_contada: number
          p_renglon_id: string
        }
        Returns: number
      }
      crear_miembro_familia_renglon: {
        Args: {
          p_caracteristica: string
          p_codigo?: string
          p_marca: string
          p_producto_base_id: string
          p_renglon_id: string
          p_unidad_medida: string
        }
        Returns: string
      }
      crear_recepcion: {
        Args: {
          p_costos_con_iva: boolean
          p_fecha_emision: string
          p_fecha_vencimiento?: string
          p_monto_total: number
          p_notas?: string
          p_numero_factura?: string
          p_proveedor_id: string
        }
        Returns: string
      }
      devolver_productos: {
        Args: {
          p_items_devolucion: Json
          p_medio_devolucion?: string
          p_observacion: string
          p_venta_id: string
        }
        Returns: undefined
      }
      editar_factura_proveedor: {
        Args: {
          p_factura_id: string
          p_fecha_emision: string
          p_fecha_vencimiento: string
          p_monto_total: number
          p_notas: string
          p_numero_factura: string
        }
        Returns: undefined
      }
      editar_familia: {
        Args: {
          p_familia_id: string
          p_imagen_url?: string
          p_nombre_base: string
        }
        Returns: number
      }
      editar_grupo_medidas: {
        Args: {
          p_cambiar_imagen?: boolean
          p_caracteristica: string
          p_caracteristica_nueva: string
          p_familia_id: string
          p_imagen_url?: string
          p_marca: string
        }
        Returns: number
      }
      eliminar_cupon: {
        Args: { p_id: string }
        Returns: undefined
      }
      eliminar_kit: { Args: { p_id: string }; Returns: undefined }
      eliminar_lista_precios: { Args: { p_id: string }; Returns: string }
      eliminar_producto_desactivado: {
        Args: { p_producto_id: string }
        Returns: undefined
      }
      emparejar_productos_factura: {
        Args: { p_proveedor_id: string; p_renglones: Json }
        Returns: {
          como: string
          linea: number
          nombre: string
          parecido: number
          producto_id: string
        }[]
      }
      eliminar_promocion: { Args: { p_id: string }; Returns: string }
      emitir_cupones_venta: {
        Args: { p_venta_id: string }
        Returns: Json
      }
      fn_bitacora_escribir: {
        Args: {
          p_accion: string
          p_detalle: Json
          p_registro_id: string
          p_resumen: string
          p_tabla: string
        }
        Returns: undefined
      }
      fn_borrar_producto: {
        Args: { p_producto_id: string }
        Returns: undefined
      }
      guardar_cupon: {
        Args: {
          p_activo: boolean
          p_categorias: string[] | null
          p_codigo: string | null
          p_desde: string | null
          p_descripcion: string | null
          p_descuento_pct: number
          p_dias_vigencia: number | null
          p_disparador: string | null
          p_hasta: string | null
          p_id: string | null
          p_minimo_compra: number
          p_monto_disparo: number | null
          p_nombre: string
          p_tipo: string
          p_usos_max: number | null
        }
        Returns: string
      }
      guardar_familia: {
        Args: {
          p_base: Json
          p_desactivar?: string[]
          p_familia_id?: string
          p_nombre_base: string
          p_operaciones: Json
        }
        Returns: string
      }
      guardar_claves_vapid: {
        Args: { p_privada: string; p_publica: string }
        Returns: undefined
      }
      guardar_suscripcion_push: {
        Args: {
          p_auth: string
          p_dispositivo?: string
          p_endpoint: string
          p_p256dh: string
        }
        Returns: undefined
      }
      guardar_kit: {
        Args: {
          p_activo: boolean
          p_banner?: boolean
          p_descripcion: string | null
          p_descuento_pct?: number
          p_id: string | null
          p_imagen_url: string | null
          p_nombre: string
          p_orden: number
          p_productos: Json
          p_publicado_web: boolean
        }
        Returns: string
      }
      guardar_lista_precios: {
        Args: {
          p_activa: boolean
          p_descuento_pct: number | null
          p_id: string | null
          p_nombre: string
          p_notas: string | null
          p_productos: Json
        }
        Returns: string
      }
      guardar_pesos_unitarios: { Args: { p_pesos: Json }; Returns: number }
      guardar_precios_cantidad: {
        Args: { p_origen?: string; p_productos: Json }
        Returns: number
      }
      guardar_promocion: {
        Args: {
          p_activa: boolean
          p_descuento_pct: number | null
          p_desde: string
          p_hasta: string
          p_id: string | null
          p_nombre: string
          p_productos: Json
        }
        Returns: string
      }
      guardar_producto: {
        Args: {
          p_activar?: boolean
          p_datos: Json
          p_empleado_id?: string
          p_producto_id?: string
          p_proveedores: Json
          p_proveedores_eliminados?: string[]
        }
        Returns: string
      }
      guardar_renglon_recepcion: {
        Args: { p_recepcion_id: string; p_renglon: Json }
        Returns: string
      }
      is_admin: { Args: never; Returns: boolean }
      marcar_busqueda: {
        Args: { p_estado: string; p_id: string; p_nota?: string }
        Returns: undefined
      }
      importar_factura_recepcion: {
        Args: {
          p_datos: Json
          p_fecha_emision: string
          p_fecha_vencimiento?: string
          p_monto_total: number
          p_notas?: string
          p_numero_factura?: string
          p_proveedor_id: string
          p_renglones: Json
        }
        Returns: string
      }
      marcar_tarea: {
        Args: { p_hecha: boolean; p_nota?: string; p_tarea_id: string }
        Returns: undefined
      }
      asignar_ubicaciones_producto: {
        Args: { p_confirmar?: boolean; p_producto_id: string; p_ubicaciones: string[] }
        Returns: number
      }
      gestionar_productos_ubicacion: {
        Args: { p_accion: string; p_destino?: string; p_productos?: string[]; p_ubicacion_id: string }
        Returns: number
      }
      ruta_ubicacion: { Args: { p_id: string }; Returns: string }
      texto_ubicaciones_producto: { Args: { p_producto_id: string }; Returns: string }
      mapa_completo: { Args: never; Returns: Json }
      mapa_conteos: { Args: never; Returns: Json }
      marcar_productos_revisados: {
        Args: { p_ids: string[] }
        Returns: number
      }
      mover_productos: {
        Args: {
          p_caracteristica?: string
          p_categoria_id?: string
          p_familia?: string
          p_producto_ids: string[]
        }
        Returns: number
      }
      mover_stock_bodega_almacen: {
        Args: { p_cantidad: number; p_producto_id: string }
        Returns: undefined
      }
      kits_venta: {
        Args: never
        Returns: {
          componentes: Json
          descuento_pct: number
          id: string
          nombre: string
        }[]
      }
      ordenar_medidas: {
        Args: { p_producto_ids: string[]; p_restablecer?: boolean }
        Returns: undefined
      }
      precio_kit: {
        Args: { p_pct: number; p_producto_id: string }
        Returns: number
      }
      precio_especial: {
        Args: { p_cliente_id: string; p_producto_id: string }
        Returns: {
          hasta: string | null
          lista_id: string | null
          nombre: string
          precio: number
          promocion_id: string | null
        }[]
      }
      precio_lista: {
        Args: { p_cliente_id: string; p_producto_id: string }
        Returns: {
          lista_id: string
          nombre: string
          precio: number
        }[]
      }
      precios_especiales: {
        Args: { p_cliente_id: string; p_productos: string[] }
        Returns: {
          especial: Json
          producto_id: string
        }[]
      }
      prefijo_codigo_producto: { Args: { p_nombre: string }; Returns: string }
      producto_tiene_registros: {
        Args: { p_producto_id: string }
        Returns: boolean
      }
      precio_promocion: {
        Args: { p_momento?: string; p_producto_id: string }
        Returns: {
          hasta: string
          nombre: string
          precio: number
          promocion_id: string
        }[]
      }
      promociones_vigentes: {
        Args: { p_productos: string[] }
        Returns: {
          producto_id: string
          promocion: Json
        }[]
      }
      purgar_productos_desactivados: { Args: never; Returns: number }
      quitar_archivo_recepcion: {
        Args: { p_recepcion_id: string; p_ruta: string }
        Returns: Json
      }
      quitar_renglon_recepcion: {
        Args: { p_renglon_id: string }
        Returns: undefined
      }
      quitar_suscripcion_push: { Args: { p_endpoint: string }; Returns: undefined }
      rechazar_venta_en_curso: { Args: { p_id: string }; Returns: undefined }
      recibir_garantia: {
        Args: { p_garantia_id: string; p_stock_destino?: string }
        Returns: undefined
      }
      referencia_comparable: { Args: { p_ref: string }; Returns: string }
      registrar_abono_credito: {
        Args: {
          p_fuentes: Json
          p_monto: number
          p_observaciones?: string
          p_venta_credito_id: string
        }
        Returns: undefined
      }
      registrar_conteo_inventario: {
        Args: { p_conteos: Json }
        Returns: number
      }
      registrar_garantia: {
        Args: {
          p_cantidad: number
          p_devolucion_id?: string
          p_observaciones?: string
          p_producto_id: string
          p_proveedor_id: string
          p_venta_id?: string
        }
        Returns: string
      }
      registrar_gasto_caja: {
        Args: {
          p_categoria: string
          p_concepto: string
          p_fuentes: Json
          p_monto: number
          p_notas?: string
          p_proveedor_id?: string
        }
        Returns: undefined
      }
      registrar_nomina: {
        Args: {
          p_bonificaciones?: number
          p_concepto_bonificacion?: string
          p_concepto_deduccion?: string
          p_deducciones?: number
          p_empleado_id: string
          p_fecha: string
          p_horas_trabajadas?: number
          p_metodo_pago?: string
          p_notas?: string
          p_salario_base?: number
        }
        Returns: string
      }
      registrar_pago_factura: {
        Args: {
          p_factura_id: string
          p_fecha_pago: string
          p_fuentes: Json
          p_monto: number
          p_observaciones?: string
        }
        Returns: undefined
      }
      registrar_retiro: {
        Args: { p_fuentes: Json; p_monto: number; p_observaciones: string }
        Returns: undefined
      }
      registrar_venta: {
        Args: {
          p_cliente_id: string
          p_descuento_habilitado?: boolean
          p_descuento_tipo?: string
          p_descuento_total_porcentaje?: number
          p_factura_electronica?: boolean
          p_items: Json
          p_observaciones?: string
          p_pagos: Json
          p_servicios?: Json
          p_tipo_pago: string
          p_total_manual?: number
        }
        Returns: string
      }
      registrar_venta_con_cupon: {
        Args: {
          p_cliente_id: string
          p_cupon: string
          p_descuento_habilitado?: boolean
          p_descuento_tipo?: string
          p_descuento_total_porcentaje?: number
          p_factura_electronica?: boolean
          p_items: Json
          p_observaciones?: string
          p_pagos: Json
          p_servicios?: Json
          p_tipo_pago: string
          p_total_manual?: number
        }
        Returns: string
      }
      registrar_venta_credito: {
        Args: {
          p_cliente_id: string
          p_descuento_habilitado?: boolean
          p_descuento_tipo?: string
          p_descuento_total_porcentaje?: number
          p_factura_electronica?: boolean
          p_fecha_pago_programada?: string
          p_items: Json
          p_observaciones?: string
          p_servicios?: Json
          p_total_manual?: number
        }
        Returns: string
      }
      registrar_venta_credito_con_cupon: {
        Args: {
          p_cliente_id: string
          p_cupon: string
          p_descuento_habilitado?: boolean
          p_descuento_tipo?: string
          p_descuento_total_porcentaje?: number
          p_factura_electronica?: boolean
          p_fecha_pago_programada?: string
          p_items: Json
          p_observaciones?: string
          p_servicios?: Json
          p_total_manual?: number
        }
        Returns: string
      }
      registrar_venta_pedido_web: {
        Args: { p_id: string; p_venta_id: string }
        Returns: undefined
      }
      resolver_reclamacion_recepcion: {
        Args: { p_nota: string; p_recepcion_id: string }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      siguiente_codigo_producto: {
        Args: { p_prefijo: string }
        Returns: string
      }
      sincronizar_stock_renglon: {
        Args: { p_renglon_id: string; p_usuario_id: string }
        Returns: number
      }
      texto_comparable: { Args: { p_texto: string }; Returns: string }
      transferir_entre_fondos: {
        Args: {
          p_destino: string
          p_monto: number
          p_observaciones?: string
          p_origen: string
        }
        Returns: undefined
      }
      transferir_venta_en_curso: {
        Args: { p_destino: string; p_id: string }
        Returns: undefined
      }
      unir_grupos_medidas: {
        Args: {
          p_caracteristica: string
          p_marca: string
          p_producto_ids: string[]
        }
        Returns: number
      }
      validar_cupon_caja: {
        Args: { p_cliente_id: string | null; p_codigo: string; p_items: Json }
        Returns: Json
      }
      vencer_ventas_en_curso: { Args: never; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  web: {
    Tables: {
      busquedas: {
        Row: {
          texto: string
        }
        Insert: {
          texto: string
        }
        Update: {
          texto?: string
        }
        Relationships: []
      }
      catalogo: {
        Row: {
          actualizado_en: string
          cantidad_minima_venta: number | null
          caracteristica: string | null
          categoria: string
          categoria_id: string
          categoria_imagen_url: string | null
          categoria_slug: string
          codigo: string | null
          creado_en: string
          descripcion: string | null
          destacado: boolean
          disponibilidad: string
          familia: string
          familia_id: string
          familia_imagen_url: string | null
          familia_slug: string
          foto_propia: boolean
          grupo_slug: string
          imagen_url: string | null
          marca: string | null
          medida: string | null
          medida_slug: string
          medida_venta: string | null
          nombre: string
          orden_medida: number | null
          precio: number
          precio_por_unidad_medida: number | null
          precios_cantidad: Json
          precios_fraccion: Json
          promociones: Json
          producto_id: string
          vender_por_fraccion: boolean
        }
        Insert: {
          actualizado_en?: string
          cantidad_minima_venta?: number | null
          caracteristica?: string | null
          categoria: string
          categoria_id: string
          categoria_imagen_url?: string | null
          categoria_slug: string
          codigo?: string | null
          creado_en: string
          descripcion?: string | null
          destacado?: boolean
          disponibilidad: string
          familia: string
          familia_id: string
          familia_imagen_url?: string | null
          familia_slug: string
          foto_propia?: boolean
          grupo_slug: string
          imagen_url?: string | null
          marca?: string | null
          medida?: string | null
          medida_slug: string
          medida_venta?: string | null
          nombre: string
          orden_medida?: number | null
          precio: number
          precio_por_unidad_medida?: number | null
          precios_cantidad?: Json
          precios_fraccion?: Json
          promociones?: Json
          producto_id: string
          vender_por_fraccion?: boolean
        }
        Update: {
          actualizado_en?: string
          cantidad_minima_venta?: number | null
          caracteristica?: string | null
          categoria?: string
          categoria_id?: string
          categoria_imagen_url?: string | null
          categoria_slug?: string
          codigo?: string | null
          creado_en?: string
          descripcion?: string | null
          destacado?: boolean
          disponibilidad?: string
          familia?: string
          familia_id?: string
          familia_imagen_url?: string | null
          familia_slug?: string
          foto_propia?: boolean
          grupo_slug?: string
          imagen_url?: string | null
          marca?: string | null
          medida?: string | null
          medida_slug?: string
          medida_venta?: string | null
          nombre?: string
          orden_medida?: number | null
          precio?: number
          precio_por_unidad_medida?: number | null
          precios_cantidad?: Json
          precios_fraccion?: Json
          promociones?: Json
          producto_id?: string
          vender_por_fraccion?: boolean
        }
        Relationships: []
      }
      cupones: {
        Row: {
          actualizado_en: string
          categorias: string[] | null
          desde: string | null
          descripcion: string | null
          descuento_pct: number
          hash: string
          hasta: string | null
          id: string
          minimo_compra: number
          pista: string
          sal: string
          vueltas: number
        }
        Insert: {
          actualizado_en?: string
          categorias?: string[] | null
          desde?: string | null
          descripcion?: string | null
          descuento_pct: number
          hash: string
          hasta?: string | null
          id: string
          minimo_compra: number
          pista: string
          sal: string
          vueltas: number
        }
        Update: {
          actualizado_en?: string
          categorias?: string[] | null
          desde?: string | null
          descripcion?: string | null
          descuento_pct?: number
          hash?: string
          hasta?: string | null
          id?: string
          minimo_compra?: number
          pista?: string
          sal?: string
          vueltas?: number
        }
        Relationships: []
      }
      cupones_excluidos: {
        Row: {
          descuento_pct: number
          producto_id: string
        }
        Insert: {
          descuento_pct: number
          producto_id: string
        }
        Update: {
          descuento_pct?: number
          producto_id?: string
        }
        Relationships: []
      }
      negocio: {
        Row: {
          actualizado_en: string
          aviso: Json | null
          banners: Json
          categorias: Json
          ciudad: string | null
          dias_especiales: Json
          direccion: string | null
          domicilios: Json
          horario: Json | null
          horario_atencion: string | null
          id: number
          legal: Json
          logo_url: string | null
          nombre: string
          redes_sociales: Json
          telefono: string | null
          ubicacion_local: Json | null
          whatsapp: string | null
        }
        Insert: {
          actualizado_en?: string
          aviso?: Json | null
          banners?: Json
          categorias?: Json
          ciudad?: string | null
          dias_especiales?: Json
          direccion?: string | null
          domicilios?: Json
          horario?: Json | null
          horario_atencion?: string | null
          id?: number
          legal?: Json
          logo_url?: string | null
          nombre: string
          redes_sociales?: Json
          telefono?: string | null
          ubicacion_local?: Json | null
          whatsapp?: string | null
        }
        Update: {
          actualizado_en?: string
          aviso?: Json | null
          banners?: Json
          categorias?: Json
          ciudad?: string | null
          dias_especiales?: Json
          direccion?: string | null
          domicilios?: Json
          horario?: Json | null
          horario_atencion?: string | null
          id?: number
          legal?: Json
          logo_url?: string | null
          nombre?: string
          redes_sociales?: Json
          telefono?: string | null
          ubicacion_local?: Json | null
          whatsapp?: string | null
        }
        Relationships: []
      }
    }
      pedidos: {
        Row: {
          autoriza_datos: boolean
          barrio: string | null
          cliente_lat: number | null
          cliente_lng: number | null
          codigo: string
          correo: string | null
          cupon: string | null
          direccion: string | null
          empresa: string | null
          entrega: string
          items: Json
          nombre: string
          notas: string | null
          recibido_en: string
          telefono: string
          texto_autorizacion: string
          tipo: string
          total_cliente: number | null
          zona_hasta_km: number | null
        }
        Insert: {
          autoriza_datos?: boolean
          barrio?: string | null
          cliente_lat?: number | null
          cliente_lng?: number | null
          codigo: string
          correo?: string | null
          cupon?: string | null
          direccion?: string | null
          empresa?: string | null
          entrega?: string
          items: Json
          nombre: string
          notas?: string | null
          recibido_en?: string
          telefono: string
          texto_autorizacion: string
          tipo?: string
          total_cliente?: number | null
          zona_hasta_km?: number | null
        }
        Update: {
          autoriza_datos?: boolean
          barrio?: string | null
          cliente_lat?: number | null
          cliente_lng?: number | null
          codigo?: string
          correo?: string | null
          cupon?: string | null
          direccion?: string | null
          empresa?: string | null
          entrega?: string
          items?: Json
          nombre?: string
          notas?: string | null
          recibido_en?: string
          telefono?: string
          texto_autorizacion?: string
          tipo?: string
          total_cliente?: number | null
          zona_hasta_km?: number | null
        }
        Relationships: []
      }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
  web: {
    Enums: {},
  },
} as const
