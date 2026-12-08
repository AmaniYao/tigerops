import { useEffect, useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Lowercase; punctuation becomes spaces; extra spaces collapse. "Cheese, Beef-Burger" -> "cheese beef burger". */
function normalizeText(text: string): string {
  return text.replace(/[^a-z0-9]+/gi, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

/** First letter of each word: "Cheese Beef Burger" -> "cbb". Punctuation and case ignored. */
export function productInitials(name: string): string {
  return normalizeText(name)
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .join("");
}

/**
 * Products whose initials start with what was typed come first, then products whose name
 * contains it; each group alphabetical. An empty search keeps the catalogue order.
 */
export function matchProducts(items: string[], search: string): string[] {
  const query = normalizeText(search);
  if (!query) return [...items];

  // "b.b" and "b b" both mean the initials "bb".
  const compact = query.replace(/ /g, "");
  const alphabetical = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });

  const byInitials: string[] = [];
  const byName: string[] = [];
  for (const item of items) {
    if (productInitials(item).startsWith(compact)) byInitials.push(item);
    else if (normalizeText(item).includes(query)) byName.push(item);
  }

  return [...byInitials.sort(alphabetical), ...byName.sort(alphabetical)];
}

/** Matches no product, so nothing is highlighted when there is no match to pick. */
const NO_HIGHLIGHT = "__no_product__";

export function ItemPicker({
  items,
  value,
  onChange,
  placeholder = "Choose product",
}: {
  items: string[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const exists = items.some((i) => i.toLowerCase() === typed.toLowerCase());
  const matches = useMemo(() => matchProducts(items, search), [items, search]);
  const firstMatch = matches[0] ?? NO_HIGHLIGHT;
  const [highlight, setHighlight] = useState(firstMatch);

  // Enter picks the first matching product; the "not in price list" option sits last and is never the default.
  useEffect(() => {
    setHighlight(firstMatch);
  }, [firstMatch]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value || placeholder}
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        <Command shouldFilter={false} value={highlight} onValueChange={setHighlight}>
          <CommandInput placeholder="Search products…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>No product found.</CommandEmpty>
            <CommandGroup>
              {matches.map((i) => (
                <CommandItem
                  key={i}
                  value={i}
                  onSelect={() => {
                    onChange(i);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <Check className={cn("opacity-0", value === i && "opacity-100")} />
                  {i}
                </CommandItem>
              ))}
              {typed && !exists && (
                <CommandItem
                  value={`__custom ${typed}`}
                  onSelect={() => {
                    onChange(typed);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  Use “{typed}” (not in price list)
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
