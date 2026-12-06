import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CustomerPicker } from "./customer-picker";
import { ItemPicker } from "./item-picker";
import { Field } from "./ui-kit";
import { pricesQuery } from "@/lib/queries";
import { DAY_TYPES, TIME_SLOTS, type Department } from "@/lib/departments";
import { isComplimentary } from "@/lib/debt";
import { mwk, nameKey } from "@/lib/format";
import {
  canSaveInvoice,
  creditNeedsCustomer,
  invoiceRemaining,
  lineTotal,
  splitInvoicePayments,
  uniqueItems,
} from "@/lib/pricing";
import type { Sale } from "@/lib/sale-edit-requests";
import { cn } from "@/lib/utils";

function initialForm(sale: Sale) {
  const legacyCredit = Number(sale.balance_check) > 0 && !sale.is_complimentary
    ? Number(sale.balance_check)
    : 0;
  return {
    tx_date: sale.tx_date,
    invoice_no: sale.invoice_no ?? "",
    customer: sale.customer_name_upper,
    item: sale.item_name,
    qty: String(sale.qty),
    unit_price: String(sale.unit_price),
    discount: String(sale.discount),
    day_type: sale.day_type ?? "",
    time_slot: sale.time_slot ?? "",
    cash: sale.paid_cash ? String(sale.paid_cash) : "",
    airtel: sale.paid_airtel ? String(sale.paid_airtel) : "",
    bank: sale.paid_bank ? String(sale.paid_bank) : "",
    credit: String(Number(sale.credit_allocated ?? legacyCredit) || ""),
    notes: sale.notes ?? "",
    reason: "",
  };
}

