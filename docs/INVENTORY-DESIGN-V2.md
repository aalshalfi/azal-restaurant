# T-34 — Inventory V1 (Single Location) Architecture

**Revision:** v2 — addresses the 2026-11-29 RETURN/HOLD findings  
**Baseline:** main `911d5d216e5f52c0ae27f39b928664d44049ff44`  
**Status:** DESIGN FOR INDEPENDENT REVIEW; not authorization to apply SQL or activate inventory  
**V1 location:** the one existing active AZAL branch only; resolve its slug from `public.branches`, never hard-code it in the schema  
**Purpose:** reliable ingredient/packaging quantities, daily actual usage, waste and physical-count reconciliation

## 1. Product boundary

V1 is a **single-location, manual inventory ledger**. It is designed for ingredients and packaging such as tea, meat, chicken, rice, oil and cartons, but it does not assume any starting quantity, recipe amount, pack size, cost or supplier.

Included:
- inventory item catalogue with a canonical base unit;
- item-specific, versioned purchase/display unit conversions;
- opening balance, received stock, manual usage, waste, count adjustment and linked reversal movements;
- per-item on-hand projection from an append-only ledger;
- multiple daily usage runs per Toronto business date (e.g. morning prep, evening prep, shift correction);
- waste reasons and physical count sessions with deterministic cutoff reconciliation;
- branch-scoped access through the existing authorization model;
- quantity-only operational reports.

Explicitly excluded from V1:
- inter-branch transfers and transfer UI (no second operating location is currently established);
- supplier purchasing, invoices or payment;
- automatic stock deduction from customer orders;
- cost, margin, profit or waste-dollar reporting (no approved CAD valuation method);
- predictive replenishment or customer-visible stock quantities;
- recipe/theoretical consumption automation (later phase, after recipe source and yield data are verified).

**Do not create a second branch, seed fictitious locations, or expose a transfer action.** Future transfer tables can be designed later when a second active location is owner-approved.

## 2. Core invariants

1. The movement ledger is the sole stock truth. No editable balance column. Until the one-time physically verified opening event exists for an item/branch, its stock state is `untracked` and `on_hand_base` is NULL—not an assumed zero. A verified opening event may be zero.
2. Every posted movement is immutable; correction is a linked opposite movement with reason and actor.
3. All stored quantities are decimal numeric values in the item's canonical base unit. No floating-point JS arithmetic.
4. Every entered quantity stores both the entered value/unit and the exact conversion version + base quantity snapshot used at posting.
5. A conversion edit creates a new version. It never updates or reinterprets an old version.
6. Every write is idempotent; replay returns the original result and cannot duplicate stock.
7. All stock mutations for an item serialize on one lock row. Lock multiple items in sorted UUID order.
8. No negative on-hand is permitted in normal usage/waste/receipt flows. A physical count cannot silently manufacture a negative balance.
9. Toronto business date is derived on the server using `America/Toronto`; client-supplied dates are validated against policy.
10. No customer PII, payment data, or order identity is stored in the inventory ledger.
11. Inventory does not become a proxy for menu sellability. Menu availability remains a separate explicit switch until a later approved integration.
12. All branch scope comes from the existing `public.branches`, `public.user_roles`, and `public.staff_branch_access` records and existing security helpers.

## 3. Canonical schema proposal

Names below are proposed; before migration, verify naming collisions and actual baseline constraints.

### 3.1 `inventory_items`
- `id uuid primary key`
- `sku text not null unique` (owner/admin supplied, stable)
- `name_en/name_fr/name_ar text` (Arabic may be nullable until owner supplies approved translations)
- `category text not null` (e.g. ingredient, packaging, beverage, other)
- `base_unit text not null check in ('g','ml','each')`
- `active boolean not null default true`
- `created_at/updated_at timestamptz`

No stock, price or cost field is stored on the item row.

### 3.2 Immutable conversion versions and current pointer

Use two tables so an old conversion row is never edited, even to close an effective date:

- `inventory_item_unit_versions`: `id uuid primary key`, `item_id`, `unit_code`, `version integer > 0`, `base_quantity numeric(18,6) > 0`, `created_by`, `created_at`, unique `(item_id, unit_code, version)`. Rows are immutable.
- `inventory_item_unit_current`: primary key `(item_id, unit_code)`, FK `version_id` to the immutable version row, and audit actor/time. This is the only mutable pointer.

