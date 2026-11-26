import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  Money,
  MonthPicker,
  PageHeader,
  Pager,
  Panel,
  StatCard,
} from "@/components/app/ui-kit";
import { PaymentDialog } from "@/components/app/payment-dialog";
import { requireArea } from "@/lib/session";
import { canDeleteRecords, canRecordPayments } from "@/lib/roles";
import { fmtDate, monthEnd, monthStart, mwkShort, todayISO } from "@/lib/format";
import { usePaymentSummary } from "@/lib/report-hooks";

export const Route = createFileRoute("/_authenticated/payments")({
  beforeLoad: ({ context }) => requireArea(context.roles, "payments"),
  head: () => ({ meta: [{ title: "Payments log — TSOMS" }] }),
  component: PaymentsPage,
});

const PAGE = 50;

function PaymentsPage() {
  const { roles } = Route.useRouteContext();
  const qc = useQueryClient();
  const [month, setMonth] = useState(monthStart(todayISO()));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const end = monthEnd(month);
  const { data: summary = [] } = usePaymentSummary(month, end);
  const { data, isFetching } = useQuery({
    queryKey: ["payments", month, search, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase
        .from("payments_log")
        .select("*", { count: "exact" })
        .gte("payment_date", month)
        .lte("payment_date", end)
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (search.trim()) q = q.ilike("customer_name_upper", `%${search.trim()}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });
  async function remove(id: string) {
    const { error } = await supabase.from("payments_log").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Payment deleted");
    qc.invalidateQueries({ queryKey: ["payments"] });
    qc.invalidateQueries({ queryKey: ["report"] });
  }
  const total = summary.reduce((a, r) => a + Number(r.amount), 0);
  const by = (m: string) => summary.find((r) => r.method === m);
  return (
    <div>
      <PageHeader
        eyebrow="Customers & debt"
        title="Payments log"
        subtitle="Every debt payment received. Payments settle each customer's oldest debts first."
        actions={
          <>
            <MonthPicker
              value={month}
              onChange={(m) => {
                setMonth(m);
                setPage(0);
              }}
            />
            {canRecordPayments(roles) && <Button onClick={() => setOpen(true)}>
              <Plus /> Record payment
            </Button>}
          </>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="ink"
          label="Collected this month"
          value={mwkShort(total)}
          hint={`${summary.reduce((a, r) => a + Number(r.payments), 0)} payments`}
        />
        {["Cash", "Airtel", "Bank"].map((m) => (
          <StatCard
            key={m}
            label={m}
            value={mwkShort(by(m)?.amount)}
            hint={`${by(m)?.payments ?? 0} payments`}
          />
        ))}
      </div>
      <Panel
        bodyClassName="p-0"
        title="Payments"
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 w-60 pl-8"
              placeholder="Search customer"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
        }
      >
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody className={isFetching ? "opacity-70" : ""}>
            {data?.rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="figures text-xs">{fmtDate(r.payment_date)}</TableCell>
                <TableCell className="font-medium">{r.customer_name_upper}</TableCell>
                <TableCell>
                  <Badge variant="muted">{r.method}</Badge>
                </TableCell>
                <TableCell className="max-w-64 truncate text-xs text-muted-foreground">
                  {r.notes}
                </TableCell>
                <TableCell className="text-right font-medium">
                  <Money value={r.amount} />
                </TableCell>
                <TableCell className="text-right">
                  {canDeleteRecords(roles) && (
                    <ConfirmDelete what="this payment" onConfirm={() => remove(r.id)} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data && data.rows.length === 0 && <Empty>No payments recorded this month.</Empty>}
        <div className="px-4 pb-3">
          <Pager page={page} pageSize={PAGE} total={data?.count ?? 0} onPage={setPage} />
        </div>
      </Panel>
      {canRecordPayments(roles) && <PaymentDialog open={open} onOpenChange={setOpen} />}
    </div>
  );
}
