import { describe, expect, it } from "vitest";
import {
  canAccess,
  canAddCustomers,
  canDeleteRecords,
  canEditCustomers,
  canEditPrices,
  canEnterSales,
  canRecordPayments,
} from "@/lib/roles";
import { findPrice, lineTotal, unpaidBalance, type PriceRow } from "@/lib/pricing";
import { agingBucket, allocateOldestFirst, isComplimentary, reminderPriority, filterDebtors } from "@/lib/debt";
import { malawiDateISO, nameKey, upperName } from "@/lib/format";

describe("role permissions", () => {
  it("only admin can open the audit trail", () => {
    expect(canAccess(["admin"], "auditTrail")).toBe(true);
    for (const role of ["staff", "finance", "director"] as const) {
      expect(canAccess([role], "auditTrail")).toBe(false);
    }
    expect(canAccess([], "auditTrail")).toBe(false);
  });
  it("staff can open sales and customers but not Operations", () => {
    expect(canAccess(["staff"], "sales")).toBe(true);
    expect(canAccess(["staff"], "customers")).toBe(true);
    for (const a of ["expenses", "float", "stock", "advances"] as const) {
      expect(canAccess(["staff"], a)).toBe(false);
    }
  });
  it("admin and finance keep Operations access while director stays blocked", () => {
    for (const a of ["expenses", "float", "stock", "advances"] as const) {
      expect(canAccess(["admin"], a)).toBe(true);
      expect(canAccess(["finance"], a)).toBe(true);
      expect(canAccess(["director"], a)).toBe(false);
    }
  });
  it("only admin can record payments", () => {
    expect(canRecordPayments(["admin"])).toBe(true);
    expect(canRecordPayments(["finance"])).toBe(false);
    expect(canRecordPayments(["staff"])).toBe(false);
    expect(canRecordPayments(["director"])).toBe(false);
  });
  it("admin and staff can add customers but only admin can edit them", () => {
    expect(canAddCustomers(["admin"])).toBe(true);
    expect(canAddCustomers(["staff"])).toBe(true);
    expect(canAddCustomers(["finance"])).toBe(false);
    expect(canAddCustomers(["director"])).toBe(false);
    expect(canEditCustomers(["admin"])).toBe(true);
    expect(canEditCustomers(["finance"])).toBe(false);
    expect(canEditCustomers(["staff"])).toBe(false);
  });
  it("only admin can open debt reminders", () => {
    expect(canAccess(["admin"], "reminders")).toBe(true);
    expect(canAccess(["finance"], "reminders")).toBe(false);
    expect(canAccess(["staff"], "reminders")).toBe(false);
    expect(canAccess(["director"], "reminders")).toBe(false);
  });
  it("finance keeps read access to reports, payments, debts and customers", () => {
    for (const a of ["reports", "payments", "debtors", "customers"] as const) {
      expect(canAccess(["finance"], a)).toBe(true);
    }
    expect(canEditPrices(["finance"])).toBe(false);
    expect(canAccess(["finance"], "users")).toBe(false);
  });
  it("only admin and staff can open sale edit requests", () => {
    expect(canAccess(["staff"], "editRequests")).toBe(true);
    expect(canAccess(["admin"], "editRequests")).toBe(true);
    expect(canAccess(["finance"], "editRequests")).toBe(false);
    expect(canAccess(["director"], "editRequests")).toBe(false);
  });
  it("only admin deletes records; staff enter sales", () => {
    expect(canDeleteRecords(["staff"])).toBe(false);
    expect(canDeleteRecords(["finance"])).toBe(false);
    expect(canDeleteRecords(["admin"])).toBe(true);
    expect(canEnterSales(["staff"])).toBe(true);
  });
});

describe("pricing", () => {
  const catalog: PriceRow[] = [
    {
      department: "PADEL",
      item_name: "COVERED",
      unit_price: 70000,
      discount: 0,
      day_type: "Weekend",
      time_slot: "DAY",
      effective_date: "2026-08-01",
      is_active: true,
    },
    {
      department: "PADEL",
      item_name: "COVERED",
      unit_price: 80000,
      discount: 0,
      day_type: "Weekend",
      time_slot: "EVENING",
      effective_date: "2026-08-01",
      is_active: true,
    },
    {
      department: "PADEL",
      item_name: "COVERED",
      unit_price: 50000,
      discount: 0,
      day_type: "Weekday",
      time_slot: "DAY",
      effective_date: "2026-08-01",
      is_active: true,
    },
    {
      department: "FOOD",
      item_name: "Chips",
      unit_price: 5000,
      discount: 0,
      day_type: null,
      time_slot: null,
      effective_date: "2026-08-01",
      is_active: true,
    },
    {
      department: "FOOD",
      item_name: "Chips",
      unit_price: 6000,
      discount: 0,
      day_type: null,
      time_slot: null,
      effective_date: "2026-10-01",
      is_active: true,
    },
  ];
  it("padel covered court on a weekend day is 70,000 per hour", () => {
    expect(
      findPrice(catalog, {
        department: "PADEL",
        item: "covered",
        dayType: "Weekend",
        timeSlot: "DAY",
        date: "2026-08-05",
      })?.unit_price,
    ).toBe(70000);
  });
  it("uses the price effective on the sale date", () => {
    expect(
      findPrice(catalog, { department: "FOOD", item: "CHIPS", date: "2026-09-15" })?.unit_price,
    ).toBe(5000);
    expect(
      findPrice(catalog, { department: "FOOD", item: "CHIPS", date: "2026-10-02" })?.unit_price,
    ).toBe(6000);
  });
  it("1.5 hours at 70,000 = 105,000; discount comes off", () => {
    expect(lineTotal(1.5, 70000)).toBe(105000);
    expect(lineTotal(2, 5000, 1000)).toBe(9000);
  });
  it("unpaid balance subtracts cash, airtel, bank and dr", () => {
    expect(unpaidBalance(140000, { cash: 120000, airtel: 30000 })).toBe(-10000);
    expect(unpaidBalance(70000, { cash: 52500 })).toBe(17500);
  });
});