To change 1 carton from 800 g to 1,000 g, the Admin RPC locks the same `inventory_branch_item_locks` row used by receive/usage/count posting, inserts version 2, then atomically moves the current pointer from version 1 to version 2. Movement RPCs take that lock before reading the current pointer. This serializes a conversion change against concurrent stock posting, so each movement uses one complete version and snapshot rather than racing a pointer update. Version 1 remains unchanged. Posted movements retain `unit_version_id`, `entered_quantity`, `entered_unit_code_snapshot` and `quantity_base_snapshot`. A historical movement is always interpreted using its referenced version and stored base snapshot.

### 3.3 `inventory_branch_item_locks` — serialization primitive
- `branch_slug text references public.branches(slug) on delete restrict`
- `item_id uuid references inventory_items(id) on delete restrict`
- primary key `(branch_slug, item_id)`

These rows exist only to lock; they do not store balance and have no separate `active` column. A row's existence is the item's branch activation. Before use, the RPC also verifies `inventory_items.active = true` and `public.branches.active = true` (verified in `docs/schema-reference/0001_azal_staging_baseline.sql`). Insert/lock them transactionally when an item is activated for the branch. Every stock RPC obtains `SELECT ... FOR UPDATE` on affected lock rows in ascending `item_id` order before reading the ledger and validating available quantity. The V1 branch slug is resolved from the single active branch and checked against the caller's role; it is never a client authorization claim. Branch/item activation is a separate owner-gated action: the Admin must confirm the exact server-resolved branch slug after verifying that its metadata represents the real operating location.

### 3.4 Idempotency receipts and `inventory_movements`

Add `inventory_idempotency` with primary key `(branch_slug, actor_user_id, operation_name, idempotency_key)`, plus `request_hash`, `result_json`, `created_at` and `completed_at`. Every mutating RPC claims this key in the same transaction before changing stock:
- same key + same request hash + completed result → return the stored result without another movement;
- same key + different request hash → reject with `idempotency_conflict`;
- an uncommitted concurrent request waits on the unique key; only one transaction can commit.

Each generated movement also stores `operation_name`, `idempotency_key` and a deterministic `operation_line_key`; unique `(branch_slug, actor_user_id, operation_name, idempotency_key, operation_line_key)` permits one operation to create multiple item movements while preventing duplicate lines.

Movement columns:
- `id bigint generated always as identity primary key`
- `branch_slug text references public.branches(slug) on delete restrict`
- `item_id uuid references inventory_items(id) on delete restrict`
- `movement_type text check in ('opening','receipt','usage','waste','count_adjustment','reversal')`
- `quantity_base numeric(18,6) not null check ((movement_type = 'opening' and quantity_base >= 0) or (movement_type <> 'opening' and quantity_base <> 0))` (signed; a zero opening event records a verified zero baseline)
- entered quantity/unit snapshot + nullable `unit_version_id`
- `source_type/source_id` (the source-specific RPC validates the referenced usage run, waste record, count line or receipt before insert)
- operation identity columns above
- `reverses_movement_id bigint null references inventory_movements(id)`
- `reason_code text`, `note text`, `actor_user_id uuid not null`, `created_at timestamptz not null default clock_timestamp()`

Application roles have no direct INSERT/UPDATE/DELETE/TRUNCATE. Writes are through narrow SECURITY DEFINER functions. A trigger rejects UPDATE/DELETE even if a future grant is accidentally widened. Reversal must be equal-and-opposite, linked once, and cannot itself be edited.


### 3.5 Usage and waste records
- `inventory_usage_runs`: id, branch, Toronto business date, shift label, status (draft/posted/reversed), idempotency key, actor, created/posted timestamps.
- `inventory_usage_lines`: run, item, entered quantity, unit version, base quantity snapshot, optional note.
- Multiple runs per branch/date are allowed. Do not enforce one run per day; unique idempotency applies per run.
- `inventory_waste_records`: id, branch, item, movement ID, entered/base quantity snapshots, required reason (spoilage, prep_trim, spill, quality_reject, other), note, actor/time.
- Waste record and negative movement are committed in the same transaction.

