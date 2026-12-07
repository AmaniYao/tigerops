import { infiniteQueryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AUDIT_PAGE_SIZE, auditDateBounds, auditSearchPattern, type AuditFilters } from "./audit-trail";

export function auditTrailQueryOptions(userId: string, filters: AuditFilters) {
  return infiniteQueryOptions({
    queryKey: ["audit-trail", userId, filters],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase.from("audit_log").select("*", { count: "exact" });
      if (filters.user.trim()) query = query.ilike("actor_name", auditSearchPattern(filters.user));
      if (filters.action.trim()) query = query.ilike("action", auditSearchPattern(filters.action));
      const { start, end } = auditDateBounds(filters.from, filters.to);
      if (start) query = query.gte("created_at", start);
      if (end) query = query.lt("created_at", end);
      const { data, error, count } = await query
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(pageParam * AUDIT_PAGE_SIZE, (pageParam + 1) * AUDIT_PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0, page: pageParam };
    },
    getNextPageParam: (last) => (last.page + 1) * AUDIT_PAGE_SIZE < last.total ? last.page + 1 : undefined,
  });
}
