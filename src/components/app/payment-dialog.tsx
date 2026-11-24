import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { CustomerPicker } from "./customer-picker";
import { Field } from "./ui-kit";
import { PAYMENT_METHODS } from "@/lib/departments";
import { mwk, nameKey, todayISO } from "@/lib/format";

/** Records a customer payment; it settles that customer's oldest debts first. */
export function PaymentDialog({
  open,
  onOpenChange,
  customer: initialCustomer = "",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  customer?: string;
}) {
  const qc = useQueryClient();
  const [customer, setCustomer] = useState(initialCustomer);
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomer(initialCustomer);
      setAmount("");
      setNotes("");
      setDate(todayISO());
    }
  }, [open, initialCustomer]);

  const { data: bal } = useQuery({
    queryKey: ["report", "balance-one", customer],
    enabled: !!customer,
    queryFn: async () => {
      const { data } = await supabase
        .from("customer_balances")
        .select("*")
        .eq("match_key", nameKey(customer))
        .maybeSingle();
      return data;
    },
  });
  const owed = Number(bal?.outstanding ?? 0);

  async function save() {
    const a = Number(amount);
    if (!customer) {
      toast.error("Choose the customer who paid");
      return;
    }
    if (!(a > 0)) {
      toast.error("Enter an amount above 0");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("payments_log").insert({
      payment_date: date,
      customer_name_upper: customer,
      amount: a,
      method,
      notes: notes || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`${mwk(a)} recorded for ${customer}`);
    qc.invalidateQueries({ queryKey: ["report"] });
    qc.invalidateQueries({ queryKey: ["payments"] });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Record payment</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Customer">
            <CustomerPicker
              value={customer}
              onChange={setCustomer}
              allowEmpty={false}
              placeholder="Choose customer"
            />
          </Field>
          {customer && (
            <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
              <span>Currently owes</span>
              <span className="figures font-semibold">{mwk(owed)}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Method">
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Amount paid (MWK)">
            <div className="flex gap-2">
              <Input
                type="number"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              {owed > 0 && (
                <Button type="button" variant="outline" onClick={() => setAmount(String(owed))}>
                  Pay off all
                </Button>
              )}
            </div>
          </Field>
          {owed > 0 && Number(amount) > 0 && (
            <p className="text-xs text-muted-foreground">
              {Number(amount) >= owed
                ? "Clears the full balance."
                : `Partial payment — ${mwk(owed - Number(amount))} will remain, oldest debts settled first.`}
            </p>
          )}
          <Field label="Notes / reference">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button disabled={busy} onClick={save}>
            Save payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
