import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Money, MonthPicker, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { CHART_COLORS, tooltipStyle, useBalances, useMonthlySales } from "@/lib/report-hooks";
import { DEPARTMENTS } from "@/lib/departments";
import { addMonths, monthLabel, monthStart, mwk, mwkShort, pct, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reports/executive")({
  beforeLoad: ({ context }) => requireArea(context.roles, "reports"),
  head: () => ({ meta: [{ title: "Executive summary — TSOMS" }] }),
  component: ExecutivePage,
});

function ExecutivePage() {
  const [last, setLast] = useState(addMonths(monthStart(todayISO()), -1));
  const months = [addMonths(last, -2), addMonths(last, -1), last];
  const { data: monthly = [] } = useMonthlySales();
  const { data: balances = [] } = useBalances();
  const val = (m: string, dept: string) =>
    Number(monthly.find((x) => x.month === m && x.department === dept)?.total_sales ?? 0);
  const monthTotal = (m: string) => DEPARTMENTS.reduce((a, d) => a + val(m, d.name), 0);
  const grand = months.reduce((a, m) => a + monthTotal(m), 0);
  const settled = monthly
    .filter((x) => months.includes(x.month))
    .reduce((a, x) => a + Number(x.total_settled), 0);
  const credit = monthly
    .filter((x) => months.includes(x.month))
    .reduce((a, x) => a + Number(x.debt_created), 0);
  const outstanding = balances.reduce((a, b) => a + Number(b.outstanding), 0);
  const peak = months.reduce(
    (best, m) => (monthTotal(m) > monthTotal(best) ? m : best),
    months[0]!,
  );
  const growth = (a: number, b: number) => (a ? (b - a) / a : null);
  const chart = months.map((m) => {
    const r: Record<string, string | number> = { month: monthLabel(m, true) };
    for (const d of DEPARTMENTS) r[d.label] = val(m, d.name);
    return r;
  });
  return (
    <div>
      <PageHeader
        eyebrow="Reports"
        title="Executive summary"
        subtitle={`Multi-department revenue and receivables, ${monthLabel(months[0]!)} – ${monthLabel(last)}`}
        actions={
          <>
            <span className="text-xs text-muted-foreground">Last month in view</span>
            <MonthPicker value={last} onChange={setLast} />
          </>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="ink"
          label="Total commercial revenue"
          value={mwkShort(grand)}
          hint="All 6 departments, 3 months"
        />
        <StatCard
          label="Peak trading month"
          value={monthLabel(peak)}
          hint={`Highest: ${mwk(monthTotal(peak))}`}
        />
        <StatCard
          tone="danger"
          label="Outstanding receivables"
          value={mwkShort(outstanding)}
          hint={`${balances.filter((b) => Number(b.outstanding) > 0).length} debtors`}
        />
        <StatCard
          tone="success"
          label="Collection rate"
          value={pct(grand ? (grand - credit) / grand : 0)}
          hint={`Settled at sale ${mwkShort(settled)}`}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel bodyClassName="p-0" title="Revenue by stream">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Department</TableHead>
                  {months.map((m) => (
                    <TableHead key={m} className="text-right">
                      {monthLabel(m, true)}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">MoM growth</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {DEPARTMENTS.map((d) => {
                  const tot = months.reduce((a, m) => a + val(m, d.name), 0);
                  const g = growth(val(months[1]!, d.name), val(months[2]!, d.name));
                  return (
                    <TableRow key={d.slug} className="text-sm">
                      <TableCell className="font-medium">{d.label}</TableCell>
                      {months.map((m) => (
                        <TableCell key={m} className="text-right">
                          <Money value={val(m, d.name)} />
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-semibold">
                        <Money value={tot} />
                      </TableCell>
                      <TableCell
                        className={`text-right figures ${g !== null && g < 0 ? "text-destructive" : "text-success"}`}
                      >
                        {pct(g)}
                      </TableCell>
                      <TableCell className="text-right figures text-muted-foreground">
                        {pct(grand ? tot / grand : 0)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow className="text-sm font-semibold">
                  <TableCell>Total</TableCell>
                  {months.map((m) => (
                    <TableCell key={m} className="text-right">
                      <Money value={monthTotal(m)} />
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <Money value={grand} />
                  </TableCell>
                  <TableCell className="text-right figures">
                    {pct(growth(monthTotal(months[1]!), monthTotal(months[2]!)))}
                  </TableCell>
                  <TableCell className="text-right figures">100%</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </Panel>
        <Panel title="Revenue mix by month">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={chart}>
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
                  <Bar key={d.slug} dataKey={d.label} stackId="a" fill={CHART_COLORS[i]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
