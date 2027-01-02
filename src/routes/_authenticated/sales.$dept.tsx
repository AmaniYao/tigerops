import { createFileRoute, notFound } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useState } from "react";
import { CalendarIcon, ChevronLeft, ChevronRight, FilePenLine, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchAll } from "@/lib/fetch-all";
import { ALL_RECORDERS, filterRecorderSales, recorderItemSales, recorderNames, recorderSalesSummary, recorderSavedAt } from "@/lib/sales-recorders";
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
import { SaleDialog } from "@/components/app/sale-dialog";
import { RequestEditDialog } from "@/components/app/request-edit-dialog";
import { deptBySlug, type Department } from "@/lib/departments";
import { fmtDate, monthEnd, monthStart, mwk, mwkShort, todayISO } from "@/lib/format";
import { canDeleteRecords, canEnterSales, isAdmin } from "@/lib/roles";
import { canEditDepartmentSale, recentSalesStart, staffSalesOnly } from "@/lib/staff-sales";
import { requireArea } from "@/lib/session";
import { canExpandParticipants } from "@/lib/invoice-people";
import { normalizeSalesDay, salesDayDate, salesDayFromDate, shiftSalesDay } from "@/lib/sales-days";

export const Route = createFileRoute("/_authenticated/sales/$dept")({
  validateSearch: (search: Record<string, unknown>): { day?: string; whole?: boolean } => ({
    ...(typeof search["day"] === "string" ? { day: search["day"] } : {}),
    ...(search["whole"] === true || search["whole"] === "true" ? { whole: true } : {}),
  }),
  beforeLoad: ({ context, params }) => {
    requireArea(context.roles, "sales");
    if (!deptBySlug(params.dept)) throw notFound();
  },
  head: ({ params }) => {
    const title = `${deptBySlug(params.dept)?.label ?? "Sales"} sales — TSOMS`;
    const description = `Department sales and invoices for ${deptBySlug(params.dept)?.label ?? "Tiger Sports"} in the Tiger Sports Commercial Management System.`;
    return { meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ] };
  },
  component: SalesPage,
});

const PAGE = 50;
type Sale = Tables<"sales_transactions">;

function SalesPage() {
  const { dept: slug } = Route.useParams();
  const dept = deptBySlug(slug);
  if (!dept) throw notFound();
  return <DepartmentSalesPage dept={dept} />;
}

