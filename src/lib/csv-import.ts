import { DEPARTMENT_NAMES } from "./departments";
import { upperName } from "./format";
import { lineTotal } from "./pricing";

export type ImportTarget =
  "customers" | "price_catalog" | "sales_transactions" | "payments_log" | "expenses_and_stock";

export const IMPORT_TARGETS: {
  value: ImportTarget;
  label: string;
  columns: string[];
  required: string[];
}[] = [
  {
    value: "customers",
    label: "Customer dictionary",
    columns: ["customer_name", "phone", "notes"],
    required: ["customer_name"],
  },
  {
    value: "price_catalog",
    label: "Price catalog / rate card",
    columns: [
      "department",
      "item_name",
      "unit_price",
      "day_type",
      "time_slot",
      "category",
      "effective_date",
    ],
    required: ["department", "item_name", "unit_price"],
  },
  {
    value: "sales_transactions",
    label: "Department sales",
    columns: [
      "tx_date",
      "invoice_no",
      "department",
      "customer_name",
      "item_name",
      "qty",
      "day_type",
      "time_slot",
      "unit_price",
      "discount",
      "total_net",
      "paid_cash",
      "paid_airtel",
      "paid_bank",
      "paid_dr",
    ],
    required: ["tx_date", "department", "item_name"],
  },
  {
    value: "payments_log",
    label: "Payments log",
    columns: ["payment_date", "customer_name", "amount", "method", "notes"],
    required: ["payment_date", "customer_name", "amount"],
  },
  {
    value: "expenses_and_stock",
    label: "Expenses, stock, float & advances",
    columns: [
      "entry_date",
      "entry_type",
      "department",
      "category",
      "item_or_desc",
      "qty",
      "unit_cost",
      "amount_in",
      "amount_out",
      "payment_method",
      "approved_by",
      "recorded_by",
      "notes",
    ],
    required: ["entry_date", "entry_type", "item_or_desc"],
  },
];

export const normHeader = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Accepts 2026-08-01, 01/08/2026 (day first) or an Excel serial number. */
export function parseDate(v: string): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  if (/^\d{5}$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

const n = (v: string | undefined) => {
  const x = Number(
    String(v ?? "")
      .replace(/,/g, "")
      .trim(),
  );
  return Number.isFinite(x) ? x : 0;
};
const t = (v: string | undefined) => (v ?? "").trim() || null;

export interface Mapped {
  row: Record<string, unknown> | null;
  error?: string;
}

export function mapRow(target: ImportTarget, r: Record<string, string>): Mapped {
  const def = IMPORT_TARGETS.find((x) => x.value === target)!;
  for (const k of def.required)
    if (!(r[k] ?? "").trim()) return { row: null, error: `missing ${k}` };
  const dept = (r["department"] ?? "").trim().toUpperCase();
  if (
    (target === "price_catalog" || target === "sales_transactions") &&
    !DEPARTMENT_NAMES.includes(dept as never)
  ) {
    return { row: null, error: `unknown department "${r["department"]}"` };
  }
  switch (target) {
    case "customers":
      return {
        row: {
          customer_name: upperName(r["customer_name"] ?? ""),
          phone: t(r["phone"]),
          notes: t(r["notes"]),
        },
      };
    case "price_catalog": {
      const d = parseDate(r["effective_date"] ?? "");
      return {
        row: {
          department: dept,
          item_name: r["item_name"]!.trim(),
          unit_price: n(r["unit_price"]),
          day_type: t(r["day_type"]),
          time_slot: t(r["time_slot"])?.toUpperCase() ?? null,
          category: t(r["category"]),
          ...(d ? { effective_date: d } : {}),
        },
      };
    }
    case "sales_transactions": {
      const d = parseDate(r["tx_date"] ?? "");
      if (!d) return { row: null, error: "bad date" };
      const qty = (r["qty"] ?? "").trim() ? n(r["qty"]) : 1;
      const unit = n(r["unit_price"]);
      const total = (r["total_net"] ?? "").trim()
        ? n(r["total_net"])
        : lineTotal(qty, unit, n(r["discount"]));
      return {
        row: {
          tx_date: d,
          invoice_no: t(r["invoice_no"]),
          department: dept,
          customer_name_upper: upperName(r["customer_name"] ?? ""),
          item_name: r["item_name"]!.trim(),
          qty,
          hours: dept === "PADEL" ? qty : null,
          day_type: t(r["day_type"]),
          time_slot: t(r["time_slot"])?.toUpperCase() ?? null,
          unit_price: unit,
          net_amount: unit,
          discount: n(r["discount"]),
          total_net: total,
          paid_cash: n(r["paid_cash"]),
          paid_airtel: n(r["paid_airtel"]),
          paid_bank: n(r["paid_bank"]),
          paid_dr_credit: n(r["paid_dr"]),
        },
      };
    }
    case "payments_log": {
      const d = parseDate(r["payment_date"] ?? "");
      if (!d) return { row: null, error: "bad date" };
      if (n(r["amount"]) <= 0) return { row: null, error: "amount must be above 0" };
      return {
        row: {
          payment_date: d,
          customer_name_upper: upperName(r["customer_name"] ?? ""),
          amount: n(r["amount"]),
          method: t(r["method"]) ?? "Cash",
          notes: t(r["notes"]),
        },
      };
    }
    case "expenses_and_stock": {
      const d = parseDate(r["entry_date"] ?? "");
      if (!d) return { row: null, error: "bad date" };
      const type = (r["entry_type"] ?? "").trim();
      if (
        ![
          "stock_movement",
          "automatic_expenditure",
          "operational_expense",
          "float_movement",
          "advance_liability",
        ].includes(type)
      )
        return { row: null, error: `unknown entry_type "${type}"` };
      return {
        row: {
          entry_date: d,
          entry_type: type,
          department: t(r["department"])?.toUpperCase() ?? null,
          category: t(r["category"]),
          item_or_desc: r["item_or_desc"]!.trim(),
          qty: (r["qty"] ?? "").trim() ? n(r["qty"]) : null,
          unit_cost: (r["unit_cost"] ?? "").trim() ? n(r["unit_cost"]) : null,
          amount_in: n(r["amount_in"]),
          amount_out: n(r["amount_out"]),
          payment_method: t(r["payment_method"]),
          approved_by: t(r["approved_by"]),
          recorded_by: t(r["recorded_by"]),
          notes: t(r["notes"]),
        },
      };
    }
  }
}
