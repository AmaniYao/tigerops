import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { requireArea } from "@/lib/session";
import { canEditPrices } from "@/lib/roles";
import { pricesQuery } from "@/lib/queries";
import { DAY_TYPES, DEPARTMENT_NAMES, DEPARTMENTS, deptLabel, TIME_SLOTS } from "@/lib/departments";
import { fmtDate, mwk, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/prices")({
  beforeLoad: ({ context }) => requireArea(context.roles, "prices"),
  head: () => ({ meta: [{ title: "Price catalog — TSOMS" }] }),
  component: PricesPage,
});

type Price = Awaited<ReturnType<NonNullable<typeof pricesQuery.queryFn>>>[number];

function PricesPage() {
  const { roles } = Route.useRouteContext();
  const qc = useQueryClient();
  const edit = canEditPrices(roles);
  const { data: prices = [] } = useQuery(pricesQuery);
  const [dept, setDept] = useState("ALL");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Price | "new" | null>(null);
  const shown = prices.filter(
    (p) =>
      (dept === "ALL" || p.department === dept) &&
      (!search.trim() || p.item_name.toLowerCase().includes(search.trim().toLowerCase())),
  );
  async function toggle(p: Price) {
    const { error } = await supabase
      .from("price_catalog")
      .update({ is_active: !p.is_active })
      .eq("id", p.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["prices"] });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("price_catalog").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["prices"] });
  }
  const stats = DEPARTMENTS.map((d) => {
    const ps = prices
      .filter((p) => p.department === d.name && p.is_active)
      .map((p) => Number(p.unit_price));
    return {
      d,
      count: ps.length,
      min: ps.length ? Math.min(...ps) : 0,
      max: ps.length ? Math.max(...ps) : 0,
    };
  });
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Price catalog & rate cards"
        subtitle={
          edit
            ? "Changing a price affects new sales only — past receipts keep the price they were sold at. Add a new row with a later effective date to schedule a price change."
            : "Read-only for finance. Only admins change prices."
        }
        actions={
          edit && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> New price
            </Button>
          )
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <StatCard
            key={s.d.slug}
            label={s.d.label}
            value={s.count}
            hint={s.count ? `${mwk(s.min)} – ${mwk(s.max)}` : "No items"}
          />
        ))}
      </div>
      <Panel
        bodyClassName="p-0"
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={dept} onValueChange={setDept}>
              <SelectTrigger className="h-9 w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All departments</SelectItem>
                {DEPARTMENT_NAMES.map((d) => (
                  <SelectItem key={d} value={d}>
                    {deptLabel(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="h-9 w-56 pl-8"
                placeholder="Search product"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        }
        title={`${shown.length} prices`}
      >
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow className="text-xs">
                <TableHead>Department</TableHead>
                <TableHead>Product / service</TableHead>
                <TableHead>Day type</TableHead>
                <TableHead>Slot</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Effective</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((p) => (
                <TableRow key={p.id} className={`text-sm ${p.is_active ? "" : "opacity-50"}`}>
                  <TableCell className="text-xs">{deptLabel(p.department)}</TableCell>
                  <TableCell className="font-medium">{p.item_name}</TableCell>
                  <TableCell className="text-xs">{p.day_type}</TableCell>
                  <TableCell className="text-xs">{p.time_slot}</TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={p.unit_price} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {p.category ?? p.pricing_model}
                  </TableCell>
                  <TableCell className="figures text-xs">{fmtDate(p.effective_date)}</TableCell>
                  <TableCell>
                    {edit ? (
                      <Switch
                        checked={p.is_active}
                        onCheckedChange={() => toggle(p)}
                        aria-label="Active"
                      />
                    ) : (
                      <Badge variant={p.is_active ? "success" : "muted"}>
                        {p.is_active ? "Active" : "Off"}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {edit && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          aria-label="Edit"
                          onClick={() => setEditing(p)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <ConfirmDelete what={p.item_name} onConfirm={() => remove(p.id)} />
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {shown.length === 0 && <Empty>No prices match.</Empty>}
        </div>
      </Panel>
      {edit && <PriceDialog editing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PriceDialog({ editing, onClose }: { editing: Price | "new" | null; onClose: () => void }) {
  const qc = useQueryClient();
  const p = editing && editing !== "new" ? editing : null;
  const init = () => ({
    department: p?.department ?? "BEVERAGES",
    item_name: p?.item_name ?? "",
    unit_price: p ? String(p.unit_price) : "",
    day_type: p?.day_type ?? "",
    time_slot: p?.time_slot ?? "",
    category: p?.category ?? "",
    effective_date: p?.effective_date ?? todayISO(),
  });
  const [f, setF] = useState(init);
  const [last, setLast] = useState<typeof editing>(null);
  if (editing !== last) {
    setLast(editing);
    setF(init());
  }
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  async function save() {
    if (!f.item_name || f.unit_price === "") {
      toast.error("Enter a product name and price");
      return;
    }
    const row = {
      department: f.department,
      item_name: f.item_name.trim(),
      unit_price: Number(f.unit_price),
      day_type: f.day_type || null,
      time_slot: f.time_slot || null,
      category: f.category || null,
      effective_date: f.effective_date,
      court_type:
        f.department === "PADEL" && ["COVERED", "OPEN"].includes(f.item_name.trim().toUpperCase())
          ? f.item_name.trim().toUpperCase()
          : null,
    };
    const { error } = p
      ? await supabase.from("price_catalog").update(row).eq("id", p.id)
      : await supabase.from("price_catalog").insert(row);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Price saved");
    qc.invalidateQueries({ queryKey: ["prices"] });
    onClose();
  }
  const NONE = "__none";
  return (
    <Dialog open={editing !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {p ? "Edit price" : "New price"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Department">
            <Select value={f.department} onValueChange={(v) => set({ department: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENT_NAMES.map((d) => (
                  <SelectItem key={d} value={d}>
                    {deptLabel(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Effective from">
            <Input
              type="date"
              value={f.effective_date}
              onChange={(e) => set({ effective_date: e.target.value })}
            />
          </Field>
          <Field label="Product / service" className="col-span-2">
            <Input value={f.item_name} onChange={(e) => set({ item_name: e.target.value })} />
          </Field>
          <Field label="Price (MWK)">
            <Input
              type="number"
              value={f.unit_price}
              onChange={(e) => set({ unit_price: e.target.value })}
            />
          </Field>
          <Field label="Category">
            <Input value={f.category} onChange={(e) => set({ category: e.target.value })} />
          </Field>
          <Field label="Day type (rate card)">
            <Select
              value={f.day_type || NONE}
              onValueChange={(v) => set({ day_type: v === NONE ? "" : v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Any</SelectItem>
                {DAY_TYPES.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Time slot (rate card)">
            <Select
              value={f.time_slot || NONE}
              onValueChange={(v) => set({ time_slot: v === NONE ? "" : v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Any</SelectItem>
                {TIME_SLOTS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
