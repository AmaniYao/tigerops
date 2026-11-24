import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { PackagePlus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { Empty, Field, Money, PageHeader, Panel, StatCard } from "@/components/app/ui-kit";
import { ItemPicker } from "@/components/app/item-picker";
import { insertEntry } from "@/components/app/entry-table";
import { requireArea } from "@/lib/session";
import { configQuery, pricesQuery } from "@/lib/queries";
import { fetchAll } from "@/lib/fetch-all";
import { DEPARTMENT_NAMES, deptLabel } from "@/lib/departments";
import { uniqueItems } from "@/lib/pricing";
import { mwkShort, num, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/stock")({
  beforeLoad: ({ context }) => requireArea(context.roles, "stock"),
  head: () => ({ meta: [{ title: "Stock control — TSOMS" }] }),
  component: StockPage,
});

function StockPage() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<{ department: string; product: string } | null>(null);
  const { data: config } = useQuery(configQuery);
  const low = Number(config?.low_stock_threshold ?? 10);
  const { data: levels = [] } = useQuery({
    queryKey: ["report", "stock"],
    queryFn: () =>
      fetchAll((f, t) =>
        supabase.from("stock_levels").select("*").order("department").order("product").range(f, t),
      ),
  });
  const status = (r: number) => (r <= 0 ? "OUT OF STOCK" : r <= low ? "LOW" : "OK");
  const shown = levels.filter(
    (l) => !search.trim() || (l.product ?? "").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const totals = useMemo(
    () => ({
      value: levels.reduce((a, l) => a + Math.max(0, Number(l.stock_value)), 0),
      out: levels.filter((l) => Number(l.remaining) <= 0).length,
      low: levels.filter((l) => Number(l.remaining) > 0 && Number(l.remaining) <= low).length,
    }),
    [levels, low],
  );
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Stock control"
        subtitle={`Opening stock + purchases − sold (taken from sales). Items at or below ${low} units are flagged low.`}
        actions={
          <Button
            onClick={() => {
              setPreset(null);
              setOpen(true);
            }}
          >
            <PackagePlus /> Add stock
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="ink" label="Products tracked" value={levels.length} />
        <StatCard
          label="Stock value"
          value={mwkShort(totals.value)}
          hint="Remaining × unit price"
        />
        <StatCard tone="primary" label="Low stock" value={totals.low} />
        <StatCard
          tone="danger"
          label="Out of stock"
          value={totals.out}
          hint="Record purchases to correct"
        />
      </div>
      <Panel
        bodyClassName="p-0"
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 w-60 pl-8"
              placeholder="Search product"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
        title="Stock levels"
      >
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow className="text-xs">
                <TableHead>Department</TableHead>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="text-right">Opening</TableHead>
                <TableHead className="text-right">Stock in</TableHead>
                <TableHead className="text-right">Sold</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((l) => {
                const st = status(Number(l.remaining));
                return (
                  <TableRow key={`${l.department}-${l.product}`} className="text-sm">
                    <TableCell className="text-xs">{deptLabel(l.department ?? "")}</TableCell>
                    <TableCell className="font-medium">{l.product}</TableCell>
                    <TableCell className="text-right">
                      <Money value={l.unit_price} />
                    </TableCell>
                    <TableCell className="text-right figures">{num(l.opening_stock)}</TableCell>
                    <TableCell className="text-right figures">{num(l.stock_in)}</TableCell>
                    <TableCell className="text-right figures">{num(l.sold)}</TableCell>
                    <TableCell className="text-right figures font-semibold">
                      {num(l.remaining)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={l.stock_value} />
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={st === "OK" ? "success" : st === "LOW" ? "warning" : "danger"}
                      >
                        {st}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setPreset({ department: l.department ?? "", product: l.product ?? "" });
                          setOpen(true);
                        }}
                      >
                        + In
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {shown.length === 0 && <Empty>No stock items yet.</Empty>}
        </div>
      </Panel>
      <StockDialog open={open} onOpenChange={setOpen} preset={preset} />
    </div>
  );
}

function StockDialog({
  open,
  onOpenChange,
  preset,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  preset: { department: string; product: string } | null;
}) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery(pricesQuery);
  const [dept, setDept] = useState("BEVERAGES");
  const [product, setProduct] = useState("");
  const [kind, setKind] = useState<"PURCHASE" | "OPENING">("PURCHASE");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [date, setDate] = useState(todayISO());
  const [last, setLast] = useState<typeof preset | undefined>(undefined);
  if (open && last !== preset) {
    setLast(preset);
    if (preset) {
      setDept(preset.department);
      setProduct(preset.product);
    }
  }
  async function save() {
    if (!product || !Number(qty)) {
      toast.error("Choose a product and quantity");
      return;
    }
    const ok = await insertEntry({
      entry_type: "stock_movement",
      entry_date: date,
      department: dept,
      category: kind,
      item_or_desc: product,
      qty: Number(qty),
      unit_cost: Number(cost) || null,
    });
    if (!ok) return;
    toast.success(`${qty} × ${product} added`);
    qc.invalidateQueries({ queryKey: ["report", "stock"] });
    setQty("");
    setCost("");
    onOpenChange(false);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setLast(undefined);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Add stock</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Department">
            <Select
              value={dept}
              onValueChange={(v) => {
                setDept(v);
                setProduct("");
              }}
            >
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
          <Field label="Type">
            <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PURCHASE">Stock in (purchase)</SelectItem>
                <SelectItem value="OPENING">Opening stock count</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Product" className="col-span-2">
            <ItemPicker items={uniqueItems(catalog, dept)} value={product} onChange={setProduct} />
          </Field>
          <Field label="Quantity">
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Field label="Unit cost (optional)">
            <Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} />
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
