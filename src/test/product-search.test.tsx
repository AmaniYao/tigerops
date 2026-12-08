import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ItemPicker, matchProducts, productInitials } from "@/components/app/item-picker";

// jsdom has no ResizeObserver, which the command list measures itself with.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

// jsdom never scrolls, but the command list scrolls the highlighted item into view.
Element.prototype.scrollIntoView = () => {};

const ITEMS = ["Zebra Burger", "Beef Burger", "Cheese Beef Burger", "Burger King", "Coca Cola"];

describe("product picker initials matching", () => {
  it("takes the first letter of each word", () => {
    expect(productInitials("Cheese Beef Burger")).toBe("cbb");
    expect(productInitials("Beef Burger")).toBe("bb");
  });
  it("ignores punctuation and case in the product name", () => {
    expect(productInitials("cheese, beef-burger.")).toBe("cbb");
  });
  it("ignores punctuation and case in what is typed", () => {
    expect(matchProducts(ITEMS, "B.B")).toEqual(["Beef Burger"]);
    expect(matchProducts(ITEMS, "c b b")).toEqual(["Cheese Beef Burger"]);
  });
  it("puts initials-prefix matches first, then name contains, each group alphabetical", () => {
    expect(matchProducts(ITEMS, "b")).toEqual([
      "Beef Burger",
      "Burger King",
      "Cheese Beef Burger",
      "Zebra Burger",
    ]);
  });
  it("keeps the catalogue order when nothing is typed", () => {
    expect(matchProducts(ITEMS, "")).toEqual(ITEMS);
  });
});

describe("product picker list", () => {
  it("ranks matches, keeps the custom option last, and Enter picks the first match", () => {
    const onChange = vi.fn();
    render(<ItemPicker items={ITEMS} value="" onChange={onChange} />);

    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.change(screen.getByPlaceholderText("Search products…"), { target: { value: "b" } });

    const listed = () =>
      Array.from(document.querySelectorAll("[cmdk-item]")).map((el) => el.textContent);

    expect(listed()).toEqual([
      "Beef Burger",
      "Burger King",
      "Cheese Beef Burger",
      "Zebra Burger",
      "Use “b” (not in price list)",
    ]);

    const selected = () =>
      document.querySelector('[cmdk-item][aria-selected="true"]')?.textContent;

    // The custom option is never the highlighted default.
    expect(selected()).toBe("Beef Burger");

    fireEvent.keyDown(document.querySelector("[cmdk-root]")!, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("Beef Burger");
  });
});
