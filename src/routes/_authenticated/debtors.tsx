import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { HandCoins, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Empty, Money, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { PaymentDialog } from "@/components/app/payment-dialog";
import { requireArea } from "@/lib/session";
import { useBalances, useDebtLines } from "@/lib/report-hooks";
import { fmtDate, mwk, mwkShort, pct } from "@/lib/format";
import { deptLabel } from "@/lib/departments";
import { agingBucket, filterDebtors } from "@/lib/debt";
import { canRecordPayments } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/debtors")({
  validateSearch: (search: Record<string, unknown>): { settled?: boolean } =>
    search["settled"] === true || search["settled"] === "true" ? { settled: true } : {},
  beforeLoad: ({ context }) => requireArea(context.roles, "debtors"),
  head: () => ({ meta: [{ title: "Debtor ledger — TSOMS" }] }),
  component: DebtorsPage,
});

function DebtorsPage() {
  const { roles } = Route.useRouteContext();
  const canPay = canRecordPayments(roles);
  const { data: balances = [], isLoading } = useBalances();
  const [search, setSearch] = useState("");
  const showSettled = Route.useSearch().settled === true;
  const navigate = Route.useNavigate();
  const setShowSettled = (on: boolean) =>
    navigate({ to: ".", search: on ? { settled: true } : {}, replace: true });
  const [selected, setSelected] = useState<{ key: string; name: string } | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      filterDebtors(balances, showSettled, search),
    [balances, showSettled, search],
  );
  const totals = useMemo(() => {
    const t = { out: 0, debt: 0, settled: 0, lines: 0, a: 0, b: 0, c: 0, d: 0, credit: 0 };
    for (const r of rows) {
      t.out += Number(r.outstanding);
      t.debt += Number(r.total_debt);
      t.settled += Number(r.total_settled);
      t.lines += Number(r.active_lines);
      t.a += Number(r.age_0_7);
      t.b += Number(r.age_8_30);
      t.c += Number(r.age_31_60);
      t.d += Number(r.age_61_plus);
      t.credit += Number(r.credit_balance);
    }
    return t;
  }, [balances]);

  const top10 = rows.filter((b) => Number(b.outstanding) > 0).filter((b) => b.match_key !== "").slice(0, 10);
  const max = Math.max(1, ...top10.map((t) => Number(t.outstanding)));

  return (
    <div>
      <PageHeader
        eyebrow="Customers & debt"
        title="Debtor ledger"
        subtitle="Unpaid sales minus payments, per customer. Payments clear the oldest debt first."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="ink"
          label="Total outstanding"
          value={mwkShort(totals.out)}
          hint={`${rows.length} customers · ${totals.lines} open lines`}
        />
        <StatCard label="Debt created (all time)" value={mwkShort(totals.debt)} />
        <StatCard
          tone="success"
          label="Settled by payments"
          value={mwkShort(totals.settled)}
          hint={`Collection rate ${pct(totals.debt ? totals.settled / totals.debt : 0)}`}
        />
        <StatCard
          label="Customer credit (overpaid)"
          value={mwkShort(totals.credit)}
          hint="Paid more than they owed"
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="0–7 days" value={mwkShort(totals.a)} />
        <StatCard label="8–30 days" value={mwkShort(totals.b)} />
        <StatCard tone="primary" label="31–60 days" value={mwkShort(totals.c)} />
        <StatCard tone="danger" label="61+ days" value={mwkShort(totals.d)} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <Panel
          bodyClassName="p-0"
          title="Customer balances"
          actions={
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={showSettled} onCheckedChange={setShowSettled} /> Show settled
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="h-9 w-56 pl-8"
                  placeholder="Search customer"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          }
        >
          <div className="max-h-[70vh] overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow className="text-xs">
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total debt</TableHead>
                  <TableHead className="text-right">Settled</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="text-right">Lines</TableHead>
                  <TableHead className="text-right">Oldest</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((b) => (
                  <TableRow
                    key={b.match_key ?? ""}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelected({ key: b.match_key ?? "", name: b.customer_name ?? "" })
                    }
                  >
                    <TableCell className="font-medium">{b.customer_name}</TableCell>
                    <TableCell className="text-right">
                      <Money value={b.total_debt} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={b.total_settled} />
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      <Money value={b.outstanding} />
                    </TableCell>
                    <TableCell className="text-right figures">{b.active_lines}</TableCell>
                    <TableCell className="text-right">
                      {Number(b.outstanding) > 0 ? (
                        <Badge
                          variant={
                            Number(b.days_overdue) > 60
                              ? "danger"
                              : Number(b.days_overdue) > 30
                                ? "warning"
                                : "muted"
                          }
                        >
                          {b.days_overdue}d
                        </Badge>
                      ) : (
                        <Badge variant="success">Settled</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {canPay && b.match_key !== "" && Number(b.outstanding) > 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPayFor(b.customer_name ?? "");
                          }}
                        >
                          <HandCoins /> Pay
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!isLoading && rows.length === 0 && <Empty>
                {showSettled
                  ? "No settled customers found."
                  : "No customers with outstanding balances found."}
              </Empty>}
          </div>
        </Panel>
        <Panel title="Top 10 debtors">
          <ol className="space-y-3">
            {top10.map((t, i) => (
              <li
                key={t.match_key ?? i}
                className="cursor-pointer"
                onClick={() => setSelected({ key: t.match_key ?? "", name: t.customer_name ?? "" })}
              >
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="figures mr-2 text-xs text-muted-foreground">{i + 1}</span>
                    {t.customer_name}
                  </span>
                  <span className="figures text-xs font-medium">{mwkShort(t.outstanding)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div
                    className="h-1.5 rounded-full bg-primary"
                    style={{ width: `${(Number(t.outstanding) / max) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
      <CustomerSheet
        selected={selected}
        onClose={() => setSelected(null)}
        onPay={(n) => setPayFor(n)}
        canPay={canPay}
      />
      {canPay && (
        <PaymentDialog
          open={payFor !== null}
          onOpenChange={(o) => !o && setPayFor(null)}
          customer={payFor ?? ""}
        />
      )}
    </div>
  );
}

function CustomerSheet({
  selected,
  onClose,
  onPay,
  canPay,
}: {
  selected: { key: string; name: string } | null;
  onClose: () => void;
  onPay: (name: string) => void;
  canPay: boolean;
}) {
  const { data: lines = [] } = useDebtLines(selected?.key ?? null);
  const [all, setAll] = useState(false);
  const { data: pays = [] } = useQuery({
    queryKey: ["report", "cust-payments", selected?.key],
    enabled: !!selected?.key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payments_log")
        .select("*")
        .eq("match_key", selected?.key ?? "")
        .order("payment_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const shown = all ? lines : lines.filter((l) => Number(l.outstanding) > 0);
  const out = lines.reduce((a, l) => a + Number(l.outstanding), 0);
  return (
    <Sheet open={!!selected} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{selected?.name}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 flex items-center justify-between rounded-lg bg-ink px-4 py-3 text-ink-foreground">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-ink-foreground/60">
              Outstanding
            </div>
            <div className="figures text-2xl font-semibold text-primary">{mwk(out)}</div>
          </div>
          {canPay && selected?.key && out > 0 && (
            <Button onClick={() => onPay(selected.name)}>
              <HandCoins /> Record payment
            </Button>
          )}
        </div>
        <div className="mt-5 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider">Debt lines</h3>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={all} onCheckedChange={setAll} /> Include settled
          </label>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead>Date</TableHead>
              <TableHead>Dept</TableHead>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Outstanding</TableHead>
              <TableHead>Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((l) => (
              <TableRow key={l.id ?? ""} className="text-sm">
                <TableCell className="figures text-xs">{fmtDate(l.tx_date)}</TableCell>
                <TableCell className="text-xs">{deptLabel(l.department ?? "")}</TableCell>
                <TableCell className="max-w-40 truncate">{l.item_name}</TableCell>
                <TableCell className="text-right">
                  <Money value={l.amount} />
                </TableCell>
                <TableCell className="text-right font-medium">
                  <Money value={l.outstanding} />
                </TableCell>
                <TableCell>
                  {Number(l.outstanding) > 0 ? (
                    <Badge variant="muted">{agingBucket(Number(l.days_old))}</Badge>
                  ) : (
                    <Badge variant="success">Paid</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {shown.length === 0 && <Empty>No open debts.</Empty>}
        <h3 className="mt-6 font-display text-sm font-bold uppercase tracking-wider">Payments</h3>
        <Table>
          <TableBody>
            {pays.map((p) => (
              <TableRow key={p.id} className="text-sm">
                <TableCell className="figures text-xs">{fmtDate(p.payment_date)}</TableCell>
                <TableCell>{p.method}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{p.notes}</TableCell>
                <TableCell className="text-right">
                  <Money value={p.amount} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {pays.length === 0 && <Empty>No payments yet.</Empty>}
      </SheetContent>
    </Sheet>
  );
}
