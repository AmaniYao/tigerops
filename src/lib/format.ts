const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function mwk(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "MWK 0";
  const s = nf.format(Math.abs(n));
  return n < 0 ? `(MWK ${s})` : `MWK ${s}`;
}
/** Compact money for charts and tight cards: MWK 1.2M */
export function mwkShort(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1_000_000_000) return `${sign}MWK ${nf2.format(a / 1_000_000_000)}B`;
  if (a >= 1_000_000) return `${sign}MWK ${nf2.format(a / 1_000_000)}M`;
  if (a >= 1_000) return `${sign}MWK ${nf.format(a / 1_000)}K`;
  return `${sign}MWK ${nf.format(a)}`;
}
export function num(value: number | string | null | undefined): string {
  return nf2.format(Number(value ?? 0));
}
export function pct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
/** All app dates use Malawi time. */
export const APP_TIME_ZONE = "Africa/Blantyre";
const isoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** YYYY-MM-DD for the given moment in Malawi time. */
export function malawiDateISO(d: Date = new Date()): string {
  return isoDay.format(d);
}
export function todayISO(): string {
  return malawiDateISO();
}
export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}
export function monthEnd(iso: string): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}
export function addMonths(iso: string, n: number): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}
export function monthLabel(iso: string, short = false): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", {
    month: short ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function upperName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toUpperCase();
}
export function nameKey(name: string): string {
  return name.replace(/[.\s]/g, "").toUpperCase();
}
