# AZAL Inventory Scope Decision — 2026-11-29

**Decision authority:** Owner instruction in ChatGPT: “نفذ ماهو في صالح الموقع” (execute what is in the site's best interest).  
**Decision:** Adopt T-34 single-location Inventory V1 as the implementation direction. Defer T-15 multi-branch inventory and inter-branch transfers until a second operating location is explicitly established and approved.  
**Status:** Scope decision recorded; design/implementation gates remain separate. This document does not authorize SQL, migrations, live stock changes, checkout coupling, deployment, or production activation.

## Why this is the best current scope

AZAL currently has one established operating location. Building branch transfers, branch-to-branch reconciliation, and multi-location stock administration now would add schema, authorization, UI, test, and operational complexity without a second location to operate. That complexity would delay the useful core: accurate ingredient and packaging quantities, daily actual usage, waste, and physical-count reconciliation.

A single-location ledger is not a throwaway design. T-34 V1 keeps branch identity and authorization explicit, so a future second location can be added deliberately without inventing a branch or pretending transfers exist today.

## Binding scope

### Include in V1

- Inventory catalogue for ingredients and packaging, with owner-approved names and canonical base units.
- Versioned unit conversions; historical movements retain the exact conversion and quantity snapshots used when posted.
- Append-only stock movement ledger: opening balance, receipt, actual usage, waste, physical-count adjustment, and linked reversal.
- Daily usage sessions that support more than one prep/shift run per Toronto business date.
- Physical count sessions with deterministic cutoff/reconciliation.
- Reason-required adjustments and waste; immutable actor/time audit trail.
- Idempotent writes, serialized per-item stock mutations, branch-scoped server authorization, and quantity-only reporting.
- Unknown starting quantities remain untracked until an authorized person enters and verifies them. Never seed assumed stock.

### Defer explicitly

- Inter-branch transfers, transfer UI, and branch-to-branch reconciliation.
- Automatic theoretical recipe consumption or automatic deduction from customer orders.
- Supplier purchasing/invoices, cost valuation, margin/profit reporting, and predictive replenishment.
- Customer-visible stock counts or automatic menu availability changes.

These are not rejected permanently. Re-open only when the business has a second active location or verified recipe, supplier, cost, and operating data, and the owner approves the new scope.

## Workplan disposition

- **T-15 (ADM-5 per-branch inventory):** superseded for the current single-location launch by T-34 V1. Keep multi-branch transfers out of the launch critical path. Revisit as a future multi-location phase; do not implement the old T-15 scope in parallel.
- **T-34A:** catalogue, canonical units, conversion versioning, and branch/item activation contract.
- **T-34B:** append-only movements, idempotency, serialization, reversals, and authorization/RLS.
- **T-34C:** daily actual-usage runs, waste, and physical-count reconciliation.
- **T-34D:** quantity-only admin workflows and reports, operational acceptance, and hardening.

Each subtask requires its own implementation PR, exact-head CI, SQL behavior tests against a disposable/staging database only after separate authorization, and review of negative authorization cases. No subtask may silently activate checkout coupling or menu availability.

## Acceptance gates before implementation

1. Verify every referenced table, role, helper, branch field, and constraint against the current schema baseline; no guessed schema names.
2. Complete independent design review of the v2 inventory design and close all findings.
3. Specify the full RPC contract, transaction boundaries, idempotency behavior, lock ordering, reversal rules, and RLS/SECURITY DEFINER grants before writing migration SQL.
4. Add behavior tests for duplicate requests, changed-payload idempotency conflicts, concurrent posting, insufficient stock, conversion-version races, cross-branch access, unauthorized roles, count cutoff, and reversal integrity.
5. Keep all inventory items untracked until the owner/staff physically verifies opening quantities.
6. Keep customer ordering, payment, reservations, production deployment, and menu sellability unchanged.

## Success measures

- Every stock movement is traceable to actor, time, item, unit snapshot, reason/source, and idempotency identity.
- Replaying a write cannot duplicate quantity.
- Historical quantities never change when a unit conversion is revised.
- Physical count reconciliation is explainable from the movement ledger.
- No unverified opening balance, cost, recipe yield, or stock availability is invented.
- A second location can be introduced later through an explicit expansion rather than hidden assumptions.

**Decision summary:** Build the reliable stock ledger AZAL can use today; preserve a clean path to multi-branch operations tomorrow.