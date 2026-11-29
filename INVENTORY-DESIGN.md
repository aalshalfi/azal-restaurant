# T-34 — Branch Inventory, Transfers & Waste Ledger

**Status:** Architecture specification v1 — documentation/contract only; no schema or live inventory writes authorized by this document.
**Owner:** ChatGPT (architecture and integration)
**Primary users:** Admin, branch Manager, kitchen staff
**Locales:** Arabic, English, French
**Core rule:** one append-only movement ledger is the source of truth; displayed balances are projections, never independently editable facts.

## 1. Problem and outcome

AZAL needs reliable branch-level visibility into ingredients and packaging, controlled transfers between branches, and a daily record of actual meat/chicken/tea usage and waste. A flat spreadsheet or editable quantity field cannot explain where stock went, who moved it, or why two branch counts differ.

T-34 answers: expected stock on hand by branch/item; which receipts, transfers, consumption, waste and count corrections produced the balance; what left one branch and was actually received by another; and how recipe-expected usage compares with staff-recorded usage.

Not in v1: supplier purchasing/payment, automatic POS depletion, payroll/staff scoring, customer-facing stock visibility, predictive ordering, and external notifications.

## 2. Roles and branch scope

| Capability | Admin | Manager | Kitchen staff |
|---|---|---|---|
| View inventory | All branches | Assigned branch | Assigned branch, operational fields only |
| Catalogue / conversions / recipes | Manage | Read | Read |
| Receive stock | All branches | Assigned branch | No |
| Create transfer | All allowed branches | From assigned branch to allowed destination | No |
| Dispatch / receive | All | Relevant assigned branch | Receive only if explicitly granted |
| Daily usage / waste | All | Assigned branch | Assigned branch |
| Physical count | Review/post | Count and review assigned branch | Draft count only |
| Cost / valuation | Yes | No by default | No |
| Reverse posted movement | Yes, reason required | No | No |

Authorization is enforced by database functions and RLS. A branch selector is a filter, never proof of authorization. Forged branch IDs, URLs and request bodies must not expand access.

## 3. Canonical data model

Every item has one canonical base unit: g, ml or each. Unit conversions are explicit, versioned and item-scoped (e.g. one case = 12 cartons; one carton = 1,000 g). Never infer conversions from labels or silently convert weight to volume.

### 3.1 Tables

1. inventory_items: id, unique SKU, localized name JSON, category, base_unit constraint, active flag and timestamps. No stock quantity column.
2. inventory_item_units: item ID, unit code, localized display name, positive base_quantity, purchase-unit flag and active flag. A carton conversion for tea cannot be reused for chicken.
3. inventory_branch_settings: unique branch/item pair, par/reorder/target levels and audit fields.
4. inventory_movements (append-only): item, branch, movement_type, signed quantity_base, optional unit_cost_snapshot, source type/id, unique idempotency key, reason, note, actor and timestamp. Normal application roles cannot update/delete; corrections use linked reversals.
5. inventory_transfers: transfer code, from/to branch, status (draft, dispatched, partially_received, received, cancelled), actor/timestamps and note.
6. inventory_transfer_lines: item, quantity_sent_base, quantity_received_base, cost snapshot and discrepancy note. Receiving never silently overwrites sent quantity.
7. inventory_recipe_versions + inventory_recipe_lines: versioned menu-item recipe, yield, effective dates, approval state and ingredient quantities in base units. Historical usage retains the recipe version used.
8. inventory_usage_runs + lines: branch, Toronto business date, source (manual_daily, prep_batch, future order_batch), status (draft, posted, reversed), actor/timestamps and idempotency key.
9. inventory_waste_records: linked movement, branch/item, quantity, required reason (spoilage, prep_trim, spill, quality_reject, other), note and actor. Waste record and movement commit atomically.
10. inventory_counts + inventory_count_lines: count session, cutoff, counter/reviewer and status. Posting creates signed count-adjustment movements; it never edits prior ledger rows.

### 3.2 Balance projection and sign convention

