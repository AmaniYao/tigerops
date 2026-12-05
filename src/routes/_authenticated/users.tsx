import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import { PageHeader, Panel } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { ROLE_LABEL, type AppRole } from "@/lib/roles";
import { fmtDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/users")({
  beforeLoad: ({ context }) => requireArea(context.roles, "users"),
  head: () => ({ meta: [{ title: "Users & roles — TSOMS" }] }),
  component: UsersPage,
});

const ROLE_HELP: Record<AppRole, string> = {
  staff:
    "Enters sales, stock, expenses, float and customers. Cannot delete or see debts, payments or reports.",
  finance:
    "Sees all sales and reports; manages payments, debtor ledger and reminders. Cannot change prices or users.",
  admin: "Full access including prices, settings, users and data import.",
  director:
    "Directors can access Dashboard, Department Sales, Customers, Payments Log, Debtor Ledger, and Reports. Directors cannot access Debt Reminders, Stock, Expenditures, Float/Petty Cash, Advance Liability, Administration modules, Performance Against Target, or Monthly Trend analytics.",
};

function UsersPage() {
  const { me } = Route.useRouteContext();
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const [{ data: profiles, error }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at"),
        supabase.from("user_roles").select("*"),
      ]);
      if (error) throw error;
      return (profiles ?? []).map((p) => ({
        ...p,
        role: (roles ?? []).find((r) => r.user_id === p.id)?.role as AppRole | undefined,
      }));
    },
  });
  async function setRole(userId: string, role: string) {
    if (userId === me.userId && role !== "admin") {
      toast.error("You can't remove your own admin role");
      return;
    }
    const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (delErr) {
      toast.error(delErr.message);
      return;
    }
    if (role !== "none") {
      const { error } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role: role as AppRole });
      if (error) {
        toast.error(error.message);
        return;
      }
    }
    toast.success("Role updated");
    qc.invalidateQueries({ queryKey: ["users"] });
  }
  async function setActive(userId: string, active: boolean) {
    if (userId === me.userId) {
      toast.error("You can't pause your own account");
      return;
    }
    const { error } = await supabase
      .from("profiles")
      .update({ is_active: active })
      .eq("id", userId);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["users"] });
  }
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Users & roles"
        subtitle="New sign-ups wait here without access until you give them a role."
      />
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {(["staff", "finance", "director", "admin"] as AppRole[]).map((r) => (
          <div key={r} className="rounded-lg border bg-card p-4 shadow-card">
            <div className="font-display font-bold">{ROLE_LABEL[r]}</div>
            <p className="mt-1 text-xs text-muted-foreground">{ROLE_HELP[r]}</p>
          </div>
        ))}
      </div>
      <Panel bodyClassName="p-0">
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Active</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">
                  {u.full_name}
                  {u.id === me.userId && (
                    <Badge variant="muted" className="ml-2">
                      You
                    </Badge>
                  )}
                  {!u.role && (
                    <Badge variant="warning" className="ml-2">
                      Waiting
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm">{u.email}</TableCell>
                <TableCell className="figures text-xs">{fmtDate(u.created_at)}</TableCell>
                <TableCell>
                  <Select value={u.role ?? "none"} onValueChange={(v) => setRole(u.id, v)}>
                    <SelectTrigger className="h-8 w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No access</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="finance">Finance</SelectItem>
                      <SelectItem value="director">Director</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Switch
                    checked={u.is_active}
                    onCheckedChange={(v) => setActive(u.id, v)}
                    aria-label="Active"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </div>
  );
}
