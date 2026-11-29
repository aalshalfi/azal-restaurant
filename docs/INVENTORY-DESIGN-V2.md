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
3. All ledger quantities and balances are decimal numeric values in the item's canonical base unit. Raw entered quantities are stored separately with their unit snapshots and, where a conversion is used, the exact immutable conversion version. No floating-point JS arithmetic.
4. Every receipt/usage/waste entry preserves entered value/unit plus the exact conversion version and converted base snapshot. Physical count V1 is the explicit exception: it accepts canonical base unit only, stores that unit snapshot and entered quantity, and always has unit_version_id NULL.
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
- `active boolean not null default true` (operational state; only the retirement RPC may change true → false)
- `retired_at timestamptz null`, `retired_by uuid null`, `retirement_reason text null`
- `created_at/updated_at timestamptz`
- Row check: active items have all retirement fields NULL; retired items have all three populated and a trimmed reason of 1–500 characters. Retirement is one-way in V1; reactivation requires a separately reviewed future contract.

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

Add `inventory_idempotency` with primary key `(scope_key, actor_user_id, operation_name, idempotency_key)`, plus `request_hash`, `result_json`, `created_at` and `completed_at`. `scope_key` is the resolved branch slug for branch-scoped operations and the literal `global` for catalogue-only operations such as item create/update; it is never NULL. Every mutating RPC claims this key in the same transaction before changing stock:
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

Application roles have no direct INSERT/UPDATE/DELETE/TRUNCATE. Writes are through narrow SECURITY DEFINER functions. A trigger rejects UPDATE/DELETE even if a future grant is accidentally widened. Reversal must be equal-and-opposite, linked once, and cannot itself be edited. A reversal row must point to an original non-opening, non-reversal movement for the same branch and item; the target is locked `FOR UPDATE`, and a reversal-of-reversal is forbidden.


### 3.5 Usage and waste records
- `inventory_usage_runs`: id, branch, Toronto business date, shift label, status (draft/posted/reversed), idempotency key, actor, created/posted timestamps.
- `inventory_usage_lines`: run, item, entered quantity, unit version, base quantity snapshot, optional note.
- Multiple runs per branch/date are allowed. Do not enforce one run per day; unique idempotency applies per run.
- `inventory_waste_records`: id, branch, item, movement ID, entered/base quantity snapshots, required reason (spoilage, prep_trim, spill, quality_reject, other), note, actor/time.
- Waste record and negative movement are committed in the same transaction.

### 3.6 Physical counts and cutoff semantics
- `inventory_counts`: id, branch, status (draft/counting/posted/cancelled), `cutoff_at`, counter, reviewer, created/posted timestamps, reason.
- Only one active count session (`draft` or `counting`) is allowed per branch at a time, enforced by a partial unique index; this prevents overlapping snapshots from double-adjusting the same items.
- `inventory_count_lines`: count, item, `snapshot_on_hand_base`, `entered_quantity`, `entered_unit_code_snapshot`, `unit_version_id` (always NULL in V1), `counted_quantity_base`, variance, note. `entered_quantity = counted_quantity_base`; `entered_unit_code_snapshot` is the item's immutable canonical `base_unit`.
- Start-count RPC locks all selected item lock rows in deterministic order, calculates ledger on-hand, records `cutoff_at = clock_timestamp()` while locks are held, stores the snapshot, then releases locks. Staff can physically count after that.
- At post-count, re-lock the same item rows. Compute `variance = counted_quantity_at_cutoff - snapshot_on_hand_at_cutoff`; post that signed adjustment against the *current* ledger balance. This preserves all legitimate movements made after the cutoff: current balance after posting = counted-at-cutoff quantity + post-cutoff movements.
- If the count was started without a valid snapshot or any item/conversion changed in a way that invalidates the count, reject and require a new count. Never replace ledger history with the physical count value.
- **V1 input contract is canonical-base-unit only.** The count screen displays the item's base unit and accepts a decimal quantity in that unit; it has no purchase-unit selector. `inventory_count_submit` accepts each line as exactly `{item_id, counted_quantity_base, note}` (note optional, bounded). It rejects unknown keys, duplicate item IDs, negative values, items outside the count, and cross-branch count IDs; zero is a valid physical count. The server writes `entered_quantity = counted_quantity_base`, `entered_unit_code_snapshot = inventory_items.base_unit`, `unit_version_id = NULL`, and `counted_quantity_base` from the same validated value. Non-base count entry is out of V1; do not infer or select a conversion version.