### 3.6 Physical counts and cutoff semantics
- `inventory_counts`: id, branch, status (draft/counting/posted/cancelled), `cutoff_at`, counter, reviewer, created/posted timestamps, reason.
- Only one active count session (`draft` or `counting`) is allowed per branch at a time, enforced by a partial unique index; this prevents overlapping snapshots from double-adjusting the same items.
- `inventory_count_lines`: count, item, `snapshot_on_hand_base`, `counted_quantity_base`, variance, note.
- Start-count RPC locks all selected item lock rows in deterministic order, calculates ledger on-hand, records `cutoff_at = clock_timestamp()` while locks are held, stores the snapshot, then releases locks. Staff can physically count after that.
- At post-count, re-lock the same item rows. Compute `variance = counted_quantity_at_cutoff - snapshot_on_hand_at_cutoff`; post that signed adjustment against the *current* ledger balance. This preserves all legitimate movements made after the cutoff: current balance after posting = counted-at-cutoff quantity + post-cutoff movements.
- If the count was started without a valid snapshot or any item/conversion changed in a way that invalidates the count, reject and require a new count. Never replace ledger history with the physical count value.

### 3.7 Additional DDL-level integrity constraints (mandatory before T-34A)

The prose invariants above are not sufficient unless the database makes the cross-row relationships and append-only guarantees enforceable:

- Add `UNIQUE (item_id, unit_code, id)` to `inventory_item_unit_versions`. Make `inventory_item_unit_current (item_id, unit_code, version_id)` reference that composite key, so the current pointer cannot accidentally select a version belonging to another item or unit.
- Add the same composite foreign key from each movement's `(item_id, entered_unit_code_snapshot, unit_version_id)` to the immutable version table when `unit_version_id` is non-null. Add the corresponding composite FK to usage lines. This prevents a valid version UUID for a different item or unit from being paired with the current line. Canonical-unit entry rule: always preserve `entered_quantity` and `entered_unit_code_snapshot`; `item_id` is always non-null. When the entered unit equals the item's canonical `base_unit`, `unit_version_id` is NULL and the signed `quantity_base` equals the entered quantity with the movement's required sign. For any non-base unit, `unit_version_id` is required and the composite FK must match the same item and entered unit; `quantity_base` must equal the entered quantity multiplied by that immutable version's `base_quantity`, with the required movement sign. Never null the entered-unit snapshot. Add behavior tests for both paths and reject a missing version for a non-base unit or a version supplied for the base unit.
- Add a partial unique index on `inventory_movements(reverses_movement_id) WHERE reverses_movement_id IS NOT NULL`, so one original movement can be reversed at most once even under concurrent RPC calls.
- Enforce movement signs in SQL: `opening` must be non-negative (zero is a valid verified opening count); `receipt` must be positive; `usage` and `waste` must be negative; `count_adjustment` and `reversal` may be either sign but never zero. Add a partial unique index on `(branch_slug,item_id) WHERE movement_type='opening'` so each branch-item has exactly one opening event. Keep the equal-and-opposite reversal check in the RPC/transaction as well.
- Install append-only guards on both `inventory_item_unit_versions` and `inventory_movements`: reject UPDATE and DELETE, and add a statement-level `BEFORE TRUNCATE` trigger. Privilege revocation remains the primary boundary; triggers are defense in depth.
- Every stock RPC must verify that the `(branch_slug,item_id)` lock row exists, `inventory_items.active = true`, and the referenced `public.branches.active = true` before reading or writing the ledger. Every non-opening stock write must also verify that the unique opening event exists; otherwise reject with `opening_balance_unverified`. The lock row has no `active` column: its existence represents branch-item activation. Do not rely only on the independent branch and item foreign keys.

The `inventory_idempotency` receipt itself is mutable only for the single in-transaction completion transition (`result_json`, `completed_at`); callers cannot directly write it. Add no-TRUNCATE protection and revoke all direct table privileges. A failed transaction must leave neither an incomplete receipt nor a movement.

## 4. Role and RLS contract

Reuse the actual existing helpers:
- `public.azal_is_admin()`
- `public.azal_is_manager()`
- `public.azal_manager_can_access(text)`
- `public.azal_staff_can_access(text)`
- `public.azal_staff_my_branches()`

Do not create parallel role or branch tables.

**Important existing-helper distinction (verified against migrations 0002 and 0015):**
- `azal_staff_can_access(branch_slug)` allows the owner-gated Admin or an assigned `staff` user; it does **not** authorize Manager.
- `azal_manager_can_access(branch_slug)` is the Manager branch check and must be used for Manager operations.
- `azal_staff_my_branches()` deliberately returns active branches for Admin and assigned Staff only; its migration comment explicitly excludes Managers, who use a separate Manager RPC. Never use it to discover Manager branch scope.
- `azal_is_admin()` is not a generic role-row check: the current helper also requires the authenticated email to match the configured owner address. Preserve that owner gate; do not replace it with a raw `user_roles.role='admin'` check.

