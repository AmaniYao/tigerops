import { describe, expect, it } from "vitest";
import type { Tables } from "@/integrations/supabase/types";
import { ALL_RECORDERS, filterRecorderSales, recorderNames, recorderSalesSummary, recorderSavedAt } from "@/lib/sales-recorders";

function sale(name: string, total: number, cash: number, extra: Partial<Tables<"sales_transactions">> = {}): Tables<"sales_transactions"> {
  return { id: name, tx_date: "2026-12-05", department: "FOOD", item_name: "Lunch", qty: 1,
    invoice_no: name, invoice_id: null, customer_id: null, customer_name_upper: "CUSTOMER", match_key: "CUSTOMER",
    recorded_by_name: name, recorded_by_user_id: null, created_by: null, created_at: "2026-12-05T13:05:00Z",
    is_complimentary: false, hours: null, court_type: null, day_type: null, time_slot: null,
    unit_price: total, discount: 0, net_amount: total, total_net: total, paid_cash: cash,
    paid_airtel: 0, paid_bank: 0, paid_dr_credit: 0, credit_allocated: null, balance_check: total - cash,
    notes: null, ...extra };
}

describe("department recorder filtering", () => {
  const rows = [sale("Amani", 1000, 600), sale("Other", 5000, 5000), sale("Amani", 2000, 0, { item_name: "Tea", paid_airtel: 1000, paid_bank: 500, balance_check: 500 })];
  it("defaults to all and derives unique names from every loaded row", () => {
    expect(recorderNames(rows)).toEqual(["Amani", "Other"]);
    expect(filterRecorderSales(rows, ALL_RECORDERS, "")).toHaveLength(3);
  });
  it("uses the recorder-filtered list for counts and all summary amounts", () => {
    const filtered = filterRecorderSales(rows, "Amani", "");
    expect(filtered).toHaveLength(2);
    expect(recorderSalesSummary(filtered)).toEqual({ tx_count: 2, total_sales: 3000, cash: 600, airtel: 1000, bank: 500,
      total_settled: 2100, debt_created: 900, complimentary: 0, overpaid: 0 });
  });
  it("combines search with the recorder before calculating totals", () => {
    const filtered = filterRecorderSales(rows, "Amani", "tea");
    expect(filtered).toHaveLength(1);
    expect(recorderSalesSummary(filtered).total_sales).toBe(2000);
    expect(filterRecorderSales(rows, "Missing", "")).toEqual([]);
  });
  it("shows the save time and date in Malawi even across midnight", () => {
    expect(recorderSavedAt("2026-12-05T22:05:00Z")).toBe("06/12/2026, 00:05");
  });
});