import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonthPicker, PageHeader, Panel } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { configQuery, monthSettingsQuery } from "@/lib/queries";
import {
  useBalances,
  useDeptSummary,
  useExpenseSummary,
  usePaymentSummary,
} from "@/lib/report-hooks";
import { DEPARTMENTS } from "@/lib/departments";
import { monthEnd, monthLabel, monthStart, mwk, pct, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reports/monthly")({
  beforeLoad: ({ context }) => requireArea(context.roles, "reports"),
  head: () => ({ meta: [{ title: "Monthly report — TSOMS" }] }),
  component: MonthlyPage,
});

function Row({
  label,
  value,
  strong,
  sub,
}: {
  label: string;
  value: string;
  strong?: boolean;
  sub?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-4 py-1.5 text-sm ${strong ? "border-t font-semibold" : ""} ${sub ? "pl-4 text-muted-foreground" : ""}`}
    >
      <span>{label}</span>
      <span className="figures">{value}</span>
    </div>
  );
}

function MonthlyPage() {
  const [month, setMonth] = useState(monthStart(todayISO()));
  const end = monthEnd(month);
  const { data: sum = [] } = useDeptSummary(month, end);
  const { data: pays = [] } = usePaymentSummary(month, end);
  const { data: exp = [] } = useExpenseSummary(month, end);
  const { data: balances = [] } = useBalances();
  const { data: config } = useQuery(configQuery);
  const { data: ms } = useQuery(monthSettingsQuery(month));
  const T = (
    k:
      | "total_sales"
      | "total_settled"
      | "debt_created"
      | "cash"
      | "airtel"
      | "bank"
      | "dr"
      | "complimentary",
  ) => sum.reduce((a, r) => a + Number(r[k]), 0);
  const collected = pays.reduce((a, r) => a + Number(r.amount), 0);
  const ex = (t: string) =>
    exp.filter((e) => e.entry_type === t).reduce((a, r) => a + Number(r.amount_out), 0);
  const floatIn = exp
    .filter((e) => e.entry_type === "float_movement")
    .reduce((a, r) => a + Number(r.amount_in), 0);
  const outstanding = balances.reduce((a, b) => a + Number(b.outstanding), 0);
  const unidentified = balances.find((b) => b.match_key === "")?.outstanding ?? 0;
  const target = Number(ms?.monthly_sales_target ?? config?.default_sales_target ?? 0);
  const totalEx = ex("operational_expense") + ex("automatic_expenditure") + ex("float_movement");
  return (
    <div>
      <PageHeader
        eyebrow="Reports"
        title="Commercial management report"
        subtitle={monthLabel(month)}
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            <Button variant="outline" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Key financial position">
          <Row label="Total sales" value={mwk(T("total_sales"))} />
          <Row label="Target" value={mwk(target)} sub />
          <Row label="Achieved" value={pct(target ? T("total_sales") / target : 0)} sub />
          <Row label="New debt created this month" value={mwk(T("debt_created"))} />
          <Row label="Debt payments received" value={mwk(collected)} />
          <Row label="Outstanding debt today" value={mwk(outstanding)} strong />
          <Row label="of which unidentified (no name)" value={mwk(unidentified)} sub />
        </Panel>
        <Panel title="Sales by department">
          {DEPARTMENTS.map((d) => (
            <Row
              key={d.slug}
              label={d.label}
              value={mwk(sum.find((s) => s.department === d.name)?.total_sales)}
            />
          ))}
          <Row label="Total" value={mwk(T("total_sales"))} strong />
        </Panel>
        <Panel title="Current month settlement">
          <Row label="Cash" value={mwk(T("cash"))} />
          <Row label="Airtel" value={mwk(T("airtel"))} />
          <Row label="Bank" value={mwk(T("bank"))} />
          <Row label="Dr" value={mwk(T("dr"))} />
          <Row label="Settled at sale" value={mwk(T("total_settled"))} strong />
          <Row label="Current month credit" value={mwk(T("debt_created"))} />
          <Row label="Complimentary" value={mwk(T("complimentary"))} />
          <Row label="Prior debt collections" value={mwk(collected)} />
          <Row label="Total cash inflow" value={mwk(T("total_settled") + collected)} strong />
        </Panel>
        <Panel title="Expenditure">
          <Row label="Operational expenses" value={mwk(ex("operational_expense"))} />
          <Row label="Staff consumption & comps" value={mwk(ex("automatic_expenditure"))} />
          <Row label="Float spending" value={mwk(ex("float_movement"))} />
          <Row label="Total expenditure" value={mwk(totalEx)} strong />
          <Row label="Float top-ups received" value={mwk(floatIn)} sub />
        </Panel>
        <Panel title="Payments received by method">
          {pays.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments this month.</p>
          ) : (
            pays.map((p) => (
              <Row key={p.method} label={`${p.method} (${p.payments})`} value={mwk(p.amount)} />
            ))
          )}
          <Row label="Total" value={mwk(collected)} strong />
        </Panel>
        <Panel title="Net position">
          <Row label="Total sales" value={mwk(T("total_sales"))} />
          <Row label="Less total expenditure" value={mwk(-totalEx)} />
          <Row label="Net commercial result" value={mwk(T("total_sales") - totalEx)} strong />
          <Row
            label="Cash basis (inflow − expenditure)"
            value={mwk(T("total_settled") + collected - totalEx)}
          />
        </Panel>
      </div>
    </div>
  );
}
