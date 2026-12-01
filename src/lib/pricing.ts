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

export type PaidSplit = { cash: number; airtel: number; bank: number; dr: number };

/** What is still to allocate on an invoice: positive = remaining, negative = overpaid. */
export function invoiceRemaining(lineTotals: number[], paid: Partial<PaidSplit>): number {
  const total = lineTotals.reduce((a, b) => a + (Number(b) || 0), 0);
  return Math.round(unpaidBalance(total, paid) * 100) / 100;
}

/** An invoice may be saved only when every kwacha is allocated (unless complimentary and unpaid). */
export function canSaveInvoice(remaining: number, complimentary: boolean, paidTotal: number): boolean {
  if (remaining < 0) return false;
  if (remaining === 0) return true;
  return complimentary && paidTotal === 0;
}

/** Credit / Dr needs a named existing customer. */
export function creditNeedsCustomer(dr: number, customerExists: boolean): boolean {
  return (Number(dr) || 0) > 0 && !customerExists;
}

/** Spread one invoice's Cash, Airtel, Bank and Dr across its lines, filling each line in order. */
export function allocatePayments(lineTotals: number[], paid: Partial<PaidSplit>): PaidSplit[] {
  const left: PaidSplit = {
    cash: Number(paid.cash) || 0,
    airtel: Number(paid.airtel) || 0,
    bank: Number(paid.bank) || 0,
    dr: Number(paid.dr) || 0,
  };
  const keys: (keyof PaidSplit)[] = ["cash", "airtel", "bank", "dr"];
  return lineTotals.map((t) => {
    let need = Number(t) || 0;
    const out: PaidSplit = { cash: 0, airtel: 0, bank: 0, dr: 0 };
    for (const k of keys) {
      const take = Math.min(need, left[k]);
      out[k] = take;
      left[k] -= take;
      need -= take;
    }
    return out;
  });
}

/** Invoice numbers look like BEV-000001. */
export function formatInvoiceNo(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(6, "0")}`;
}

export type LinePayment = {
  paid_cash: number;
  paid_airtel: number;
  paid_bank: number;
  paid_dr_credit: number;
  credit_allocated: number;
};

/**
 * Per-line payment fields for save_sale_invoice: Cash, Airtel, Bank and new credit fill each line in
 * order, so every line's payments + credit equal its total. Legacy workbook Dr (edits only) stays in
 * paid_dr_credit; new credit goes to credit_allocated.
 */
export function splitInvoicePayments(
  lineTotals: number[],
  paid: { cash?: number; airtel?: number; bank?: number; credit?: number },
  legacyDr = 0,
): LinePayment[] {
  const splits = allocatePayments(lineTotals, {
    cash: Number(paid.cash) || 0,
    airtel: Number(paid.airtel) || 0,
    bank: Number(paid.bank) || 0,
    dr: (Number(paid.credit) || 0) + legacyDr,
  });
  let legacyLeft = legacyDr;
  return splits.map((s) => {
    const legacy = Math.min(s.dr, legacyLeft);
    legacyLeft -= legacy;
    return {
      paid_cash: s.cash,
      paid_airtel: s.airtel,
      paid_bank: s.bank,
      paid_dr_credit: legacy,
      credit_allocated: Math.round((s.dr - legacy) * 100) / 100,
    };
  });
}
