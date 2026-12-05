import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ConfirmDelete,
  Empty,
  Field,
  Money,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/app/ui-kit";
import { CustomerPicker } from "@/components/app/customer-picker";
import { insertEntry } from "@/components/app/entry-table";
import { requireArea } from "@/lib/session";
import { canAddCustomers, canDeleteRecords } from "@/lib/roles";
import { fetchAll } from "@/lib/fetch-all";
import { DEPARTMENT_NAMES, deptLabel, PAYMENT_METHODS } from "@/lib/departments";
import { fmtDate, mwk, mwkShort, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/advances")({
  beforeLoad: ({ context }) => requireArea(context.roles, "advances"),
  head: () => ({ meta: [{ title: "Advance liability account — TSOMS" }] }),
  component: AdvancesPage,
});

function AdvancesPage() {
  const { roles } = Route.useRouteContext();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: rows = [] } = useQuery({
    queryKey: ["entries", "advance_liability", "all"],
    queryFn: () =>
      fetchAll((f, t) =>
        supabase
          .from("expenses_and_stock")
          .select("*")
          .eq("entry_type", "advance_liability")
          .order("entry_date", { ascending: false })
          .range(f, t),
      ),
  });
  const remainingValue = (r: (typeof rows)[number]) => {
    const total = Number(r.sessions_total) || 0;
    if (!total) return 0;
    return (Number(r.amount_in) * Math.max(0, total - (Number(r.sessions_used) || 0))) / total;
  };
  const liability = rows.reduce((a, r) => a + remainingValue(r), 0);
  const received = rows.reduce((a, r) => a + Number(r.amount_in), 0);
  async function use(id: string, used: number, total: number) {
    const v = Math.max(0, Math.min(total, used));
    const { error } = await supabase
      .from("expenses_and_stock")
      .update({ sessions_used: v })
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["entries"] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("expenses_and_stock").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["entries"] });
  }
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Advance liability account"
        subtitle="Packages paid up front (e.g. lessons, camps). The unused sessions are money still owed to the customer as service."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> New advance
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard
          tone="ink"
          label="Open liability"
          value={mwkShort(liability)}
          hint="Value of sessions not yet used"
        />
        <StatCard label="Advances received" value={mwkShort(received)} />
        <StatCard
          label="Active packages"
          value={
            rows.filter((r) => (Number(r.sessions_used) || 0) < (Number(r.sessions_total) || 0))
              .length
          }
        />
      </div>
      <Panel bodyClassName="p-0">
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Package</TableHead>
              <TableHead>Department</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-center">Sessions used</TableHead>
              <TableHead className="text-right">Remaining value</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const total = Number(r.sessions_total) || 0;
              const used = Number(r.sessions_used) || 0;
              return (
                <TableRow key={r.id} className="text-sm">
                  <TableCell className="figures text-xs">{fmtDate(r.entry_date)}</TableCell>
                  <TableCell className="font-medium">{r.customer_name_upper}</TableCell>
                  <TableCell>{r.item_or_desc}</TableCell>
                  <TableCell className="text-xs">{deptLabel(r.department ?? "")}</TableCell>
                  <TableCell className="text-right">
                    <Money value={r.amount_in} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label="One less session"
                        onClick={() => use(r.id, used - 1, total)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="figures w-14 text-center">
                        {used} / {total}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label="Use one session"
                        onClick={() => use(r.id, used + 1, total)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {used >= total ? (
                      <Badge variant="success">Used up</Badge>
                    ) : (
                      <Money value={remainingValue(r)} />
                    )}
                  </TableCell>
                  <TableCell>
                    {canDeleteRecords(roles) && (
                      <ConfirmDelete what="this advance" onConfirm={() => remove(r.id)} />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {rows.length === 0 && <Empty>No advance payments recorded yet.</Empty>}
      </Panel>
      <AdvanceDialog
        open={open}
        onOpenChange={setOpen}
        allowAddCustomers={canAddCustomers(roles)}
      />
    </div>
  );
}

function AdvanceDialog({
  open,
  onOpenChange,
  allowAddCustomers,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  allowAddCustomers: boolean;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    date: todayISO(),
    customer: "",
    pkg: "",
    dept: "MULTIPURPOSE",
    amount: "",
    sessions: "1",
    method: "Cash",
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function save() {
    if (!f.customer || !f.pkg || !(Number(f.amount) > 0) || !(Number(f.sessions) > 0)) {
      toast.error("Fill in customer, package, amount and sessions");
      return;
    }
    const ok = await insertEntry({
      entry_type: "advance_liability",
      entry_date: f.date,
      customer_name_upper: f.customer,
      item_or_desc: f.pkg,
      department: f.dept,
      amount_in: Number(f.amount),
      sessions_total: Number(f.sessions),
      sessions_used: 0,
      payment_method: f.method,
    });
    if (!ok) return;
    toast.success(`Advance of ${mwk(Number(f.amount))} saved`);
    qc.invalidateQueries({ queryKey: ["entries"] });
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">New advance payment</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer" className="col-span-2">
            <CustomerPicker
              value={f.customer}
              onChange={(v) => set({ customer: v })}
              allowEmpty={false}
              allowAdd={allowAddCustomers}
              placeholder="Choose customer"
            />
          </Field>
          <Field label="Package" className="col-span-2">
            <Input
              value={f.pkg}
              placeholder="e.g. 10 swimming lessons"
              onChange={(e) => set({ pkg: e.target.value })}
            />
          </Field>
          <Field label="Department">
            <Select value={f.dept} onValueChange={(v) => set({ dept: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENT_NAMES.map((d) => (
                  <SelectItem key={d} value={d}>
                    {deptLabel(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Amount paid">
            <Input
              type="number"
              value={f.amount}
              onChange={(e) => set({ amount: e.target.value })}
            />
          </Field>
          <Field label="Sessions">
            <Input
              type="number"
              value={f.sessions}
              onChange={(e) => set({ sessions: e.target.value })}
            />
          </Field>
          <Field label="Method">
            <Select value={f.method} onValueChange={(v) => set({ method: v })}>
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
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
