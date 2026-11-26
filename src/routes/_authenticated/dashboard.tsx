import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
  Legend,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { MonthPicker, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { Progress } from "@/components/ui/progress";
import { configQuery, monthSettingsQuery } from "@/lib/queries";
import { requireArea } from "@/lib/session";
import { canSeeDashboardPerformance } from "@/lib/roles";
import { DEPARTMENTS, deptLabel } from "@/lib/departments";
import {
  fmtDate,
  monthEnd,
  monthLabel,
  monthStart,
  mwk,
  mwkShort,
  pct,
  todayISO,
} from "@/lib/format";
import {
  CHART_COLORS as CHART,
  tooltipStyle,
  useBalances,
  useDeptSummary,
  useExpenseSummary,
  useMonthlySales,
  usePaymentSummary,
} from "@/lib/report-hooks";

export const Route = createFileRoute("/_authenticated/dashboard")({
  beforeLoad: ({ context }) => requireArea(context.roles, "dashboard"),
  head: () => ({ meta: [{ title: "Dashboard — TSOMS" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { roles } = Route.useRouteContext();
  const showPerformance = canSeeDashboardPerformance(roles);
  const [month, setMonth] = useState(monthStart(todayISO()));
  const start = month;
  const end = monthEnd(month);
  const { data: config } = useQuery(configQuery);
  const { data: ms } = useQuery(monthSettingsQuery(month));
  const { data: summary = [] } = useDeptSummary(start, end);
  const { data: monthly = [] } = useMonthlySales();
  const { data: daily = [] } = useQuery({
    queryKey: ["report", "daily", start, end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("daily_sales", { p_start: start, p_end: end });
      if (error) throw error;
      return data;
    },
  });
  const { data: expenses = [] } = useExpenseSummary(start, end);
  const { data: payments = [] } = usePaymentSummary(start, end);
  const { data: balances = [] } = useBalances();

  const total = summary.reduce((a, r) => a + Number(r.total_sales), 0);
  const settled = summary.reduce((a, r) => a + Number(r.total_settled), 0);
  const credit = summary.reduce((a, r) => a + Number(r.debt_created), 0);
  const outstanding = balances.reduce((a, r) => a + Number(r.outstanding ?? 0), 0);
  const collected = payments.reduce((a, r) => a + Number(r.amount), 0);
  const target = Number(ms?.monthly_sales_target ?? config?.default_sales_target ?? 0);
  const budget = Number(ms?.monthly_expense_budget ?? config?.default_expense_budget ?? 0);
  const opEx = expenses
    .filter((e) => e.entry_type === "operational_expense")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const autoEx = expenses
    .filter((e) => e.entry_type === "automatic_expenditure")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const floatOut = expenses
    .filter((e) => e.entry_type === "float_movement")
    .reduce((a, r) => a + Number(r.amount_out), 0);
  const spent = opEx + autoEx + floatOut;

  const deptData = DEPARTMENTS.map((d) => {
    const r = summary.find((x) => x.department === d.name);
    return {
      name: d.label,
      Settled: Number(r?.total_settled ?? 0),
      Credit: Number(r?.debt_created ?? 0),
      total: Number(r?.total_sales ?? 0),
    };
  });
  const months = [...new Set(monthly.map((m) => m.month))].sort();
  const trend = months.map((m) => {
    const row: Record<string, number | string> = { month: monthLabel(m, true) };
    for (const d of DEPARTMENTS)
      row[d.label] = Number(
        monthly.find((x) => x.month === m && x.department === d.name)?.total_sales ?? 0,
      );
    return row;
  });
  const top = balances.filter((b) => Number(b.outstanding) > 0).slice(0, 8);

  return (
    <div>
      <PageHeader
        eyebrow="Commercial dashboard"
        title={monthLabel(month)}
        subtitle="Live figures from every department sale, payment and expense."
        actions={<MonthPicker value={month} onChange={setMonth} />}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          tone="ink"
          label="Total sales"
          value={mwkShort(total)}
          hint={`${summary.reduce((a, r) => a + Number(r.tx_count), 0).toLocaleString()} entries`}
        />
        <StatCard
          label="Settled at sale"
          value={mwkShort(settled)}
          hint={`${pct(total ? settled / total : 0)} of sales`}
        />
        <StatCard
          tone="danger"
          label="New credit this month"
          value={mwkShort(credit)}
          hint={`Debt collected this month: ${mwkShort(collected)}`}
        />
        <StatCard
          tone="primary"
          label="Outstanding debt today"
          value={mwkShort(outstanding)}
          hint={`${balances.filter((b) => Number(b.outstanding) > 0).length} customers owe`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {showPerformance && <Panel title="Performance against target" className="lg:col-span-1">
          <div className="space-y-5">
            <div>
              <div className="flex justify-between text-sm">
                <span>Sales</span>
                <span className="figures">{pct(target ? total / target : 0)}</span>
              </div>
              <Progress
                value={Math.min(100, target ? (total / target) * 100 : 0)}
                className="mt-2 h-2.5"
              />
              <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                <span>{mwk(total)}</span>
                <span>Target {mwk(target)}</span>
              </div>
              <div
                className={`mt-1 text-xs ${total - target >= 0 ? "text-success" : "text-destructive"}`}
              >
                {total - target >= 0 ? "Ahead by " : "Short by "}
                {mwk(Math.abs(total - target))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm">
                <span>Expenses vs budget</span>
                <span className="figures">{pct(budget ? spent / budget : 0)}</span>
              </div>
              <Progress
                value={Math.min(100, budget ? (spent / budget) * 100 : 0)}
                className="mt-2 h-2.5"
              />
              <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                <span>{mwk(spent)}</span>
                <span>Budget {mwk(budget)}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-muted-foreground">Operational</div>
                  <div className="figures">{mwkShort(opEx)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Consumption</div>
                  <div className="figures">{mwkShort(autoEx)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Float out</div>
                  <div className="figures">{mwkShort(floatOut)}</div>
                </div>
              </div>
            </div>
          </div>
        </Panel>}
        <Panel title="Sales by department" className={showPerformance ? "lg:col-span-2" : "lg:col-span-3"}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={deptData} margin={{ left: 0, right: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                <YAxis
                  tickFormatter={(v) => mwkShort(v).replace("MWK ", "")}
                  tick={{ fontSize: 11 }}
                  width={50}
                />
                <Tooltip formatter={(v: number) => mwk(v)} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Settled" stackId="a" fill="var(--chart-2)" />
                <Bar dataKey="Credit" stackId="a" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {showPerformance && <Panel title="Monthly trend">
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={trend}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis
                  tickFormatter={(v) => mwkShort(v).replace("MWK ", "")}
                  tick={{ fontSize: 11 }}
                  width={50}
                />
                <Tooltip formatter={(v: number) => mwk(v)} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {DEPARTMENTS.map((d, i) => (
                  <Line
                    key={d.slug}
                    dataKey={d.label}
                    stroke={CHART[i]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>}
        <Panel title="Daily sales this month">
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart
                data={daily.map((d) => ({ day: d.day.slice(8), total: Number(d.total_sales) }))}
              >
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis
                  tickFormatter={(v) => mwkShort(v).replace("MWK ", "")}
                  tick={{ fontSize: 11 }}
                  width={50}
                />
                <Tooltip formatter={(v: number) => mwk(v)} contentStyle={tooltipStyle} />
                <Area dataKey="total" stroke="var(--chart-1)" fill="url(#g1)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel
          title="Top debtors"
          actions={
            <Link to="/debtors" className="text-xs font-medium text-primary hover:underline">
              Open debtor ledger →
            </Link>
          }
        >
          <ul className="divide-y">
            {top.map((b, i) => (
              <li
                key={b.match_key ?? i}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <span className="flex items-center gap-3">
                  <span className="figures w-5 text-xs text-muted-foreground">{i + 1}</span>
                  <span className="font-medium">{b.customer_name}</span>
                </span>
                <span className="text-right">
                  <span className="figures font-medium">{mwk(b.outstanding)}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    since {fmtDate(b.oldest_active_date)} · {b.days_overdue}d
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Department breakdown">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 text-left font-medium">Department</th>
                <th className="pb-2 text-right font-medium">Sales</th>
                <th className="pb-2 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...summary]
                .sort((a, b) => Number(b.total_sales) - Number(a.total_sales))
                .map((r) => (
                  <tr key={r.department}>
                    <td className="py-2">{deptLabel(r.department)}</td>
                    <td className="py-2 text-right figures">{mwk(r.total_sales)}</td>
                    <td className="py-2 text-right figures text-muted-foreground">
                      {pct(total ? Number(r.total_sales) / total : 0)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  );
}
