import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "./fetch-all";
import type { PriceRow } from "./pricing";

export const pricesQuery = queryOptions({
  queryKey: ["prices"],
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const rows = await fetchAll((from, to) =>
      supabase
        .from("price_catalog")
        .select("*")
        .order("department")
        .order("item_name")
        .range(from, to),
    );
    return rows as (PriceRow & {
      id: string;
      category: string | null;
      pricing_model: string | null;
      court_type: string | null;
    })[];
  },
});

export const configQuery = queryOptions({
  queryKey: ["app-config"],
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("app_config").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    return (
      data ?? {
        id: 1,
        opening_float: 0,
        low_stock_threshold: 10,
        grace_days: 7,
        high_priority_days: 30,
        company_phone: null,
        reminder_template:
          "Dear {Customer}, your outstanding balance of {Amount} from {Date} is now {Days} days overdue.",
        default_sales_target: 150000000,
        default_expense_budget: 5000000,
      }
    );
  },
});

export const monthSettingsQuery = (month: string) =>
  queryOptions({
    queryKey: ["month-settings", month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("*")
        .eq("reporting_month", month)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
