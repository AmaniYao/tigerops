import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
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
import {
  canSaveInvoice,
  creditNeedsCustomer,
  findPrice,
  invoiceRemaining,
  lineTotal,
  splitInvoicePayments,
  uniqueItems,
  type PriceRow,
} from "@/lib/pricing";
import { DAY_TYPES, TIME_SLOTS, type Department } from "@/lib/departments";
import { mwk, nameKey, todayISO } from "@/lib/format";
import { isComplimentary } from "@/lib/debt";
import { cn } from "@/lib/utils";
import { InvoicePeople } from "./invoice-people";
import { invoicePeopleError, invoicePeoplePayload, type InvoiceParticipant } from "@/lib/invoice-people";
import { fetchAll } from "@/lib/fetch-all";

type Sale = Tables<"sales_transactions">;

function defaultDayType(date: string) {
  const d = new Date(`${date}T12:00:00`).getDay();
  return d === 0 || d === 6 ? "Weekend" : "Weekday";
}

type Line = {
  key: number;
  item: string;
  qty: string;
  day_type: string;
  time_slot: string;
  unit_price: string;
  priceTouched: boolean;
  discount: string;
};

let seq = 1;
const blankLine = (dept: Department, date: string): Line => ({
  key: seq++,
  item: "",
  qty: "1",
  day_type: dept.rateCard ? defaultDayType(date) : "",
  time_slot: dept.rateCard ? "DAY" : "",
  unit_price: "",
  priceTouched: false,
  discount: "0",
});

const blankHead = () => ({
  tx_date: todayISO(),
  invoice_no: "",
  customer: "",
  cash: "",
  airtel: "",
  bank: "",
  dr: "",
  notes: "",
});

function catalogPriceFor(catalog: PriceRow[], dept: Department, l: Line, date: string) {
  if (!l.item) return undefined;
  const m = findPrice(catalog, {
    department: dept.name,
    item: l.item,
    dayType: l.day_type || null,
    timeSlot: l.time_slot || null,
    date,
  });
  return m ? Math.max(0, Number(m.unit_price) - Number(m.discount || 0)) : undefined;
}

