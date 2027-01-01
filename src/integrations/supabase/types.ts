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
      app_config: {
        Row: {
          company_phone: string | null
          default_expense_budget: number
          default_sales_target: number
          grace_days: number
          high_priority_days: number
          id: number
          low_stock_threshold: number
          opening_float: number
          reminder_template: string
        }
        ComputedFields: never
        Insert: {
          company_phone?: string | null
          default_expense_budget?: number
          default_sales_target?: number
          grace_days?: number
          high_priority_days?: number
          id?: number
          low_stock_threshold?: number
          opening_float?: number
          reminder_template?: string
        }
        Update: {
          company_phone?: string | null
          default_expense_budget?: number
          default_sales_target?: number
          grace_days?: number
          high_priority_days?: number
          id?: number
          low_stock_threshold?: number
          opening_float?: number
          reminder_template?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          approval_status: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          new_values: Json | null
          previous_values: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string
          approval_status?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: never
          new_values?: Json | null
          previous_values?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          approval_status?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: never
          new_values?: Json | null
          previous_values?: Json | null
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          created_by: string | null
          customer_name: string
          id: string
          match_key: string | null
          notes: string | null
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_name: string
          id?: string
          match_key?: never
          notes?: string | null
          phone?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_name?: string
          id?: string
          match_key?: never
          notes?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      debt_followups: {
        Row: {
          last_contacted: string | null
          match_key: string
          next_action: string | null
          notes: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          last_contacted?: string | null
          match_key: string
          next_action?: string | null
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          last_contacted?: string | null
          match_key?: string
          next_action?: string | null
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      expenses_and_stock: {
        Row: {
          amount_in: number
          amount_out: number
          approved_by: string | null
          category: string | null
          created_at: string
          created_by: string | null
          customer_name_upper: string | null
          department: string | null
          entry_date: string
          entry_type: string
          id: string
          item_or_desc: string
          notes: string | null
          payment_method: string | null
          qty: number | null
          recipient: string | null
          recorded_by: string | null
          sessions_total: number | null
          sessions_used: number | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          amount_in?: number
          amount_out?: number
          approved_by?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_name_upper?: string | null
          department?: string | null
          entry_date?: string
          entry_type: string
          id?: string
          item_or_desc: string
          notes?: string | null
          payment_method?: string | null
          qty?: number | null
          recipient?: string | null
          recorded_by?: string | null
          sessions_total?: number | null
          sessions_used?: number | null
          unit_cost?: number | null
        }
        Update: {
          amount_in?: number
          amount_out?: number
          approved_by?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_name_upper?: string | null
          department?: string | null
          entry_date?: string
          entry_type?: string
          id?: string
          item_or_desc?: string
          notes?: string | null
          payment_method?: string | null
          qty?: number | null
          recipient?: string | null
          recorded_by?: string | null
          sessions_total?: number | null
          sessions_used?: number | null
          unit_cost?: number | null
        }
        Relationships: []
      }
      invoice_counters: {
        Row: {
          department: string
          last_no: number
          prefix: string
        }
        ComputedFields: never
        Insert: {
          department: string
          last_no?: number
          prefix: string
        }
        Update: {
          department?: string
          last_no?: number
          prefix?: string
        }
        Relationships: []
      }
      invoice_participants: {
        Row: {
          created_at: string
          customer_id: string | null
          id: string
          invoice_id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          id?: string
          invoice_id: string
          name: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          id?: string
          invoice_id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_participants_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_participants_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sale_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      payments_log: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name_upper: string
          id: string
          match_key: string | null
          method: string
          notes: string | null
          payment_date: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name_upper: string
          id?: string
          match_key?: never
          method?: string
          notes?: string | null
          payment_date?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name_upper?: string
          id?: string
          match_key?: never
          method?: string
          notes?: string | null
          payment_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      price_catalog: {
        Row: {
          category: string | null
          court_type: string | null
          created_at: string
          day_type: string | null
          department: string
          discount: number
          effective_date: string
          id: string
          is_active: boolean
          item_name: string
          pricing_model: string | null
          time_slot: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          court_type?: string | null
          created_at?: string
          day_type?: string | null
          department: string
          discount?: number
          effective_date?: string
          id?: string
          is_active?: boolean
          item_name: string
          pricing_model?: string | null
          time_slot?: string | null
          unit_price?: number
        }
        Update: {
          category?: string | null
          court_type?: string | null
          created_at?: string
          day_type?: string | null
          department?: string
          discount?: number
          effective_date?: string
          id?: string
          is_active?: boolean
          item_name?: string
          pricing_model?: string | null
          time_slot?: string | null
          unit_price?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      sale_edit_requests: {
        Row: {
          admin_note: string | null
          created_at: string
          id: string
          previous_values: NonNullable<Json>
          proposed_values: NonNullable<Json>
          reason: string
          requested_by: string
          requested_by_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          sale_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          id?: string
          previous_values: NonNullable<Json>
          proposed_values: NonNullable<Json>
          reason: string
          requested_by: string
          requested_by_name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_id: string
          status?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          id?: string
          previous_values?: NonNullable<Json>
          proposed_values?: NonNullable<Json>
          reason?: string
          requested_by?: string
          requested_by_name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_edit_requests_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "debt_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_edit_requests_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_invoices: {
        Row: {
          created_at: string
          created_by: string
          department: string
          id: string
          invoice_no: string
          party_size: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          department: string
          id?: string
          invoice_no: string
          party_size?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          department?: string
          id?: string
          invoice_no?: string
          party_size?: number
        }
        Relationships: []
      }
      sales_transactions: {
        Row: {
          balance_check: number | null
          court_type: string | null
          created_at: string
          created_by: string | null
          credit_allocated: number | null
          customer_id: string | null
          customer_name_upper: string
          day_type: string | null
          department: string
          discount: number
          hours: number | null
          id: string
          invoice_id: string | null
          invoice_no: string | null
          is_complimentary: boolean | null
          item_name: string
          match_key: string | null
          net_amount: number
          notes: string | null
          paid_airtel: number
          paid_bank: number
          paid_cash: number
          paid_dr_credit: number
          qty: number
          recorded_by_name: string | null
          recorded_by_user_id: string | null
          time_slot: string | null
          total_net: number
          tx_date: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          balance_check?: never
          court_type?: string | null
          created_at?: string
          created_by?: string | null
          credit_allocated?: number | null
          customer_id?: string | null
          customer_name_upper?: string
          day_type?: string | null
          department: string
          discount?: number
          hours?: number | null
          id?: string
          invoice_id?: string | null
          invoice_no?: string | null
          is_complimentary?: never
          item_name: string
          match_key?: never
          net_amount?: number
          notes?: string | null
          paid_airtel?: number
          paid_bank?: number
          paid_cash?: number
          paid_dr_credit?: number
          qty?: number
          recorded_by_name?: string | null
          recorded_by_user_id?: string | null
          time_slot?: string | null
          total_net?: number
          tx_date?: string
          unit_price?: number
        }
        Update: {
          balance_check?: never
          court_type?: string | null
          created_at?: string
          created_by?: string | null
          credit_allocated?: number | null
          customer_id?: string | null
          customer_name_upper?: string
          day_type?: string | null
          department?: string
          discount?: number
          hours?: number | null
          id?: string
          invoice_id?: string | null
          invoice_no?: string | null
          is_complimentary?: never
          item_name?: string
          match_key?: never
          net_amount?: number
          notes?: string | null
          paid_airtel?: number
          paid_bank?: number
          paid_cash?: number
          paid_dr_credit?: number
          qty?: number
          recorded_by_name?: string | null
          recorded_by_user_id?: string | null
          time_slot?: string | null
          total_net?: number
          tx_date?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_transactions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sale_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          cutoff_date: string | null
          id: string
          monthly_expense_budget: number
          monthly_sales_target: number
          reporting_month: string
        }
        ComputedFields: never
        Insert: {
          cutoff_date?: string | null
          id?: string
          monthly_expense_budget?: number
          monthly_sales_target?: number
          reporting_month: string
        }
        Update: {
          cutoff_date?: string | null
          id?: string
          monthly_expense_budget?: number
          monthly_sales_target?: number
          reporting_month?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      customer_balances: {
        Row: {
          active_lines: number | null
          age_0_7: number | null
          age_31_60: number | null
          age_61_plus: number | null
          age_8_30: number | null
          credit_balance: number | null
          customer_name: string | null
          days_overdue: number | null
          last_debt_date: string | null
          last_payment_date: string | null
          match_key: string | null
          oldest_active_date: string | null
          outstanding: number | null
          total_debt: number | null
          total_paid: number | null
          total_settled: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      debt_lines: {
        Row: {
          amount: number | null
          customer_id: string | null
          customer_name: string | null
          days_old: number | null
          department: string | null
          id: string | null
          invoice_no: string | null
          item_name: string | null
          match_key: string | null
          outstanding: number | null
          settled: number | null
          tx_date: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "sales_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_levels: {
        Row: {
          department: string | null
          opening_stock: number | null
          product: string | null
          remaining: number | null
          sold: number | null
          stock_in: number | null
          stock_value: number | null
          unit_price: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      customer_revenue: {
        Args: { p_end: string; p_start: string }
        Returns: {
          customer_name: string
          department: string
          match_key: string
          total_spend: number
          tx_count: number
          unpaid: number
        }[]
      }
      daily_sales: {
        Args: { p_end: string; p_start: string }
        Returns: {
          day: string
          total_sales: number
        }[]
      }
      dept_summary: {
        Args: { p_end: string; p_start: string }
        Returns: {
          airtel: number
          bank: number
          cash: number
          complimentary: number
          debt_created: number
          department: string
          dr: number
          overpaid: number
          total_sales: number
          total_settled: number
          tx_count: number
          unsettled: number
        }[]
      }
      expense_summary: {
        Args: { p_end: string; p_start: string }
        Returns: {
          amount_in: number
          amount_out: number
          category: string
          department: string
          entries: number
          entry_type: string
        }[]
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      item_sales: {
        Args: { p_department: string; p_end: string; p_start: string }
        Returns: {
          item_name: string
          qty: number
          total_sales: number
        }[]
      }
      monthly_sales: {
        Args: Record<PropertyKey, never>
        Returns: {
          debt_created: number
          department: string
          month: string
          total_sales: number
          total_settled: number
        }[]
      }
      name_key: { Args: { _name: string }; Returns: string }
      next_invoice_no: { Args: { p_department: string }; Returns: string }
      payment_summary: {
        Args: { p_end: string; p_start: string }
        Returns: {
          amount: number
          method: string
          payments: number
          prior_period_amount: number
        }[]
      }
      reconciliation_checks: {
        Args: { p_end: string; p_start: string }
        Returns: {
          comp_unpaid_amount: number
          comp_unpaid_count: number
          department: string
          overpaid_amount: number
          overpaid_count: number
          price_mismatch_amount: number
          price_mismatch_count: number
          tx_count: number
          unnamed_debt_amount: number
          unnamed_debt_count: number
        }[]
      }
      report_targets: {
        Args: { p_month: string }
        Returns: {
          monthly_expense_budget: number
          monthly_sales_target: number
        }[]
      }
      review_sale_edit_request: {
        Args: { p_action: string; p_note?: string; p_request_id: string }
        Returns: string
      }
      save_sale_invoice: {
        Args: { p_edit_id?: string; p_rows: Json }
        Returns: string
      }
      staff_sales_today: {
        Args: { p_department: string }
        Returns: {
          airtel: number
          bank: number
          cash: number
          credit: number
          total_sold: number
        }[]
      }
      submit_sale_edit_request: {
        Args: { p_reason: string; p_sale_id: string; p_values: Json }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "finance" | "staff" | "director"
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
      app_role: ["admin", "finance", "staff", "director"],
    },
  },
} as const
