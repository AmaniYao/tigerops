import type { AppRole } from "./roles";

/** Reviewer roles retain their existing view, even when also assigned staff. */
export function staffSalesOnly(roles: AppRole[]): boolean {
  return roles.includes("staff") && !roles.some((role) =>
    role === "admin" || role === "finance" || role === "director",
  );
}

export function recentSalesStart(now: Date): string {
  return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
}

export function canEditDepartmentSale(roles: AppRole[]): boolean {
  return roles.includes("admin") || roles.includes("finance");
}