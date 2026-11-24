import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DateRange, Money, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import {
  useBalances,
  useDeptSummary,
  useExpenseSummary,
  usePaymentSummary,
} from "@/lib/report-hooks";
import { DEPARTMENTS } from "@/lib/departments";
import { monthEnd, monthStart, mwk, mwkShort, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reports/summary")({
  beforeLoad: ({ context }) => requireArea(context.roles, "reports"),
  head: () => ({ meta: [{ title: "Summary & control — TSOMS" }] }),
  component: SummaryPage,
});

function SummaryPage() {
  const [start, setStart] = useState(monthStart(todayISO()));
  const [end, setEnd] = useState(monthEnd(todayISO()));
  const { data: sum = [] } = useDeptSummary(start, end);
  const { data: pays = [] } = usePaymentSummary(start, end);
  const { data: exp = [] } = useExpenseSummary(start, end);
  const { data: balances = [] } = useBalances();
  const { data: checks = [] } = useQuery({
    queryKey: ["report", "checks", start, end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reconciliation_checks", {
        p_start: start,
        p_end: end,
      });
      if (error) throw error;
      return data;
    },
  });
  const rows = DEPARTMENTS.map((d) => {
    const s = sum.find((x) => x.department === d.name);
    const c = checks.find((x) => x.department === d.name);
    const issues =
      Number(c?.overpaid_count ?? 0) +
      Number(c?.unnamed_debt_count ?? 0) +
      Number(c?.price_mismatch_count ?? 0);
    return { d, s, c, issues };
  });
  const t = (k: keyof NonNullable<(typeof sum)[number]>) =>
    sum.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const collected = pays.reduce((a, r) => a + Number(r.amount), 0);
  const spent = exp
    .filter((e) => e.entry_type !== "stock_movement" && e.entry_type !== "advance_liability")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const unmatched = balances.filter((b) => Number(b.total_debt) === 0 && Number(b.total_paid) > 0);
  const credit = balances.reduce((a, b) => a + Number(b.credit_balance), 0);
  const ledgerOk =
    Math.abs(
      balances.reduce(
        (a, b) => a + Number(b.total_debt) - Number(b.total_settled) - Number(b.outstanding),
        0,
      ),
    ) < 1;

  return (
    <div>
      <PageHeader
        eyebrow="Reports"
        title="Summary & control"
        subtitle="Reconciles every department's sales against money received and debt created, and flags entries to review."
        actions={
          <DateRange
            start={start}
            end={end}
            onChange={(s, e) => {
              setStart(s);
              setEnd(e);
            }}
          />
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="ink" label="Total sales" value={mwkShort(t("total_sales"))} />
        <StatCard
          label="Settled at sale"
          value={mwkShort(t("total_settled"))}
          hint={`Cash ${mwkShort(t("cash"))} · Airtel ${mwkShort(t("airtel"))} · Bank ${mwkShort(t("bank"))}`}
        />
        <StatCard
          tone="danger"
          label="Debt created"
          value={mwkShort(t("debt_created"))}
          hint={`Debt collected in period: ${mwkShort(collected)}`}
        />
        <StatCard
          label="Expenditures"
          value={mwkShort(spent)}
          hint={`Net after expenses: ${mwkShort(t("total_sales") - spent)}`}
        />
      </div>
      <Panel bodyClassName="p-0" title="Department reconciliation">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Department</TableHead>
                <TableHead className="text-right">Total sales</TableHead>
                <TableHead className="text-right">Cash</TableHead>
                <TableHead className="text-right">Airtel</TableHead>
                <TableHead className="text-right">Bank</TableHead>
                <TableHead className="text-right">Dr</TableHead>
                <TableHead className="text-right">Total settled</TableHead>
                <TableHead className="text-right">Debt created</TableHead>
                <TableHead className="text-right">Complimentary</TableHead>
                <TableHead className="text-right">Overpaid</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ d, s, issues }) => (
                <TableRow key={d.slug} className="text-sm">
                  <TableCell className="font-medium">{d.label}</TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={s?.total_sales} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.cash} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.airtel} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.bank} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.dr} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.total_settled} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.debt_created} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.complimentary} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={s?.overpaid} />
                  </TableCell>
                  <TableCell>
                    {issues === 0 ? (
                      <Badge variant="success">OK</Badge>
                    ) : (
                      <Badge variant="warning">Review ({issues})</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="text-sm font-semibold">
                <TableCell>Total</TableCell>
                {(
                  [
                    "total_sales",
                    "cash",
                    "airtel",
                    "bank",
                    "dr",
                    "total_settled",
                    "debt_created",
                    "complimentary",
                    "overpaid",
                  ] as const
                ).map((k) => (
                  <TableCell key={k} className="text-right">
                    <Money value={t(k)} />
                  </TableCell>
                ))}
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          Check: Total sales = Total settled + Debt created + Complimentary − Overpaid. Difference:{" "}
          {mwk(
            t("total_sales") -
              t("total_settled") -
              t("debt_created") -
              t("complimentary") +
              t("overpaid"),
          )}
        </p>
      </Panel>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Control checks (this period)">
          <ul className="divide-y text-sm">
            <Check
              ok={checks.every((c) => Number(c.overpaid_count) === 0)}
              label="Overpaid sales (paid more than the bill)"
              detail={`${checks.reduce((a, c) => a + Number(c.overpaid_count), 0)} entries · ${mwk(checks.reduce((a, c) => a + Number(c.overpaid_amount), 0))}`}
            />
            <Check
              ok={checks.every((c) => Number(c.unnamed_debt_count) === 0)}
              label="Unpaid sales with no customer name"
              detail={`${checks.reduce((a, c) => a + Number(c.unnamed_debt_count), 0)} entries · ${mwk(checks.reduce((a, c) => a + Number(c.unnamed_debt_amount), 0))} cannot be collected`}
            />
            <Check
              ok={checks.every((c) => Number(c.price_mismatch_count) === 0)}
              label="Total ≠ quantity × price − discount"
              detail={`${checks.reduce((a, c) => a + Number(c.price_mismatch_count), 0)} entries`}
            />
            <Check
              ok
              info
              label="Complimentary items (excluded from debt)"
              detail={`${checks.reduce((a, c) => a + Number(c.comp_unpaid_count), 0)} entries · ${mwk(checks.reduce((a, c) => a + Number(c.comp_unpaid_amount), 0))}`}
            />
          </ul>
        </Panel>
        <Panel title="Debtor ledger checks (all time)">
          <ul className="divide-y text-sm">
            <Check
              ok={ledgerOk}
              label="Debt created − settled = outstanding"
              detail={ledgerOk ? "Ledger balances" : "Mismatch — contact admin"}
            />
            <Check
              ok={unmatched.length === 0}
              label="Payments from customers with no debt"
              detail={
                unmatched.length
                  ? unmatched
                      .slice(0, 6)
                      .map((u) => u.customer_name)
                      .join(", ") + (unmatched.length > 6 ? "…" : "")
                  : "All payments match a debtor"
              }
            />
            <Check
              ok={credit === 0}
              label="Customers who paid more than they owe"
              detail={mwk(credit)}
            />
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Check({
  ok,
  label,
  detail,
  info,
}: {
  ok: boolean;
  label: string;
  detail: string;
  info?: boolean;
}) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {ok ? (
        <CheckCircle2
          className={`mt-0.5 h-4 w-4 ${info ? "text-muted-foreground" : "text-success"}`}
        />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 text-warning-foreground" />
      )}
      <div>
        <div className="font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
      </div>
    </li>
  );
}