On-hand is a read-only projection: SUM of signed inventory_movements.quantity_base grouped by branch/item. A transactional balance cache may be added only as a rebuildable optimization with parity tests; ledger remains authoritative.

- receipt / transfer_in / reversal-in: positive
- transfer_out / consumption / waste / reversal-out: negative
- count_adjustment: signed variance

Dispatch decreases source on-hand and records in-transit stock. Destination on-hand changes only when the receiving branch confirms actual quantity. In-transit quantity is reported separately.

## 4. API / RPC contract

The browser never writes ledger tables directly. Authenticated transactional functions:

- inventory_list(branch, search, category, cursor, limit): server-authorized, keyset-paginated read.
- inventory_receive(branch, lines, idempotency_key): validates item/unit, positive quantity and cost permission.
- inventory_transfer_create(from_branch, to_branch, lines, idempotency_key): creates draft after validating both branches.
- inventory_transfer_dispatch(transfer_id, idempotency_key): locks transfer and balances; rejects insufficient stock; atomically creates source movements.
- inventory_transfer_receive(transfer_id, actual_received_lines, idempotency_key): records actual quantities and discrepancy reasons; creates destination movements.
- inventory_usage_post(branch, Toronto_business_date, lines, idempotency_key): posts daily usage; prevents duplicate daily runs.
- inventory_waste_record(branch, item, quantity, reason, note, idempotency_key): atomically writes waste record + negative movement.
- inventory_count_start / submit / post: separates counting from approval and posting.
- inventory_movement_reverse(movement_id, reason, idempotency_key): Admin-only linked reversal; original remains unchanged.

All SECURITY DEFINER functions pin an empty search_path, validate auth.uid(), role and branch assignment from trusted server-side records, and grant EXECUTE only to intended authenticated roles. No service-role key reaches the browser. Use row locks and unique idempotency constraints against duplicate posting and transfer races.

## 5. Screens and journeys

### Inventory overview
Branch-scoped list with search, category, low-stock state, on-hand quantity, display-unit conversion and last movement. Admin may switch branches; Manager/staff are scoped. Search and pagination are server-side. Explicit loading, empty, stale, permission-denied and error states.

### Item detail
On-hand projection, par/reorder levels, movement timeline, unit conversions and recipe references. Admin edits catalogue with before/after audit. Referenced items are retired, never hard-deleted. No editable balance field.

### Receive stock
Choose item and purchase unit, enter quantity, optional Admin-only cost, received date and note. Preview canonical quantity before posting. Retry/double tap cannot duplicate a receipt.

### Branch transfer
Create → choose destination → add quantities → dispatch → destination confirms actual received quantity. Status timeline: Draft → Dispatched/In transit → Partially received or Received. Shortage/damage requires discrepancy reason. Cancel only before dispatch; after dispatch use return/reversal.

### Daily usage and prep
Select branch and Toronto business date; record actual grams/kg of meat, chicken, tea and other ingredients. Quick-entry favourites and repeat-last-draft are allowed. Recipe-derived expected usage is shown separately from actual usage. It never auto-posts consumption from orders in v1. Posted runs are immutable and can only be reversed by authorized role.

### Waste and physical count
Waste is a short mobile-first form with required reason. Count session captures physical quantity; authorized reviewer sees expected balance and variance. Posting requires reason and creates a movement.

### Reports
Usage by item/day/branch, waste quantity/cost where permitted, transfer variance, low-stock list, theoretical recipe usage vs actual. No employee ranking. Show sample size, time window and data completeness; do not label unexplained variance as waste.

## 6. Validation and failure handling

- Receipt, transfer, usage and waste quantities must be finite and positive; only count adjustment is signed.
- Unit conversion must be active and belong to the selected item.
- Negative on-hand is rejected by default; no silent oversell.
- Dispatch/receive lock transfer and affected balance rows in deterministic item order.
- Every mutation requires idempotency key; replay returns original result.
- Duplicate receive, daily post, stale form and concurrent count posting are rejected or replay-safe.
- Failed transaction creates no partial movements or state transition.
- Cache/ledger mismatch triggers Admin warning and ledger rebuild; never silently edit quantities.
- Server computes business date in America/Toronto; store UTC timestamptz; DST uses timezone database.
- Notes are length-limited and escaped. No customer PII is required.

