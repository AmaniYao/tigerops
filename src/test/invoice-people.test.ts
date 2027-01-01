import { describe, expect, it } from "vitest";
import { canExpandParticipants, invoicePeopleError, invoicePeoplePayload } from "@/lib/invoice-people";

describe("invoice people rules", () => {
  it("accepts whole-number counts from 1 to 50, including the default", () => {
    for (const size of ["1", "4", "50"]) expect(invoicePeopleError(size, [])).toBeNull();
    for (const size of ["", "0", "-1", "1.5", "51", "abc"]) expect(invoicePeopleError(size, [])).toBeTruthy();
  });
  it("allows up to 20 participants, independently of the people count", () => {
    const people = Array.from({ length: 20 }, () => ({ name: "PLAYER", customer_id: null }));
    expect(invoicePeopleError("1", people)).toBeNull();
    expect(invoicePeopleError("50", [...people, { name: "EXTRA", customer_id: null }])).toBe("An invoice can have at most 20 participants");
  });
  it("requires a name for each added participant", () => {
    expect(invoicePeopleError("1", [{ name: "  ", customer_id: null }])).toBeTruthy();
  });
  it("keeps existing customer links and free names without any payment fields", () => {
    expect(invoicePeoplePayload("4", [{ name: " arif ", customer_id: "customer-id" }, { name: " guest ", customer_id: null }]))
      .toEqual({ party_size: 4, participants: [{ name: "ARIF", customer_id: "customer-id" }, { name: "GUEST", customer_id: null }] });
  });
  it("lets only admin, finance and director expand participant names", () => {
    expect(canExpandParticipants(["staff"])).toBe(false);
    expect(canExpandParticipants([])).toBe(false);
    for (const role of ["admin", "finance", "director"] as const) expect(canExpandParticipants([role])).toBe(true);
  });
});