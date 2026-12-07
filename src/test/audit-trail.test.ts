import { describe, expect, it } from "vitest";
import { auditChanges, auditDateBounds, auditSearchPattern, auditValue } from "@/lib/audit-trail";

describe("audit trail", () => {
  it("includes the entire selected date range in Malawi time", () => {
    expect(auditDateBounds("2026-12-07", "2026-12-07")).toEqual({ start: "2026-12-06T22:00:00.000Z", end: "2026-12-07T22:00:00.000Z" });
    expect(auditDateBounds("", "")).toEqual({ start: null, end: null });
  });
  it("filters user and action by literal substrings", () => {
    expect(auditSearchPattern(" AMANI ")).toBe("%AMANI%");
    expect(auditSearchPattern("a_b%\\")).toBe("%a\\_b\\%\\\\%");
  });
  it("lists changed, added and removed fields without unchanged fields", () => {
    expect(auditChanges({ qty: 1, notes: "old", same: true }, { qty: 2, reason: "Correction", same: true }).map((change) => change.key)).toEqual(["notes", "qty", "reason"]);
    expect(auditValue("total_net", 10000)).toBe("MWK 10,000");
  });
  it("keeps nested values readable for later audit features", () => {
    expect(auditChanges({ settlement: { amount: 10 } }, { settlement: { amount: 20 } })).toEqual([{ key: "settlement.amount", label: "Settlement.Amount", previous: 10, next: 20 }]);
    expect(auditChanges(null, { qty: 2 })).toEqual([{ key: "qty", label: "Qty", previous: undefined, next: 2 }]);
  });
});
