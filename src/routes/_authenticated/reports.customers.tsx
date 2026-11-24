import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DateRange, Empty, Money, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { DEPARTMENTS } from "@/lib/departments";
import { fetchAll } from "@/lib/fetch-all";
import { addMonths, monthEnd, monthStart, mwk, mwkShort, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reports/customers")({
  beforeLoad: ({ context }) => requireArea(context.roles, "reports"),
  head: () => ({ meta: [{ title: "Customer revenue — TSOMS" }] }),
  component: CustomerRevenuePage,
});

function CustomerRevenuePage() {
  const [start, setStart] = useState(addMonths(monthStart(todayISO()), -3));
  const [end, setEnd] = useState(monthEnd(todayISO()));
  const [search, setSearch] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["report", "customer-revenue", start, end],
    queryFn: () =>
      fetchAll((f, t) =>
        supabase.rpc("customer_revenue", { p_start: start, p_end: end }).range(f, t),
      ),
  });
  const customers = useMemo(() => {
    const m = new Map<
      string,
      { name: string; total: number; unpaid: number; count: number; depts: Record<string, number> }
    >();
    for (const r of data) {
      const k = r.match_key;
      const c = m.get(k) ?? { name: r.customer_name, total: 0, unpaid: 0, count: 0, depts: {} };
      c.total += Number(r.total_spend);
      c.unpaid += Number(r.unpaid);
      c.count += Number(r.tx_count);
      c.depts[r.department] = (c.depts[r.department] ?? 0) + Number(r.total_spend);
      m.set(k, c);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [data]);
  const shown = customers.filter(
    (c) => !search.trim() || c.name.includes(search.trim().toUpperCase()),
  );
  const total = customers.reduce((a, c) => a + c.total, 0);
  const top = customers.slice(0, 10);
  const max = Math.max(1, ...top.map((t) => t.total));
  return (
    <div>
      <PageHeader
        eyebrow="Reports"
        title="Customer revenue"
        subtitle="Spend per named customer and department (walk-ins and complimentary excluded)."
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
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard tone="ink" label="Named-customer revenue" value={mwkShort(total)} />
        <StatCard label="Customers who bought" value={customers.length} />
        <StatCard
          label="Top 10 share"
          value={
            total ? `${((top.reduce((a, t) => a + t.total, 0) / total) * 100).toFixed(1)}%` : "—"
          }
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Panel
          bodyClassName="p-0"
          title="Customers"
          actions={
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="h-9 w-56 pl-8"
                placeholder="Search customer"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          }
        >
          <div className="max-h-[70vh] overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow className="text-xs">
                  <TableHead>Customer</TableHead>
                  {DEPARTMENTS.map((d) => (
                    <TableHead key={d.slug} className="text-right">
                      {d.label}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Unpaid</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((c) => (
                  <TableRow key={c.name} className="text-sm">
                    <TableCell className="font-medium">
                      {c.name}
                      <div className="text-[11px] text-muted-foreground">{c.count} purchases</div>
                    </TableCell>
                    {DEPARTMENTS.map((d) => (
                      <TableCell key={d.slug} className="text-right">
                        <Money value={c.depts[d.name] ?? 0} />
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-semibold">
                      <Money value={c.total} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={c.unpaid} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {shown.length === 0 && <Empty>No customer sales in this period.</Empty>}
          </div>
        </Panel>
        <Panel title="Top 10 customers">
          <ol className="space-y-3">
            {top.map((t, i) => (
              <li key={t.name}>
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="figures mr-2 text-xs text-muted-foreground">{i + 1}</span>
                    {t.name}
                  </span>
                  <span className="figures text-xs">{mwkShort(t.total)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div
                    className="h-1.5 rounded-full bg-chart-2"
                    style={{ width: `${(t.total / max) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
          {top.length > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              Largest: {top[0]?.name} — {mwk(top[0]?.total)}
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
