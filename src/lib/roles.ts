export type AppRole = "admin" | "finance" | "staff" | "director";

export type Area =
  | "dashboard"
  | "sales"
  | "editRequests"
  | "auditTrail"
  | "customers"
  | "payments"
  | "debtors"
  | "reminders"
  | "expenses"
  | "float"
  | "stock"
  | "advances"
  | "reports"
  | "prices"
  | "settings"
  | "users"
  | "import";

const ALL: AppRole[] = ["admin", "finance", "staff"];
const FIN: AppRole[] = ["admin", "finance"];
const ADMIN: AppRole[] = ["admin"];
const REVIEW: AppRole[] = ["admin", "finance", "director"];
const SALES_READ: AppRole[] = [...ALL, "director"];

/** Who may open each area of the app. Mirrors the database security rules. */
export const AREA_ACCESS: Record<Area, AppRole[]> = {
  dashboard: REVIEW,
  sales: SALES_READ,
  editRequests: ["admin", "staff"],
  auditTrail: ADMIN,
  customers: SALES_READ,
  payments: REVIEW,
  debtors: REVIEW,
  reminders: ADMIN,
  expenses: FIN,
  float: FIN,
  stock: FIN,
  advances: FIN,
  reports: REVIEW,
  prices: FIN,
  settings: ADMIN,
  users: ADMIN,
  import: ADMIN,
};

export function canAccess(roles: AppRole[], area: Area): boolean {
  return roles.some((r) => AREA_ACCESS[area].includes(r));
}

export const isAdmin = (roles: AppRole[]) => roles.includes("admin");
/** Only admins delete sales, payments or expense records. */
export const canDeleteRecords = (roles: AppRole[]) => isAdmin(roles);
/** Staff and admins record sales; finance reviews them. */
export const canEnterSales = (roles: AppRole[]) =>
  roles.includes("admin") || roles.includes("staff");
export const canEditPrices = (roles: AppRole[]) => isAdmin(roles);
export const canRecordPayments = (roles: AppRole[]) => isAdmin(roles);
export const canEditCustomers = (roles: AppRole[]) => isAdmin(roles);
export const canPrint = (roles: AppRole[]) => roles.some((r) => FIN.includes(r));
export const canSeeSalesSummary = (roles: AppRole[]) => roles.some((r) => REVIEW.includes(r));
export const canSeeDashboardPerformance = (roles: AppRole[]) => roles.some((r) => FIN.includes(r));
export const canAddCustomers = (roles: AppRole[]) =>
  roles.includes("admin") || roles.includes("staff");

export function homePath(roles: AppRole[]): "/dashboard" | "/sales/$dept" {
  return canAccess(roles, "dashboard") ? "/dashboard" : "/sales/$dept";
}

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  finance: "Finance",
  staff: "Staff",
  director: "Director",
};
