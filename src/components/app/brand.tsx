import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="relative h-9 w-9 overflow-hidden rounded-md tiger-stripe ring-1 ring-primary/40">
        <span className="absolute inset-[3px] flex items-center justify-center rounded-[4px] bg-ink font-display text-sm font-extrabold text-primary">
          TS
        </span>
      </div>
      <div className="leading-none">
        <div className="font-display text-base font-extrabold tracking-wide">TSOMS</div>
        <div className="text-[10px] uppercase tracking-[0.18em] opacity-70">Tiger Sports</div>
      </div>
    </div>
  );
}
