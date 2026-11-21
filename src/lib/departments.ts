export const DEPARTMENTS = [
  { slug: "food", name: "FOOD", label: "Food", rateCard: false },
  { slug: "beverages", name: "BEVERAGES", label: "Beverages", rateCard: false },
  { slug: "coffee", name: "COFFEE AND ICECREAM", label: "Coffee & Ice Cream", rateCard: false },
  { slug: "pool", name: "POOL & PILLOW, SWIM", label: "Pool, Pillow & Swim", rateCard: true },
  { slug: "padel", name: "PADEL", label: "Padel", rateCard: true },
  { slug: "multipurpose", name: "MULTIPURPOSE", label: "Multipurpose", rateCard: true },
] as const;

export type Department = (typeof DEPARTMENTS)[number];
export type DepartmentName = Department["name"];
export type DepartmentSlug = Department["slug"];

export const DEPARTMENT_NAMES = DEPARTMENTS.map((d) => d.name) as DepartmentName[];

export function deptBySlug(slug: string): Department | undefined {
  return DEPARTMENTS.find((d) => d.slug === slug);
}
export function deptByName(name: string): Department | undefined {
  return DEPARTMENTS.find((d) => d.name === name);
}
export function deptLabel(name: string): string {
  return deptByName(name)?.label ?? name;
}

export const DAY_TYPES = ["Weekday", "Weekend", "Sunday Family", "Promo", "Camp"] as const;
export const TIME_SLOTS = ["DAY", "EVENING"] as const;
export const PAYMENT_METHODS = ["Cash", "Airtel", "Bank"] as const;
