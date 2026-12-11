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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      ai_messages: {
        Row: {
          created_at: string
          id: string
          message_id: string
          parts: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          parts?: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          parts?: NonNullable<Json>
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_threads: {
        Row: {
          created_at: string
          id: string
          titulo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          titulo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          titulo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          cnpj: string
          created_at: string
          endereco: string
          horario_limite_caixa: string | null
          impressao: NonNullable<Json>
          meta_vendas_mensal: number
          nome_fantasia: string
          razao_social: string
          updated_at: string
          user_id: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          cnpj?: string
          created_at?: string
          endereco?: string
          horario_limite_caixa?: string | null
          impressao?: NonNullable<Json>
          meta_vendas_mensal?: number
          nome_fantasia?: string
          razao_social?: string
          updated_at?: string
          user_id: string
          whatsapp?: string
        }
        Update: {
          cnpj?: string
          created_at?: string
          endereco?: string
          horario_limite_caixa?: string | null
          impressao?: NonNullable<Json>
          meta_vendas_mensal?: number
          nome_fantasia?: string
          razao_social?: string
          updated_at?: string
          user_id?: string
          whatsapp?: string
        }
        Relationships: []
      }
      cash_movements: {
        Row: {
          cash_register_id: string
          created_at: string
          id: string
          motivo: string
          tipo: Database["public"]["Enums"]["cash_movement_type"]
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cash_register_id: string
          created_at?: string
          id?: string
          motivo?: string
          tipo: Database["public"]["Enums"]["cash_movement_type"]
          user_id: string
          valor?: number
        }
        Update: {
          cash_register_id?: string
          created_at?: string
          id?: string
          motivo?: string
          tipo?: Database["public"]["Enums"]["cash_movement_type"]
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_registers: {
        Row: {
          aberto_em: string
          contado: number | null
          contado_cartao: number | null
          contado_pix: number | null
          created_at: string
          dia: string
          diferenca: number | null
          diferenca_cartao: number | null
          diferenca_pix: number | null
          fechado_em: string | null
          id: string
          legacy_id: string | null
          troco_inicial: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aberto_em?: string
          contado?: number | null
          contado_cartao?: number | null
          contado_pix?: number | null
          created_at?: string
          dia?: string
          diferenca?: number | null
          diferenca_cartao?: number | null
          diferenca_pix?: number | null
          fechado_em?: string | null
          id?: string
          legacy_id?: string | null
          troco_inicial?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          aberto_em?: string
          contado?: number | null
          contado_cartao?: number | null
          contado_pix?: number | null
          created_at?: string
          dia?: string
          diferenca?: number | null
          diferenca_cartao?: number | null
          diferenca_pix?: number | null
          fechado_em?: string | null
          id?: string
          legacy_id?: string | null
          troco_inicial?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_categories: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_credit_entries: {
        Row: {
          client_id: string
          created_at: string
          estornado_em: string | null
          forma: string
          id: string
          motivo_estorno: string | null
          observacao: string | null
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          estornado_em?: string | null
          forma: string
          id?: string
          motivo_estorno?: string | null
          observacao?: string | null
          user_id: string
          valor: number
        }
        Update: {
          client_id?: string
          created_at?: string
          estornado_em?: string | null
          forma?: string
          id?: string
          motivo_estorno?: string | null
          observacao?: string | null
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_credit_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_debit_entries: {
        Row: {
          client_id: string
          created_at: string
          descricao: string
          id: string
          user_id: string
          valor: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          descricao: string
          id?: string
          user_id: string
          valor: number
          vencimento?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          descricao?: string
          id?: string
          user_id?: string
          valor?: number
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_debit_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_purchases: {
        Row: {
          client_id: string
          created_at: string
          data: string
          descricao: string
          id: string
          order_id: string | null
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          order_id?: string | null
          user_id: string
          valor?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          order_id?: string | null
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_purchases_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_purchases_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          bairro: string | null
          cadastrado_em: string
          code: string | null
          consumo_medio_dias: number
          created_at: string
          divida: number
          documento: string | null
          endereco: string
          fiscal: NonNullable<Json>
          id: string
          legacy_id: string | null
          limite_fiado: number
          nome: string
          parceiro: boolean
          saldo_credito: number
          telefone: string
          ultima_compra: string | null
          updated_at: string
          user_id: string
          vales_saldo: number
          vasilhames_rua: number
        }
        ComputedFields: never
        Insert: {
          bairro?: string | null
          cadastrado_em?: string
          code?: string | null
          consumo_medio_dias?: number
          created_at?: string
          divida?: number
          documento?: string | null
          endereco?: string
          fiscal?: NonNullable<Json>
          id?: string
          legacy_id?: string | null
          limite_fiado?: number
          nome: string
          parceiro?: boolean
          saldo_credito?: number
          telefone?: string
          ultima_compra?: string | null
          updated_at?: string
          user_id: string
          vales_saldo?: number
          vasilhames_rua?: number
        }
        Update: {
          bairro?: string | null
          cadastrado_em?: string
          code?: string | null
          consumo_medio_dias?: number
          created_at?: string
          divida?: number
          documento?: string | null
          endereco?: string
          fiscal?: NonNullable<Json>
          id?: string
          legacy_id?: string | null
          limite_fiado?: number
          nome?: string
          parceiro?: boolean
          saldo_credito?: number
          telefone?: string
          ultima_compra?: string | null
          updated_at?: string
          user_id?: string
          vales_saldo?: number
          vasilhames_rua?: number
        }
        Relationships: []
      }
      commission_advances: {
        Row: {
          created_at: string
          entregador: string
          id: string
          motivo: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entregador: string
          id?: string
          motivo?: string
          user_id: string
          valor?: number
        }
        Update: {
          created_at?: string
          entregador?: string
          id?: string
          motivo?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      commission_payments: {
        Row: {
          created_at: string
          entregador: string
          id: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entregador: string
          id?: string
          user_id: string
          valor?: number
        }
        Update: {
          created_at?: string
          entregador?: string
          id?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      commission_rules: {
        Row: {
          created_at: string
          entregador: string
          id: string
          percentual: number
          por_unidade: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entregador: string
          id?: string
          percentual?: number
          por_unidade?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entregador?: string
          id?: string
          percentual?: number
          por_unidade?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      deliverers: {
        Row: {
          ativo: boolean
          created_at: string
          documento: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string
          tipo: Database["public"]["Enums"]["deliverer_kind"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          documento?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string
          tipo?: Database["public"]["Enums"]["deliverer_kind"]
          updated_at?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          documento?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string
          tipo?: Database["public"]["Enums"]["deliverer_kind"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          cor: string
          created_at: string
          id: string
          nome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cor?: string
          created_at?: string
          id?: string
          nome: string
          user_id: string
        }
        Update: {
          cor?: string
          created_at?: string
          id?: string
          nome?: string
          user_id?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          cash_register_id: string | null
          categoria: string
          category_id: string | null
          created_at: string
          data: string
          descricao: string
          forma: string
          id: string
          legacy_id: string | null
          observacoes: string | null
          order_id: string | null
          recorrencia_dia: number | null
          recorrencia_id: string | null
          recorrencia_meses: number | null
          recorrencia_parcela: number | null
          status: Database["public"]["Enums"]["expense_status"]
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cash_register_id?: string | null
          categoria?: string
          category_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          forma?: string
          id?: string
          legacy_id?: string | null
          observacoes?: string | null
          order_id?: string | null
          recorrencia_dia?: number | null
          recorrencia_id?: string | null
          recorrencia_meses?: number | null
          recorrencia_parcela?: number | null
          status?: Database["public"]["Enums"]["expense_status"]
          updated_at?: string
          user_id: string
          valor?: number
        }
        Update: {
          cash_register_id?: string | null
          categoria?: string
          category_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          forma?: string
          id?: string
          legacy_id?: string | null
          observacoes?: string | null
          order_id?: string | null
          recorrencia_dia?: number | null
          recorrencia_id?: string | null
          recorrencia_meses?: number | null
          recorrencia_parcela?: number | null
          status?: Database["public"]["Enums"]["expense_status"]
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "expenses_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_emitente: {
        Row: {
          ambiente: string
          bairro: string
          cep: string
          cnpj: string
          codigo_municipio: string
          inscricao_estadual: string
          logradouro: string
          municipio: string
          nome_fantasia: string
          numero: string
          proximo_nfce: number
          proximo_nfe: number
          razao_social: string
          regime_tributario: string
          serie_nfce: number
          serie_nfe: number
          telefone: string
          uf: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ambiente?: string
          bairro?: string
          cep?: string
          cnpj?: string
          codigo_municipio?: string
          inscricao_estadual?: string
          logradouro?: string
          municipio?: string
          nome_fantasia?: string
          numero?: string
          proximo_nfce?: number
          proximo_nfe?: number
          razao_social?: string
          regime_tributario?: string
          serie_nfce?: number
          serie_nfe?: number
          telefone?: string
          uf?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ambiente?: string
          bairro?: string
          cep?: string
          cnpj?: string
          codigo_municipio?: string
          inscricao_estadual?: string
          logradouro?: string
          municipio?: string
          nome_fantasia?: string
          numero?: string
          proximo_nfce?: number
          proximo_nfe?: number
          razao_social?: string
          regime_tributario?: string
          serie_nfce?: number
          serie_nfe?: number
          telefone?: string
          uf?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      fiscal_notas: {
        Row: {
          criado_em: string
          destinatario_documento: string | null
          destinatario_nome: string | null
          id: string
          modelo: string
          numero: number
          pedido_id: string | null
          serie: number
          status: string
          total: number
          user_id: string
          xml: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          destinatario_documento?: string | null
          destinatario_nome?: string | null
          id?: string
          modelo: string
          numero: number
          pedido_id?: string | null
          serie: number
          status?: string
          total?: number
          user_id: string
          xml: string
        }
        Update: {
          criado_em?: string
          destinatario_documento?: string | null
          destinatario_nome?: string | null
          id?: string
          modelo?: string
          numero?: number
          pedido_id?: string | null
          serie?: number
          status?: string
          total?: number
          user_id?: string
          xml?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          cmv: number | null
          composicao: Json | null
          created_at: string
          embalagem: string | null
          id: string
          modo: string
          nome: string
          order_id: string
          preco_embalagem: number | null
          preco_unit: number
          product_id: string | null
          qtd: number
          quantidade_embalagens: number | null
          retornavel: boolean
          rotulo_embalagem: string | null
          sub_loja: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cmv?: number | null
          composicao?: Json | null
          created_at?: string
          embalagem?: string | null
          id?: string
          modo?: string
          nome?: string
          order_id: string
          preco_embalagem?: number | null
          preco_unit?: number
          product_id?: string | null
          qtd?: number
          quantidade_embalagens?: number | null
          retornavel?: boolean
          rotulo_embalagem?: string | null
          sub_loja?: boolean
          user_id: string
        }
        Update: {
          cmv?: number | null
          composicao?: Json | null
          created_at?: string
          embalagem?: string | null
          id?: string
          modo?: string
          nome?: string
          order_id?: string
          preco_embalagem?: number | null
          preco_unit?: number
          product_id?: string | null
          qtd?: number
          quantidade_embalagens?: number | null
          retornavel?: boolean
          rotulo_embalagem?: string | null
          sub_loja?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          created_at: string
          forma: Database["public"]["Enums"]["payment_method"]
          id: string
          order_id: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          forma: Database["public"]["Enums"]["payment_method"]
          id?: string
          order_id: string
          user_id: string
          valor?: number
        }
        Update: {
          created_at?: string
          forma?: Database["public"]["Enums"]["payment_method"]
          id?: string
          order_id?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bairro: string
          cash_register_id: string | null
          client_id: string | null
          cliente_nome: string
          comissao_parceria: number
          created_at: string
          credito_usado: number
          desconto: number
          endereco: string
          endereco_entrega: string | null
          entregador: string
          forma_baixa: Database["public"]["Enums"]["payment_method"] | null
          galoes_troca_refil: number
          id: string
          legacy_id: string | null
          motivo_cancelamento: string | null
          numero: number
          obs_cancelamento: string | null
          observacao: string | null
          pagamento: Database["public"]["Enums"]["payment_method"]
          pago: boolean
          pago_em: string | null
          partner_settlement_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          telefone: string
          total: number
          troco_para: number | null
          updated_at: string
          user_id: string
          vales_credito: number
          vales_resgatados: number
          valor_fiado: number
          vazios_recolhidos: number
        }
        ComputedFields: never
        Insert: {
          bairro?: string
          cash_register_id?: string | null
          client_id?: string | null
          cliente_nome?: string
          comissao_parceria?: number
          created_at?: string
          credito_usado?: number
          desconto?: number
          endereco?: string
          endereco_entrega?: string | null
          entregador?: string
          forma_baixa?: Database["public"]["Enums"]["payment_method"] | null
          galoes_troca_refil?: number
          id?: string
          legacy_id?: string | null
          motivo_cancelamento?: string | null
          numero: number
          obs_cancelamento?: string | null
          observacao?: string | null
          pagamento?: Database["public"]["Enums"]["payment_method"]
          pago?: boolean
          pago_em?: string | null
          partner_settlement_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          telefone?: string
          total?: number
          troco_para?: number | null
          updated_at?: string
          user_id: string
          vales_credito?: number
          vales_resgatados?: number
          valor_fiado?: number
          vazios_recolhidos?: number
        }
        Update: {
          bairro?: string
          cash_register_id?: string | null
          client_id?: string | null
          cliente_nome?: string
          comissao_parceria?: number
          created_at?: string
          credito_usado?: number
          desconto?: number
          endereco?: string
          endereco_entrega?: string | null
          entregador?: string
          forma_baixa?: Database["public"]["Enums"]["payment_method"] | null
          galoes_troca_refil?: number
          id?: string
          legacy_id?: string | null
          motivo_cancelamento?: string | null
          numero?: number
          obs_cancelamento?: string | null
          observacao?: string | null
          pagamento?: Database["public"]["Enums"]["payment_method"]
          pago?: boolean
          pago_em?: string | null
          partner_settlement_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          telefone?: string
          total?: number
          troco_para?: number | null
          updated_at?: string
          user_id?: string
          vales_credito?: number
          vales_resgatados?: number
          valor_fiado?: number
          vazios_recolhidos?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_settlement_id_fkey"
            columns: ["partner_settlement_id"]
            isOneToOne: false
            referencedRelation: "partner_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_commission_rules: {
        Row: {
          client_id: string
          comissao_unit: number
          created_at: string
          id: string
          preco_venda: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          comissao_unit?: number
          created_at?: string
          id?: string
          preco_venda?: number
          user_id?: string
        }
        Update: {
          client_id?: string
          comissao_unit?: number
          created_at?: string
          id?: string
          preco_venda?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_commission_rules_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_settlements: {
        Row: {
          client_id: string
          comissao_total: number
          created_at: string
          estornado_em: string | null
          expense_id: string | null
          fiado_total: number
          fim: string
          forma: string
          id: string
          inicio: string
          liquido: number
          qtd: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          comissao_total?: number
          created_at?: string
          estornado_em?: string | null
          expense_id?: string | null
          fiado_total?: number
          fim: string
          forma?: string
          id?: string
          inicio: string
          liquido?: number
          qtd?: number
          user_id?: string
        }
        Update: {
          client_id?: string
          comissao_total?: number
          created_at?: string
          estornado_em?: string | null
          expense_id?: string | null
          fiado_total?: number
          fim?: string
          forma?: string
          id?: string
          inicio?: string
          liquido?: number
          qtd?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_settlements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_settlements_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          taxa: number
          tipo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          taxa?: number
          tipo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          taxa?: number
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_brands: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_units: {
        Row: {
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          categoria: string
          codigos_barras: string[]
          created_at: string
          custo_casco: number
          custo_envase: number
          desconto_completa: number
          estoque_cheio: number
          estoque_minimo: number
          estoque_vazio: number
          fiscal: NonNullable<Json>
          id: string
          imagem_url: string | null
          legacy_id: string | null
          marca: string | null
          margem_desejada: number
          modalidades: NonNullable<Json>
          nome: string
          ocultar_pdv: boolean
          patrimonio_cascos: number
          preco_custo: number
          preco_custo_fardo: number
          preco_fardo: number
          preco_venda: number
          preco_venda_casco: number
          promo_preco: number
          promo_qtd: number
          retornavel: boolean
          sub_loja: boolean
          unidade: string | null
          unidades_por_fardo: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          categoria: string
          codigos_barras?: string[]
          created_at?: string
          custo_casco?: number
          custo_envase?: number
          desconto_completa?: number
          estoque_cheio?: number
          estoque_minimo?: number
          estoque_vazio?: number
          fiscal?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          legacy_id?: string | null
          marca?: string | null
          margem_desejada?: number
          modalidades?: NonNullable<Json>
          nome: string
          ocultar_pdv?: boolean
          patrimonio_cascos?: number
          preco_custo?: number
          preco_custo_fardo?: number
          preco_fardo?: number
          preco_venda?: number
          preco_venda_casco?: number
          promo_preco?: number
          promo_qtd?: number
          retornavel?: boolean
          sub_loja?: boolean
          unidade?: string | null
          unidades_por_fardo?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          categoria?: string
          codigos_barras?: string[]
          created_at?: string
          custo_casco?: number
          custo_envase?: number
          desconto_completa?: number
          estoque_cheio?: number
          estoque_minimo?: number
          estoque_vazio?: number
          fiscal?: NonNullable<Json>
          id?: string
          imagem_url?: string | null
          legacy_id?: string | null
          marca?: string | null
          margem_desejada?: number
          modalidades?: NonNullable<Json>
          nome?: string
          ocultar_pdv?: boolean
          patrimonio_cascos?: number
          preco_custo?: number
          preco_custo_fardo?: number
          preco_fardo?: number
          preco_venda?: number
          preco_venda_casco?: number
          promo_preco?: number
          promo_qtd?: number
          retornavel?: boolean
          sub_loja?: boolean
          unidade?: string | null
          unidades_por_fardo?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      returnable_movements: {
        Row: {
          client_id: string | null
          created_at: string
          custo_unitario: number
          delta_cheio: number
          delta_patrimonio: number
          delta_vazio: number
          expense_id: string | null
          forma_pagamento: string | null
          fornecedor: string | null
          id: string
          motivo: string | null
          observacao: string | null
          order_id: string | null
          product_id: string | null
          qtd: number
          tipo: Database["public"]["Enums"]["returnable_movement_type"]
          user_id: string
          usuario: string | null
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          custo_unitario?: number
          delta_cheio?: number
          delta_patrimonio?: number
          delta_vazio?: number
          expense_id?: string | null
          forma_pagamento?: string | null
          fornecedor?: string | null
          id?: string
          motivo?: string | null
          observacao?: string | null
          order_id?: string | null
          product_id?: string | null
          qtd?: number
          tipo: Database["public"]["Enums"]["returnable_movement_type"]
          user_id: string
          usuario?: string | null
          valor_total?: number
        }
        Update: {
          client_id?: string | null
          created_at?: string
          custo_unitario?: number
          delta_cheio?: number
          delta_patrimonio?: number
          delta_vazio?: number
          expense_id?: string | null
          forma_pagamento?: string | null
          fornecedor?: string | null
          id?: string
          motivo?: string | null
          observacao?: string | null
          order_id?: string | null
          product_id?: string | null
          qtd?: number
          tipo?: Database["public"]["Enums"]["returnable_movement_type"]
          user_id?: string
          usuario?: string | null
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "returnable_movements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returnable_movements_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returnable_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returnable_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_loja_closings: {
        Row: {
          cmv: number
          created_at: string
          credito: number
          debito: number
          despesas: number
          dia: string
          dinheiro: number
          faturamento: number
          fechado_em: string
          fiado: number
          id: string
          lucro_bruto: number
          lucro_liquido: number
          pedidos: number
          pix: number
          quantidade_itens: number
          user_id: string
          vale: number
        }
        ComputedFields: never
        Insert: {
          cmv?: number
          created_at?: string
          credito?: number
          debito?: number
          despesas?: number
          dia: string
          dinheiro?: number
          faturamento?: number
          fechado_em?: string
          fiado?: number
          id?: string
          lucro_bruto?: number
          lucro_liquido?: number
          pedidos?: number
          pix?: number
          quantidade_itens?: number
          user_id: string
          vale?: number
        }
        Update: {
          cmv?: number
          created_at?: string
          credito?: number
          debito?: number
          despesas?: number
          dia?: string
          dinheiro?: number
          faturamento?: number
          fechado_em?: string
          fiado?: number
          id?: string
          lucro_bruto?: number
          lucro_liquido?: number
          pedidos?: number
          pix?: number
          quantidade_itens?: number
          user_id?: string
          vale?: number
        }
        Relationships: []
      }
      sub_loja_expenses: {
        Row: {
          categoria: string
          created_at: string
          data: string
          descricao: string
          id: string
          pagamentos: NonNullable<Json>
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          data: string
          descricao: string
          id?: string
          pagamentos?: NonNullable<Json>
          updated_at?: string
          user_id: string
          valor: number
        }
        Update: {
          categoria?: string
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          pagamentos?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      aplicar_movimentos_estoque: {
        Args: { _movimentos: Json; _pedido_id?: string; _sincronizar?: boolean }
        Returns: undefined
      }
      create_order_with_items: {
        Args: { _items: Json; _order: Json; _payments?: Json }
        Returns: {
          bairro: string
          cash_register_id: string | null
          client_id: string | null
          cliente_nome: string
          comissao_parceria: number
          created_at: string
          credito_usado: number
          desconto: number
          endereco: string
          endereco_entrega: string | null
          entregador: string
          forma_baixa: Database["public"]["Enums"]["payment_method"] | null
          galoes_troca_refil: number
          id: string
          legacy_id: string | null
          motivo_cancelamento: string | null
          numero: number
          obs_cancelamento: string | null
          observacao: string | null
          pagamento: Database["public"]["Enums"]["payment_method"]
          pago: boolean
          pago_em: string | null
          partner_settlement_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          telefone: string
          total: number
          troco_para: number | null
          updated_at: string
          user_id: string
          vales_credito: number
          vales_resgatados: number
          valor_fiado: number
          vazios_recolhidos: number
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      excluir_venda_definitiva: {
        Args: { _numero: number; _order_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "gerente" | "entregador"
      cash_movement_type: "sangria" | "suprimento" | "recebimento"
      deliverer_kind: "entregador" | "auxiliar"
      expense_status: "Pago" | "Pendente"
      order_status: "pendente" | "em-rota" | "concluido" | "cancelado"
      payment_method:
        | "PIX"
        | "Dinheiro"
        | "Débito"
        | "Crédito"
        | "Fiado"
        | "Vale"
      returnable_movement_type:
        | "recolhido"
        | "envasado"
        | "entrada"
        | "compra"
        | "avaria_cheio"
        | "avaria_vazio"
        | "retorno_sem_envase"
        | "venda_casco"
        | "venda_completa"
        | "devolucao_cliente"
        | "estorno"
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
    Enums: {
      app_role: ["admin", "gerente", "entregador"],
      cash_movement_type: ["sangria", "suprimento", "recebimento"],
      deliverer_kind: ["entregador", "auxiliar"],
      expense_status: ["Pago", "Pendente"],
      order_status: ["pendente", "em-rota", "concluido", "cancelado"],
      payment_method: ["PIX", "Dinheiro", "Débito", "Crédito", "Fiado", "Vale"],
      returnable_movement_type: [
        "recolhido",
        "envasado",
        "entrada",
        "compra",
        "avaria_cheio",
        "avaria_vazio",
        "retorno_sem_envase",
        "venda_casco",
        "venda_completa",
        "devolucao_cliente",
        "estorno",
      ],
    },
  },
} as const