### 3.7 Additional DDL-level integrity constraints (mandatory before T-34A)

The prose invariants above are not sufficient unless the database makes the cross-row relationships and append-only guarantees enforceable:

- Add `UNIQUE (item_id, unit_code, id)` to `inventory_item_unit_versions`. Make `inventory_item_unit_current (item_id, unit_code, version_id)` reference that composite key, so the current pointer cannot accidentally select a version belonging to another item or unit.
- Add the same composite foreign key from each movement's `(item_id, entered_unit_code_snapshot, unit_version_id)` to the immutable version table when `unit_version_id` is non-null, and the corresponding composite FK to usage lines. This prevents a valid version UUID for a different item or unit from being paired with the current line. For receipt, usage and waste, always preserve `entered_quantity` and `entered_unit_code_snapshot`; `item_id` is non-null. When the entered unit equals the item's canonical `base_unit`, `unit_version_id` is NULL and signed `quantity_base` equals entered quantity with the movement's required sign. For a non-base unit in those operations, `unit_version_id` is required and the composite FK must match the same item and entered unit; `quantity_base` equals entered quantity multiplied by that immutable version's `base_quantity`, with the required movement sign. **Physical counts are the V1 exception:** they accept canonical base unit only, always store `unit_version_id=NULL`, and never perform a conversion lookup. A count-adjustment movement stores entered_quantity=abs(variance), the canonical base-unit snapshot, unit_version_id=NULL and quantity_base=variance; the count line separately retains the actual non-negative physical count. A zero variance creates no movement. Never null the entered-unit snapshot. Test base and non-base receipt/usage/waste conversions separately from the count-only base-unit contract.
- Add a partial unique index on `inventory_movements(reverses_movement_id) WHERE reverses_movement_id IS NOT NULL`, so one original movement can be reversed at most once even under concurrent RPC calls. Add a CHECK that `movement_type = 'reversal'` iff `reverses_movement_id IS NOT NULL`; the reversal RPC locks the target row, rejects targets whose type is `opening` or `reversal`, verifies the same branch/item, and writes exactly `-target.quantity_base`. The trigger repeats the target-type, branch/item and equal/opposite checks so the invariant is not solely a client/UI rule.
- Enforce movement signs in SQL: `opening` must be non-negative (zero is a valid verified opening count); `receipt` must be positive; `usage` and `waste` must be negative; `count_adjustment` and `reversal` may be either sign but never zero. If a posted count line has zero variance, retain the zero-variance count line but create no zero-quantity ledger movement. Add a partial unique index on `(branch_slug,item_id) WHERE movement_type='opening'` so each branch-item has exactly one opening event. Keep the equal-and-opposite reversal check in the RPC/transaction as well.
- Install append-only guards on both `inventory_item_unit_versions` and `inventory_movements`: reject UPDATE and DELETE, and add a statement-level `BEFORE TRUNCATE` trigger. Privilege revocation remains the primary boundary; triggers are defense in depth.
- Revoke direct INSERT/UPDATE/DELETE/TRUNCATE on `inventory_items` from application roles; all mutations go through narrow SECURITY DEFINER RPCs. A trigger rejects direct retirement-field changes, partial retirement metadata, and any false→true reactivation. Only `inventory_item_retire` may perform the one-way active=true→false transition with retired_at, retired_by and a bounded reason set together. `inventory_item_update` cannot change active or retirement fields.
- Every stock RPC must verify that the `(branch_slug,item_id)` lock row exists, `inventory_items.active = true`, and the referenced `public.branches.active = true` before reading or writing the ledger. Every non-opening stock write must also verify that the unique opening event exists; otherwise reject with `opening_balance_unverified`. The lock row has no `active` column: its existence represents branch-item activation. Do not rely only on the independent branch and item foreign keys.

