import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Money, MonthPicker, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { EntryTable, insertEntry } from "@/components/app/entry-table";
import { requireArea } from "@/lib/session";
import { canDeleteRecords } from "@/lib/roles";
import { configQuery, monthSettingsQuery } from "@/lib/queries";
import { useExpenseSummary } from "@/lib/report-hooks";
import { DEPARTMENT_NAMES, deptLabel, PAYMENT_METHODS } from "@/lib/departments";
import { fmtDate, monthEnd, monthStart, mwk, mwkShort, pct, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/expenses")({
  beforeLoad: ({ context }) => requireArea(context.roles, "expenses"),
  head: () => ({ meta: [{ title: "Expenditures — TSOMS" }] }),
  component: ExpensesPage,
});

const CONSUMPTION = [
  "Staff refreshment",
  "Management complimentary",
  "Stock wastage",
  "Customer complimentary",
  "Other",
];

function ExpensesPage() {
  const { roles } = Route.useRouteContext();
  const [month, setMonth] = useState(monthStart(todayISO()));
  const [tab, setTab] = useState<"operational_expense" | "automatic_expenditure">(
    "operational_expense",
  );
  const [open, setOpen] = useState(false);
  const end = monthEnd(month);
  const { data: config } = useQuery(configQuery);
  const { data: ms } = useQuery(monthSettingsQuery(month));
  const { data: sum = [] } = useExpenseSummary(month, end);
  const budget = Number(ms?.monthly_expense_budget ?? config?.default_expense_budget ?? 0);
  const op = sum
    .filter((s) => s.entry_type === "operational_expense")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const auto = sum
    .filter((s) => s.entry_type === "automatic_expenditure")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const byCat = sum
    .filter((s) => s.entry_type === tab)
    .reduce<Record<string, number>>((a, r) => {
      const k = r.category || "Uncategorised";
      a[k] = (a[k] ?? 0) + Number(r.amount_out);
      return a;
    }, {});
  const del = canDeleteRecords(roles);
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Expenditures"
        subtitle="Operational spending against the monthly budget, plus staff consumption and complimentary stock (never logged as sales)."
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            <Button onClick={() => setOpen(true)}>
              <Plus /> New entry
            </Button>
          </>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="ink"
          label="Approved budget"
          value={mwkShort(budget)}
          hint="Set by admin in Settings"
        />
        <StatCard
          label="Operational spent"
          value={mwkShort(op)}
          hint={
            <Progress
              value={Math.min(100, budget ? (op / budget) * 100 : 0)}
              className="mt-1 h-1.5"
            />
          }
        />
        <StatCard
          tone={budget - op < 0 ? "danger" : "success"}
          label="Remaining allowance"
          value={mwkShort(budget - op)}
          hint={`Budget used ${pct(budget ? op / budget : 0)}`}
        />
        <StatCard label="Staff consumption & comps" value={mwkShort(auto)} />
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="operational_expense">Operational expenses</TabsTrigger>
          <TabsTrigger value="automatic_expenditure">Staff consumption & comps</TabsTrigger>
        </TabsList>
        <div className="mt-4 grid gap-6 xl:grid-cols-[1fr_280px]">
          <Panel bodyClassName="p-0">
            <TabsContent value="operational_expense" className="m-0">
              <EntryTable
                type="operational_expense"
                start={month}
                end={end}
                canDelete={del}
                columns={[
                  {
                    label: "Date",
                    className: "figures text-xs whitespace-nowrap",
                    render: (e) => fmtDate(e.entry_date),
                  },
                  {
                    label: "Category",
                    render: (e) => <Badge variant="muted">{e.category ?? "—"}</Badge>,
                  },
                  { label: "Recipient", render: (e) => e.recipient },
                  { label: "Item", render: (e) => e.item_or_desc },
                  { label: "Qty", className: "text-right figures", render: (e) => e.qty ?? "" },
                  {
                    label: "Total",
                    className: "text-right",
                    render: (e) => <Money value={e.amount_out} />,
                  },
                  { label: "Method", render: (e) => e.payment_method },
                  { label: "Approved by", render: (e) => e.approved_by },
                ]}
              />
            </TabsContent>
            <TabsContent value="automatic_expenditure" className="m-0">
              <EntryTable
                type="automatic_expenditure"
                start={month}
                end={end}
                canDelete={del}
                columns={[
                  {
                    label: "Date",
                    className: "figures text-xs whitespace-nowrap",
                    render: (e) => fmtDate(e.entry_date),
                  },
                  {
                    label: "User category",
                    render: (e) => <Badge variant="muted">{e.category ?? "—"}</Badge>,
                  },
                  { label: "Department", render: (e) => deptLabel(e.department ?? "") },
                  { label: "Item", render: (e) => e.item_or_desc },
                  { label: "Qty", className: "text-right figures", render: (e) => e.qty ?? "" },
                  {
                    label: "Total",
                    className: "text-right",
                    render: (e) => <Money value={e.amount_out} />,
                  },
                ]}
              />
            </TabsContent>
          </Panel>
          <Panel title="By category">
            {Object.keys(byCat).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {Object.entries(byCat)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <li key={k} className="flex justify-between gap-2">
                      <span className="truncate">{k}</span>
                      <span className="figures">{mwk(v)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>
        </div>
      </Tabs>
      <ExpenseDialog open={open} onOpenChange={setOpen} type={tab} />
    </div>
  );
}

function ExpenseDialog({
  open,
  onOpenChange,
  type,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  type: "operational_expense" | "automatic_expenditure";
}) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    date: todayISO(),
    category: "",
    recipient: "",
    department: "",
    item: "",
    qty: "1",
    unit: "",
    total: "",
    method: "Cash",
    approved: "",
    notes: "",
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const computed = f.unit ? (Number(f.qty) || 0) * (Number(f.unit) || 0) : Number(f.total) || 0;
  async function save() {
    if (!f.item) {
      toast.error("Describe the item or purpose");
      return;
    }
    const ok = await insertEntry({
      entry_type: type,
      entry_date: f.date,
      category: f.category || null,
      item_or_desc: f.item,
      qty: Number(f.qty) || null,
      unit_cost: Number(f.unit) || null,
      amount_out: computed,
      recipient: f.recipient || null,
      department: f.department || null,
      payment_method: type === "operational_expense" ? f.method : null,
      approved_by: f.approved || null,
      notes: f.notes || null,
    });
    if (!ok) return;
    toast.success(`Saved — ${mwk(computed)}`);
    qc.invalidateQueries({ queryKey: ["entries"] });
    qc.invalidateQueries({ queryKey: ["report"] });
    set({ item: "", qty: "1", unit: "", total: "", notes: "" });
    onOpenChange(false);
  }
  const auto = type === "automatic_expenditure";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {auto ? "Log staff consumption / complimentary" : "New operational expense"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date">
            <Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label={auto ? "User category" : "Category / purpose"}>
            {auto ? (
              <Select value={f.category} onValueChange={(v) => set({ category: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {CONSUMPTION.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                value={f.category}
                placeholder="e.g. Kitchen supplies"
                onChange={(e) => set({ category: e.target.value })}
              />
            )}
          </Field>
          {auto ? (
            <Field label="Department">
              <Select value={f.department} onValueChange={(v) => set({ department: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {[...DEPARTMENT_NAMES, "GENERAL"].map((d) => (
                    <SelectItem key={d} value={d}>
                      {deptLabel(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <Field label="Staff / recipient">
              <Input value={f.recipient} onChange={(e) => set({ recipient: e.target.value })} />
            </Field>
          )}
          <Field label="Item description">
            <Input value={f.item} onChange={(e) => set({ item: e.target.value })} />
          </Field>
          <Field label="Quantity">
            <Input type="number" value={f.qty} onChange={(e) => set({ qty: e.target.value })} />
          </Field>
          <Field label="Unit cost (optional)">
            <Input type="number" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
          </Field>
          {!f.unit && (
            <Field label="Total expense">
              <Input
                type="number"
                value={f.total}
                onChange={(e) => set({ total: e.target.value })}
              />
            </Field>
          )}
          {!auto && (
            <>
              <Field label="Payment method">
                <Select value={f.method} onValueChange={(v) => set({ method: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[...PAYMENT_METHODS, "Float"].map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Approved by">
                <Input value={f.approved} onChange={(e) => set({ approved: e.target.value })} />
              </Field>
            </>
          )}
          <Field label="Notes" className="sm:col-span-2">
            <Input value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </div>
        <div className="rounded-md bg-muted px-3 py-2 text-sm">
          Total: <b className="figures">{mwk(computed)}</b>
        </div>
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
