import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { addMonths, monthLabel, mwk } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "primary" | "danger" | "success" | "ink";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-4 shadow-card",
        tone === "default" && "bg-card",
        tone === "primary" && "border-primary/40 bg-accent",
        tone === "danger" && "border-destructive/30 bg-destructive/5",
        tone === "success" && "border-success/30 bg-success/5",
        tone === "ink" && "border-ink bg-ink text-ink-foreground",
        className,
      )}
    >
      <div
        className={cn(
          "text-[11px] font-semibold uppercase tracking-[0.14em]",
          tone === "ink" ? "text-ink-foreground/60" : "text-muted-foreground",
        )}
      >
        {label}
      </div>
      <div className="mt-1.5 figures text-xl font-semibold md:text-2xl">{value}</div>
      {hint && (
        <div
          className={cn(
            "mt-1 text-xs",
            tone === "ink" ? "text-ink-foreground/60" : "text-muted-foreground",
          )}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-lg border bg-card shadow-card", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          {title && (
            <h2 className="font-display text-sm font-bold uppercase tracking-wider">{title}</h2>
          )}
          {actions}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Money({
  value,
  className,
  muteZero = true,
}: {
  value: number | string | null | undefined;
  className?: string;
  muteZero?: boolean;
}) {
  const n = Number(value ?? 0);
  return (
    <span
      className={cn(
        "figures whitespace-nowrap",
        n === 0 && muteZero && "text-muted-foreground",
        n < 0 && "text-destructive",
        className,
      )}
    >
      {n === 0 && muteZero ? "–" : mwk(n).replace("MWK ", "")}
    </span>
  );
}

export function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-md border bg-card p-0.5">
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={() => onChange(addMonths(value, -1))}
        aria-label="Previous month"
      >
        <ChevronLeft />
      </Button>
      <div className="relative">
        <span className="pointer-events-none block min-w-32 px-2 text-center text-sm font-medium">
          {monthLabel(value)}
        </span>
        <input
          type="month"
          aria-label="Choose month"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={value.slice(0, 7)}
          onChange={(e) => e.target.value && onChange(`${e.target.value}-01`)}
        />
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={() => onChange(addMonths(value, 1))}
        aria-label="Next month"
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

export function DateRange({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (s: string, e: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        type="date"
        className="h-9 w-40"
        value={start}
        onChange={(e) => onChange(e.target.value, end)}
        aria-label="From"
      />
      <span className="text-muted-foreground">→</span>
      <Input
        type="date"
        className="h-9 w-40"
        value={end}
        onChange={(e) => onChange(start, e.target.value)}
        aria-label="To"
      />
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-2 px-1 pt-3 text-xs text-muted-foreground">
      <span>
        {total === 0
          ? "No rows"
          : `${page * pageSize + 1}–${Math.min(total, (page + 1) * pageSize)} of ${total.toLocaleString()}`}
      </span>
      <div className="flex gap-1">
        <Button size="sm" variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export function ConfirmDelete({
  onConfirm,
  what = "this record",
}: {
  onConfirm: () => void;
  what?: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          aria-label="Delete"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {what}?</AlertDialogTitle>
          <AlertDialogDescription>
            This can't be undone. Reports and balances update straight away.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={onConfirm}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-sm text-muted-foreground">{children}</div>;
}

export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