describe("debts", () => {
  it("aging buckets 0-7, 8-30, 31-60, 61+", () => {
    expect(agingBucket(7)).toBe("0-7");
    expect(agingBucket(8)).toBe("8-30");
    expect(agingBucket(31)).toBe("31-60");
    expect(agingBucket(61)).toBe("61+");
  });
  it("payments settle the oldest debt first", () => {
    const r = allocateOldestFirst(
      [
        { id: "b", date: "2026-08-10", amount: 5000 },
        { id: "a", date: "2026-08-01", amount: 3000 },
      ],
      4000,
    );
    expect(r.find((x) => x.id === "a")?.outstanding).toBe(0);
    expect(r.find((x) => x.id === "b")?.outstanding).toBe(4000);
  });
  it("management, complimentary and volunteer sales are not debt", () => {
    expect(isComplimentary("MANAGEMENT COMPLIMENTARY")).toBe(true);
    expect(isComplimentary("volunteer")).toBe(true);
    expect(isComplimentary("ZAHIR")).toBe(false);
  });
  it("reminders: grace 7 days, high priority after 30", () => {
    expect(reminderPriority(5, 7, 30)).toBe("Not due");
    expect(reminderPriority(10, 7, 30)).toBe("Medium");
    expect(reminderPriority(31, 7, 30)).toBe("High");
  });
  it("customer names are stored uppercase and matched without dots or spaces", () => {
    expect(upperName("  abdul   vindani ")).toBe("ABDUL VINDANI");
    expect(nameKey("Mo. Malida")).toBe(nameKey("MO MALIDA"));
  });
});

import { splitInvoicePayments } from "@/lib/pricing";

describe("multi-line invoice save", () => {
  it("splits cash and credit so each line's payments + credit equal its total", () => {
    const totals = [5000, 3000, 2000];
    const rows = splitInvoicePayments(totals, { cash: 6000, credit: 4000 });
    rows.forEach((r, i) => {
      expect(r.paid_cash + r.paid_airtel + r.paid_bank + r.paid_dr_credit + r.credit_allocated).toBe(
        totals[i],
      );
      expect(r.paid_dr_credit).toBe(0);
    });
    expect(rows.reduce((a, r) => a + r.credit_allocated, 0)).toBe(4000);
  });
  it("keeps legacy workbook Dr separate from new credit when editing", () => {
    const [r] = splitInvoicePayments([10000], { cash: 2000, credit: 3000 }, 5000);
    expect(r).toEqual({ paid_cash: 2000, paid_airtel: 0, paid_bank: 0, paid_dr_credit: 5000, credit_allocated: 3000 });
  });
});

describe("debtor ledger toggle", () => {
  const rows = [
    { customer_name: "ANNA", outstanding: 500, total_debt: 500 },
    { customer_name: "BEN", outstanding: 0, total_debt: 300 },
    { customer_name: "CARL", outstanding: 0, total_debt: 0 },
    { customer_name: "ANDY", outstanding: -50, total_debt: 100 },
  ];
  it("off shows only owing customers", () => {
    expect(filterDebtors(rows, false, "").map((r) => r.customer_name)).toEqual(["ANNA"]);
  });
  it("on shows only settled customers who had debt", () => {
    expect(filterDebtors(rows, true, "").map((r) => r.customer_name)).toEqual(["BEN", "ANDY"]);
  });
  it("search applies after the toggle", () => {
    expect(filterDebtors(rows, true, "an").map((r) => r.customer_name)).toEqual(["ANDY"]);
  });
});

describe("Malawi dates", () => {
  it("rolls to the next day at 22:00 UTC", () => {
    expect(malawiDateISO(new Date("2026-12-04T21:59:00Z"))).toBe("2026-12-04");
    expect(malawiDateISO(new Date("2026-12-04T22:00:00Z"))).toBe("2026-12-05");
  });
});
