import { describe, expect, it } from "vitest";
import { canEditDepartmentSale, recentSalesStart, staffSalesOnly } from "@/lib/staff-sales";

describe("staff department sales scope", () => {
  it("restricts staff without restricting finance, admin or director", () => {
    expect(staffSalesOnly(["staff"])).toBe(true);
    for (const role of ["finance", "admin", "director"] as const) {
      expect(staffSalesOnly([role])).toBe(false);
      expect(staffSalesOnly(["staff", role])).toBe(false);
    }
  });
  it("uses the last 24 hours rather than a sale-date or month boundary", () => {
    expect(recentSalesStart(new Date("2026-12-02T09:50:00Z"))).toBe("2026-12-01T09:50:00.000Z");
    expect(recentSalesStart(new Date("2026-12-01T22:01:00Z"))).toBe("2026-11-30T22:01:00.000Z");
  });
  it("only admin and finance have the department sale Edit control", () => {
    expect(canEditDepartmentSale(["staff"])).toBe(false);
    expect(canEditDepartmentSale(["director"])).toBe(false);
    expect(canEditDepartmentSale(["admin"])).toBe(true);
    expect(canEditDepartmentSale(["finance"])).toBe(true);
  });
});