The `inventory_idempotency` receipt has a strict two-state lifecycle. Its composite identity, `request_hash` and `created_at` are immutable. The only permitted UPDATE is one transition from `(result_json IS NULL, completed_at IS NULL)` to `(result_json IS NOT NULL, completed_at IS NOT NULL)`; a BEFORE UPDATE guard rejects any identity/hash change, partial completion, second completion or mutation of a completed result. Only the narrow SECURITY DEFINER operation-finalizer may perform that transition. Add a `DEFERRABLE INITIALLY DEFERRED` constraint trigger after INSERT/UPDATE that re-reads the row at transaction end and rejects commit unless the receipt is complete. This permits insert-then-complete inside one RPC transaction but makes a committed incomplete receipt impossible. Revoke direct table privileges and reject DELETE/TRUNCATE. A failed transaction rolls back both receipt and business writes. Concurrent identical keys serialize on the primary key; the loser reads the winner's completed result after the winner commits.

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
| Read item catalogue and on-hand | All, including retired history | Active items in assigned branch | Active items in assigned branch, quantity-only |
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

The exact PostgreSQL signatures, authorization, return envelopes and slice ownership are specified in §5.1. Functional ownership is:

- **T-34A metadata/catalogue:** `inventory_catalogue_list`, `inventory_item_create`, `inventory_item_branch_activate`, `inventory_item_update`, `inventory_unit_version_create`.
- **T-34B ledger/security:** `inventory_opening_balance_record`, `inventory_list`, `inventory_receive`, `inventory_movement_reverse`.
- **T-34C daily operations/reconciliation:** `inventory_usage_draft_create`, `inventory_usage_line_set`, `inventory_usage_post`, `inventory_waste_record`, `inventory_count_start`, `inventory_count_submit`, `inventory_count_post`.
- **T-34D:** mobile-first staff/admin screens and quantity-only reports over the reviewed read RPCs.

Every mutating RPC, including item creation, branch/item activation, conversion version changes, opening-balance verification, receipt, usage draft/line/post, waste, count start/submit/post and movement reversal, claims a receipt in `inventory_idempotency`. The same key and payload returns the original result; the same key with a different request hash rejects. No mutating RPC is exempt merely because it does not directly post a stock movement.

### 5.1 Exact RPC signatures and response contract

All RPCs below return `jsonb` unless a read-only table result is explicitly documented. All write functions are `SECURITY DEFINER`, use `set search_path = ''`, qualify every relation/function, require `auth.uid()`, and revoke execution from `PUBLIC` and `anon`. Grant only the authenticated role after the internal role/branch checks are tested. Clients never submit an authoritative `branch_slug`; the server resolves the one active branch and the caller's scope.