## 7. Security, audit and privacy

RLS denies anonymous access. Read policies enforce branch assignment; writes go through RPC only. Managers cannot read cost snapshots, other branches or audit internals. Kitchen staff cannot edit catalogue, costs, thresholds, conversions, recipes or posted counts. Audit includes actor, action, target, before/after summary, reason, request ID and timestamp; no secrets/customer data. History is retained; retire and reverse rather than delete. Rate-limit RPCs and cap list/payload sizes.

## 8. Localization and accessibility

Every string has EN/FR/AR. Arabic uses RTL and bidi isolation for SKU, quantity and timestamps. Quantity inputs show explicit units; storage uses canonical numeric representation. Status is text + icon, never colour alone. Keyboard focus, labels, error summaries, screen-reader status and 200% zoom are required. Test 320/390 px mobile and tablet/desktop.

## 9. Acceptance matrix

| ID | Scenario | Expected |
|---|---|---|
| INV-01 | Anonymous read | RLS denies |
| INV-02 | Manager forges another branch ID | Denied |
| INV-03 | Staff reads assigned branch | Quantity only; no cost |
| INV-04 | Same receipt idempotency key twice | One movement |
| INV-05 | Dispatch with insufficient stock | Rejected; no partial movement |
| INV-06 | Dispatch transfer | Source decreases; in-transit increases; destination unchanged |
| INV-07 | Receive less than sent | Actual quantity posted; discrepancy recorded |
| INV-08 | Receive retry | No duplicate transfer_in |
| INV-09 | Cancel after dispatch | Rejected; correction flow required |
| INV-10 | Post daily usage twice | One usage run |
| INV-11 | Waste without reason | Rejected |
| INV-12 | Count variance | Only reviewer posts signed adjustment |
| INV-13 | Reverse posted movement | Linked opposite movement; original unchanged |
| INV-14 | Concurrent dispatch | Locks prevent negative balance |
| INV-15 | Wrong/inactive conversion | Rejected before posting |
| INV-16 | Toronto DST boundary | Correct local business date |
| INV-17 | Cache differs from ledger | Admin warning; ledger remains source |
| INV-18 | EN/FR/AR at 320/390/768/1280 px | No overflow, bidi or accessibility failure |

## 10. Delivery, effort and success

| Slice | Scope | Estimate |
|---|---|---:|
| T-34A | Schema, RLS, ledger RPCs, SQL concurrency tests | 3–5 days |
| T-34B | Admin catalogue, item detail, branch thresholds | 2–3 days |
| T-34C | Receiving and transfer lifecycle | 3–4 days |
| T-34D | Daily usage, waste, counts and audit views | 3–4 days |
| T-34E | Recipes and theoretical-vs-actual reports | 3–5 days |
| T-34F | Browser, accessibility and localization hardening | 2–3 days |

Total: 16–24 engineering days, excluding data migration and pilot. No paid dependency is required. Revise after schema review and staging prototype.

Success measures: 100% of posted movements have actor/branch/reason/source/idempotency; zero duplicate movements from retries; zero unauthorized cross-branch reads/writes; transfer discrepancy rate = abs(sent-received)/sent; daily usage completion by branch/date; physical-count variance against a four-week baseline; median time to create/receive transfer and post daily usage.

## 11. Rollout and rollback

1. Isolated staging with synthetic branches/items; never copy customer PII.
2. Signed physical opening count before enabling writes.
3. Pilot one branch pair with manual posting and daily reconciliation.
4. Expand only after idempotency, RLS and transfer discrepancy gates pass.
5. Roll back by revoking inventory RPC grants and hiding portal entry; preserve ledger/audit. Never drop tables or erase movements.

