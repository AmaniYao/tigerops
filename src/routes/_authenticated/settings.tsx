import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { configQuery } from "@/lib/queries";
import { addMonths, monthLabel, monthStart, todayISO } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings")({
  beforeLoad: ({ context }) => requireArea(context.roles, "settings"),
  head: () => ({ meta: [{ title: "Settings — TSOMS" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const { data: config } = useQuery(configQuery);
  const [c, setC] = useState<Record<string, string>>({});
  useEffect(() => {
    if (config)
      setC({
        opening_float: String(config.opening_float),
        low_stock_threshold: String(config.low_stock_threshold),
        grace_days: String(config.grace_days),
        high_priority_days: String(config.high_priority_days),
        company_phone: config.company_phone ?? "",
        reminder_template: config.reminder_template,
        default_sales_target: String(config.default_sales_target),
        default_expense_budget: String(config.default_expense_budget),
      });
  }, [config]);
  const { data: months = [] } = useQuery({
    queryKey: ["month-settings", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("*")
        .order("reporting_month", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  async function saveConfig() {
    const { error } = await supabase.from("app_config").upsert({
      id: 1,
      opening_float: Number(c["opening_float"]) || 0,
      low_stock_threshold: Number(c["low_stock_threshold"]) || 0,
      grace_days: Number(c["grace_days"]) || 0,
      high_priority_days: Number(c["high_priority_days"]) || 0,
      company_phone: c["company_phone"] || null,
      reminder_template: c["reminder_template"] ?? "",
      default_sales_target: Number(c["default_sales_target"]) || 0,
      default_expense_budget: Number(c["default_expense_budget"]) || 0,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Settings saved");
    qc.invalidateQueries({ queryKey: ["app-config"] });
  }
  async function addMonth() {
    const next = months[0] ? addMonths(months[0].reporting_month, 1) : monthStart(todayISO());
    const { error } = await supabase.from("system_settings").insert({
      reporting_month: next,
      monthly_sales_target: Number(c["default_sales_target"]) || 0,
      monthly_expense_budget: Number(c["default_expense_budget"]) || 0,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["month-settings"] });
  }
  async function saveMonth(
    id: string,
    patch: { monthly_sales_target?: number; monthly_expense_budget?: number },
  ) {
    const { error } = await supabase.from("system_settings").update(patch).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Saved");
    qc.invalidateQueries({ queryKey: ["month-settings"] });
  }
  const F = (k: string, label: string, type = "number") => (
    <Field label={label}>
      <Input
        type={type}
        value={c[k] ?? ""}
        onChange={(e) => setC((o) => ({ ...o, [k]: e.target.value }))}
      />
    </Field>
  );
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Settings"
        subtitle="Targets, budgets and the numbers the app uses for float, stock and reminders."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Monthly sales targets & expense budgets"
          actions={
            <Button size="sm" variant="outline" onClick={addMonth}>
              Add next month
            </Button>
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Month</TableHead>
                <TableHead>Sales target</TableHead>
                <TableHead>Expense budget</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{monthLabel(m.reporting_month)}</TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      className="h-8"
                      defaultValue={m.monthly_sales_target}
                      onBlur={(e) =>
                        Number(e.target.value) !== Number(m.monthly_sales_target) &&
                        saveMonth(m.id, { monthly_sales_target: Number(e.target.value) })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      className="h-8"
                      defaultValue={m.monthly_expense_budget}
                      onBlur={(e) =>
                        Number(e.target.value) !== Number(m.monthly_expense_budget) &&
                        saveMonth(m.id, { monthly_expense_budget: Number(e.target.value) })
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">
            Changes save when you leave the box. Months without a row use the defaults on the right.
          </p>
        </Panel>
        <Panel title="General">
          <div className="grid gap-3 sm:grid-cols-2">
            {F("default_sales_target", "Default monthly sales target (MWK)")}
            {F("default_expense_budget", "Default monthly expense budget (MWK)")}
            {F("opening_float", "Opening float balance (MWK)")}
            {F("low_stock_threshold", "Low stock threshold (units)")}
            {F("grace_days", "Reminder grace period (days)")}
            {F("high_priority_days", "High priority after (days)")}
            {F("company_phone", "Company phone / WhatsApp", "text")}
          </div>
          <Field
            label="Reminder message — use {Customer}, {Amount}, {Date}, {Days}"
            className="mt-3"
          >
            <Textarea
              rows={3}
              value={c["reminder_template"] ?? ""}
              onChange={(e) => setC((o) => ({ ...o, reminder_template: e.target.value }))}
            />
          </Field>
          <Button className="mt-4" onClick={saveConfig}>
            Save settings
          </Button>
        </Panel>
      </div>
    </div>
  );
}
