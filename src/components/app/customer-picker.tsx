import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { upperName } from "@/lib/format";
import { cn } from "@/lib/utils";

/** How many names are shown at once; the list scrolls and the footer reports the rest. */
const LIMIT = 100;

/** Uppercase; dots and commas become spaces; extra spaces collapse. */
export function normalizeName(name: string): string {
  return name.replace(/[.,]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}

/** Every word the user typed. Each one must appear somewhere in the name, in any order. */
export function searchTokens(search: string): string[] {
  return normalizeName(search).split(" ").filter(Boolean);
}

/** The whole query with separators removed — used for the "starts with" group. */
export function searchPhrase(search: string): string {
  return searchTokens(search).join("");
}

/** Make a user-typed word safe to use inside an ILIKE pattern. */
export function escapeLike(word: string): string {
  return word.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Search customers; type a new name to add it (stored in UPPERCASE). Empty = walk-in. */
export function CustomerPicker({
  value,
  onChange,
  allowEmpty = true,
  allowAdd = true,
  placeholder = "Walk-in (no name)",
  onSelectCustomer,
}: {
  value: string;
  onChange: (name: string) => void;
  allowEmpty?: boolean;
  allowAdd?: boolean;
  placeholder?: string;
  onSelectCustomer?: (customer: { id: string; customer_name: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const qc = useQueryClient();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 200);
    return () => clearTimeout(t);
  }, [search]);

  const { data } = useQuery({
    queryKey: ["customer-search", debounced],
    enabled: open,
    queryFn: async () => {
      const tokens = searchTokens(debounced);
      // Every typed word has to be somewhere in the name (match_key has no dots, commas or spaces).
      const withTokens = () => {
        let q = supabase.from("customers").select("id, customer_name", { count: "exact" });
        for (const t of tokens) q = q.ilike("match_key", `%${escapeLike(t)}%`);
        return q;
      };

      if (!tokens.length) {
        const { data, error, count } = await withTokens().order("customer_name").limit(LIMIT);
        if (error) throw error;
        return { rows: data ?? [], total: count ?? 0 };
      }

      // Names that start with what was typed come first, then names that only contain it.
      const starts = `${escapeLike(searchPhrase(debounced))}%`;
      const [prefix, contains] = await Promise.all([
        withTokens().ilike("match_key", starts).order("customer_name").limit(LIMIT),
        withTokens().not("match_key", "ilike", starts).order("customer_name").limit(LIMIT),
      ]);
      if (prefix.error) throw prefix.error;
      if (contains.error) throw contains.error;
      return {
        rows: [...(prefix.data ?? []), ...(contains.data ?? [])].slice(0, LIMIT),
        total: (prefix.count ?? 0) + (contains.count ?? 0),
      };
    },
  });

  const results = data?.rows ?? [];
  const total = data?.total ?? 0;
  const typed = upperName(search);
  const exact = results.some((r) => r.customer_name === typed);

  async function addNew() {
    const { error } = await supabase.from("customers").insert({ customer_name: typed });
    if (error && !error.message.includes("duplicate")) {
      toast.error(error.message);
      return;
    }
    toast.success(`${typed} added to customers`);
    qc.invalidateQueries({ queryKey: ["customer-search"] });
    qc.invalidateQueries({ queryKey: ["customers"] });
    onChange(typed);
    setOpen(false);
    setSearch("");
  }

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
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search or type a new name…"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>{typed ? "No match." : "Start typing a name."}</CommandEmpty>
            <CommandGroup>
              {allowEmpty && (
                <CommandItem
                  value="__walkin"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  <Check className={cn("opacity-0", !value && "opacity-100")} /> {placeholder}
                </CommandItem>
              )}
              {allowAdd && typed && !exact && (
                <CommandItem value="__add" onSelect={addNew}>
                  <Plus /> Add “{typed}” as new customer
                </CommandItem>
              )}
              {results.map((c) => (
                <CommandItem
                  key={c.id}
                  value={c.customer_name}
                  onSelect={() => {
                    onChange(c.customer_name);
                    onSelectCustomer?.(c);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <Check className={cn("opacity-0", value === c.customer_name && "opacity-100")} />
                  {c.customer_name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {total > results.length && (
            <div className="border-t px-3 py-2 text-xs text-muted-foreground">
              {total} matches, keep typing to narrow
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
