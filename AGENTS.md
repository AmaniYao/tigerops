<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (TSOMS)

- Roles live only in `public.user_roles` (admin/finance/staff) and are checked with `has_role`/`has_any_role`; RLS on every table mirrors `AREA_ACCESS` in `src/lib/roles.ts` — change both together. Why: UI gating alone is bypassable.
- The first account to sign up becomes admin (trigger `handle_new_user`); later sign-ups get no role until an admin assigns one. Why: internal business data must not open to anyone who registers.
- Debt is computed live by the `debt_lines` / `customer_balances` views (unpaid sale balance minus payments, oldest-first per name key) — never stored. Why: balances stay correct when sales or payments are edited.
- Reports aggregate in SQL functions (`dept_summary`, `monthly_sales`, …) and lists page with `.range()` or `fetchAll`. Why: the data API returns at most 1000 rows per request.
- Signed-in pages live under `src/routes/_authenticated/` (client-only, `ssr: false`) and call `requireArea` in `beforeLoad`. Why: the session is in browser storage.
- Sales save only through the `save_sale_invoice` RPC (all lines share one invoice_id/number). Staff type the number only for FOOD ("Inv / CS #"); other departments are automatic, admin-only edits. Why: numbering and validation must be enforced in the database.
- Staff sales use recorder UUID and creation time, enforced by SELECT RLS; daily cards use the invoker-rights `staff_sales_today` RPC and client time-window helpers in `staff-sales`. Why: staff totals must not expose other recorders or depend on backdated sale dates.
- Reviewer recorder filters use paged full-month reads and shared client filtering/aggregation in `sales-recorders`; unfiltered summaries retain SQL reports. Why: recorder choices and filtered totals must span all transaction pages without changing staff queries.
- Sale edit requests and reviews run through role-checked database functions, and approvals delegate to `save_sale_invoice`; request decisions append to the generic `audit_log`. Why: proposed edits must remain isolated, atomic and auditable without weakening sale RLS.
- Audit trail reads use the signed-in client and existing admin-only audit_log RLS, with server-side filters and 50-row pages. Why: filtering must cover the entire log without exposing audit data or loading it all at once.
- Invoice group details live in sale_invoices and invoice_participants; save_sale_invoice accepts optional group data on the first JSON line and preserves it when omitted. Why: group details save atomically without changing existing payment, debt or edit-request paths.
