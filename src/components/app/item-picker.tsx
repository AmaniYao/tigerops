import { useState } from "react";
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
        <Command>
          <CommandInput placeholder="Search products…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>No product found.</CommandEmpty>
            <CommandGroup>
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
              {items.map((i) => (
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
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
