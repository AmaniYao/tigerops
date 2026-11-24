import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CustomerPicker } from "./customer-picker";
import { ItemPicker } from "./item-picker";
import { Field } from "./ui-kit";
import { pricesQuery } from "@/lib/queries";
import { findPrice, lineTotal, uniqueItems, unpaidBalance } from "@/lib/pricing";
import { DAY_TYPES, TIME_SLOTS, type Department } from "@/lib/departments";
import { mwk, todayISO } from "@/lib/format";
import { isComplimentary } from "@/lib/debt";
import { cn } from "@/lib/utils";

type Sale = Tables<"sales_transactions">;

function defaultDayType(date: string) {
  const d = new Date(`${date}T12:00:00`).getDay();
  return d === 0 || d === 6 ? "Weekend" : "Weekday";
}

const blank = (dept: Department) => ({
  tx_date: todayISO(),
  invoice_no: "",
  customer: "",
  item: "",
  qty: "1",
  day_type: dept.rateCard ? defaultDayType(todayISO()) : "",
  time_slot: dept.rateCard ? "DAY" : "",
  unit_price: "",
  priceTouched: false,
  discount: "0",
  cash: "",
  airtel: "",
  bank: "",
  dr: "",
  notes: "",
});

export function SaleDialog({
  dept,
  open,
  onOpenChange,
  editing,
}: {
  dept: Department;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing?: Sale | null;
}) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery(pricesQuery);
  const [f, setF] = useState(blank(dept));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setF({
        tx_date: editing.tx_date,
        invoice_no: editing.invoice_no ?? "",
        customer: editing.customer_name_upper,
        item: editing.item_name,
        qty: String(editing.qty),
        day_type: editing.day_type ?? "",
        time_slot: editing.time_slot ?? "",
        unit_price: String(editing.unit_price),
        priceTouched: true,
        discount: String(editing.discount),
        cash: editing.paid_cash ? String(editing.paid_cash) : "",
        airtel: editing.paid_airtel ? String(editing.paid_airtel) : "",
        bank: editing.paid_bank ? String(editing.paid_bank) : "",
        dr: editing.paid_dr_credit ? String(editing.paid_dr_credit) : "",
        notes: editing.notes ?? "",
      });
    } else setF(blank(dept));
  }, [open, editing, dept]);

  const items = useMemo(() => uniqueItems(catalog, dept.name), [catalog, dept.name]);
  const match = useMemo(
    () =>
      f.item
        ? findPrice(catalog, {
            department: dept.name,
            item: f.item,
            dayType: f.day_type || null,
            timeSlot: f.time_slot || null,
            date: f.tx_date,
          })
        : undefined,
    [catalog, dept.name, f.item, f.day_type, f.time_slot, f.tx_date],
  );
  const catalogPrice = match
    ? Math.max(0, Number(match.unit_price) - Number(match.discount || 0))
    : undefined;

  useEffect(() => {
    if (!f.priceTouched && catalogPrice !== undefined) set({ unit_price: String(catalogPrice) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogPrice]);

  const qty = Number(f.qty) || 0;
  const unit = Number(f.unit_price) || 0;
  const total = lineTotal(qty, unit, Number(f.discount) || 0);
  const paid = {
    cash: Number(f.cash) || 0,
    airtel: Number(f.airtel) || 0,
    bank: Number(f.bank) || 0,
    dr: Number(f.dr) || 0,
  };
  const balance = unpaidBalance(total, paid);
  const comp = isComplimentary(f.customer);

  function payFull(method: "cash" | "airtel" | "bank") {
    set({ cash: "", airtel: "", bank: "", dr: "", [method]: String(total) });
  }

  async function save(addAnother: boolean) {
    if (!f.item) {
      toast.error("Choose a product");
      return;
    }
    if (qty <= 0) {
      toast.error("Quantity must be more than 0");
      return;
    }
    if (balance > 0 && !f.customer && !comp) {
      toast.warning("Unpaid sale without a customer name — it will show as unidentified debt.");
    }
    setBusy(true);
    const row = {
      tx_date: f.tx_date,
      invoice_no: f.invoice_no || null,
      department: dept.name,
      customer_name_upper: f.customer,
      item_name: f.item,
      qty,
      hours: dept.name === "PADEL" ? qty : null,
      court_type:
        dept.name === "PADEL" && ["COVERED", "OPEN"].includes(f.item.toUpperCase())
          ? f.item.toUpperCase()
          : null,
      day_type: f.day_type || null,
      time_slot: f.time_slot || null,
      unit_price: unit,
      discount: Number(f.discount) || 0,
      net_amount: unit,
      total_net: total,
      paid_cash: paid.cash,
      paid_airtel: paid.airtel,
      paid_bank: paid.bank,
      paid_dr_credit: paid.dr,
      notes: f.notes || null,
    };
    const { error } = editing
      ? await supabase.from("sales_transactions").update(row).eq("id", editing.id)
      : await supabase.from("sales_transactions").insert(row);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editing ? "Sale updated" : `Sale saved — ${mwk(total)}`);
    qc.invalidateQueries({ queryKey: ["sales"] });
    qc.invalidateQueries({ queryKey: ["report"] });
    if (addAnother && !editing) {
      setF((p) => ({
        ...blank(dept),
        tx_date: p.tx_date,
        invoice_no: p.invoice_no,
        customer: p.customer,
        day_type: p.day_type,
        time_slot: p.time_slot,
      }));
    } else onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {editing ? "Edit sale" : `New ${dept.label} sale`}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">
            <Input
              type="date"
              value={f.tx_date}
              onChange={(e) =>
                set({
                  tx_date: e.target.value,
                  ...(dept.rateCard && !editing
                    ? { day_type: defaultDayType(e.target.value) }
                    : {}),
                })
              }
            />
          </Field>
          <Field label="Inv / CS #">
            <Input
              value={f.invoice_no}
              placeholder="e.g. CS050 or REG BOOK"
              onChange={(e) => set({ invoice_no: e.target.value })}
            />
          </Field>
          <Field label="Customer">
            <CustomerPicker value={f.customer} onChange={(v) => set({ customer: v })} />
          </Field>
          <Field label={dept.rateCard ? "Product / court" : "Product"} className="sm:col-span-2">
            <ItemPicker
              items={items}
              value={f.item}
              onChange={(v) => set({ item: v, priceTouched: false })}
            />
          </Field>
          <Field label={dept.name === "PADEL" ? "Hours / qty" : "Quantity"}>
            <Input
              type="number"
              step="0.5"
              min="0"
              value={f.qty}
              onChange={(e) => set({ qty: e.target.value })}
            />
          </Field>
          {dept.rateCard && (
            <>
              <Field label="Day type">
                <Select
                  value={f.day_type}
                  onValueChange={(v) => set({ day_type: v, priceTouched: false })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Day type" />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_TYPES.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Time slot">
                <Select
                  value={f.time_slot}
                  onValueChange={(v) => set({ time_slot: v, priceTouched: false })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Slot" />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_SLOTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="hidden sm:block" />
            </>
          )}
          <Field label={`Unit price${match ? "" : f.item ? " (not in price list)" : ""}`}>
            <Input
              type="number"
              min="0"
              value={f.unit_price}
              onChange={(e) => set({ unit_price: e.target.value, priceTouched: true })}
            />
          </Field>
          <Field label="Discount (MWK off the line)">
            <Input
              type="number"
              min="0"
              value={f.discount}
              onChange={(e) => set({ discount: e.target.value })}
            />
          </Field>
          <div className="rounded-md bg-ink px-3 py-2 text-ink-foreground">
            <div className="text-[10px] uppercase tracking-widest text-ink-foreground/60">
              Total net
            </div>
            <div className="figures text-xl font-semibold text-primary">{mwk(total)}</div>
          </div>
        </div>

        <div className="mt-2 rounded-lg border bg-muted/50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Payment
            </span>
            <div className="flex flex-wrap gap-1">
              <Button type="button" size="sm" variant="outline" onClick={() => payFull("cash")}>
                All cash
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => payFull("airtel")}>
                All Airtel
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => payFull("bank")}>
                All bank
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => set({ cash: "", airtel: "", bank: "", dr: "" })}
              >
                On credit
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Cash">
              <Input
                type="number"
                min="0"
                value={f.cash}
                onChange={(e) => set({ cash: e.target.value })}
              />
            </Field>
            <Field label="Airtel">
              <Input
                type="number"
                min="0"
                value={f.airtel}
                onChange={(e) => set({ airtel: e.target.value })}
              />
            </Field>
            <Field label="Bank">
              <Input
                type="number"
                min="0"
                value={f.bank}
                onChange={(e) => set({ bank: e.target.value })}
              />
            </Field>
            <Field label="Dr">
              <Input
                type="number"
                min="0"
                value={f.dr}
                onChange={(e) => set({ dr: e.target.value })}
              />
            </Field>
          </div>
          <div
            className={cn(
              "mt-3 text-sm",
              balance > 0
                ? "text-destructive"
                : balance < 0
                  ? "text-warning-foreground"
                  : "text-success",
            )}
          >
            {balance > 0
              ? comp
                ? `Unpaid ${mwk(balance)} — complimentary, not counted as debt`
                : `Unpaid ${mwk(balance)} goes to ${f.customer || "unidentified"} debt`
              : balance < 0
                ? `Overpaid by ${mwk(-balance)} — check the amounts`
                : "Fully paid"}
          </div>
        </div>
        <Field label="Notes">
          <Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <DialogFooter className="gap-2">
          {!editing && (
            <Button variant="outline" disabled={busy} onClick={() => save(true)}>
              Save & add another
            </Button>
          )}
          <Button disabled={busy} onClick={() => save(false)}>
            {editing ? "Save changes" : "Save sale"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
