import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Panel,
  StatCard,
} from "@/components/app/ui-kit";
import { insertEntry } from "@/components/app/entry-table";
import { requireArea } from "@/lib/session";
import { canDeleteRecords } from "@/lib/roles";
import { configQuery } from "@/lib/queries";
import { fetchAll } from "@/lib/fetch-all";
import { fmtDate, mwk, mwkShort, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/float")({
  beforeLoad: ({ context }) => requireArea(context.roles, "float"),
  head: () => ({ meta: [{ title: "Float / petty cash — TSOMS" }] }),
  component: FloatPage,
});

function FloatPage() {
  const { roles, me } = Route.useRouteContext();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: config } = useQuery(configQuery);
  const { data: rows = [] } = useQuery({
    queryKey: ["entries", "float_movement", "all"],
    queryFn: () =>
      fetchAll((f, t) =>
        supabase
          .from("expenses_and_stock")
          .select("*")
          .eq("entry_type", "float_movement")
          .order("entry_date")
          .order("created_at")
          .range(f, t),
      ),
  });
  const opening = Number(config?.opening_float ?? 0);
  const withBal = useMemo(() => {
    let b = opening;
    return rows
      .map((r) => {
        b += Number(r.amount_in) - Number(r.amount_out);
        return { ...r, running: b };
      })
      .reverse();
  }, [rows, opening]);
  const tin = rows.reduce((a, r) => a + Number(r.amount_in), 0);
  const tout = rows.reduce((a, r) => a + Number(r.amount_out), 0);
  const bal = opening + tin - tout;
  async function remove(id: string) {
    const { error } = await supabase.from("expenses_and_stock").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["entries"] });
  }
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Float / petty cash"
        subtitle="Money put into the float and every amount spent from it, with a running balance."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> New movement
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Opening float" value={mwkShort(opening)} hint="Set by admin in Settings" />
        <StatCard tone="success" label="Total in" value={mwkShort(tin)} />
        <StatCard label="Total out" value={mwkShort(tout)} />
        <StatCard
          tone={bal < 0 ? "danger" : "ink"}
          label="Current balance"
          value={mwk(bal)}
          hint={bal < 0 ? "Float is overdrawn" : undefined}
        />
      </div>
      <Panel bodyClassName="p-0">
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow className="text-xs">
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">In</TableHead>
                <TableHead className="text-right">Out</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Recorded by</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {withBal.map((r) => (
                <TableRow key={r.id} className="text-sm">
                  <TableCell className="figures text-xs">{fmtDate(r.entry_date)}</TableCell>
                  <TableCell>
                    {r.item_or_desc}
                    {r.notes && <div className="text-[11px] text-muted-foreground">{r.notes}</div>}
                  </TableCell>
                  <TableCell className="text-right text-success">
                    <Money value={r.amount_in} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={r.amount_out} />
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={r.running} muteZero={false} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.recorded_by}</TableCell>
                  <TableCell>
                    {canDeleteRecords(roles) && (
                      <ConfirmDelete what="this movement" onConfirm={() => remove(r.id)} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {withBal.length === 0 && <Empty>No float movements yet.</Empty>}
        </div>
      </Panel>
      <FloatDialog open={open} onOpenChange={setOpen} defaultBy={me.fullName} />
    </div>
  );
}

function FloatDialog({
  open,
  onOpenChange,
  defaultBy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultBy: string;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    date: todayISO(),
    desc: "",
    dir: "out" as "in" | "out",
    amount: "",
    by: defaultBy,
    notes: "",
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function save() {
    const a = Number(f.amount);
    if (!f.desc || !(a > 0)) {
      toast.error("Enter a description and an amount");
      return;
    }
    const ok = await insertEntry({
      entry_type: "float_movement",
      entry_date: f.date,
      item_or_desc: f.desc,
      amount_in: f.dir === "in" ? a : 0,
      amount_out: f.dir === "out" ? a : 0,
      recorded_by: f.by || null,
      notes: f.notes || null,
    });
    if (!ok) return;
    toast.success("Saved");
    qc.invalidateQueries({ queryKey: ["entries"] });
    qc.invalidateQueries({ queryKey: ["report"] });
    set({ desc: "", amount: "", notes: "" });
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Float movement</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Type">
            <div className="grid grid-cols-2 gap-1 rounded-md border p-0.5">
              <Button
                type="button"
                size="sm"
                variant={f.dir === "out" ? "default" : "ghost"}
                onClick={() => set({ dir: "out" })}
              >
                Money out
              </Button>
              <Button
                type="button"
                size="sm"
                variant={f.dir === "in" ? "default" : "ghost"}
                onClick={() => set({ dir: "in" })}
              >
                Money in
              </Button>
            </div>
          </Field>
          <Field label="Description / purpose" className="col-span-2">
            <Input value={f.desc} onChange={(e) => set({ desc: e.target.value })} />
          </Field>
          <Field label="Amount (MWK)">
            <Input
              type="number"
              value={f.amount}
              onChange={(e) => set({ amount: e.target.value })}
            />
          </Field>
          <Field label="Recorded by">
            <Input value={f.by} onChange={(e) => set({ by: e.target.value })} />
          </Field>
          <Field label="Notes" className="col-span-2">
            <Input value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