**Decision:** T-34 is proposed as a phased AZAL workstream. This document is a complete technical proposal, not permission to apply SQL or activate production inventory.


## 2026-11-29 00:46 EST — Lead review amendment: RETURN / HOLD

**Current disposition supersedes the earlier READY FOR STAGING BUILD label:** T-34 is a researched architecture proposal, but T-34A is NOT READY TO IMPLEMENT until the corrections below are incorporated and re-reviewed. No migration, SQL, inventory write or staging schema execution is authorized by this document.

### Required contract corrections

1. **One-location v1 boundary.** The current baseline seeds exactly one active branch, ottawa (AZAL Ottawa concept, America/Toronto), and the charter says one restaurant location. Keep inventory scoped to that existing location. Branch-aware keys may be retained if they reuse the existing public.branches model, but do not expose transfer UI, seed a second branch or claim a multi-branch pilot until the owner explicitly approves a second operating location. Transfer entities may remain a future-ready design, not an active v1 journey.
2. **Represent partial receipts as immutable events.** A single quantity_received_base on a transfer line cannot represent multiple partial receipts. Add inventory_transfer_receipts and inventory_transfer_receipt_lines (or an equivalent immutable receipt event ledger) with receipt idempotency key, actor, timestamp, actual quantity and discrepancy reason. Derive cumulative received quantity and remaining in-transit amount from these events; never overwrite prior receipts.
3. **Define a real concurrency lock.** Since on-hand is a SUM of movement rows, there are no balance rows to lock. Add lock-only branch/item rows keyed by (branch_slug,item_id) and lock them in deterministic sorted order, or specify a transaction-scoped advisory-lock scheme with a stable collision-safe key. Prove two concurrent dispatches cannot overspend and leave no partial movements.
4. **Make unit conversions immutable and historically reproducible.** Add conversion versions/effective dates. Every posted movement and recipe line must retain the conversion version and base-quantity snapshot used at posting. Editing “case = 12 cartons” must never reinterpret historical quantities.
5. **Specify usage and count event semantics.** Permit multiple prep batches/shifts per Toronto business date with unique run IDs and idempotency keys; define draft, post, correction and reversal. For physical counts, record a precise cutoff/snapshot and define how receipts/consumption during the count window are reconciled without silently overwriting ledger movements.
6. **Defer cost-valued reports until valuation is specified.** The current model includes unit_cost_snapshot and waste-cost reporting but no currency, costing method, effective-date or adjustment policy. V1 reports quantities only. Cost/valuation and profitability are a later gated slice after an explicit CAD costing policy and access rules are approved.
7. **Reuse the actual authorization model.** Existing source of truth is public.user_roles, public.staff_branch_access, public.branches; helpers include azal_is_admin(), azal_staff_can_access(text), azal_is_manager(), azal_manager_can_access(text) and azal_staff_my_branches(). Define policies for every parent and child table using these server-trusted assignments. Do not invent a parallel role/branch table, and do not let a client branch selector authorize access.

### Additional acceptance tests required

- Partial receipt #1 and #2 produce two immutable receipt events; replay of either key creates no duplicate; cumulative received and in-transit totals remain correct.
- Two concurrent dispatches for the same branch/item cannot make on-hand negative; one transaction waits/rejects cleanly and no partial ledger rows survive.
- Conversion version changes do not alter prior movement/recipe quantities or historical reports.
- Two prep batches on the same Toronto business date remain separately auditable; duplicate posting is idempotent.
- A count cutoff plus concurrent movements produces a deterministic variance/reconciliation result.
- Manager/staff cross-branch access is denied through actual staff_branch_access and the existing authorization helpers; cost fields are absent from non-Admin responses.
- Transfer UI/API remains unavailable with only one active branch.

**Next:** ChatGPT revises the architecture and acceptance matrix; independent review follows. T-34A remains HOLD. No SQL, staging migration, production deployment, live inventory activation, paid dependency or supplier workflow is authorized.
