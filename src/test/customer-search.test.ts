import { describe, expect, it } from "vitest";
import {
  escapeLike,
  normalizeName,
  searchPhrase,
  searchTokens,
} from "@/components/app/customer-picker";

describe("customer picker search matching", () => {
  it("ignores dots, commas and extra spaces in what is typed", () => {
    expect(searchTokens("h. vindani")).toEqual(["H", "VINDANI"]);
    expect(searchTokens(" H , Vindani ")).toEqual(["H", "VINDANI"]);
    expect(searchTokens("arif   sat")).toEqual(["ARIF", "SAT"]);
  });
  it("treats 'H. Vindani' and 'H Vindani' the same", () => {
    expect(searchPhrase("H. Vindani")).toBe(searchPhrase("H Vindani"));
    expect(searchPhrase("H. Vindani")).toBe("HVINDANI");
  });
  it("keeps every typed word as its own requirement, in any order", () => {
    expect(searchTokens("vindani h")).toEqual(["VINDANI", "H"]);
    expect(searchTokens("arif sat")).toEqual(["ARIF", "SAT"]);
  });
  it("normalizes stored names the same way", () => {
    expect(normalizeName("  abdul.,  vindani ")).toBe("ABDUL VINDANI");
  });
  it("escapes ILIKE wildcards typed by the user", () => {
    expect(escapeLike("100%_a")).toBe("100\\%\\_a");
    expect(escapeLike("PLAIN")).toBe("PLAIN");
  });
});
