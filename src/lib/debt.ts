export type AgingBucket = "0-7" | "8-30" | "31-60" | "61+";

export function agingBucket(daysOld: number): AgingBucket {
  if (daysOld <= 7) return "0-7";
  if (daysOld <= 30) return "8-30";
  if (daysOld <= 60) return "31-60";
  return "61+";
}

/** Customers containing these words get free items: never counted as debt. */
export function isComplimentary(customer: string): boolean {
  return /(MANAGEMENT|COMPLIMENTARY|VOLUNTEER)/.test(customer.toUpperCase());
}

export interface DebtItem {
  id: string;
  date: string;
  amount: number;
}

/** Applies payments to debts oldest first; returns what is still owed on each debt. */
export function allocateOldestFirst(debts: DebtItem[], totalPaid: number) {
  let left = Math.max(0, totalPaid);
  return [...debts]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const settled = Math.min(d.amount, left);
      left -= settled;
      return { ...d, settled, outstanding: d.amount - settled };
    });
}

export type ReminderPriority = "High" | "Medium" | "Not due";

export function reminderPriority(
  daysOverdue: number,
  graceDays: number,
  highDays: number,
): ReminderPriority {
  if (daysOverdue > highDays) return "High";
  if (daysOverdue > graceDays) return "Medium";
  return "Not due";
}

export function fillTemplate(
  template: string,
  v: { customer: string; amount: string; date: string; days: number },
): string {
  return template
    .replaceAll("{Customer}", v.customer)
    .replaceAll("{Amount}", v.amount)
    .replaceAll("{Date}", v.date)
    .replaceAll("{Days}", String(v.days));
}

interface DebtorRow {
  customer_name: string | null;
  outstanding: number | string | null;
  total_debt: number | string | null;
}
/** Toggle first (owing vs settled-with-past-debt), then search; input order (sorting) is kept. */
export function filterDebtors<T extends DebtorRow>(rows: T[], showSettled: boolean, search: string): T[] {
  const q = search.trim().toUpperCase();
  return rows
    .filter((b) =>
      showSettled
        ? Number(b.total_debt) > 0 && Number(b.outstanding) <= 0
        : Number(b.outstanding) > 0,
    )
    .filter((b) => !q || (b.customer_name ?? "").includes(q));
}
