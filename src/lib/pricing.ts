export interface PriceRow {
  department: string;
  item_name: string;
  unit_price: number;
  discount: number;
  day_type: string | null;
  time_slot: string | null;
  effective_date: string;
  is_active: boolean;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

/**
 * Finds the rate for a sale the same way the workbook does: match department + item
 * (+ day type + time slot for rate-card items), take the latest price effective on or
 * before the sale date, otherwise the earliest price available.
 */
export function findPrice(
  catalog: PriceRow[],
  q: {
    department: string;
    item: string;
    dayType?: string | null;
    timeSlot?: string | null;
    date: string;
  },
): PriceRow | undefined {
  const sameItem = catalog.filter(
    (p) => p.is_active && p.department === q.department && norm(p.item_name) === norm(q.item),
  );
  if (sameItem.length === 0) return undefined;
  const full = sameItem.filter(
    (p) => norm(p.day_type) === norm(q.dayType) && norm(p.time_slot) === norm(q.timeSlot),
  );
  const pool =
    q.dayType && q.timeSlot && full.length > 0 ? full : full.length > 0 ? full : sameItem;
  const onOrBefore = pool
    .filter((p) => p.effective_date <= q.date)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date));
  if (onOrBefore[0]) return onOrBefore[0];
  return [...pool].sort((a, b) => a.effective_date.localeCompare(b.effective_date))[0];
}

/** Line total: quantity (or hours) × unit price, less any discount, never below zero. */
export function lineTotal(qty: number, unitPrice: number, discount = 0): number {
  const t = (Number(qty) || 0) * (Number(unitPrice) || 0) - (Number(discount) || 0);
  return Math.max(0, Math.round(t * 100) / 100);
}

/** Unpaid part of a sale: total minus Cash, Airtel, Bank and Dr. Negative = overpaid. */
export function unpaidBalance(
  total: number,
  paid: { cash?: number; airtel?: number; bank?: number; dr?: number },
): number {
  return (
    (Number(total) || 0) -
    ((Number(paid.cash) || 0) +
      (Number(paid.airtel) || 0) +
      (Number(paid.bank) || 0) +
      (Number(paid.dr) || 0))
  );
}

export function uniqueItems(catalog: PriceRow[], department: string): string[] {
  const set = new Map<string, string>();
  for (const p of catalog) {
    if (p.department === department && p.is_active) set.set(norm(p.item_name), p.item_name);
  }
  return [...set.values()].sort((a, b) => a.localeCompare(b));
}