function SalesDayPicker({
  value,
  wholeMonth,
  onChange,
  onWholeMonth,
}: {
  value: string;
  wholeMonth: boolean;
  onChange: (day: string) => void;
  onWholeMonth: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1 rounded-md border bg-card p-0.5">
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        aria-label="Previous day"
        onClick={() => onChange(shiftSalesDay(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="h-8 min-w-32 px-2 text-sm font-medium" aria-label="Choose day">
            <CalendarIcon />
            {fmtDate(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={salesDayDate(value)}
            onSelect={(date) => {
              if (!date) return;
              onChange(salesDayFromDate(date));
              setOpen(false);
            }}
            initialFocus
            className="p-3 pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        aria-label="Next day"
        onClick={() => onChange(shiftSalesDay(value, 1))}
      >
        <ChevronRight />
      </Button>
      <Button size="sm" variant={wholeMonth ? "secondary" : "ghost"} className="h-8 px-2" onClick={onWholeMonth}>
        Whole month
      </Button>
    </div>
  );
}

function DepartmentSalesPage({ dept }: { dept: Department }) {
  const { roles, me } = Route.useRouteContext();
  const staffOnly = staffSalesOnly(roles);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!staffOnly) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [staffOnly]);
  const recentStart = recentSalesStart(now);
  const qc = useQueryClient();
  const urlSearch = Route.useSearch();
  const navigate = Route.useNavigate();
  const [search, setSearch] = useState("");
  const [recorder, setRecorder] = useState(ALL_RECORDERS);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [requestSale, setRequestSale] = useState<Sale | null>(null);
  const day = normalizeSalesDay(urlSearch.day, todayISO());
  const wholeMonth = urlSearch.whole === true;
  const month = monthStart(day);
  const start = wholeMonth ? month : day;
  const end = wholeMonth ? monthEnd(month) : day;
  const selectDay = (nextDay: string) => {
    setPage(0);
    navigate({ to: ".", search: { day: nextDay }, replace: true });
  };
  const showWholeMonth = (nextMonth: string) => {
    setPage(0);
    navigate({ to: ".", search: { day: nextMonth, whole: true }, replace: true });
  };

  const { data: summary } = useQuery({
    queryKey: ["report", "dept-summary", start, end],
    enabled: !staffOnly,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dept_summary", { p_start: start, p_end: end });
      if (error) throw error;
      return data;
    },
  });

  const { data: todaySummary } = useQuery({
    queryKey: ["sales", "staff-today", me.userId, dept.name],
    enabled: staffOnly,
    refetchInterval: staffOnly ? 30_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("staff_sales_today", { p_department: dept.name });
      if (error) throw error;
      return data[0];
    },
  });

  const { data: monthlyTop = [] } = useQuery({
    queryKey: ["report", "items", dept.name, start, end],
    enabled: !staffOnly,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("item_sales", {
        p_department: dept.name,
        p_start: start,
        p_end: end,
      });
      if (error) throw error;
      return data.slice(0, 6);
    },
  });

  const { data: loadedRows = [], isFetching: loadingReview } = useQuery({
    queryKey: ["sales", "recorder-rows", dept.name, start, end],
    enabled: !staffOnly,
    queryFn: () => fetchAll<Sale>((from, to) => supabase
      .from("sales_transactions").select("*").eq("department", dept.name)
      .gte("tx_date", start).lte("tx_date", end)
      .order("tx_date", { ascending: false }).order("created_at", { ascending: false })
      .order("id", { ascending: false }).range(from, to)),
  });
  const names = recorderNames(loadedRows);
  const filteredRows = filterRecorderSales(loadedRows, recorder, search);
  const hasReviewFilter = recorder !== ALL_RECORDERS || !!search.trim();
  const s = hasReviewFilter ? recorderSalesSummary(filteredRows) : summary?.find((r) => r.department === dept.name);
  const top = hasReviewFilter ? recorderItemSales(filteredRows) : monthlyTop;

  const { data: staffData, isFetching: loadingStaff } = useQuery({
    enabled: staffOnly,
    queryKey: ["sales", dept.name, staffOnly ? me.userId : "review", staffOnly ? recentStart : start, staffOnly ? "recent" : end, search, page],
    ...(staffOnly ? {} : { placeholderData: keepPreviousData }),
    queryFn: async () => {
      let q = supabase
        .from("sales_transactions")
        .select("*", { count: "exact" })
        .eq("department", dept.name)
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (staffOnly) {
        q = q.eq("recorded_by_user_id", me.userId)
          .gte("created_at", recentStart)
          .lte("created_at", new Date().toISOString())
          .order("created_at", { ascending: false });
      } else {
        q = q.gte("tx_date", start).lte("tx_date", end)
          .order("tx_date", { ascending: false })
          .order("created_at", { ascending: false });
      }
      const t = search.trim().replace(/[,()]/g, " ");
      if (t)
        q = q.or(`customer_name_upper.ilike.%${t}%,item_name.ilike.%${t}%,invoice_no.ilike.%${t}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });

  const data = staffOnly ? staffData : {
    rows: filteredRows.slice(page * PAGE, page * PAGE + PAGE), count: filteredRows.length,
  };
  const isFetching = staffOnly ? loadingStaff : loadingReview;
  const canExpand = canExpandParticipants(roles);
  const [expanded, setExpanded] = useState<string | null>(null);
  const expandedInvoice = data?.rows.find((row) => row.id === expanded)?.invoice_id;
  const invoiceIds = [...new Set((data?.rows ?? []).flatMap((row) => row.invoice_id ? [row.invoice_id] : []))].sort();
  const { data: invoiceHeaders = [], error: headersError } = useQuery({
    queryKey: ["sales", "invoice-people", me.userId, invoiceIds],
    enabled: invoiceIds.length > 0,
    queryFn: () => fetchAll<Pick<Tables<"sale_invoices">, "id" | "party_size">>((from, to) => supabase.from("sale_invoices")
      .select("id,party_size").in("id", invoiceIds).order("id").range(from, to)),
  });
  const { data: participantRows = [], isPending: loadingParticipants, error: participantsError } = useQuery({
    queryKey: ["sales", "invoice-participants", me.userId, expandedInvoice],
    enabled: canExpand && !!expandedInvoice,
    queryFn: () => fetchAll<Tables<"invoice_participants">>((from, to) => supabase.from("invoice_participants")
      .select("*").eq("invoice_id", expandedInvoice!).order("created_at").order("id").range(from, to)),
  });

  async function remove(id: string) {
    const { error } = await supabase.from("sales_transactions").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Sale deleted");
    qc.invalidateQueries({ queryKey: ["sales"] });
    qc.invalidateQueries({ queryKey: ["report"] });
  }

  const canEdit = canEditDepartmentSale(roles);
  const topMax = Math.max(1, ...top.map((t) => Number(t.total_sales)));

  return (
    <div>
      <PageHeader
        eyebrow="Department sales"
        title={dept.label}
        subtitle={
          dept.rateCard
            ? "Prices come from the rate card: product, day type and time slot."
            : "Prices come from the price catalog. You can override a price on any sale."
        }
        actions={
          <>
            {!staffOnly && <>
              <MonthPicker value={month} onChange={showWholeMonth} />
              <SalesDayPicker
                value={day}
                wholeMonth={wholeMonth}
                onChange={selectDay}
                onWholeMonth={() => showWholeMonth(monthStart(day))}
              />
            </>}
            {canEnterSales(roles) && (
              <Button
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                <Plus /> New sale
              </Button>
            )}
          </>
        }
      />
      {staffOnly ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard tone="ink" label="Total sold" value={mwk(todaySummary?.total_sold)} hint="Today" />
          <StatCard label="Cash" value={mwk(todaySummary?.cash)} hint="Today" />
          <StatCard label="Airtel" value={mwk(todaySummary?.airtel)} hint="Today" />
          <StatCard label="Bank" value={mwk(todaySummary?.bank)} hint="Today" />
          <StatCard tone="danger" label="Credit (new debt)" value={mwk(todaySummary?.credit)} hint="Today" />
        </div>
      ) : <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="ink"
          label={wholeMonth ? "Sales this month" : `Sales on ${fmtDate(day)}`}
          value={mwkShort(s?.total_sales)}
          hint={`${s?.tx_count ?? 0} entries`}
        />
        <StatCard
          label="Collected"
          value={mwkShort(s?.total_settled)}
          hint={`Cash ${mwkShort(s?.cash)} · Airtel ${mwkShort(s?.airtel)} · Bank ${mwkShort(s?.bank)}`}
        />
        <StatCard
          tone="danger"
          label="New credit (debt)"
          value={mwkShort(s?.debt_created)}
          hint="Unpaid sales to named customers"
        />
        <StatCard
          label="Complimentary"
          value={mwkShort(s?.complimentary)}
          hint={
            Number(s?.overpaid) > 0
              ? `Overpaid entries: ${mwk(s?.overpaid)}`
              : "Management / volunteer items"
          }
        />
      </div>}

      <div className={staffOnly ? "grid gap-6" : "grid gap-6 xl:grid-cols-[1fr_280px]"}>
        <Panel
          bodyClassName="p-0"
          title="Transactions"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              {!staffOnly && <div className="flex items-center gap-2">
                <label htmlFor="sales-recorder" className="text-sm whitespace-nowrap">Recorded by</label>
                <Select value={recorder} onValueChange={(value) => { setRecorder(value); setPage(0); }}>
                  <SelectTrigger id="sales-recorder" aria-label="Recorded by" className="w-48">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_RECORDERS}>All</SelectItem>
                    {names.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>}
              <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="h-9 w-64 pl-8"
                placeholder="Customer, product or invoice"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
              />
              </div>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Date</TableHead>
                  <TableHead>Inv/CS</TableHead>
                  <TableHead>People</TableHead>
                  {!staffOnly && <TableHead>Recorded by</TableHead>}
                  <TableHead>Customer</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Cash</TableHead>
                  <TableHead className="text-right">Airtel</TableHead>
                  <TableHead className="text-right">Bank</TableHead>
                  <TableHead className="text-right">Dr</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody className={isFetching ? "opacity-70" : ""}>
                {data?.rows.map((r) => (
                  <Fragment key={r.id}><TableRow className="text-sm">
                    <TableCell className="whitespace-nowrap figures text-xs">
                      {fmtDate(r.tx_date)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.invoice_no}</TableCell>
                    <TableCell>
                      {!r.invoice_id ? "-" : canExpand ? <Button size="sm" variant="ghost" className="h-7"
                        aria-label={`People for ${r.invoice_no || "invoice"}, ${r.item_name}`}
                        aria-expanded={expanded === r.id}
                        onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                        {invoiceHeaders.find((invoice) => invoice.id === r.invoice_id)?.party_size ?? (headersError ? "!" : "…")}
                        <span className="ml-1">{expanded === r.id ? "▾" : "▸"}</span>
                      </Button> : invoiceHeaders.find((invoice) => invoice.id === r.invoice_id)?.party_size ?? (headersError ? "!" : "…")}
                    </TableCell>
                    {!staffOnly && <TableCell className="text-xs">
                      <div>{r.recorded_by_name || "—"}</div>
                      <div className="whitespace-nowrap text-muted-foreground">{recorderSavedAt(r.created_at)}</div>
                    </TableCell>}
                    <TableCell className="max-w-40 truncate">
                      {r.customer_name_upper || (
                        <span className="text-muted-foreground">Walk-in</span>
                      )}
                      {r.is_complimentary && (
                        <Badge variant="muted" className="ml-1">
                          comp
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-48">
                      <div className="truncate">{r.item_name}</div>
                      {(r.day_type || r.time_slot) && (
                        <div className="text-[11px] text-muted-foreground">
                          {[r.day_type, r.time_slot].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right figures">{Number(r.qty)}</TableCell>
                    <TableCell className="text-right">
                      <Money value={r.unit_price} />
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money value={r.total_net} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={r.paid_cash} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={r.paid_airtel} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={r.paid_bank} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={r.paid_dr_credit} />
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(r.balance_check) > 0 ? (
                        <Badge
                          variant={r.is_complimentary ? "muted" : "danger"}
                          className="figures"
                        >
                          {mwk(r.balance_check).replace("MWK ", "")}
                        </Badge>
                      ) : Number(r.balance_check) < 0 ? (
                        <Badge variant="warning" className="figures">
                          {mwk(r.balance_check).replace("MWK ", "")}
                        </Badge>
                      ) : (
                        <span className="text-xs text-success">Paid</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      {staffOnly && (
                        <Button size="sm" variant="ghost" className="h-7" onClick={() => setRequestSale(r)}>
                          <FilePenLine className="h-3.5 w-3.5" /> Request edit
                        </Button>
                      )}
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          aria-label="Edit"
                          onClick={() => {
                            setEditing(r);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDeleteRecords(roles) && (
                        <ConfirmDelete what="this sale" onConfirm={() => remove(r.id)} />
                      )}
                    </TableCell>
                  </TableRow>
                  {canExpand && r.invoice_id && expanded === r.id && <TableRow>
                    <TableCell colSpan={15} className="bg-muted/50">
                      <div className="text-sm font-medium">Participants — {r.invoice_no}</div>
                      {loadingParticipants ? <p className="text-sm text-muted-foreground">Loading participants…</p>
                        : participantsError ? <p className="text-sm text-destructive">Could not load participants. Close and try again.</p>
                        : participantRows.length ? <ul className="mt-1 list-inside list-disc text-sm">{participantRows.map((participant) => <li key={participant.id}>{participant.name}</li>)}</ul>
                        : <p className="text-sm text-muted-foreground">No participants added.</p>}
                    </TableCell>
                  </TableRow>}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
            {data && data.rows.length === 0 && <Empty>{staffOnly ? "No sales recorded by you in the last 24 hours." : wholeMonth ? "No sales for this month yet." : "No sales for this day yet."}</Empty>}
          </div>
          <div className="px-4 pb-3">
            <Pager page={page} pageSize={PAGE} total={data?.count ?? 0} onPage={setPage} />
          </div>
        </Panel>
        {!staffOnly && <Panel title="Best sellers">
          {top.length === 0 ? (
            <Empty>Nothing sold yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {top.map((t) => (
                <li key={t.item_name}>
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate">{t.item_name}</span>
                    <span className="figures text-xs text-muted-foreground">{Number(t.qty)}×</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted">
                    <div
                      className="h-1.5 rounded-full bg-primary"
                      style={{ width: `${(Number(t.total_sales) / topMax) * 100}%` }}
                    />
                  </div>
                  <div className="mt-0.5 figures text-xs text-muted-foreground">
                    {mwk(t.total_sales)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>}
      </div>
      <SaleDialog dept={dept} open={open} onOpenChange={setOpen} editing={editing} isAdmin={isAdmin(roles)} />
      {requestSale && (
        <RequestEditDialog
          sale={requestSale}
          dept={dept}
          open
          onOpenChange={(isOpen) => { if (!isOpen) setRequestSale(null); }}
        />
      )}
    </div>
  );
}
