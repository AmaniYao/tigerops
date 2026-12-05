import type { Tables } from "@/integrations/supabase/types";
import { APP_TIME_ZONE } from "./format";

type Sale = Tables<"sales_transactions">;
export const ALL_RECORDERS = "all";

export function recorderNames(rows: Sale[]): string[] {
  return [...new Set(rows.map((row) => row.recorded_by_name).filter((name): name is string => !!name))]
    .sort((a, b) => a.localeCompare(b));
}

export function filterRecorderSales(rows: Sale[], recorder: string, search: string): Sale[] {
  const text = search.trim().replace(/[,()]/g, " ").toLowerCase();
  return rows.filter((row) =>
    (recorder === ALL_RECORDERS || row.recorded_by_name === recorder) &&
    (!text || [row.customer_name_upper, row.item_name, row.invoice_no]
      .some((value) => value?.toLowerCase().includes(text))),
  );
}

/** Matches dept_summary's settlement, debt and complimentary calculations. */
export function recorderSalesSummary(rows: Sale[]) {
  const summary = { tx_count: rows.length, total_sales: 0, cash: 0, airtel: 0, bank: 0,
    total_settled: 0, debt_created: 0, complimentary: 0, overpaid: 0 };
  for (const row of rows) {
    summary.total_sales += Number(row.total_net);
    summary.cash += Number(row.paid_cash);
    summary.airtel += Number(row.paid_airtel);
    summary.bank += Number(row.paid_bank);
    summary.total_settled += Number(row.paid_cash) + Number(row.paid_airtel) + Number(row.paid_bank) + Number(row.paid_dr_credit);
    const balance = Number(row.balance_check);
    if (balance > 0 && row.is_complimentary === false) summary.debt_created += balance;
    if (balance > 0 && row.is_complimentary === true) summary.complimentary += balance;
    if (balance < 0) summary.overpaid -= balance;
  }
  return summary;
}

export function recorderItemSales(rows: Sale[]) {
  const items = new Map<string, { item_name: string; qty: number; total_sales: number }>();
  for (const row of rows) {
    const item = items.get(row.item_name) ?? { item_name: row.item_name, qty: 0, total_sales: 0 };
    item.qty += Number(row.qty);
    item.total_sales += Number(row.total_net);
    items.set(row.item_name, item);
  }
  return [...items.values()].sort((a, b) => b.total_sales - a.total_sales).slice(0, 6);
}

export function recorderSavedAt(timestamp: string): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
}