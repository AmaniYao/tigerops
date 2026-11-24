import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Papa from "papaparse";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
import { Field, PageHeader, Panel } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { IMPORT_TARGETS, mapRow, normHeader, type ImportTarget } from "@/lib/csv-import";

export const Route = createFileRoute("/_authenticated/import")({
  beforeLoad: ({ context }) => requireArea(context.roles, "import"),
  head: () => ({ meta: [{ title: "Import data — TSOMS" }] }),
  component: ImportPage,
});

function ImportPage() {
  const qc = useQueryClient();
  const [target, setTarget] = useState<ImportTarget>("sales_transactions");
  const [fileName, setFileName] = useState("");
  const [good, setGood] = useState<Record<string, unknown>[]>([]);
  const [bad, setBad] = useState<{ line: number; error: string }[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const def = IMPORT_TARGETS.find((x) => x.value === target)!;

  function onFile(file: File) {
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: normHeader,
      complete: (res) => {
        const ok: Record<string, unknown>[] = [];
        const errs: { line: number; error: string }[] = [];
        res.data.forEach((r, i) => {
          const m = mapRow(target, r);
          if (m.row) ok.push(m.row);
          else errs.push({ line: i + 2, error: m.error ?? "invalid" });
        });
        setGood(ok);
        setBad(errs);
      },
    });
  }
  function template() {
    const blob = new Blob([def.columns.join(",") + "\n"], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tsoms-${target}-template.csv`;
    a.click();
  }
  async function run() {
    setProgress(0);
    let done = 0;
    for (let i = 0; i < good.length; i += 500) {
      const chunk = good.slice(i, i + 500);
      const q =
        target === "customers"
          ? supabase
              .from("customers")
              .upsert(chunk as never, { onConflict: "customer_name", ignoreDuplicates: true })
          : supabase.from(target).insert(chunk as never);
      const { error } = await q;
      if (error) {
        toast.error(`Stopped after ${done} rows: ${error.message}`);
        setProgress(null);
        return;
      }
      done += chunk.length;
      setProgress((done / good.length) * 100);
    }
    toast.success(`${done} rows imported into ${def.label}`);
    qc.invalidateQueries();
    setGood([]);
    setBad([]);
    setFileName("");
    setProgress(null);
  }
  const preview = good.slice(0, 8);
  const cols = preview[0] ? Object.keys(preview[0]) : [];
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Import data from CSV"
        subtitle="Bring more spreadsheet history in without retyping. Save a sheet as CSV, match the template headers, check the preview, then import. Imports add rows — they never overwrite existing records."
      />
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Panel title="1 · Choose & upload">
          <div className="space-y-4">
            <Field label="What are you importing?">
              <Select
                value={target}
                onValueChange={(v) => {
                  setTarget(v as ImportTarget);
                  setGood([]);
                  setBad([]);
                  setFileName("");
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {IMPORT_TARGETS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="rounded-md bg-muted p-3 text-xs">
              <div className="mb-1 font-semibold">Columns</div>
              <div className="flex flex-wrap gap-1">
                {def.columns.map((c) => (
                  <Badge key={c} variant={def.required.includes(c) ? "default" : "outline"}>
                    {c}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 text-muted-foreground">
                Highlighted = required. Dates as 2026-08-01 or 01/08/2026. Departments: FOOD,
                BEVERAGES, COFFEE AND ICECREAM, POOL &amp; PILLOW, SWIM, PADEL, MULTIPURPOSE.
              </p>
            </div>
            <Button variant="outline" className="w-full" onClick={template}>
              <Download /> Download template
            </Button>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm hover:bg-muted/60">
              <Upload className="h-6 w-6 text-primary" />
              <span>{fileName || "Choose a CSV file"}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
              />
            </label>
          </div>
        </Panel>
        <Panel
          title="2 · Check & import"
          actions={
            good.length > 0 && (
              <Button disabled={progress !== null} onClick={run}>
                Import {good.length} rows
              </Button>
            )
          }
        >
          {progress !== null && <Progress value={progress} className="mb-4" />}
          {!fileName ? (
            <p className="text-sm text-muted-foreground">Upload a file to see a preview.</p>
          ) : (
            <>
              <div className="mb-3 flex gap-2 text-sm">
                <Badge variant="success">{good.length} ready</Badge>
                {bad.length > 0 && <Badge variant="danger">{bad.length} skipped</Badge>}
              </div>
              {preview.length > 0 && (
                <div className="overflow-x-auto rounded border">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        {cols.map((c) => (
                          <TableHead key={c}>{c}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.map((r, i) => (
                        <TableRow key={i} className="text-xs">
                          {cols.map((c) => (
                            <TableCell key={c} className="whitespace-nowrap">
                              {String(r[c] ?? "")}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {bad.length > 0 && (
                <div className="mt-4 max-h-48 overflow-auto rounded border border-destructive/30 bg-destructive/5 p-3 text-xs">
                  {bad.slice(0, 100).map((b) => (
                    <div key={b.line}>
                      Line {b.line}: {b.error}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
