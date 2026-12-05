import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Field,
  Money,
  PageHeader,
  Pager,
  Panel,
} from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { canAccess, canAddCustomers, canEditCustomers, isAdmin } from "@/lib/roles";
import { useBalances } from "@/lib/report-hooks";
import { fmtDate, upperName } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/customers")({
  beforeLoad: ({ context }) => requireArea(context.roles, "customers"),
  head: () => ({ meta: [{ title: "Customer dictionary — TSOMS" }] }),
  component: CustomersPage,
});

const PAGE = 50;
type Customer = Tables<"customers">;

function CustomersPage() {
  const { roles } = Route.useRouteContext();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const showDebt = canAccess(roles, "debtors");
  const { data: balances = [] } = useBalances(showDebt);
  const { data, isFetching } = useQuery({
    queryKey: ["customers", search, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase
        .from("customers")
        .select("*", { count: "exact" })
        .order("customer_name")
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (search.trim()) q = q.ilike("customer_name", `%${search.trim()}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });
  async function remove(id: string) {
    const { error } = await supabase.from("customers").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Customer removed");
    qc.invalidateQueries({ queryKey: ["customers"] });
  }
  const owed = (k: string | null) => balances.find((b) => b.match_key === k)?.outstanding ?? 0;
  return (
    <div>
      <PageHeader
        eyebrow="Customers & debt"
        title="Customer dictionary"
        subtitle="One official UPPERCASE name per customer. Names that differ only by dots or spaces are treated as the same person."
        actions={
          canAddCustomers(roles) ? (
            <Button onClick={() => setEditing("new")}>
              <Plus /> New customer
            </Button>
          ) : undefined
        }
      />
      <Panel
        bodyClassName="p-0"
        title={`${data?.count ?? 0} customers`}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 w-64 pl-8"
              placeholder="Search name"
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
              <TableHead>Official name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead>Added</TableHead>
              {showDebt && <TableHead className="text-right">Owes</TableHead>}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody className={isFetching ? "opacity-70" : ""}>
            {data?.rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.customer_name}</TableCell>
                <TableCell className="text-sm">{c.phone}</TableCell>
                <TableCell className="max-w-64 truncate text-xs text-muted-foreground">
                  {c.notes}
                </TableCell>
                <TableCell className="figures text-xs text-muted-foreground">
                  {fmtDate(c.created_at)}
                </TableCell>
                {showDebt && (
                  <TableCell className="text-right">
                    <Money value={owed(c.match_key)} />
                  </TableCell>
                )}
                <TableCell className="whitespace-nowrap text-right">
                  {canEditCustomers(roles) && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label="Edit"
                      onClick={() => setEditing(c)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {isAdmin(roles) && (
                    <ConfirmDelete what={c.customer_name} onConfirm={() => remove(c.id)} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data && data.rows.length === 0 && <Empty>No customers found.</Empty>}
        <div className="px-4 pb-3">
          <Pager page={page} pageSize={PAGE} total={data?.count ?? 0} onPage={setPage} />
        </div>
      </Panel>
      <CustomerDialog
        editing={editing}
        onClose={() => setEditing(null)}
        canRename={canEditCustomers(roles)}
      />
    </div>
  );
}

function CustomerDialog({
  editing,
  onClose,
  canRename,
}: {
  editing: Customer | "new" | null;
  onClose: () => void;
  canRename: boolean;
}) {
  const qc = useQueryClient();
  const isNew = editing === "new";
  const c = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [lastKey, setLastKey] = useState<string | null>(null);
  const key = editing === null ? null : isNew ? "new" : (c?.id ?? null);
  if (key !== lastKey) {
    setLastKey(key);
    setName(c?.customer_name ?? "");
    setPhone(c?.phone ?? "");
    setNotes(c?.notes ?? "");
  }
  async function save() {
    const n = upperName(name);
    if (!n) {
      toast.error("Enter the customer's name");
      return;
    }
    const { error } = isNew
      ? await supabase
          .from("customers")
          .insert({ customer_name: n, phone: phone || null, notes: notes || null })
      : await supabase
          .from("customers")
          .update({ customer_name: n, phone: phone || null, notes: notes || null })
          .eq("id", c!.id);
    if (error) {
      toast.error(
        error.message.includes("duplicate")
          ? `${n} is already in the list — use that name`
          : error.message,
      );
      return;
    }
    toast.success(isNew ? `${n} added` : "Customer updated");
    qc.invalidateQueries({ queryKey: ["customers"] });
    qc.invalidateQueries({ queryKey: ["customer-search"] });
    onClose();
  }
  return (
    <Dialog open={editing !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {isNew ? "New customer" : "Edit customer"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Official name (saved in UPPERCASE)">
            <Input
              value={name}
              disabled={!isNew && !canRename}
              onChange={(e) => setName(e.target.value)}
            />
            {name && (
              <span className="text-xs text-muted-foreground">
                Will be saved as <b>{upperName(name)}</b>
              </span>
            )}
          </Field>
          <Field label="Phone / WhatsApp">
            <Input value={phone} placeholder="+265…" onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Notes">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
