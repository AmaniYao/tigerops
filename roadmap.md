# TSOMS roadmap
## Current request: Audit trail
- [ ] Add admin-only Administration menu item and protected page
- [ ] Display readable audit changes and Malawi times, filtered and paged in groups of 50
- [ ] Verify access, filters, paging and existing audit security

- [x] Database schema, roles and security
- [x] Import existing Excel records
- [x] Sign-in, approval and user management
- [x] Department sales entry (6 departments, rate cards)
- [x] Customers, payments, debtor ledger, debt reminders
- [x] Expenses, automatic expenditures, float, stock, advance liability
- [x] Dashboard, summary/reconciliation, monthly report, executive summary, customer revenue
- [x] Price catalog + settings (admin), CSV import tool
- [ ] Director role (read-only sales, customers, payments, debtors, reports; dashboard without target/trend)
- [ ] Multi-item invoices, credit needs customer, live remaining/overpaid check
- [ ] Automatic invoice numbers per department + recorded-by on sales
- [ ] Daily department view, staff hide summary cards, print for finance/admin
- [ ] Debtor ledger Show Settled fix, duplicate invoice/backdated warnings

## Current request: role permission changes
- [x] Remove staff Operations access in navigation, routes and database policies
- [x] Restrict payment changes and customer edits to admin; keep customer creation admin/staff only
- [x] Restrict Debt Reminders to admin
- [x] Verify staff sale saving and unchanged admin, finance and director read access

## Current request: department sale recorders
- [x] Show recorder names and Malawi save times for reviewer roles only
- [x] Filter department transactions and summary figures by recorder
- [x] Test filtering and preserve staff behavior

## Current request: sale edit requests
- [ ] Add staff request form and own-request status list
- [ ] Add admin pending-request review page and menu badge
- [ ] Add database-enforced request permissions and reusable audit log
- [ ] Apply approvals through the existing invoice-saving function and test the rules

## Current request: invoice group details (step 1)
- [ ] Add invoice-level people and participant storage with role-enforced access and atomic saving
- [ ] Add optional People section to the invoice header and counts/participant expansion to department sales
- [ ] Test group limits, saving, permissions and unchanged payment/debt behavior
