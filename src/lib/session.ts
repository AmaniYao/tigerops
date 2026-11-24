import { queryOptions } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { canAccess, type AppRole, type Area } from "./roles";

export interface Me {
  userId: string;
  email: string;
  fullName: string;
  isActive: boolean;
  roles: AppRole[];
}

export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  staleTime: 60_000,
  queryFn: async (): Promise<Me | null> => {
    const { data: u } = await supabase.auth.getUser();
    const user = u.user;
    if (!user) return null;
    const [{ data: profile }, { data: roles }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, email, is_active")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    return {
      userId: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName: profile?.full_name ?? user.email ?? "",
      isActive: profile?.is_active ?? true,
      roles: (roles ?? []).map((r) => r.role as AppRole),
    };
  },
});

/** Route guard: sends users without access to their home page. */
export function requireArea(roles: AppRole[], area: Area) {
  if (!canAccess(roles, area)) {
    if (canAccess(roles, "dashboard")) throw redirect({ to: "/dashboard" });
    throw redirect({ to: "/sales/$dept", params: { dept: "food" } });
  }
}