Every inventory SECURITY DEFINER RPC must apply the matching helper for the action/role matrix, and branch scope must be derived server-side. Add explicit negative tests proving a Manager is denied by Staff-only paths and a Staff user is denied by Manager-only paths.

| Action | Admin | Manager (assigned branch) | Staff (assigned branch) |
|---|---:|---:|---:|
| Read item catalogue and on-hand | All | Yes | Quantity-only |
| Create/edit/retire inventory item | Yes | No | No |
| Create new conversion version | Yes | No | No |
| Receive stock | Yes | Yes | No |
| Draft/post daily usage | Yes | Yes | Yes, assigned branch only |
| Record waste | Yes | Yes | Yes, assigned branch only |
| Start physical count | Yes | Yes | No |
| Submit physical count lines for an existing assigned-branch count | Yes | Yes | Yes, assigned branch only |
| Review/post count adjustment | Yes | Yes, own branch | No |
| Reverse a posted movement | Yes, reason required | No | No |
| View cost | Not in V1 | Not in V1 | Not in V1 |

RLS is enabled on every table. Parent and child policies must be explicit: a child row is visible/writable only if its parent resolves to an authorized branch. Staff cannot obtain another branch by changing a line's parent ID or branch slug. The client cannot write the ledger directly. All SECURITY DEFINER functions use `set search_path = ''`, schema-qualified references, auth.uid() checks and least-privilege EXECUTE grants.

**Implementation prerequisite:** inspect the exact current definitions/grants of all helpers and roles at the migration base; do not assume the baseline and current main are identical. The function matrix above is the contract to test, not a substitute for inspecting SQL.

## 5. RPC contract

- `inventory_list(p_search,p_category,p_cursor,p_limit)`: branch resolved server-side; keyset pagination; return item name, base unit, on-hand and last movement only.
- `inventory_item_create(...,idempotency_key)`: Admin-only; creates item + branch lock row.
- `inventory_unit_version_create(item,unit,base_quantity,idempotency_key)`: Admin-only; locks item metadata; inserts a new immutable version and atomically moves the current pointer.
- `inventory_receive(item,entered_quantity,unit_version_id,idempotency_key,note)`: Admin/Manager; requires a verified opening event, locks item, validates current conversion, posts positive receipt.
- `inventory_usage_draft_create(date,shift,idempotency_key)` / `inventory_usage_line_set(run_id,line_key,...,idempotency_key)`: assigned Staff/Manager/Admin can prepare a draft; draft edits do not affect stock.
- `inventory_usage_post(run_id,idempotency_key)`: locks all affected items sorted; requires a verified opening event for each item, validates positive quantities and current permitted conversion; posts all consumption movements atomically; replay returns original result.
- `inventory_waste_record(item,quantity,unit_version_id,reason,idempotency_key,note)`: assigned Staff/Manager/Admin; requires a verified opening event; reason required; atomically writes waste record + negative movement.
- `inventory_count_start(item_ids,idempotency_key)`: Admin/Manager; accepts only tracked items with a verified opening event, obtains lock rows sorted and stores count cutoff snapshots.
- `inventory_count_submit(count_id,counts,idempotency_key)`: assigned Staff for the count's branch, Manager for that branch, or owner-gated Admin may submit physical quantities; it records counts only and creates no movement. Resolve the count's branch from `count_id` server-side and reject forged IDs or cross-branch access. Staff may not start a count or review/post it; only Manager/Admin may post after review.
- `inventory_count_post(count_id,idempotency_key)`: Admin/Manager reviewer; recomputes variance against cutoff snapshot and posts all adjustments atomically after sorted locks.
- `inventory_movement_reverse(movement_id,reason,idempotency_key)`: Admin-only; linked equal/opposite movement; one reversal maximum. Opening events cannot be reversed; correct an erroneous opening through a reviewed physical count adjustment so the tracking baseline remains explicit.

Every mutating RPC, including item creation, conversion version changes, usage draft/line edits and count start/submit, claims a receipt in `inventory_idempotency`. The same key and payload returns the original result; the same key with a different request hash rejects. No mutating RPC is exempt merely because it does not directly post a stock movement.

### 5.1 Exact RPC signatures and response contract

All RPCs below return `jsonb` unless a read-only table result is explicitly documented. All write functions are `SECURITY DEFINER`, use `set search_path = ''`, qualify every relation/function, require `auth.uid()`, and revoke execution from `PUBLIC` and `anon`. Grant only the authenticated role after the internal role/branch checks are tested. Clients never submit an authoritative `branch_slug`; the server resolves the one active branch and the caller's scope.

