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

/** Search customers; type a new name to add it (stored in UPPERCASE). Empty = walk-in. */
export function CustomerPicker({
  value,
  onChange,
  allowEmpty = true,
  allowAdd = true,
  placeholder = "Walk-in (no name)",
}: {
  value: string;
  onChange: (name: string) => void;
  allowEmpty?: boolean;
  allowAdd?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const qc = useQueryClient();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 200);
    return () => clearTimeout(t);
  }, [search]);

  const { data: results = [] } = useQuery({
    queryKey: ["customer-search", debounced],
    enabled: open,
    queryFn: async () => {
      let q = supabase
        .from("customers")
        .select("id, customer_name")
        .order("customer_name")
        .limit(30);
      if (debounced.trim()) q = q.ilike("customer_name", `%${debounced.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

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
        </Command>
      </PopoverContent>
    </Popover>
  );
}
