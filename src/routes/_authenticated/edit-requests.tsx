import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Empty, PageHeader, Panel } from "@/components/app/ui-kit";
import { isAdmin } from "@/lib/roles";
import { requireArea } from "@/lib/session";
import { recorderSavedAt } from "@/lib/sales-recorders";
import {
  proposedSaleValues,
  requestComparisons,
  requestStatusLabel,
  requestValue,
  type Sale,
} from "@/lib/sale-edit-requests";

export const Route = createFileRoute("/_authenticated/edit-requests")({
  beforeLoad: ({ context }) => requireArea(context.roles, "editRequests"),
  head: () => {
    const title = "Sale edit requests — TSOMS";
    const description = "Staff sale edit requests and admin approvals in the Tiger Sports Commercial Management System.";
    return { meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ] };
  },
  component: EditRequestsPage,
});

type EditRequest = Tables<"sale_edit_requests">;
type AdminEditRequest = EditRequest & { sale: Sale | null };

function StatusBadge({ status }: { status: string }) {
  return <Badge variant={status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : "warning"}>{requestStatusLabel(status)}</Badge>;
}

function EditRequestsPage() {
  const { roles } = Route.useRouteContext();
  return isAdmin(roles) ? <AdminRequests /> : <MyRequests />;
}

function MyRequests() {
  const { me } = Route.useRouteContext();
  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["sale-edit-requests", "mine", me.userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sale_edit_requests")
        .select("*")
        .eq("requested_by", me.userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div>
      <PageHeader eyebrow="Department sales" title="My requests" subtitle="Follow the sale edits you have sent for admin approval. Requests do not change sales by themselves." />
      {requests.length === 0 && !isLoading ? (
        <Panel><Empty>You have not requested any sale edits.</Empty></Panel>
      ) : (
        <div className="space-y-4">
          {requests.map((request) => {
            const proposed = proposedSaleValues(request.proposed_values);
            return (
              <Panel key={request.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{proposed.item_name ?? "Sale edit"}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{proposed.invoice_no ?? "No invoice number"} · Requested {recorderSavedAt(request.created_at)}</div>
                  </div>
                  <StatusBadge status={request.status} />
                </div>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Proposed total: </span>{requestValue("total_net", proposed.total_net)}</div>
                  <div><span className="text-muted-foreground">Proposed customer: </span>{proposed.customer_name_upper || "Walk-in"}</div>
                </div>
                <div className="mt-3 rounded-md bg-muted/50 p-3 text-sm"><span className="font-medium">Your reason: </span>{request.reason}</div>
                <div className="mt-2 rounded-md border p-3 text-sm">
                  <span className="font-medium">Admin note: </span>
                  {request.admin_note || <span className="text-muted-foreground">No note yet.</span>}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AdminRequests() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["sale-edit-requests", "pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sale_edit_requests")
        .select("*, sale:sales_transactions(*)")
        .eq("status", "PENDING")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as AdminEditRequest[];
    },
  });

  async function review(request: AdminEditRequest, action: "APPROVED" | "REJECTED") {
    setBusy(`${request.id}:${action}`);
    try {
      const { data, error } = await supabase.rpc("review_sale_edit_request", {
        p_request_id: request.id,
        p_action: action,
        p_note: notes[request.id]?.trim() || "",
      });
      if (error) throw error;
      toast.success(action === "APPROVED" ? `Request approved — invoice ${data} updated` : "Request rejected");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sale-edit-requests"] }),
        qc.invalidateQueries({ queryKey: ["sales"] }),
        qc.invalidateQueries({ queryKey: ["report"] }),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy("");
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Edit requests" subtitle="Compare each proposed sale change with its current values. Approving updates the sale; rejecting leaves it unchanged." />
      {requests.length === 0 && !isLoading ? (
        <Panel><Empty>No pending edit requests.</Empty></Panel>
      ) : (
        <div className="space-y-5">
          {requests.map((request) => {
            const comparisons = request.sale ? requestComparisons(request.sale, request.proposed_values) : [];
            return (
              <Panel key={request.id} bodyClassName="p-0">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
                  <div>
                    <div className="font-medium">{request.requested_by_name || "Staff member"}</div>
                    <div className="mt-1 text-xs text-muted-foreground">Requested {recorderSavedAt(request.created_at)} · {request.sale?.invoice_no ?? "Sale unavailable"}</div>
                  </div>
                  <StatusBadge status={request.status} />
                </div>
                <div className="px-4 py-3 text-sm"><span className="font-medium">Reason: </span>{request.reason}</div>
                {request.sale ? (
                  <div className="overflow-x-auto px-4">
                    <table className="w-full min-w-[540px] border-collapse text-sm">
                      <thead><tr className="border-y text-left text-xs text-muted-foreground"><th className="py-2 pr-4 font-medium">Field</th><th className="py-2 pr-4 font-medium">Current value</th><th className="py-2 font-medium">Proposed value</th></tr></thead>
                      <tbody>
                        {comparisons.map((row) => (
                          <tr key={row.key} className="border-b last:border-0">
                            <td className="py-2 pr-4 text-muted-foreground">{row.label}</td>
                            <td className="py-2 pr-4">{requestValue(row.key, row.current)}</td>
                            <td className="py-2 font-medium">{requestValue(row.key, row.proposed)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <div className="px-4 pb-3 text-sm text-destructive">The linked sale is unavailable, so this request cannot be approved.</div>}
                <div className="space-y-3 border-t p-4">
                  <Textarea rows={2} placeholder="Optional note for the staff member" value={notes[request.id] ?? ""} onChange={(event) => setNotes((old) => ({ ...old, [request.id]: event.target.value }))} />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="outline" disabled={!!busy} onClick={() => review(request, "REJECTED")}><X />{busy === `${request.id}:REJECTED` ? "Rejecting…" : "Reject"}</Button>
                    <Button disabled={!!busy || !request.sale} onClick={() => review(request, "APPROVED")}><Check />{busy === `${request.id}:APPROVED` ? "Approving…" : "Approve"}</Button>
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
