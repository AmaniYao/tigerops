import { describe, expect, it } from "vitest";
import { normalizeSalesDay, salesDayDate, salesDayFromDate, shiftSalesDay } from "@/lib/sales-days";

describe("department sales day selector", () => {
  it("keeps valid URL days and falls back to today for missing or invalid values", () => {
    expect(normalizeSalesDay(undefined, "2027-01-02")).toBe("2027-01-02");
    expect(normalizeSalesDay("2027-02-30", "2027-01-02")).toBe("2027-01-02");
    expect(normalizeSalesDay("2026-12-15", "2027-01-02")).toBe("2026-12-15");
  });

  it("moves by calendar days across month and leap-day boundaries", () => {
    expect(shiftSalesDay("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftSalesDay("2027-01-31", 1)).toBe("2027-02-01");
    expect(shiftSalesDay("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("round-trips the date picker without changing the selected calendar day", () => {
    expect(salesDayFromDate(salesDayDate("2027-01-02"))).toBe("2027-01-02");
  });
});
