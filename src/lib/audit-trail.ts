import type { Json } from "@/integrations/supabase/types";
import { mwk } from "./format";

export const AUDIT_PAGE_SIZE = 50;
export type AuditFilters = { user: string; action: string; from: string; to: string };

/** Literal substring matching: typed SQL wildcard characters are not wildcards. */
export function auditSearchPattern(value: string): string {
  return `%${value.trim().replace(/[\\%_]/g, "\\$&")}%`;
}

/** Malawi has UTC+02:00 year-round; upper bound is the next midnight (exclusive). */
export function auditDateBounds(from: string, to: string) {
  const midnight = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const date = new Date(`${day}T00:00:00+02:00`);
    return Number.isFinite(date.getTime()) ? date : null;
  };
  const start = midnight(from);
  const end = midnight(to);
  return {
    start: start?.toISOString() ?? null,
    end: end ? new Date(end.getTime() + 86_400_000).toISOString() : null,
  };
}

export function auditLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function flatten(value: Json | undefined, prefix = ""): Record<string, Json | undefined> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const result: Record<string, Json | undefined> = {};
    for (const [key, child] of Object.entries(value)) {
      Object.assign(result, flatten(child, prefix ? `${prefix}.${key}` : key));
    }
    return result;
  }
  return { [prefix || "value"]: value };
}

export function auditChanges(previous: Json, next: Json) {
  const before = flatten(previous);
  const after = flatten(next);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return keys.filter((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null))
    .map((key) => ({ key, label: auditLabel(key), previous: before[key], next: after[key] }));
}

const MONEY_FIELDS = new Set(["unit_price", "discount", "net_amount", "total_net", "paid_cash", "paid_airtel", "paid_bank", "paid_dr_credit", "credit_allocated", "amount"]);
export function auditValue(key: string, value: Json | undefined): string {
  if (value == null || value === "") return "—";
  if (typeof value === "number") return MONEY_FIELDS.has(key) ? mwk(value) : value.toLocaleString("en-GB");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return typeof value === "string" ? value : JSON.stringify(value);
}
