import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, MessageCircle, Save } from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Empty, Money, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { configQuery } from "@/lib/queries";
import { useBalances } from "@/lib/report-hooks";
import { fillTemplate, reminderPriority } from "@/lib/debt";
import { fmtDate, mwk } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/reminders")({
  beforeLoad: ({ context }) => requireArea(context.roles, "reminders"),
  head: () => ({ meta: [{ title: "Debt reminders — TSOMS" }] }),
  component: RemindersPage,
});

type Followup = {
  match_key: string;
  last_contacted: string | null;
  next_action: string | null;
  notes: string | null;
};

function RemindersPage() {
  const qc = useQueryClient();
  const { data: config } = useQuery(configQuery);
  const { data: balances = [] } = useBalances();
  const [filter, setFilter] = useState<"due" | "High" | "all">("due");
  const { data: followups = [] } = useQuery({
    queryKey: ["followups"],
    queryFn: async () => {
      const { data, error } = await supabase.from("debt_followups").select("*");
      if (error) throw error;
      return data as Followup[];
    },
  });
  const { data: phones = {} } = useQuery({
    queryKey: ["customers", "phones"],
    queryFn: async () => {
      const { data } = await supabase
        .from("customers")
        .select("match_key, phone")
        .not("phone", "is", null);
      return Object.fromEntries((data ?? []).map((c) => [c.match_key, c.phone])) as Record<
        string,
        string
      >;
    },
  });
  const grace = config?.grace_days ?? 7;
  const high = config?.high_priority_days ?? 30;
  const list = balances
    .filter((b) => Number(b.outstanding) > 0 && b.match_key !== "")
    .map((b) => ({ ...b, priority: reminderPriority(Number(b.days_overdue), grace, high) }))
    .filter((b) =>
      filter === "all"
        ? true
        : filter === "High"
          ? b.priority === "High"
          : b.priority !== "Not due",
    )
    .sort((a, b) => Number(b.days_overdue) - Number(a.days_overdue));
  const highCount = balances.filter(
    (b) => Number(b.outstanding) > 0 && b.match_key !== "" && Number(b.days_overdue) > high,
  );
  const due = balances.filter(
    (b) => Number(b.outstanding) > 0 && b.match_key !== "" && Number(b.days_overdue) > grace,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Customers & debt"
        title="Debt reminders"
        subtitle={`Debts older than ${grace} days are due for a reminder; over ${high} days is high priority.`}
        actions={
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="due">Due for reminder</SelectItem>
              <SelectItem value="High">High priority only</SelectItem>
              <SelectItem value="all">All debtors</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard
          tone="ink"
          label="Due for reminder"
          value={due.length}
          hint={mwk(due.reduce((a, b) => a + Number(b.outstanding), 0))}
        />
        <StatCard
          tone="danger"
          label="High priority"
          value={highCount.length}
          hint={mwk(highCount.reduce((a, b) => a + Number(b.outstanding), 0))}
        />
        <StatCard
          label="Followed up"
          value={followups.filter((f) => f.last_contacted).length}
          hint="Customers with a contact date"
        />
      </div>
      <Panel bodyClassName="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead>Since</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Last contacted</TableHead>
                <TableHead>Next action</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((b) => (
                <ReminderRow
                  key={b.match_key ?? ""}
                  b={b}
                  phone={phones[b.match_key ?? ""]}
                  followup={followups.find((f) => f.match_key === b.match_key)}
                  template={config?.reminder_template ?? ""}
                  onSaved={() => qc.invalidateQueries({ queryKey: ["followups"] })}
                />
              ))}
            </TableBody>
          </Table>
          {list.length === 0 && <Empty>Nothing to chase right now.</Empty>}
        </div>
      </Panel>
    </div>
  );
}

function ReminderRow({
  b,
  phone,
  followup,
  template,
  onSaved,
}: {
  b: {
    match_key: string | null;
    customer_name: string | null;
    outstanding: number | null;
    oldest_active_date: string | null;
    days_overdue: number | null;
    priority: string;
  };
  phone?: string | undefined;
  followup?: Followup | undefined;
  template: string;
  onSaved: () => void;
}) {
  const [last, setLast] = useState(followup?.last_contacted ?? "");
  const [next, setNext] = useState(followup?.next_action ?? "");
  const [notes, setNotes] = useState(followup?.notes ?? "");
  const msg = fillTemplate(template, {
    customer: b.customer_name ?? "",
    amount: mwk(b.outstanding),
    date: fmtDate(b.oldest_active_date),
    days: Number(b.days_overdue),
  });
  async function save() {
    const { error } = await supabase.from("debt_followups").upsert({
      match_key: b.match_key ?? "",
      last_contacted: last || null,
      next_action: next || null,
      notes: notes || null,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Follow-up saved");
    onSaved();
  }
  const wa = `https://wa.me/${(phone ?? "").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(msg)}`;
  return (
    <TableRow className="align-top text-sm">
      <TableCell className="font-medium">
        {b.customer_name}
        <div className="text-[11px] text-muted-foreground">{phone ?? "No phone saved"}</div>
      </TableCell>
      <TableCell className="text-right font-semibold">
        <Money value={b.outstanding} />
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        {fmtDate(b.oldest_active_date)}
        <div className="text-muted-foreground">{b.days_overdue} days</div>
      </TableCell>
      <TableCell>
        <Badge
          variant={b.priority === "High" ? "danger" : b.priority === "Medium" ? "warning" : "muted"}
        >
          {b.priority}
        </Badge>
      </TableCell>
      <TableCell>
        <Input
          type="date"
          className="h-8 w-36"
          value={last}
          onChange={(e) => setLast(e.target.value)}
        />
      </TableCell>
      <TableCell>
        <Input
          className="h-8 w-40"
          value={next}
          placeholder="e.g. Call Friday"
          onChange={(e) => setNext(e.target.value)}
        />
      </TableCell>
      <TableCell>
        <Input className="h-8 w-44" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label="Save follow-up"
          onClick={save}
        >
          <Save className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label="Copy reminder message"
          onClick={() => {
            navigator.clipboard.writeText(msg);
            toast.success("Message copied");
          }}
        >
          <Copy className="h-4 w-4" />
        </Button>
        {phone && (
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Send on WhatsApp"
            asChild
          >
            <a href={wa} target="_blank" rel="noreferrer">
              <MessageCircle className="h-4 w-4" />
            </a>
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}