export function RequestEditDialog({
  sale,
  dept,
  open,
  onOpenChange,
}: {
  sale: Sale;
  dept: Department;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery(pricesQuery);
  const [form, setForm] = useState(() => initialForm(sale));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));

  useEffect(() => {
    if (open) setForm(initialForm(sale));
  }, [open, sale]);

  const items = useMemo(() => uniqueItems(catalog, dept.name), [catalog, dept.name]);
  const qty = Number(form.qty) || 0;
  const unitPrice = Number(form.unit_price) || 0;
  const discount = Number(form.discount) || 0;
  const total = lineTotal(qty, unitPrice, discount);
  const legacyDr = Number(sale.paid_dr_credit) || 0;
  const paid = {
    cash: Number(form.cash) || 0,
    airtel: Number(form.airtel) || 0,
    bank: Number(form.bank) || 0,
    dr: (Number(form.credit) || 0) + legacyDr,
  };
  const paidTotal = paid.cash + paid.airtel + paid.bank + paid.dr;
  const remaining = invoiceRemaining([total], paid);
  const complimentary = isComplimentary(form.customer);
  const isFood = dept.name === "FOOD";

  const { data: customerExists = false } = useQuery({
    queryKey: ["customer-exists", nameKey(form.customer)],
    enabled: open && !!form.customer,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("match_key", nameKey(form.customer));
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
  const creditBlocked = creditNeedsCustomer(Number(form.credit) || 0, !!form.customer && customerExists);
  const saveable = canSaveInvoice(remaining, complimentary, paidTotal)
    && !creditBlocked
    && total > 0
    && !!form.reason.trim();

  function payFull(method: "cash" | "airtel" | "bank" | "credit") {
    set({ cash: "", airtel: "", bank: "", credit: "", [method]: String(total - legacyDr) });
  }

  async function submit() {
    if (!form.item.trim()) {
      toast.error("Choose a product");
      return;
    }
    if (qty <= 0) {
      toast.error("Quantity must be more than 0");
      return;
    }
    if (isFood && !form.invoice_no.trim()) {
      toast.error("Enter the Inv / CS # from the receipt book");
      return;
    }
    if (creditBlocked) {
      toast.error("Credit / Dr needs a customer who already exists in the customer list");
      return;
    }
    if (!canSaveInvoice(remaining, complimentary, paidTotal)) {
      toast.error(remaining < 0
        ? `Overpaid by ${mwk(-remaining)} — fix the payment amounts`
        : `${mwk(remaining)} is not allocated — enter it as Cash, Airtel, Bank or Credit`);
      return;
    }
    if (!form.reason.trim()) {
      toast.error("Give a reason for the edit request");
      return;
    }

    setBusy(true);
    try {
      const split = splitInvoicePayments([total], {
        cash: paid.cash,
        airtel: paid.airtel,
        bank: paid.bank,
        credit: Number(form.credit) || 0,
      }, legacyDr)[0]!;
      const values = {
        tx_date: form.tx_date,
        invoice_no: isFood ? form.invoice_no.trim().toUpperCase() : sale.invoice_no,
        department: dept.name,
        customer_name_upper: form.customer,
        item_name: form.item,
        qty,
        hours: dept.name === "PADEL" ? qty : null,
        court_type: dept.name === "PADEL" && ["COVERED", "OPEN"].includes(form.item.toUpperCase())
          ? form.item.toUpperCase()
          : null,
        day_type: form.day_type || null,
        time_slot: form.time_slot || null,
        unit_price: unitPrice,
        discount,
        net_amount: unitPrice,
        total_net: total,
        ...split,
        notes: form.notes || null,
      };
      const { error } = await supabase.rpc("submit_sale_edit_request", {
        p_sale_id: sale.id,
        p_values: values,
        p_reason: form.reason.trim(),
      });
      if (error) throw error;
      toast.success("Edit request sent for approval — the sale has not changed");
      await qc.invalidateQueries({ queryKey: ["sale-edit-requests"] });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Request sale edit</DialogTitle>
          <DialogDescription>Nothing changes until an admin approves your request.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">
            <Input type="date" value={form.tx_date} onChange={(e) => set({ tx_date: e.target.value })} />
          </Field>
          <Field label={isFood ? "Inv / CS #" : "Invoice #"}>
            <Input
              value={form.invoice_no}
              readOnly={!isFood}
              required={isFood}
              className={!isFood ? "bg-muted text-muted-foreground" : undefined}
              onChange={(e) => set({ invoice_no: e.target.value.toUpperCase() })}
            />
          </Field>
          <Field label="Customer">
            <CustomerPicker value={form.customer} onChange={(customer) => set({ customer })} />
          </Field>
        </div>

        <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-4">
          <Field label={dept.rateCard ? "Product / court" : "Product"} className="sm:col-span-2">
            <ItemPicker items={items} value={form.item} onChange={(item) => set({ item })} />
          </Field>
          <Field label={dept.name === "PADEL" ? "Hours / qty" : "Quantity"}>
            <Input type="number" step="0.5" min="0" value={form.qty} onChange={(e) => set({ qty: e.target.value })} />
          </Field>
          <Field label="Unit price (MWK)">
            <Input type="number" min="0" value={form.unit_price} onChange={(e) => set({ unit_price: e.target.value })} />
          </Field>
          {dept.rateCard && (
            <>
              <Field label="Day type">
                <Select value={form.day_type} onValueChange={(day_type) => set({ day_type })}>
                  <SelectTrigger><SelectValue placeholder="Day type" /></SelectTrigger>
                  <SelectContent>{DAY_TYPES.map((day) => <SelectItem key={day} value={day}>{day}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Time slot">
                <Select value={form.time_slot} onValueChange={(time_slot) => set({ time_slot })}>
                  <SelectTrigger><SelectValue placeholder="Slot" /></SelectTrigger>
                  <SelectContent>{TIME_SLOTS.map((slot) => <SelectItem key={slot} value={slot}>{slot}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </>
          )}
          <Field label="Discount (MWK)">
            <Input type="number" min="0" value={form.discount} onChange={(e) => set({ discount: e.target.value })} />
          </Field>
          <div className="flex flex-col justify-end">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Proposed line total</div>
            <div className="figures font-semibold">{mwk(total)}</div>
          </div>
        </div>

        <div className="rounded-lg border bg-muted/50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Proposed payment split</span>
            <div className="flex flex-wrap gap-1">
              {(["cash", "airtel", "bank", "credit"] as const).map((method) => (
                <Button key={method} type="button" size="sm" variant="outline" onClick={() => payFull(method)}>
                  All {method === "credit" ? "credit" : method === "bank" ? "bank" : method === "airtel" ? "Airtel" : "cash"}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([["cash", "Cash"], ["airtel", "Airtel"], ["bank", "Bank"], ["credit", "Credit (debt)"]] as const).map(([key, label]) => (
              <Field key={key} label={label}>
                <Input type="number" min="0" value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
              </Field>
            ))}
          </div>
          <div className={cn("mt-3 text-sm font-medium", remaining === 0 && !creditBlocked ? "text-success" : remaining > 0 && complimentary && paidTotal === 0 ? "text-muted-foreground" : "text-destructive")}>
            {remaining > 0
              ? complimentary && paidTotal === 0
                ? `Complimentary ${mwk(remaining)} — not counted as debt`
                : `Remaining to allocate: ${mwk(remaining)}`
              : remaining < 0
                ? `Overpaid by ${mwk(-remaining)} — reduce the amounts`
                : "Fully allocated"}
          </div>
          {legacyDr > 0 && <div className="mt-1 text-xs text-muted-foreground">Includes {mwk(legacyDr)} recorded as Dr in the original workbook.</div>}
        </div>

        <Field label="Notes">
          <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <Field label="Reason for edit (required)">
          <Textarea rows={3} required value={form.reason} placeholder="Explain what is wrong and why it needs changing" onChange={(e) => set({ reason: e.target.value })} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !saveable}>{busy ? "Sending…" : "Send edit request"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
