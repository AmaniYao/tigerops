import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Empty, Field, PageHeader, Panel } from "@/components/app/ui-kit";
import { requireArea } from "@/lib/session";
import { recorderSavedAt } from "@/lib/sales-recorders";
import { auditChanges, auditLabel, auditValue, type AuditFilters } from "@/lib/audit-trail";
import { auditTrailQueryOptions } from "@/lib/audit-trail-queries";

export const Route = createFileRoute("/_authenticated/audit-trail")({
  validateSearch: (search: Record<string, unknown>): AuditFilters => ({
    user: typeof search["user"] === "string" ? search["user"] : "",
    action: typeof search["action"] === "string" ? search["action"] : "",
    from: typeof search["from"] === "string" ? search["from"] : "",
    to: typeof search["to"] === "string" ? search["to"] : "",
  }),
  loaderDeps: ({ search }) => search,
  beforeLoad: ({ context }) => requireArea(context.roles, "auditTrail"),
  loader: ({ context, deps }) => context.queryClient.ensureInfiniteQueryData(auditTrailQueryOptions(context.me.userId, deps)),
  head: () => ({ meta: [
    { title: "Audit trail — TSOMS" },
    { name: "description", content: "Admin audit history for Tiger Sports, with recorded changes and approval status." },
    { property: "og:title", content: "Audit trail — TSOMS" },
    { property: "og:description", content: "Admin audit history for Tiger Sports, with recorded changes and approval status." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  pendingComponent: () => <Panel><Empty>Loading audit trail…</Empty></Panel>,
  errorComponent: AuditError,
  notFoundComponent: () => <Panel><Empty>Audit trail not found.</Empty></Panel>,
  component: AuditTrailPage,
});

function AuditError() {
  const router = useRouter();
  return <Panel><Empty>Could not load the audit trail. <Button variant="outline" onClick={() => router.invalidate()}>Try again</Button></Empty></Panel>;
}

function AuditTrailPage() {
  const { me } = Route.useRouteContext();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useSuspenseInfiniteQuery(auditTrailQueryOptions(me.userId, filters));
  const rows = data.pages.flatMap((page) => page.rows);
  const update = (key: keyof AuditFilters, value: string) => navigate({ search: (old) => ({ ...old, [key]: value }), replace: true });
  return (
    <div>
      <PageHeader eyebrow="Administration" title="Audit trail" subtitle="Recorded changes and approval decisions. All times are Malawi time (Africa/Blantyre)." />
      <Panel className="mb-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="User"><Input placeholder="All users — search name" value={filters.user} onChange={(event) => update("user", event.target.value)} /></Field>
          <Field label="Action"><Input placeholder="All actions — e.g. APPROVED" value={filters.action} onChange={(event) => update("action", event.target.value)} /></Field>
          <Field label="From"><Input type="date" value={filters.from} onChange={(event) => update("from", event.target.value)} /></Field>
          <Field label="To"><Input type="date" value={filters.to} onChange={(event) => update("to", event.target.value)} /></Field>
        </div>
      </Panel>
      <Panel bodyClassName="p-0">
        {rows.length === 0 ? <Empty>No audit entries found.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="border-b text-xs text-muted-foreground"><tr>
                {["When / who", "Action", "Record", "Previous → new values", "Approval status"].map((label) => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}
              </tr></thead>
              <tbody>{rows.map((row) => {
                const changes = auditChanges(row.previous_values, row.new_values);
                return <tr key={row.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-4"><div className="whitespace-nowrap">{recorderSavedAt(row.created_at)}</div><div className="mt-1 font-medium">{row.actor_name || "Unknown user"}</div></td>
                  <td className="px-4 py-4">{auditLabel(row.action)}</td>
                  <td className="max-w-48 px-4 py-4"><div className="font-medium">{auditLabel(row.entity_type)}</div><div className="mt-1 break-all text-xs text-muted-foreground">{row.entity_id || "—"}</div></td>
                  <td className="min-w-64 max-w-lg px-4 py-4"><ul className="space-y-1.5 break-words">{changes.map((change) => <li key={change.key}><span className="font-medium">{change.label}: </span><span className="text-muted-foreground">{auditValue(change.key, change.previous)}</span>{" → "}{auditValue(change.key, change.next)}</li>)}</ul>{changes.length === 0 && <span className="text-muted-foreground">No value changes.</span>}</td>
                  <td className="px-4 py-4"><Badge variant={row.approval_status === "APPROVED" ? "success" : row.approval_status === "REJECTED" ? "danger" : row.approval_status === "PENDING" ? "warning" : "secondary"}>{row.approval_status ? auditLabel(row.approval_status) : "—"}</Badge></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
          <span className="text-xs text-muted-foreground">{rows.length} of {data.pages[0]?.total ?? 0} entries</span>
          {hasNextPage && <Button variant="outline" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
        </div>
        {isFetchNextPageError && <p role="alert" className="px-4 pb-3 text-sm text-destructive">Could not load more entries. Please try again.</p>}
      </Panel>
    </div>
  );
}
