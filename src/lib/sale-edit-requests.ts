import type { Json, Tables } from "@/integrations/supabase/types";
import { fmtDate, mwk } from "@/lib/format";

export type Sale = Tables<"sales_transactions">;

export type SaleRequestValues = {
  tx_date: string;
  invoice_no: string | null;
  department: string;
  customer_name_upper: string;
  item_name: string;
  qty: number;
  hours: number | null;
  court_type: string | null;
  day_type: string | null;
  time_slot: string | null;
  unit_price: number;
  discount: number;
  net_amount: number;
  total_net: number;
  paid_cash: number;
  paid_airtel: number;
  paid_bank: number;
  paid_dr_credit: number;
  credit_allocated: number;
  notes: string | null;
};

export type SaleRequestField = keyof Omit<SaleRequestValues, "department" | "net_amount">;

const FIELDS: { key: SaleRequestField; label: string; money?: boolean }[] = [
  { key: "tx_date", label: "Date" },
  { key: "invoice_no", label: "Invoice / CS #" },
  { key: "customer_name_upper", label: "Customer" },
  { key: "item_name", label: "Product" },
  { key: "qty", label: "Quantity" },
  { key: "hours", label: "Hours" },
  { key: "court_type", label: "Court type" },
  { key: "day_type", label: "Day type" },
  { key: "time_slot", label: "Time slot" },
  { key: "unit_price", label: "Unit price", money: true },
  { key: "discount", label: "Discount", money: true },
  { key: "total_net", label: "Line total", money: true },
  { key: "paid_cash", label: "Cash", money: true },
  { key: "paid_airtel", label: "Airtel", money: true },
  { key: "paid_bank", label: "Bank", money: true },
  { key: "paid_dr_credit", label: "Workbook Dr", money: true },
  { key: "credit_allocated", label: "Credit (new debt)", money: true },
  { key: "notes", label: "Notes" },
];

export function proposedSaleValues(value: Json): Partial<SaleRequestValues> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Partial<SaleRequestValues>;
}

export function requestComparisons(sale: Sale, proposed: Json) {
  const values = proposedSaleValues(proposed);
  return FIELDS.map((field) => ({
    ...field,
    current: sale[field.key],
    proposed: values[field.key] ?? null,
  }));
}

export function requestValue(
  field: SaleRequestField,
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "tx_date") return fmtDate(String(value));
  if (FIELDS.find((f) => f.key === field)?.money) return mwk(value);
  return String(value);
}

export function requestStatusLabel(status: string): "Pending" | "Approved" | "Rejected" {
  if (status === "APPROVED") return "Approved";
  if (status === "REJECTED") return "Rejected";
  return "Pending";
}
