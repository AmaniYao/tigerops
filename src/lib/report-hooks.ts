import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "./fetch-all";

export function useBalances(enabled = true) {
  return useQuery({
    queryKey: ["report", "balances"],
    enabled,
    queryFn: () =>
      fetchAll((from, to) =>
        supabase
          .from("customer_balances")
          .select("*")
          .order("outstanding", { ascending: false })
          .range(from, to),
      ),
  });
}

export function useDeptSummary(start: string, end: string) {
  return useQuery({
    queryKey: ["report", "dept-summary", start, end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dept_summary", { p_start: start, p_end: end });
      if (error) throw error;
      return data;
    },
  });
}

export function useMonthlySales() {
  return useQuery({
    queryKey: ["report", "monthly"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("monthly_sales");
      if (error) throw error;
      return data;
    },
  });
}

export function useExpenseSummary(start: string, end: string) {
  return useQuery({
    queryKey: ["report", "expenses", start, end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("expense_summary", { p_start: start, p_end: end });
      if (error) throw error;
      return data;
    },
  });
}

export function usePaymentSummary(start: string, end: string) {
  return useQuery({
    queryKey: ["report", "payments", start, end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("payment_summary", { p_start: start, p_end: end });
      if (error) throw error;
      return data;
    },
  });
}

export function useDebtLines(matchKey: string | null) {
  return useQuery({
    queryKey: ["report", "debt-lines", matchKey],
    enabled: matchKey !== null,
    queryFn: () =>
      fetchAll((from, to) =>
        supabase
          .from("debt_lines")
          .select("*")
          .eq("match_key", matchKey ?? "")
          .order("tx_date")
          .range(from, to),
      ),
  });
}

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
export const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
};