export function SaleDialog({
  dept,
  open,
  onOpenChange,
  editing,
  isAdmin = false,
}: {
  dept: Department;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing?: Sale | null;
  isAdmin?: boolean;
}) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery(pricesQuery);
  const [h, setH] = useState(blankHead());
  const [lines, setLines] = useState<Line[]>([blankLine(dept, todayISO())]);
  const [busy, setBusy] = useState(false);
  const [partySize, setPartySize] = useState("1");
  const [participants, setParticipants] = useState<InvoiceParticipant[]>([]);
  const showPeople = !editing || (isAdmin && !!editing.invoice_id);
  const { data: existingPeople, isPending: loadingPeople, error: peopleLoadError } = useQuery({
    queryKey: ["sales", "invoice-people-edit", editing?.invoice_id],
    enabled: open && isAdmin && !!editing?.invoice_id,
    queryFn: async () => {
      const invoiceId = editing?.invoice_id;
      if (!invoiceId) throw new Error("Invoice not found");
      const { data, error } = await supabase.from("sale_invoices").select("party_size").eq("id", invoiceId).single();
      if (error) throw error;
      const people = await fetchAll<Tables<"invoice_participants">>((from, to) => supabase.from("invoice_participants")
        .select("*").eq("invoice_id", invoiceId).order("created_at").order("id").range(from, to));
      return { partySize: data.party_size, participants: people.map(({ customer_id, name }) => ({ customer_id, name })) };
    },
  });
  const setHead = (patch: Partial<typeof h>) => setH((p) => ({ ...p, ...patch }));
  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  useEffect(() => {
    if (!open) return;
    setPartySize("1");
    setParticipants([]);
    if (editing) {
      setH({
        tx_date: editing.tx_date,
        invoice_no: editing.invoice_no ?? "",
        customer: editing.customer_name_upper,
        cash: editing.paid_cash ? String(editing.paid_cash) : "",
        airtel: editing.paid_airtel ? String(editing.paid_airtel) : "",
        bank: editing.paid_bank ? String(editing.paid_bank) : "",
        dr: Number(editing.balance_check) > 0 && !editing.is_complimentary
          ? String(editing.balance_check)
          : "",
        notes: editing.notes ?? "",
      });
      setLines([
        {
          key: seq++,
          item: editing.item_name,
          qty: String(editing.qty),
          day_type: editing.day_type ?? "",
          time_slot: editing.time_slot ?? "",
          unit_price: String(editing.unit_price),
          priceTouched: true,
          discount: String(editing.discount),
        },
      ]);
    } else {
      setH(blankHead());
      setLines([blankLine(dept, todayISO())]);
    }
  }, [open, editing, dept]);

  useEffect(() => {
    if (open && existingPeople && editing?.invoice_id) {
      setPartySize(String(existingPeople.partySize));
      setParticipants(existingPeople.participants);
    }
  }, [open, existingPeople, editing?.invoice_id]);

  // Fill catalog prices for lines whose price was not typed by hand.
  useEffect(() => {
    setLines((ls) => {
      let changed = false;
      const next = ls.map((l) => {
        if (l.priceTouched) return l;
        const p = catalogPriceFor(catalog, dept, l, h.tx_date);
        if (p !== undefined && String(p) !== l.unit_price) {
          changed = true;
          return { ...l, unit_price: String(p) };
        }
        return l;
      });
      return changed ? next : ls;
    });
  }, [catalog, dept, h.tx_date, lines]);

  const items = useMemo(() => uniqueItems(catalog, dept.name), [catalog, dept.name]);
  const totals = lines.map((l) =>
    lineTotal(Number(l.qty) || 0, Number(l.unit_price) || 0, Number(l.discount) || 0),
  );
  const total = totals.reduce((a, b) => a + b, 0);
  // Credit is left as the unpaid balance on the sale so it becomes debt; legacy Dr settlements on
  // imported rows are kept as they were.
  const legacyDr = editing ? Number(editing.paid_dr_credit) || 0 : 0;
  const credit = Number(h.dr) || 0;
  const paid = {
    cash: Number(h.cash) || 0,
    airtel: Number(h.airtel) || 0,
    bank: Number(h.bank) || 0,
    dr: credit + legacyDr,
  };
  const paidTotal = paid.cash + paid.airtel + paid.bank + paid.dr;
  const remaining = invoiceRemaining(totals, paid);
  const comp = isComplimentary(h.customer);
  const isFood = dept.name === "FOOD";
  const canTypeInvoice = isAdmin || isFood;

  const { data: customerExists = false } = useQuery({
    queryKey: ["customer-exists", nameKey(h.customer)],
    enabled: open && !!h.customer,
    queryFn: async () => {
      const { count } = await supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("match_key", nameKey(h.customer));
      return (count ?? 0) > 0;
    },
  });
  const creditBlocked = creditNeedsCustomer(credit, !!h.customer && customerExists);
  const saveable = canSaveInvoice(remaining, comp, paidTotal) && !creditBlocked && total > 0;

  function payFull(method: "cash" | "airtel" | "bank" | "dr") {
    setHead({ cash: "", airtel: "", bank: "", dr: "", [method]: String(total - legacyDr) });
  }

  async function invoiceTaken(no: string) {
    let q = supabase
      .from("sales_transactions")
      .select("id", { count: "exact", head: true })
      .eq("invoice_no", no);
    if (editing?.invoice_no) q = q.neq("invoice_no", editing.invoice_no);
    const { count } = await q;
    return (count ?? 0) > 0;
  }

  async function save(addAnother: boolean) {
    if (showPeople) {
      const error = invoicePeopleError(partySize, participants);
      if (error) { toast.error(error); return; }
      if (editing?.invoice_id && (loadingPeople || peopleLoadError)) {
        toast.error("Invoice people details could not be loaded yet");
        return;
      }
    }
    if (lines.some((l) => !l.item)) {
      toast.error("Choose a product on every line");
      return;
    }
    if (lines.some((l) => (Number(l.qty) || 0) <= 0)) {
      toast.error("Quantity must be more than 0 on every line");
      return;
    }
    if (isFood && !h.invoice_no.trim()) {
      toast.error("Enter the Inv / CS # from the receipt book");
      return;
    }
    if (creditBlocked) {
      toast.error("Credit / Dr needs a customer who already exists in the customer list");
      return;
    }
    if (!saveable) {
      toast.error(
        remaining < 0
          ? `Overpaid by ${mwk(-remaining)} — fix the payment amounts`
          : `${mwk(remaining)} is not allocated — enter it as Cash, Airtel, Bank or Dr`,
      );
      return;
    }
    setBusy(true);
    try {
      const invoice = h.invoice_no.trim().toUpperCase();
      const changed = canTypeInvoice && invoice && invoice !== (editing?.invoice_no ?? "");
      if (changed && (await invoiceTaken(invoice))) {
        toast.error(`Invoice ${invoice} is already used — enter a different number`);
        return;
      }
      const splits = splitInvoicePayments(
        totals,
        { cash: paid.cash, airtel: paid.airtel, bank: paid.bank, credit },
        legacyDr,
      );
      const rows = lines.map((l, i) => {
        const qty = Number(l.qty) || 0;
        const unit = Number(l.unit_price) || 0;
        const s = splits[i]!;
        return {
          ...(i === 0 && showPeople ? invoicePeoplePayload(partySize, participants) : {}),
          tx_date: h.tx_date,
          invoice_no: invoice || null,
          department: dept.name,
          customer_name_upper: h.customer,
          item_name: l.item,
          qty,
          hours: dept.name === "PADEL" ? qty : null,
          court_type:
            dept.name === "PADEL" && ["COVERED", "OPEN"].includes(l.item.toUpperCase())
              ? l.item.toUpperCase()
              : null,
          day_type: l.day_type || null,
          time_slot: l.time_slot || null,
          unit_price: unit,
          discount: Number(l.discount) || 0,
          net_amount: unit,
          total_net: totals[i] ?? 0,
          ...s,
          notes: h.notes || null,
        };
      });
      const { data: savedNo, error } = await supabase.rpc("save_sale_invoice", {
        p_rows: rows,
        ...(editing ? { p_edit_id: editing.id } : {}),
      });
      if (error) throw error;
      toast.success(
        editing ? `Sale updated — invoice ${savedNo}` : `Invoice ${savedNo} saved — ${mwk(total)}`,
      );
      qc.invalidateQueries({ queryKey: ["sales"] });
      qc.invalidateQueries({ queryKey: ["report"] });
      if (addAnother && !editing) {
        setH((p) => ({ ...blankHead(), tx_date: p.tx_date }));
        setLines([blankLine(dept, h.tx_date)]);
        setPartySize("1");
        setParticipants([]);
      } else onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {editing ? "Edit sale line" : `New ${dept.label} sale`}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">
            <Input
              type="date"
              value={h.tx_date}
              onChange={(e) => {
                const d = e.target.value;
                setHead({ tx_date: d });
                if (dept.rateCard && !editing)
                  setLines((ls) => ls.map((l) => ({ ...l, day_type: defaultDayType(d) })));
              }}
            />
          </Field>
          <Field label={isFood ? "Inv / CS #" : "Invoice #"}>
            {canTypeInvoice ? (
              <Input
                value={h.invoice_no}
                required={isFood}
                placeholder={isFood ? "e.g. CS2456" : "Automatic on save"}
                onChange={(e) => setHead({ invoice_no: e.target.value.toUpperCase() })}
              />
            ) : (
              <Input
                readOnly
                value={h.invoice_no || "Automatic on save"}
                className="bg-muted text-muted-foreground"
              />
            )}
          </Field>
          <Field label="Customer">
            <CustomerPicker value={h.customer} onChange={(v) => setHead({ customer: v })} />
          </Field>
        </div>

        {showPeople && (editing?.invoice_id && loadingPeople ? <p className="text-sm text-muted-foreground">Loading people…</p>
          : peopleLoadError ? <p className="text-sm text-destructive">Could not load invoice people details. Close and try again.</p>
          : <InvoicePeople partySize={partySize} participants={participants} onPartySize={setPartySize} onParticipants={setParticipants} />)}

        <div className="space-y-3">
          {lines.map((l, i) => {
            const cp = catalogPriceFor(catalog, dept, l, h.tx_date);
            return (
              <div key={l.key} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Line {i + 1}
                  </span>
                  {lines.length > 1 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label="Remove line"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Field
                    label={dept.rateCard ? "Product / court" : "Product"}
                    className="sm:col-span-2"
                  >
                    <ItemPicker
                      items={items}
                      value={l.item}
                      onChange={(v) => setLine(l.key, { item: v, priceTouched: false })}
                    />
                  </Field>
                  <Field label={dept.name === "PADEL" ? "Hours / qty" : "Quantity"}>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      value={l.qty}
                      onChange={(e) => setLine(l.key, { qty: e.target.value })}
                    />
                  </Field>
                  <Field label={`Unit price${cp === undefined && l.item ? " (not listed)" : ""}`}>
                    <Input
                      type="number"
                      min="0"
                      value={l.unit_price}
                      onChange={(e) =>
                        setLine(l.key, { unit_price: e.target.value, priceTouched: true })
                      }
                    />
                  </Field>
                  {dept.rateCard && (
                    <>
                      <Field label="Day type">
                        <Select
                          value={l.day_type}
                          onValueChange={(v) => setLine(l.key, { day_type: v, priceTouched: false })}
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
                          value={l.time_slot}
                          onValueChange={(v) =>
                            setLine(l.key, { time_slot: v, priceTouched: false })
                          }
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
                    </>
                  )}
                  <Field label="Discount (MWK)">
                    <Input
                      type="number"
                      min="0"
                      value={l.discount}
                      onChange={(e) => setLine(l.key, { discount: e.target.value })}
                    />
                  </Field>
                  <div className="flex flex-col justify-end">
                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      Line total
                    </div>
                    <div className="figures font-semibold">{mwk(totals[i])}</div>
                  </div>
                </div>
              </div>
            );
          })}
          {!editing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLines((ls) => [...ls, blankLine(dept, h.tx_date)])}
            >
              <Plus /> Add item
            </Button>
          )}
        </div>

        <div className="rounded-md bg-ink px-3 py-2 text-ink-foreground">
          <div className="text-[10px] uppercase tracking-widest text-ink-foreground/60">
            Total net ({lines.length} {lines.length === 1 ? "item" : "items"})
          </div>
          <div className="figures text-xl font-semibold text-primary">{mwk(total)}</div>
        </div>

        <div className="rounded-lg border bg-muted/50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Payment
            </span>
            <div className="flex flex-wrap gap-1">
              {(["cash", "airtel", "bank", "dr"] as const).map((m) => (
                <Button key={m} type="button" size="sm" variant="outline" onClick={() => payFull(m)}>
                  All {m === "dr" ? "credit" : m === "cash" ? "cash" : m === "bank" ? "bank" : "Airtel"}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["cash", "Cash"],
                ["airtel", "Airtel"],
                ["bank", "Bank"],
                ["dr", "Credit (debt)"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label}>
                <Input
                  type="number"
                  min="0"
                  value={h[k]}
                  onChange={(e) => setHead({ [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <div
            className={cn(
              "mt-3 text-sm font-medium",
              remaining === 0 && !creditBlocked
                ? "text-success"
                : remaining > 0 && comp && paidTotal === 0
                  ? "text-muted-foreground"
                  : "text-destructive",
            )}
          >
            {remaining > 0
              ? comp && paidTotal === 0
                ? `Complimentary ${mwk(remaining)} — not counted as debt`
                : `Remaining to allocate: ${mwk(remaining)}`
              : remaining < 0
                ? `Overpaid by ${mwk(-remaining)} — reduce the amounts`
                : "Fully allocated"}
          </div>
          {legacyDr > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              Includes {mwk(legacyDr)} recorded as Dr in the original workbook.
            </div>
          )}
          {creditBlocked && (
            <div className="mt-1 text-sm text-destructive">
              Credit / Dr needs a customer from the customer list.
            </div>
          )}
        </div>
        <Field label="Notes">
          <Textarea rows={2} value={h.notes} onChange={(e) => setHead({ notes: e.target.value })} />
        </Field>
        <DialogFooter className="gap-2">
          {!editing && (
            <Button variant="outline" disabled={busy || !saveable} onClick={() => save(true)}>
              Save & add another
            </Button>
          )}
          <Button disabled={busy || !saveable} onClick={() => save(false)}>
            {editing ? "Save changes" : "Save invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
