import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Boxes,
  CalendarClock,
  Coffee,
  FileSpreadsheet,
  GlassWater,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Tags,
  Upload,
  Users,
  UserSquare2,
  Utensils,
  Waves,
  Wallet,
  Dumbbell,
  Trophy,
  BookOpen,
  PiggyBank,
  ClipboardCheck,
  PieChart,
  LineChart,
  FilePenLine,
  History,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { BrandMark } from "./brand";
import { canAccess, canPrint, ROLE_LABEL, type AppRole, type Area } from "@/lib/roles";
import type { Me } from "@/lib/session";
import { cn } from "@/lib/utils";

type NavItem = {
  label: string;
  to: string;
  params?: Record<string, string>;
  icon: typeof LayoutDashboard;
  area: Area;
};

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", to: "/dashboard", icon: LayoutDashboard, area: "dashboard" }],
  },
  {
    title: "Department sales",
    items: [
      {
        label: "Food",
        to: "/sales/$dept",
        params: { dept: "food" },
        icon: Utensils,
        area: "sales",
      },
      {
        label: "Beverages",
        to: "/sales/$dept",
        params: { dept: "beverages" },
        icon: GlassWater,
        area: "sales",
      },
      {
        label: "Coffee & Ice Cream",
        to: "/sales/$dept",
        params: { dept: "coffee" },
        icon: Coffee,
        area: "sales",
      },
      {
        label: "Pool, Pillow & Swim",
        to: "/sales/$dept",
        params: { dept: "pool" },
        icon: Waves,
        area: "sales",
      },
      {
        label: "Padel",
        to: "/sales/$dept",
        params: { dept: "padel" },
        icon: Trophy,
        area: "sales",
      },
      {
        label: "Multipurpose",
        to: "/sales/$dept",
        params: { dept: "multipurpose" },
        icon: Dumbbell,
        area: "sales",
      },
      { label: "Edit requests", to: "/edit-requests", icon: FilePenLine, area: "editRequests" },
    ],
  },
  {
    title: "Customers & debt",
    items: [
      { label: "Customers", to: "/customers", icon: UserSquare2, area: "customers" },
      { label: "Payments log", to: "/payments", icon: HandCoins, area: "payments" },
      { label: "Debtor ledger", to: "/debtors", icon: BookOpen, area: "debtors" },
      { label: "Debt reminders", to: "/reminders", icon: CalendarClock, area: "reminders" },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Stock", to: "/stock", icon: Boxes, area: "stock" },
      { label: "Expenditures", to: "/expenses", icon: Receipt, area: "expenses" },
      { label: "Float / petty cash", to: "/float", icon: Wallet, area: "float" },
      { label: "Advance liability", to: "/advances", icon: PiggyBank, area: "advances" },
    ],
  },
  {
    title: "Reports",
    items: [
      { label: "Summary & control", to: "/reports/summary", icon: ClipboardCheck, area: "reports" },
      { label: "Monthly report", to: "/reports/monthly", icon: FileSpreadsheet, area: "reports" },
      { label: "Executive summary", to: "/reports/executive", icon: LineChart, area: "reports" },
      { label: "Customer revenue", to: "/reports/customers", icon: PieChart, area: "reports" },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Price catalog", to: "/prices", icon: Tags, area: "prices" },
      { label: "Settings", to: "/settings", icon: Settings, area: "settings" },
      { label: "Users & roles", to: "/users", icon: Users, area: "users" },
      { label: "Audit trail", to: "/audit-trail", icon: History, area: "auditTrail" },
      { label: "Import data", to: "/import", icon: Upload, area: "import" },
    ],
  },
];

function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

function SideNav({
  roles,
  pendingCount,
  onNavigate,
}: {
  roles: AppRole[];
  pendingCount: number;
  onNavigate?: (() => void) | undefined;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
      {NAV.map((group) => {
        const items = group.items.filter((i) => canAccess(roles, i.area));
        if (items.length === 0) return null;
        return (
          <div key={group.title}>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/45">
              {group.title}
            </div>
            <ul className="space-y-0.5">
              {items.map((item) => {
                const href = item.params
                  ? item.to.replace("$dept", item.params["dept"] ?? "")
                  : item.to;
                const active = path === href;
                return (
                  <li key={href}>
                    <Link
                      to={item.to}
                      params={item.params as never}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                        active
                          ? "bg-sidebar-primary font-medium text-sidebar-primary-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {item.area === "editRequests" && !roles.includes("admin") ? "My requests" : item.label}
                      {item.area === "editRequests" && roles.includes("admin") && pendingCount > 0 && (
                        <Badge variant="warning" className="ml-auto px-1.5">{pendingCount}</Badge>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function UserBox({ me, roles }: { me: Me; roles: AppRole[] }) {
  const signOut = useSignOut();
  return (
    <div className="border-t border-sidebar-border p-3">
      <div className="flex items-center gap-2 rounded-md px-2 py-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-accent font-display text-xs font-bold text-sidebar-primary">
          {(me.fullName || me.email).slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-sidebar-accent-foreground">
            {me.fullName}
          </div>
          <div className="truncate text-[11px] text-sidebar-foreground/60">
            {roles.map((r) => ROLE_LABEL[r]).join(" · ")}
          </div>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={signOut}
          aria-label="Sign out"
        >
          <LogOut />
        </Button>
      </div>
    </div>
  );
}

export function AppShell({
  me,
  roles,
  children,
}: {
  me: Me;
  roles: AppRole[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { data: pendingCount = 0 } = useQuery({
    queryKey: ["sale-edit-requests", "pending-count"],
    enabled: roles.includes("admin"),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("sale_edit_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "PENDING");
      if (error) throw error;
      return count ?? 0;
    },
  });
  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="h-1.5 tiger-stripe" />
      <div className="px-5 py-5 text-sidebar-accent-foreground">
        <BrandMark />
      </div>
      <SideNav roles={roles} pendingCount={pendingCount} onNavigate={onNavigate} />
      <UserBox me={me} roles={roles} />
    </div>
  );
  return (
    <div className={cn("min-h-screen", canPrint(roles) ? "print-allowed" : "print-blocked")}>
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar()}</aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 border-none p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {sidebar(() => setOpen(false))}
        </SheetContent>
      </Sheet>
      <div className="app-content lg:pl-64">
        <div className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:hidden">
          <Button size="icon" variant="ghost" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <BrandMark />
        </div>
        <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}

export function PendingAccess({ me }: { me: Me }) {
  const signOut = useSignOut();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md overflow-hidden rounded-xl border bg-card shadow-card">
        <div className="h-2 tiger-stripe" />
        <div className="p-8">
          <BarChart3 className="mb-4 h-8 w-8 text-primary" />
          <h1 className="font-display text-2xl font-bold">Waiting for access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You're signed in as <span className="font-medium text-foreground">{me.email}</span>
            {me.isActive ? "" : " (account paused)"}. Ask an admin to give you the Staff, Finance, Director or
            Admin role, then refresh this page.
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={() => window.location.reload()}>Refresh</Button>
            <Button variant="outline" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