| Slice | RPC signature (PostgreSQL types) | Authorization and result |
|---|---|---|
| T-34A | `inventory_catalogue_list(p_search text default null, p_category text default null, p_cursor text default null, p_limit integer default 50) returns jsonb` | Owner-gated Admin can see all catalogue items and activation state; assigned Manager/Staff see only items activated for their branch; returns names, SKU, category, base unit, active state and current unit conversions; no balance/cost fields in this slice |
| T-34A | `inventory_item_create(p_sku text, p_name_en text, p_name_fr text, p_name_ar text, p_category text, p_base_unit text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; creates catalogue metadata only; no branch lock or opening quantity is created |
| T-34A | `inventory_item_branch_activate(p_item_id uuid, p_confirmed_branch_slug text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; the function independently resolves the sole active branch and requires the supplied slug to match as an explicit human confirmation; creates the immutable branch/item activation lock row only after operational-branch verification |
| T-34A | `inventory_item_update(p_item_id uuid, p_name_en text, p_name_fr text, p_name_ar text, p_category text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; changes descriptive metadata only; SKU and canonical base unit are immutable after creation |
| T-34A | `inventory_unit_version_create(p_item_id uuid, p_unit_code text, p_base_quantity numeric(18,6), p_idempotency_key text) returns jsonb` | Owner-gated Admin only; requires an existing branch/item activation row; creates the next immutable version and moves the current pointer atomically while holding the same item lock used by stock writes; base unit itself is not versioned |
| T-34D | `inventory_list(p_search text default null, p_category text default null, p_cursor text default null, p_limit integer default 50) returns jsonb` | Admin, assigned Manager, assigned Staff; keyset-paged item projection includes `tracking_status`; `on_hand_base` is NULL until verified opening exists, otherwise current ledger sum; Staff receives quantity-only fields |
| T-34B | `inventory_opening_balance_record(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_verification_note text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; one-time physical verification for this branch/item; accepts quantity >= 0, including a zero baseline; this is the only operation that can establish tracked status |
| T-34B | `inventory_receive(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_idempotency_key text, p_note text default null) returns jsonb` | Admin/assigned Manager; positive receipt; version may be NULL only for canonical base-unit entry |
| T-34C | `inventory_usage_draft_create(p_business_date date, p_shift text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; server validates Toronto business date and creates a draft run |
| T-34C | `inventory_usage_line_set(p_run_id uuid, p_line_key text, p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_note text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; edits only an authorized draft and rejects untracked items; each line mutation is independently idempotent |
| T-34C | `inventory_usage_post(p_run_id uuid, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; locks all item rows in sorted UUID order and posts all usage movements atomically |
| T-34C | `inventory_waste_record(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_reason text, p_note text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; reason required; waste record and negative movement commit atomically |
| T-34C | `inventory_count_start(p_item_ids uuid[], p_idempotency_key text) returns jsonb` | Admin/assigned Manager only; creates one active count for the branch and captures cutoff snapshots under sorted item locks |
| T-34C | `inventory_count_submit(p_count_id uuid, p_lines jsonb, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; branch is resolved from count ID; records physical quantities only, no ledger mutation |
| T-34C | `inventory_count_post(p_count_id uuid, p_idempotency_key text) returns jsonb` | Admin/assigned Manager reviewer only; recomputes cutoff variance and posts all adjustments atomically |
| T-34B | `inventory_movement_reverse(p_movement_id bigint, p_reason text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; equal/opposite linked movement, one reversal maximum |

**Common write response:** `{"ok":true,"operation":"...","entity_id":"...","replayed":false}`; operation-specific responses may add movement IDs, count/run IDs, or `orders_linked`-style counts but must not expose cost or unrelated PII. A same-key/same-payload retry returns the stored original JSON with `replayed:true`; same key with a different request hash raises `idempotency_conflict`. A failed transaction leaves no receipt or partial write.

**Common list response:** `{"items":[...],"next_cursor":"..."}`; enforce `p_limit` in the range 1–100, cap search length, use stable keyset ordering, and never accept client-supplied branch scope. Each item includes `tracking_status` (`untracked` or `tracked`); `on_hand_base` is NULL for untracked items and a numeric ledger sum for tracked items. Invalid cursor, inactive item, wrong branch, wrong role, malformed unit version and invalid quantity fail closed.

**T-34A/T-34B dependency:** T-34A creates the minimal `inventory_idempotency` receipt substrate needed to make its metadata writes safe to retry. T-34B extends the same table/protocol to movement, usage and waste writes; it must not create a competing idempotency system.


All payloads have bounded line counts, note lengths and numeric precision. Reject NaN/infinity, zero/negative entered quantities, unknown/inactive unit versions, wrong item-unit combinations, duplicate lines where not explicitly consolidated, stale drafts, wrong branch, missing reason and insufficient on-hand. Every RPC must use the idempotency receipt protocol above; same key with a different request hash is a hard conflict.

## 6. Operational journeys

### Receive stock
Admin/Manager selects item → purchase unit → quantity → sees canonical base-unit preview and conversion version → confirms → server posts one positive receipt. A retry after a lost response returns the original movement.

### Daily usage
Staff selects branch (server confirms assignment) → Toronto business date → shift/prep run → chooses tea/meat/chicken/etc → enters actual quantity and unit → sees base-unit preview → saves draft → reviews → posts. Multiple runs per date are expected. No order-based auto-depletion in V1.

### Waste
Staff chooses item → quantity/unit → required reason → optional non-PII note → preview → confirm. The record and negative movement commit atomically; insufficient stock blocks the write and requires a count/reconciliation rather than silently going negative.

### Physical count
Manager opens count → system snapshots expected on-hand at cutoff under item locks → staff enters physical counts → Manager reviews variance and reason → post creates signed adjustments while preserving movements recorded after the cutoff.

### Reports
Quantity-only daily usage by item/shift, current on-hand, low-stock if a threshold was explicitly set, waste quantity by reason, and physical-count variance. Every report shows date range, branch, sample/completeness status and the time zone. No cost/margin valuation in V1.

## 7. Future transfers (not V1)

When a second active operating location is owner-approved, design a separate transfer lifecycle:
- immutable dispatch event per item;
- one or more immutable receipt events per transfer line (partial receipts supported);
- received quantity and in-transit quantity are derived from events, never overwritten;
- each receipt has its own idempotency key, actor, timestamp, actual quantity and discrepancy reason;
- dispatch and receive lock source/destination item lock rows in deterministic `(branch_slug,item_id)` order;
- cancellation is allowed only before dispatch; after dispatch use return/reversal events;
- no destination stock increase until an authorized receiver confirms actual quantity.

A future transfer concurrency test must run two concurrent dispatch transactions for the same source item and prove at most one can consume the final available stock, with no partial movements. Transfer UI/API must remain absent in V1.

## 8. Acceptance matrix

| ID | Scenario | Expected result |
|---|---|---|
| INV-01 | Anonymous read/write | Denied |
| INV-02 | Manager forges another branch | Denied by server/RLS |
| INV-03 | Staff reads assigned branch | Quantity-only projection |
| INV-04 | Staff tries receive or conversion edit | Denied |
| INV-05 | Duplicate receipt key | One movement; retry returns same result |
| INV-05b | Reuse same key with changed quantity/payload | Rejected as idempotency conflict |
| INV-06 | Two concurrent usage posts would overspend | One waits/rejects; no negative stock or partial ledger |
| INV-07 | Multiple prep runs same Toronto date | Both independently auditable |
| INV-08 | Duplicate usage post | One set of movements |
| INV-09 | Waste without reason | Rejected |
| INV-10 | Waste/usage exceeds on-hand | Rejected atomically |
| INV-11 | Conversion version changes | Old movement base snapshots unchanged |
| INV-12 | Wrong item/unit version | Rejected |
| INV-13 | Count started, later receipt occurs, count posted | Adjustment uses cutoff variance; later receipt remains included |
| INV-14 | Count posting replay | No duplicate adjustment |
| INV-15 | Reverse movement twice | Second reversal rejected; original unchanged |
| INV-16 | Direct table mutation by authenticated user | Denied |
| INV-17 | Manager vs Staff vs Admin forbidden actions | Exact matrix enforced via real helper functions |
| INV-18 | Branch item lock order under concurrent transactions | No deadlock in tested deterministic order |
| INV-19 | Toronto DST boundary | Correct local business date |
| INV-20 | EN/FR/AR mobile 320/390 and desktop | No overflow, bidi or accessibility failure |
| INV-21 | Transfer UI/API in single-location V1 | Not present / not callable |
| INV-22 | Cost/valuation fields | Not present in V1 responses or reports |
| INV-23 | Conversion pointer/version item-unit mismatch | Composite FK rejects it |
| INV-24 | Two concurrent reversal attempts for one movement | Partial unique index permits one reversal only |
| INV-25 | Direct UPDATE/DELETE/TRUNCATE of immutable ledger or conversion versions | Denied by privileges and append-only triggers |
| INV-26 | Any mutating RPC replayed with same key/payload | Original result returned; no duplicate write |
| INV-27 | Same idempotency key reused with changed payload | Hard conflict; no mutation |

### Concurrency proof method
Use two independent PostgreSQL sessions in the SQL test harness. Seed on-hand quantity Q. Start two transactions each attempting to post usage greater than Q/2 such that their combined quantity exceeds Q. Both must acquire the same `inventory_branch_item_locks` row with `FOR UPDATE`. Assert one transaction commits, the other rejects after seeing the committed balance, the final balance is non-negative, and exactly one movement set exists. Also test reverse-order multi-item payloads to prove deterministic lock ordering prevents deadlock.

### Count-cutoff proof method
Start count and capture snapshot S at cutoff. In a second session, post a receipt R after cutoff. Submit physical count C and post it. Assert final balance equals C + R (not C, and not the pre-count balance + R). Repeat with usage after cutoff to prove the same invariant.



### Additional acceptance cases for the review corrections

| ID | Scenario | Expected result |
|---|---|---|
| INV-28 | Enter quantity in canonical base unit | Preserve entered quantity/unit snapshot; `unit_version_id` is NULL; base quantity equals entered quantity with movement sign |
| INV-29 | Enter quantity in a non-base unit | Matching immutable item+unit version is mandatory; base quantity equals the versioned conversion; wrong/missing version rejected |
| INV-30 | Assigned Staff submits count lines for an existing count | Allowed only for that count's branch; Staff cannot start, review or post the count |
| INV-31 | Staff submits forged count ID or a count from another branch | Denied server-side; no count line or idempotency receipt remains |
| INV-32 | New item has no verified opening event | `tracking_status=untracked`, `on_hand_base=NULL`; receipt/usage/waste/count posting rejects with `opening_balance_unverified` |
| INV-33 | Admin verifies an opening quantity of zero | One zero opening event is recorded; item becomes tracked with `on_hand_base=0` |
| INV-34 | Second opening event for the same branch/item | Rejected by the partial unique index and RPC; no second baseline |
| INV-35 | Attempt to reverse an opening event | Rejected; a correction requires a reviewed physical count adjustment |
| INV-36 | Only branch row is an unverified concept/planning placeholder | Item catalogue may exist, but branch/item activation is denied until owner verifies and confirms the real operating branch |
| INV-37 | Admin activation confirmation does not match the sole server-resolved active branch | Rejected; client cannot redirect item activation to another branch |
| INV-38 | Admin creates a catalogue item but does not activate it for the verified branch | No branch lock row exists; Manager/Staff cannot see or mutate it; no conversion or stock RPC can use it |
| INV-39 | Admin creates a conversion version before branch/item activation | Rejected; conversion changes require the same existing item lock row used by stock posting |

## 9. Delivery and rollout

1. **T-34A — catalogue and unit foundation:** item catalogue, canonical base units, immutable conversion versions, current conversion pointer, and the branch/item activation contract. Metadata-changing RPCs must be idempotent from their first release, so T-34A includes the minimal command-receipt foundation for item creation, activation and conversion-version creation; T-34B extends the same receipt protocol to all stock movements and operational writes. T-34A also includes the minimum catalogue RLS/role boundary required to protect its own tables; T-34B extends the reviewed authorization model across the movement ledger and source records. Exit only after exact baseline/helper verification, schema constraints, owner-approved item/unit dictionary, operational-branch verification, explicit owner confirmation before creating each branch/item lock row, and negative tests proving no assumed stock balance. The current baseline seed is explicitly named `AZAL Ottawa (concept)` and described as planning metadata with no address or hours; that seed alone is not proof of an operating location. If the live branch record is still only a concept placeholder or cannot be verified, do not activate inventory items.
2. **T-34B — stock ledger and security core:** append-only movements, idempotency receipts, deterministic per-item serialization, linked reversals, RLS, role-specific authorization and narrow SECURITY DEFINER RPCs. Exit only after duplicate/replay, changed-payload, concurrency, insufficient-stock, cross-branch and reversal tests pass.
3. **T-34C — daily operations and reconciliation:** multiple actual-usage runs per Toronto business date, reason-required waste, physical count sessions, cutoff snapshots and post-cutoff movement reconciliation.
4. **T-34D — staff/admin experience and reporting:** mobile-first quantity-only workflows, role-aware catalogue/on-hand views, operational reports, accessibility, bilingual RTL/LTR and final hardening.
5. **Later gated phase:** transfers only after second location approval; recipes only after approved recipe/yield data; cost valuation only after explicit CAD accounting policy.

Provisional effort ranges (engineering days; not a commitment or approval to start implementation):

| Slice | Provisional effort | Included work / exit gate |
|---|---:|---|
| T-34A | 3–5 days | Catalogue, canonical units, immutable conversion versions and branch/item activation; verified baseline, no assumed opening balance |
| T-34B | 5–8 days | Append-only ledger, idempotency, locking, reversals, RLS/authorization and PostgreSQL concurrency/role tests |
| T-34C | 4–6 days | Actual usage runs, waste and physical-count cutoff/reconciliation behavior tests |
| T-34D | 4–7 days | Mobile-first admin/staff workflows, quantity-only reports, accessibility, bilingual RTL/LTR and operational hardening |
| **Total** | **16–26 days** | Assumes one experienced engineer, existing app conventions and no schema/helper surprises; excludes owner data gathering, deployment window and operational training |

Recurring-cost assumption: no new paid vendor, analytics service or external inventory platform is introduced. Incremental subscription cost is assumed to be $0 only while the existing database/hosting plan's included quotas are sufficient. Any required plan upgrade, additional database compute/storage, backups or egress is **TBD after measured usage and current provider pricing**; do not present $0 as a guaranteed future bill. Re-estimate each slice after inspecting the exact schema/helpers and before scheduling it.

Rollback: revoke inventory RPC EXECUTE grants and hide the inventory navigation. Preserve schema, movements and audit history; never delete ledger rows or reverse posted movements as a generic rollback.

No production data import, physical opening balance, menu integration, automatic order depletion, paid service, supplier action or deployment is part of this design. Start with synthetic isolated PostgreSQL 16 tests. Staging enablement requires a separate reviewed migration and explicit staging gate.


## 10. Owner-approved scope boundary — 2026-11-29

The owner recorded the binding scope decision in `docs/INVENTORY-SCOPE-DECISION.md`, reflected in `BOARD.md` and `WORKPLAN.md`. This supersedes the earlier proposal-only wording in this document.

1. **Selected for current launch:** T-34 single-location Inventory V1 for the one established active AZAL location.
2. **Deferred:** T-15 multi-branch inventory and inter-branch transfers until a second operating location is established and explicitly approved.
3. V1 covers verified item quantities, versioned unit conversions, an append-only stock ledger, daily actual usage, waste and physical-count reconciliation.
4. No assumed opening balance is permitted. Inventory remains untracked until an authorized person physically verifies and enters the opening quantity.
5. No automatic recipe/theoretical consumption, order-driven stock decrement, supplier purchasing, cost/margin valuation, customer-visible stock count, automatic menu availability change or checkout coupling is included.
6. Any future integration with customer ordering, menu sellability, suppliers, cost accounting or a second location requires a separately specified and owner-approved phase.

The owner decision settles the current T-15/T-34 launch sequencing only. It does **not** authorize SQL, migrations, staging/production data writes, stock seeding, deployment or live activation. Each T-34 slice must pass the implementation gates in `docs/INVENTORY-SCOPE-DECISION.md`.

## 11. Approval and implementation status — 2026-11-29

**Scope:** T-34 single-location V1 is selected; T-15 multi-branch stock/transfers are deferred. The earlier statements that T-15/T-34 remained an unresolved scope conflict are superseded by the owner's decision document and the corresponding owner-authored BOARD/WORKPLAN update.

**Implementation remains gated.** Before T-34A migration SQL is written:
- verify every referenced table, role, helper, branch field and constraint against the exact migration base;
- complete independent review of the design and close all material findings;
- freeze RPC signatures, transaction boundaries, idempotency receipt semantics, lock ordering, reversal rules and RLS/SECURITY DEFINER grants;
- add fresh-PostgreSQL behavior tests for duplicate/replayed writes, changed-payload conflicts, concurrent posting, insufficient stock, conversion races, cross-branch/role denials, count cutoff and reversal integrity;
- confirm that unknown opening quantities remain untracked until physically verified.

Keep this PR Draft until the implementation specification and design review are complete. No SQL, stock seed, checkout coupling, menu availability change, deployment or production activation is authorized by the scope decision.