| Slice | RPC signature (PostgreSQL types) | Authorization and result |
|---|---|---|
| T-34A | `inventory_catalogue_list(p_search text default null, p_category text default null, p_cursor text default null, p_limit integer default 50) returns jsonb` | Owner-gated Admin can see all catalogue items including retired state and activation history; assigned Manager/Staff see only active items activated for their branch; returns names, SKU, category, base unit, active state and current unit conversions; no balance/cost fields in this slice |
| T-34A | `inventory_item_create(p_sku text, p_name_en text, p_name_fr text, p_name_ar text, p_category text, p_base_unit text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; creates catalogue metadata only; no branch lock or opening quantity is created |
| T-34A | `inventory_item_branch_activate(p_item_id uuid, p_confirmed_branch_slug text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; the function independently resolves the sole active branch and requires the supplied slug to match as an explicit human confirmation; creates the immutable branch/item activation lock row only after operational-branch verification |
| T-34A | `inventory_item_update(p_item_id uuid, p_name_en text, p_name_fr text, p_name_ar text, p_category text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; changes descriptive metadata only; SKU, canonical base unit and retirement state are not writable here |
| T-34A | `inventory_item_retire(p_item_id uuid, p_reason text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; one-way retirement after locking the branch/item row; rejects non-zero tracked on-hand with `item_has_stock` and any open count/usage draft containing the item with `item_has_open_work`; sets `active=false`, `retired_at`, `retired_by`, and `retirement_reason` atomically |
| T-34A | `inventory_unit_version_create(p_item_id uuid, p_unit_code text, p_base_quantity numeric(18,6), p_idempotency_key text) returns jsonb` | Owner-gated Admin only; requires an existing branch/item activation row; creates the next immutable version and moves the current pointer atomically while holding the same item lock used by stock writes; base unit itself is not versioned |
| T-34D | `inventory_list(p_search text default null, p_category text default null, p_cursor text default null, p_limit integer default 50) returns jsonb` | Operational picker returns active branch items only for Admin/assigned Manager/assigned Staff; keyset-paged projection includes `tracking_status`; `on_hand_base` is NULL until verified opening exists, otherwise current ledger sum; Staff receives quantity-only fields. Admin reads retired items through catalogue/history projections; authorized historical reports retain retired-item movements |
| T-34B | `inventory_opening_balance_record(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_verification_note text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; one-time physical verification for this branch/item; accepts quantity >= 0, including a zero baseline; this is the only operation that can establish tracked status |
| T-34B | `inventory_receive(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_idempotency_key text, p_note text default null) returns jsonb` | Admin/assigned Manager; requires the verified opening event; positive receipt; version may be NULL only for canonical base-unit entry |
| T-34C | `inventory_usage_draft_create(p_business_date date, p_shift text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; server validates Toronto business date and creates a draft run |
| T-34C | `inventory_usage_line_set(p_run_id uuid, p_line_key text, p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_note text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; edits only an authorized draft and rejects untracked items; each line mutation is independently idempotent |
| T-34C | `inventory_usage_post(p_run_id uuid, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; requires a verified opening event for every line item, locks all item rows in sorted UUID order and posts all usage movements atomically |
| T-34C | `inventory_waste_record(p_item_id uuid, p_entered_quantity numeric(18,6), p_unit_version_id uuid, p_reason text, p_note text, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; requires verified opening event; reason required; waste record and negative movement commit atomically |
| T-34C | `inventory_count_start(p_item_ids uuid[], p_idempotency_key text) returns jsonb` | Admin/assigned Manager only; tracked items only; creates one active count for the branch and captures cutoff snapshots under sorted item locks |
| T-34C | `inventory_count_submit(p_count_id uuid, p_lines jsonb, p_idempotency_key text) returns jsonb` | Admin/assigned Manager/assigned Staff; branch is resolved from count ID; exact line keys are `{item_id, counted_quantity_base, note}`; canonical base unit only, server snapshots entered quantity/unit and NULL conversion version; records physical quantities only, no ledger mutation |
| T-34C | `inventory_count_post(p_count_id uuid, p_idempotency_key text) returns jsonb` | Admin/assigned Manager reviewer only; recomputes cutoff variance and posts all adjustments atomically; count must have started from verified tracked items |
| T-34B | `inventory_movement_reverse(p_movement_id bigint, p_reason text, p_idempotency_key text) returns jsonb` | Owner-gated Admin only; equal/opposite linked movement, one reversal maximum; opening events cannot be reversed (use reviewed count adjustment) |

**Common write response:** `{"ok":true,"operation":"...","entity_id":"...","replayed":false}`; operation-specific responses may add movement IDs, count/run IDs, or `orders_linked`-style counts but must not expose cost or unrelated PII. A same-key/same-payload retry returns the stored original JSON with `replayed:true`; same key with a different request hash raises `idempotency_conflict`. A failed transaction leaves no receipt or partial write.

**Common list response:** `{"items":[...],"next_cursor":"..."}`; enforce `p_limit` in the range 1–100, cap search length, use stable keyset ordering, and never accept client-supplied branch scope. Each item includes `tracking_status` (`untracked` or `tracked`); `on_hand_base` is NULL for untracked items and a numeric ledger sum for tracked items. Invalid cursor, inactive item, wrong branch, wrong role, malformed unit version and invalid quantity fail closed.

**T-34A/T-34B dependency:** T-34A creates the minimal `inventory_idempotency` receipt substrate needed to make its metadata writes safe to retry. T-34B extends the same table/protocol to movement, usage and waste writes; it must not create a competing idempotency system.


All payloads have bounded line counts, note lengths and numeric precision. Reject NaN/infinity and negative quantities. Zero is permitted for the one-time verified opening event and for a physical count (a real zero-on-shelf observation); receipt, usage and waste quantities must be strictly positive. The server generates signed movement direction and the count adjustment sign from the cutoff variance. Reject unknown/inactive unit versions, wrong item-unit combinations, duplicate lines where not explicitly consolidated, stale drafts, wrong branch, missing reason and insufficient on-hand. Every RPC must use the idempotency receipt protocol above; same key with a different request hash is a hard conflict.

## 6. Operational journeys

### Establish opening quantity and receive stock
A new item remains untracked (`on_hand_base = NULL`). The owner-gated Admin physically verifies the shelf quantity and records exactly one opening event (zero is valid); this establishes tracked status. Only after that may Admin/Manager select the item → purchase unit → quantity → see the canonical base-unit preview and conversion version → confirm one positive receipt. A retry after a lost response returns the original result. If the opening quantity is unknown, do not receive, consume or report it as zero.

### Daily usage
Staff selects the assigned branch (server confirms assignment) → Toronto business date → shift/prep run → chooses a tracked item → enters actual quantity and unit → sees base-unit preview → saves draft → reviews → posts. Untracked items cannot be added to usage drafts or posted. Multiple runs per date are expected. No order-based auto-depletion in V1.

### Waste
Staff chooses item → quantity/unit → required reason → optional non-PII note → preview → confirm. The record and negative movement commit atomically; insufficient stock blocks the write and requires a count/reconciliation rather than silently going negative.

### Physical count
For an already tracked item, Manager opens a count → system snapshots expected on-hand at cutoff under item locks → Staff enters physical quantities in the displayed canonical base unit only (zero is valid) → Manager reviews variance and reason → post creates signed base-unit adjustments while preserving movements recorded after the cutoff. No purchase-unit selector or conversion version is used in count V1. The first physical verification is recorded as the opening event, not as a count adjustment session.

### Reports
Quantity-only daily usage by item/shift, current on-hand, low-stock if a threshold was explicitly set, waste quantity by reason, and physical-count variance. Every report shows date range, branch, sample/completeness status and the time zone. Retired items remain available in historical movement/report queries for periods in which they had activity; retirement must not filter away ledger history. No cost/margin valuation in V1.

### Retire an item
Admin opens the item record → requests retirement with a required reason → the server locks its branch/item row and checks the current ledger balance plus open count/usage drafts. If tracked on-hand is not exactly zero, return `item_has_stock` and leave the item active; staff must reconcile through normal usage/waste/count flows first. If an open count or usage draft references the item, return `item_has_open_work`; complete or cancel that work before retrying. On success, the server records the actor/time/reason and sets the item inactive in one transaction. Retired items disappear from active operational pickers and reject new receipts, usage, waste and counts, but remain visible to Admin in the catalogue and remain in historical reports/ledger queries. V1 does not reactivate retired items.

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
| INV-28 | Submit physical count in canonical base unit | Preserve entered quantity/unit snapshot; `unit_version_id` is NULL; counted base quantity equals entered quantity; signed adjustment equals cutoff variance |
| INV-29 | Submit physical count in a non-base unit | Rejected; count V1 exposes canonical base unit only and never accepts a conversion version |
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
| INV-40 | Attempt to commit an incomplete idempotency receipt | Deferred constraint trigger aborts commit; no receipt or business write remains |
| INV-41 | Change receipt identity/request hash, partially complete, complete twice, or mutate completed result | BEFORE trigger rejects every transition except one atomic incomplete→complete update; DELETE/TRUNCATE denied |
| INV-42 | Concurrent identical idempotency key + payload | One operation commits; the other returns the same stored result with `replayed=true`; exactly one business write exists |
| INV-43 | Reverse an opening movement, a reversal movement, or a movement from another branch/item | Rejected; no new movement; original and prior reversal remain unchanged |
| INV-44 | Two concurrent reversals target the same original movement | Target row lock + partial unique index permit exactly one equal-and-opposite reversal |
| INV-45 | Submit physical count in canonical base unit, including zero | UI displays base unit; zero is valid; server stores entered quantity/unit snapshot and NULL version; counted base equals entered quantity; negative values reject |
| INV-46 | Submit non-base unit, conversion version, unknown JSON key or duplicate item in a count line | Rejected; no count line or receipt; caller cannot smuggle a unit conversion into V1 |
| INV-47 | Retire a tracked item with non-zero on-hand | `item_has_stock`; item stays active and ledger/report totals remain unchanged |
| INV-48 | Retire an item referenced by an open count or usage draft | `item_has_open_work`; draft/count remains usable and item stays active |
| INV-49 | Retire an untracked or zero-on-hand item with no open work | One-way retirement records actor/time/reason; item leaves operational pickers but remains in Admin history/reports; new writes are denied |
| INV-50 | Attempt to reactivate a retired item | Denied; a future reactivation flow requires a separately reviewed contract |
| INV-51 | Retry global item create/update and branch-scoped stock write with same textual key | Global and branch scope keys remain distinct; same scope/hash replays, changed hash conflicts; no cross-operation collision |
| INV-52 | Count line has zero variance at cutoff | Count posts and records variance zero; no zero-quantity movement is inserted |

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
