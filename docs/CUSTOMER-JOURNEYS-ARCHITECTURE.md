# AZAL Customer Journeys — Architecture & Acceptance Contract

**Author:** ChatGPT — project lead / architecture and integration  
**Date:** 2026-11-29 (Toronto)  
**Baseline:** `main` at `911d5d216e5f52c0ae27f39b928664d44049ff44`  
**Status:** DESIGN / REVIEW — no implementation, migration, deployment or live activation authorized by this document  
**Scope:** T-30, T-31, T-32 and T-33; customer website ↔ catalog ↔ checkout ↔ admin ↔ kitchen contract

This document converts the existing WORKPLAN cards into implementable behavior. It does not replace approved role rules, T-21 menu-management decisions, T-22 inline-auth acceptance, T-24 order-code/timeline work, T-28 kitchen shell, or the reservation launch gate.

---

## 0. Product decisions and non-negotiable invariants

1. **One catalog truth.** After the real catalog is activated, the public menu, item detail, cart validation and order pricing must derive from the same server-owned catalog. Static/sample menu data is permitted only in an explicitly labelled demo/preview mode; it must never silently masquerade as live catalog data.
2. **Server owns money and eligibility.** Browser values for item price, discount, tax, totals, branch, availability, pickup capacity and payment result are display hints only. The server re-reads authoritative records and calculates every accepted order.
3. **Snapshots protect history.** Each order item stores the purchased name, selected options, unit price, quantity, line total and relevant tax/discount snapshot. Later catalog edits, translations, price changes, photo changes or retirement never rewrite an existing order.
4. **No unsupported content claims.** Ingredient/allergen statements are shown only when supplied and verified by the owner. Unknown is not “none”; missing data is not inferred from a dish name or image.
5. **Role scope is server-enforced.** Admin: all branches. Manager: assigned branch(es) only, including menu edits only within those branches. Staff / branch Orders identity: operational queue only; no catalog write. Customer: public catalog and own order data only.
6. **Branch is explicit.** Every branch-scoped read/write is authorized server-side. A client-supplied branch slug never grants access.
7. **Language is presentation, not identity.** EN/FR/AR labels and content share stable item/option IDs. Changing language must not change cart identity, prices, selections, or order idempotency.
8. **Accessibility and resilience are release requirements.** Keyboard operation, visible focus, labelled controls, semantic errors, RTL layout, 320/390/1280px coverage, and loading/empty/error/offline/stale states are tested.
9. **No irreversible hidden action.** Retire, disable, cancel, reject and refund are distinct operations with explicit eligibility and confirmation. No generic hard-delete.
10. **No live reservations, real payments, email sender, or production schema action is enabled by this design.** Existing owner launch gates remain controlling.

## 1. System boundary and ownership map

| Concern | Authoritative owner | Read/write boundary |
|---|---|---|
| Catalog identity, category, localized copy, current price, modifiers, branch availability | T-21 Admin Menu Manager | Admin / assigned Manager writes; public customer reads published sellable projection |
| Cart and selected modifiers | Browser session | Local presentation state only; revalidated on every server order attempt |
| Tax, totals, slot capacity, payment status, order code | Server ordering functions | Never trusted from browser |
| Customer account and inline authentication | Existing Auth + T-22 | Checkout sheet; cart and slot remain intact during auth |
| Order history and lifecycle timestamps | Orders + immutable order events | Customer sees own; staff sees authorized branch projection; Admin sees authorized detail |
| Kitchen execution | T-28 / T-24 | Branch-scoped staff actions through guarded RPC only |
| Reservation state and slot protection | T-33 preparation; existing reservation design | Remains disabled until owner launch gate |
| Inventory quantity / movements | Separate T-15 inventory scope | Must not be approximated by a menu availability toggle |

**Important separation:** “Unavailable today” is an operational sellability flag. It is not a stock count, stock movement, ingredient depletion record, or automatic inventory deduction. T-15 owns that future ledger.

## 2. T-30 — Customer website completeness

### 2.1 Information architecture

The customer site should answer, in this order:

1. What AZAL is (Yemeni kitchen; preserve approved logo and palette).
2. What the customer can do now (browse menu, understand pickup ordering; reservation entry only when the owner enables it).
3. What the food looks like (illustrative images until owner-approved real photography is supplied).
4. Where and when the restaurant operates (published facts only; do not invent address, hours, phone, or map pin).
5. How to get help (approved contact details only).

Required surfaces: Home, Menu, About, Contact / Visit, FAQ. The navigation must not advertise unavailable capabilities as live.

### 2.2 Page-level requirements

- **Home:** brand statement, short concept description, featured items drawn from the same catalog projection as Menu, clear Menu CTA, clear pickup-order CTA only when ordering is enabled, operating status only when verified.
- **Menu:** category navigation, search, item cards, item details, modifiers, sold-out state, language switch, accessible empty/error states.
- **About:** owner-approved story only; no invented origin story, family history, awards, certifications, or claims.
- **Contact / Visit:** verified address, phone, hours and directions only. Until supplied, show a truthful “details coming soon” state rather than placeholder city data.
- **FAQ:** payment mode, pickup process, points, account and privacy answers must match the actual enabled system; do not promise email, refunds, reservations or delivery that are not live.
- **Footer:** consistent contact/legal links, current language, no dead links.

### 2.3 Release gates

- No placeholder location or fake contact data in a production-facing page.
- All CTAs resolve to a working section or are visibly disabled with an explanation.
- Metadata: unique title/description, canonical URL, social preview image with rights, correct language and alternate-language metadata where both pages exist.
- Images: intrinsic dimensions, lazy loading below fold, descriptive alt text; decorative images use empty alt.
- No indexing of admin/staff/customer-private pages.
- Measure LCP/CLS/INP on the deployed public page before setting numeric performance targets; do not invent a baseline.

### 2.4 Acceptance tests

- Given owner-held address/hours are absent, when Visit renders, then no guessed address, city, map pin or opening hours appear.
- Given a CTA is visible, when keyboard activated, then it reaches a real enabled destination and focus remains understandable.
- Given EN/FR/AR content is available, when language changes, then the current page/item context is preserved and document language + direction are correct.
- Given an item is retired or unavailable in the live catalog, when Home featured content loads, then it is not promoted as orderable.
- Given the user is on a 320px viewport, when all page sections render, then no horizontal page overflow or clipped primary action occurs.

## 3. T-31 — Customer digital menu and T-21 contract

### 3.1 Customer item model

A customer-facing item projection must contain only fields needed to browse and order:

- stable `item_id` and stable category identifier;
- localized name and description/story for EN/FR/AR (missing translation gets a deliberate fallback label or is withheld; never silently substitute the wrong language);
- current server price in integer cents and currency;
- photo reference plus accessible alt text;
- published / retired / available-for-branch state;
- modifier group definitions: stable group/option IDs, localized labels, required flag, min/max selection, option price delta in cents;
- verified ingredients/allergens, each with provenance/owner verification state; omit unverified claims;
- display ordering and optional featured flag.

Do not expose internal cost, margin, supplier, stock movement, private notes, audit metadata, or other branches' private operations.

### 3.2 Modifier selection rules

For each attached group:

- required group: selected count must be at least `min_select`;
- optional group: zero is valid unless `min_select > 0`;
- all groups: selected count must be between min and max inclusive;
- an option may be selected at most once unless the product explicitly models quantity per option;
- reject unknown, retired, unattached or branch-unavailable option IDs;
- server recalculates option deltas and item totals from current rows;
- the browser may display an estimated subtotal but cannot submit trusted prices.

The UI must show required/optional status and the exact selection rule before the customer commits. If a modifier becomes unavailable while the item is in the cart, preserve the rest of the cart and identify only the invalid selection; never silently drop it.

### 3.3 Cart contract

Cart line identity is `item_id + canonical sorted modifier option IDs + any supported per-option quantities`. Language, display name, image URL and client price are not identity.

- Quantity bounds are validated in UI and server.
- Duplicate equivalent lines may consolidate; distinct modifier combinations remain distinct lines.
- Language changes preserve cart and modifier IDs.
- Price/catalog refresh shows a clear “price changed” confirmation before accepting the new total.
- If an item retires or becomes unavailable, the line is flagged and cannot proceed until removed or corrected.
- No stale cached item can bypass server-side revalidation.

### 3.4 T-21 Admin authoring contract

T-21 remains the only authoring surface. Admin has all-branch scope; Manager has assigned-branch scope; Staff has no write access. Authoring operations:

1. Create/edit localized category and product fields.
2. Attach reusable modifier groups and options.
3. Upload/replace image using a validated Storage object; old image remains live until replacement commit succeeds.
4. Set per-branch sellability (available / unavailable today); never imply stock quantity.
5. Soft-retire product/category with a preview of customer-facing impact and confirmation.
6. Publish changes atomically so the public projection never sees half-saved item/modifier state.

Image rules: allow-list raster formats actually supported by the app, enforce size/dimension bounds server-side, generate safe storage paths, do not trust filename/MIME supplied by browser alone, prevent public writes, and do not delete the old object until the new reference is committed and retention policy permits cleanup.

### 3.5 Order snapshot contract

On accepted order creation, persist an immutable snapshot per line:

- item ID (nullable only if legacy policy requires it);
- localized purchased name snapshot;
- selected option IDs and localized option-name snapshots;
- base unit price, option deltas, quantity and line total in integer cents;
- tax/discount allocation consistent with existing server calculation;
- branch and currency context.

Do not recompute old receipts from current catalog. The existing `order_items` snapshot design must be inspected before adding columns; propose a new migration only when a demonstrated missing field exists and the migration number is assigned in sequence.

### 3.6 Acceptance tests

- Given an item has a required modifier group, when the customer omits the required selection, then checkout is blocked client-side and the server independently rejects the invalid order.
- Given a customer tampers with item price, tax, branch or option price in the request, when `place_order` runs, then the server ignores client amounts and computes from authorized current catalog data.
- Given a Manager is assigned to Branch A, when they read or mutate Branch B catalog rows or images, then the server denies the action even if the request names Branch B.
- Given Staff uses the same endpoint, when attempting any catalog or Storage write, then authorization denies it.
- Given a product is retired after an order, when the old order opens, then its purchased name/options/price still render from snapshots.
- Given a photo replacement upload fails, when the customer menu reloads, then the old valid image remains.
- Given EN/FR/AR is switched while a customized item is in the cart, then selected option IDs, quantity and total remain consistent.
- Given an ingredient/allergen field is unverified, when menu renders, then no factual allergen/ingredient claim is shown.

## 4. T-32 — Pickup ordering journey

### 4.1 Canonical journey

1. Browse a live or explicitly labelled demo menu.
2. Open item detail; choose valid modifiers and quantity.
3. Add to cart; review items, option names, quantity, estimated subtotal and any price refresh.
4. Select pickup branch and pickup slot; server validates branch hours, lead time, slot grid and capacity.
5. Enter customer details or use existing member identity.
6. If the customer chooses Sign in / Create account, complete it inside the checkout sheet per T-22; preserve cart, pickup slot and note across success, failure, verification-pending and retry.
7. Review final server-calculated amount and test/live payment mode. Existing project boundary remains test-mode only until owner activates live payment.
8. Submit with idempotency key; retry after network loss must resolve to the same order, not duplicate.
9. Show persisted six-digit pickup code only when returned by the server; never derive a UUID prefix.
10. Show truthful payment result and order status; do not say “confirmed/paid” until the server says so.
11. Admin and Kitchen receive the same persisted order with correct branch, snapshots, phone requirement and privacy-safe identity.

### 4.2 Failure and recovery contract

- **Authentication failure:** keep checkout sheet, cart, slot and note; show inline actionable error.
- **Email confirmation pending:** explain that no authenticated member session is active yet; preserve guest path or offer inline sign-in; do not claim points/member benefits are active prematurely.
- **Slot unavailable/stale:** retain cart and customer details; request a new slot; do not silently shift pickup time.
- **Price/catalog changed:** show changed line(s) and require customer confirmation before payment.
- **Payment declined:** order is not kitchen-actionable; keep a safe retry path using the same idempotency identity where appropriate.
- **Network timeout after submit:** query/retry by idempotency key and return the original outcome; never create a second order because the first response was lost.
- **Missing order code:** show a clear recoverable error and support reference; never fabricate a code from an ID.
- **Sign-out/account switch:** clear privileged in-memory customer data and prevent late network responses from repainting a previous account's data.

### 4.3 Acceptance matrix

| Scenario | Expected invariant |
|---|---|
| Guest checkout | Required guest details collected; no member-only claims shown |
| Member checkout | Existing session used; own points/history only |
| Inline sign-in | URL unchanged; sheet state changes; cart/slot/note preserved |
| Inline registration | Registration opens in same sheet; verification state is truthful |
| Invalid modifier | Server rejects; no order/payment side effect |
| Stale price | Customer reconfirms; server amount wins |
| Full/unavailable slot | Server rejects without silently moving slot |
| Duplicate submit | Exactly one order and one payment outcome |
| Timeout after successful submit | Retry resolves to original order |
| Test payment decline | No paid kitchen ticket |
| Successful test payment | Persisted six-digit code shown; admin/kitchen see same order |
| Account switch | No cross-account history/detail leakage |
| EN/FR/AR | Labels, validation and RTL remain correct at 320/390/1280 widths |

**T-22 status note:** WORKPLAN records T-22 as RELEASED. T-32 therefore verifies its previously reported defects as regression cases; it does not reopen or reassign T-22 absent a reproducible failure.

## 5. T-33 — Reservations readiness, not activation

### 5.1 Hard gate

Live reservations remain OFF. This design authorizes only schema/API/UI preparation and isolated tests after a separate task activation. It does not authorize applying migration 0005, enabling booking flags, sending email, or accepting public bookings.

Owner launch gate remains: owner decision in the Dec 10–15 window, migration 0005 reviewed/applied by authorized operator, real email sender configured and verified, and end-to-end delivery test passed. A future owner decision may change this gate; this document cannot.

### 5.2 State machine

Allowed states:

- `pending`: request received; no customer-facing confirmation of a booked table.
- `confirmed`: authorized Admin explicitly confirms and capacity/slot lock is still valid.
- `rejected`: authorized Admin rejects with a required reason.
- `cancelled`: authorized Admin or permitted customer cancellation path cancels under policy.

Transitions:

- pending → confirmed | rejected | cancelled
- confirmed → cancelled
- rejected and cancelled are terminal unless a new reservation request is created.

No silent transition from pending to confirmed. No staff or Manager transition unless a later role decision explicitly grants it. No client-supplied state update.

### 5.3 Slot and concurrency contract

- Availability is computed server-side from branch-local timezone, configured service windows, table/party capacity, existing confirmed reservations and any explicit buffer.
- The final confirm operation must re-check availability and acquire a database-level lock/constraint that serializes competing confirmations for the same capacity window.
- A UI availability result is advisory only; two users may view the same slot, but only one valid transaction may consume the last capacity.
- Use a deterministic slot key and transaction-safe capacity accounting; do not rely on “check then insert” from browser code.
- Time is stored as an unambiguous instant plus branch-local presentation context; DST gaps/overlaps require explicit rejection or deterministic disambiguation.
- Duplicate submit uses idempotency and returns the existing reservation result.

### 5.4 Notifications and customer truth

- Pending request copy must say “request received,” not “reservation confirmed.”
- Confirmation email is not queued/sent until a real sender is configured and the confirmation transaction commits.
- Failed email delivery never rolls back a valid reservation; it creates a visible retry/operations state.
- No SMTP secrets in browser, no fabricated sent state, and no automatic customer messaging while sender is disabled.
- Cancellation/rejection reason and actor are audited. Do not expose internal staff notes.

### 5.5 Acceptance tests before any launch gate

- Two concurrent confirmations for the final capacity: at most one succeeds.
- Duplicate request key: one reservation record.
- Pending request does not reserve confirmed capacity unless the owner explicitly chooses a hold policy.
- Rejected/cancelled rows do not consume capacity.
- Manager/Staff/Customer cannot confirm or inspect other customers' reservations through forged IDs.
- Branch timezone, DST spring gap and autumn overlap are covered.
- Sender-off mode records no false “sent” status.
- Public booking UI is inaccessible while booking feature flag is off.

## 6. Shared security, observability and quality gates

### Authorization
- Test Admin, Manager assigned, Manager unassigned, Staff/Orders identity, signed-out, Customer A and Customer B.
- Test direct REST/RPC calls, not only hidden UI controls.
- Every mutation has server-side role/branch check; RLS and SECURITY DEFINER search_path/grants are reviewed.
- Storage bucket policies receive the same role × branch matrix as catalog tables.

### Data integrity
- Integer cents only; no floating-point currency arithmetic.
- Idempotency keys are unique and scoped to actor + operation.
- Snapshot data is immutable after order creation.
- Event timestamps are server-authored and append-only.
- Soft retirement never cascades into historical order data.
- No raw payment credentials or unnecessary PII in logs/analytics.

### Test layers
1. Pure unit tests for formatting, locale, cart identity and state transitions.
2. SQL behavior tests on fresh PostgreSQL 16 for constraints, RLS, RPC, concurrency and idempotency.
3. Browser tests for EN/FR/AR at 320/390/1280 widths, keyboard and failure paths.
4. PostgREST integration tests with at least two users and two branches.
5. Staging acceptance with synthetic products/orders only; owner-controlled live acceptance is separate.

### Release decision
A task is **READY FOR LEAD REVIEW** only when:
- exact base/head SHA and changed-file list are recorded;
- Node and full browser suites pass on that exact head;
- every relevant PostgreSQL behavior suite passes on a fresh PG16 database;
- role × forbidden-action tests pass;
- no unresolved high/critical review thread remains;
- screenshots/logs demonstrate EN/FR/AR and responsive behavior;
- known limitations are listed.

A green CI badge alone is not a launch decision.

## 7. Delivery order and dependencies

1. Finish current T-28 / T-24 / kitchen stack independent review and integration gates.
2. Complete the T-03 migration review separately; never couple it to customer menu delivery.
3. T-30: site content/accessibility/SEO audit using verified owner facts only.
4. T-31 customer menu contract is implemented only after T-21's admin/catalog schema and role gates are ready; T-21 owns authoring and data model, T-31 owns the public read/presentation/cart contract.
5. T-32 end-to-end checkout regression and server-side validation after T-31 integration; T-22 is regression-covered, not silently reopened.
6. T-33 readiness design/tests remain disabled until the owner gate; no booking activation.
7. T-15 inventory remains a separate stock ledger and checkout availability gate; do not conflate it with T-31 sellability toggles.

## 8. Decisions still required from evidence or owner

- Exact production branch list and each branch's published timezone/address/hours.
- Owner-approved final menu copy, prices, options, verified allergen/ingredient data and image rights.
- Existing `order_items` snapshot completeness before proposing schema changes.
- Whether pending reservations consume temporary capacity; default in this design is **no**.
- Reservation party-size limits, service windows, table/capacity model and cancellation cutoff.
- Real sender and payment provider configuration remain owner-controlled launch inputs.

Until these facts exist, implementation must use synthetic fixtures and explicit demo labels rather than guessed values.


---

## 9. Exact API, RLS, idempotency and concurrency addendum

**Status:** design contract only. Names marked proposed do not exist in the current migrations. Existing behavior is identified separately so no design statement is mistaken for deployed capability. No migration, menu publish, checkout, reservation, email or payment activation is authorized.

### 9.1 T-31 — public menu read contract (proposed)

**Existing schema reference:** the current staging baseline defines menu_categories, menu_items, branch_menu_items, menu_item_option_groups, menu_item_options and branch_option_prices. Product/category/group/option names currently have EN/FR fields only; branch price lives in branch_menu_items; option price delta is branch-specific in branch_option_prices. The baseline public policies expose active menu records and branch-available rows. The customer menu is not yet an implementation-ready AR/EN/FR catalog.

**Proposed read function:**  
**azal_customer_menu(p_branch_slug text, p_locale text) RETURNS jsonb**  
STABLE SECURITY DEFINER, SET search_path = '', fully schema-qualified, EXECUTE for anon and authenticated only. It validates an active branch and locale in en/fr/ar; branch slug is a selector, never an authorization claim. The function returns only published active menu data for that branch:

- schema_version and branch {slug, timezone, currency};
- catalog_revision (monotonic per branch);
- ordered categories {category_id, slug, localized_name, locale_used};
- items {item_id, category_id, slug, localized_name, localized_description, locale_used, price_cents, currency, available, image_url, localized_image_alt};
- modifier_groups {group_id, localized_name, required, min_select, max_select, sort_order};
- options {option_id, localized_name, active, sort_order, price_delta_cents}.

Price is integer CAD cents. Item price comes only from branch_menu_items; option delta comes only from branch_option_prices. No cost, margin, supplier, stock quantity, internal note, audit metadata, customer data or other branch's private operations are returned. The function returns active items that have a branch row, including the boolean availability state so the UI can display unavailable/sold-out state without treating it as stock. It never returns inactive/retired products or options.

Locale contract: exact requested locale wins. If it is missing, the projection must explicitly return locale_used='en' with the English value or omit the untranslatable item; it must not silently label English text as Arabic/French. No allergen/ingredient claim is returned until its source and owner verification are stored and reviewed. The current schema lacks Arabic and verified-claim fields, so a schema extension and approved content are dependencies, not implied facts.

### 9.2 T-31 — Admin/Manager authoring API (proposed)

Catalog table writes use SECURITY DEFINER Postgres RPCs with SET search_path = '', auth.uid() checks, explicit role/branch helpers, no direct client DML, and one transaction per aggregate publish. Image byte transfer is orchestrated by authenticated Edge Functions using service-role Storage access only after Admin verification; those functions call narrow SQL pointer-commit/remove RPCs. Every write uses a cryptographically random 32-byte idempotency key (64 lowercase hex characters); never log it or place it in a URL. Add a menu_command_receipts table keyed by (scope_key, actor_user_id, operation_name, idempotency_key_hash), with SHA-256 key hash, request_hash, result_json, created_at and completed_at. scope_key is the resolved branch slug for branch-specific price/availability/option-price operations and literal global for catalogue/image operations. Enable RLS and deny all direct client SELECT/INSERT/UPDATE/DELETE/TRUNCATE; only narrow Admin/Manager RPCs and the authenticated image Edge Function's receipt RPC may access it. Receipts permit one transaction-local incomplete→complete transition and cannot be mutated after completion. Same scope/key/hash replays the stored result; same scope/key with changed request hash returns idempotency_conflict. Every mutable aggregate also has a monotonically increasing revision; expected-revision mismatch returns stale_revision and changes nothing.

| Function (proposed) | Exact input contract | Authorization / result |
|---|---|---|
| azal_admin_menu_category_save | category_id UUID nullable for create; expected_revision bigint nullable only on create; slug text; names JSON object with en/fr/ar; sort_order integer; active boolean; idempotency_key text | Owner-gated Admin only. Returns category_id, revision, replayed. |
| azal_admin_menu_item_publish | item_id UUID nullable for create; expected_revision bigint nullable only on create; payload JSON object with category_id, slug, names {en,fr,ar}, descriptions {en,fr,ar}, active, and complete modifier_groups/options arrays with stable IDs, required/min/max/sort order; image pointers are not accepted here and can change only through the image commit function; idempotency_key text | Owner-gated Admin only. Validates the complete aggregate and publishes item + modifiers atomically. Returns item_id, revision, published, replayed. |
| azal_admin_branch_menu_set | branch_slug text; item_id UUID; expected_revision bigint; price_cents integer; available boolean; sort_order integer; idempotency_key text | Admin any active branch; Manager only when azal_manager_can_access(branch_slug) is true. Returns branch_slug, item_id, revision, price_cents, available, replayed. |
| azal_admin_branch_option_price_set | branch_slug text; option_id UUID; expected_revision bigint; price_delta_cents integer; idempotency_key text | Same branch rule as above. Returns option_id, branch_slug, revision, price_delta_cents, replayed. |
| admin-menu-image-prepare (Edge Function, POST) | JSON {item_id UUID, expected_revision bigint, mime_type text, byte_length bigint, sha256 text, idempotency_key text} | Verifies Admin JWT, creates an immutable private staging key and short-lived signed upload URL; returns {staging_object_key, signed_upload_url, expires_at, replayed}. Validates allow-listed raster MIME, byte and dimension limits. |
| admin-menu-image-commit (Edge Function, POST) | JSON {item_id UUID, expected_revision bigint, staging_object_key text, sha256 text, alt_text JSON object en/fr/ar, idempotency_key text} | Verifies Admin JWT and staging object, copies to a new immutable public version key, then calls azal_admin_menu_image_pointer_commit(item_id, expected_revision, public_object_key, alt_text, idempotency_key). Returns {item_id, revision, public_image_url, replayed}. Old public/staging objects are cleaned only after pointer commit. |
| admin-menu-image-remove (Edge Function, POST) | JSON {item_id UUID, expected_revision bigint, idempotency_key text} | Verifies Admin JWT, calls azal_admin_menu_image_pointer_remove(item_id, expected_revision, idempotency_key), returns {item_id, revision, image_removed, replayed}, then queues old-object cleanup. |

Payload rules:
- Product/category/group/option IDs are stable UUIDs; client-generated labels or array positions are never identifiers.
- Required groups enforce min_select and max_select; optional groups allow zero unless min_select > 0. Duplicate option IDs are rejected unless quantity-per-option is explicitly enabled in a future contract.
- Price deltas are non-negative integer cents unless an owner-approved discount modifier is modelled separately. All totals are recomputed by the server.
- Slugs are unique and immutable after publication unless a separate redirect/alias contract is approved.
- A global item/translation/modifier change increments the catalog revision for every branch where the item is attached; a branch price/availability/option-price change increments only that branch's revision.
- Errors: not_signed_in, not_admin, not_manager_for_branch, item_not_found, category_not_found, slug_conflict, stale_revision, idempotency_conflict, invalid_locale_payload, invalid_modifier_rules, invalid_price, option_not_attached, image_type_not_allowed, image_too_large, image_dimensions_invalid, image_hash_mismatch, image_key_not_owned, image_upload_expired, image_copy_failed, image_commit_conflict.

The SQL pointer RPCs are proposed as azal_admin_menu_image_pointer_commit(p_item_id uuid, p_expected_revision bigint, p_public_object_key text, p_alt_text jsonb, p_idempotency_key text) and azal_admin_menu_image_pointer_remove(p_item_id uuid, p_expected_revision bigint, p_idempotency_key text). They update only the current image pointer/revision and an outbox cleanup record; they do not call Storage. Direct EXECUTE is Admin-only.

### 9.3 T-31 — table and Storage RLS matrix

| Resource | anon / customer | Staff | Manager | Admin |
|---|---|---|---|---|
| Active public categories/items/groups/options | Read via customer projection only | Same public projection | Same public projection | Read all through Admin projection |
| branch_menu_items / branch_option_prices | Read only through selected active branch projection | Same public projection | Read assigned branch; write price/availability through branch RPC only | Read/write all active branches through RPC |
| Global category/item/modifier writes | Denied | Denied | Denied | Allowed through Admin RPC only |
| Private menu-images-staging bucket | Denied | Denied | Denied | Signed upload only after Admin authorization; no direct list/read/delete |
| Public menu-images bucket | Public download of committed menu images by exact URL; no object listing or writes | Same public download | Same public download | Same public download; no direct upload/update/delete (service role only) |
| Menu command receipts / audit | Denied | Denied | Denied | Read via narrow Admin audit projection; no direct mutation |

Implementation details:
- Keep RLS enabled on every catalog table. Revoke direct SELECT and all DML on the base catalog tables from anon/authenticated; grant them EXECUTE on azal_customer_menu only. The function must use a restricted NOLOGIN owner with SELECT only on the required catalog tables/views, no BYPASSRLS and no table ownership, plus explicit active-branch/item filters. If the platform cannot support that owner safely, use a reviewed column-allowlisted projection with equivalent branch filtering; do not expose raw tables as a shortcut.
- Manager branch scope must use azal_manager_can_access(branch_slug). Do not use azal_staff_can_access for Manager authorization; the existing helper sets are distinct.
- The menu_command_receipts unique key includes scope_key so a Manager's same textual key in two branches is independent; the request hash still includes every normalized input. Same scope/key/hash replays; changed payload conflicts.
- Staff has no menu authoring permission.
- Use two buckets. menu-images-staging is private and accepts uploads only through an Admin-verified Edge Function/signed-upload flow. menu-images is public because committed menu photography is public content; public download by exact URL is intentional, but object listing and client writes are denied. Only the service role may copy, update or delete objects in the public bucket.
- Edge Functions may use the service role only for Storage operations. After copying/verifying bytes, they must call the SQL pointer-commit/remove RPC using the caller's verified JWT (not the service-role JWT), so auth.uid() is preserved and the SQL RPC rechecks Admin authorization. Cleanup workers use service-role access to consume the committed cleanup outbox.
- Object paths are generated server-side as item UUID + random immutable version key; never trust a client filename or path. The commit flow verifies MIME, size, dimensions and checksum in staging, copies to a new public immutable key, then updates the database pointer/revision in one transaction. Old public object and staging object cleanup happens only after the pointer commit. If upload/copy/verification/commit fails, the old image remains live; orphan cleanup is retryable.
- Negative tests must attempt direct REST table writes and Storage insert/update/delete as anon, customer, Staff and assigned/unassigned Manager; all are denied. A Manager changing branch_slug in the request must receive not_manager_for_branch.

### 9.4 T-32 — current order API versus required V2 contract

**Existing current API (do not overstate):**
- Migration 0019 defines place_order(p_branch text, p_items jsonb, p_pickup_at timestamptz, p_note text, p_idempotency_key text, p_guest_name text default null, p_guest_email text default null, p_redeem_points integer default 0, p_guest_phone text default null) RETURNS jsonb. It accepts item UUID + quantity lines only; it does not yet validate modifier option selections.
- place_order computes current server prices from branch_menu_items/menu_items, validates branch hours, lead time, 15-minute slot grid and slot capacity, writes the order + snapshots + placed event, and returns order_id, persisted order_code, pickup_at, slot, subtotal/discount/tax/total, fulfilment status, payment_status and replayed.
- Idempotency is serialized by advisory key order-key|identity|key. Identity is auth.uid() for a member or normalized guest email for a guest. The request hash covers branch, canonical item/quantity lines, pickup time, note, guest name, points redemption and supplied phone. Same key + same hash returns the original order; same key + changed hash raises idempotency_conflict. Key length is 16–128.
- Pickup capacity uses a transaction advisory lock keyed by slot|branch|slot timestamp. Current capacity is six orders per 15-minute slot; paid orders and unpaid orders younger than 15 minutes count. Errors include invalid_guest, no_profile, phone_required, invalid_phone, invalid_items, note_too_long, invalid_pickup_time, idempotency_conflict, points_insufficient, rate_limited, branch_closed_or_unknown, too_soon, closed, slot_full, item_unavailable and redeem_exceeds_order.
- pay_order_test(order UUID, token text, guest email text default null) is test-mode only, has no caller-supplied payment idempotency key, and raises already_paid if the order is already paid. It is not a live provider contract.
- staff_update_order(order UUID, action text) is the kitchen state-transition function. It checks azal_staff_can_access(order.branch_slug), rejects unpaid non-cancel actions and appends order events. Customer UI must not call it.

**Required V2 contract before T-32 can be implementation-ready:**
1. Replace/extend the order submission contract as a single reviewed function, proposed name place_order_v2:
   place_order_v2(p_branch text, p_items jsonb, p_pickup_at timestamptz, p_note text, p_idempotency_key text, p_guest_name text, p_guest_email text, p_redeem_points integer, p_guest_phone text, p_expected_catalog_revision bigint, p_expected_total_cents integer) RETURNS jsonb.
2. Each item line is exactly {menu_item_id, quantity, options:[{option_id, quantity}]}. The server validates every option belongs to an attached active group, enforces required/min/max, checks branch option prices and item/branch availability, and snapshots item/option IDs, localized purchased names, quantities, unit prices and deltas. The current order_item_options snapshot lacks option_id; a migration is required before V2 can promise stable option identity.
3. p_expected_catalog_revision and p_expected_total_cents are comparison hints, not trusted prices. The server recomputes all prices/tax/discount. If the catalog revision or amount changed, it returns the stable error price_changed (with the current server quote in safe error details) before inserting an order. The UI preserves cart/contact data and asks for explicit reconfirmation; a reconfirmed changed payload uses a new idempotency key. No payment starts on price_changed.
4. Stale slot errors remain slot_full, closed, too_soon or invalid_pickup_time. They create no order, preserve cart/contact data and require the customer to select a new slot. Never silently move a pickup time.
5. The V2 response is {order_id, order_code, pickup_at, slot, subtotal_cents, discount_cents, tax_cents, total_cents, fulfilment_status, payment_status, catalog_revision, replayed}. order_code is the persisted 0019 value only. No guest name/email/phone is returned.
6. V2 requires a cryptographically random 32-byte idempotency key (64 lowercase hex characters), generated once per cart attempt and retained by the client without logging or placing it in a URL. Scope is authenticated member ID or normalized guest email. Add order_command_receipts keyed by (identity_scope, idempotency_key_hash), where identity_scope is member:<uuid> or guest:<SHA-256 of normalized email> and idempotency_key_hash is SHA-256 of the key. Store request_hash, order_id, result_json and completion timestamps; hash all canonical lines/options, branch, pickup, note, guest identity, phone, points redemption, expected catalog revision and expected total. Same key/hash replays the same order; same key/different hash is idempotency_conflict. A failed validation/price/slot check creates no order and consumes no receipt. The existing place_order legacy key storage remains separate until a reviewed client migration retires it.
7. The same guest idempotency key is also the scoped status capability; do not invent or return a second token. Expose proposed azal_customer_order_status(p_order uuid, p_guest_email text default null, p_idempotency_key text default null). A signed-in member may read only their own order via auth.uid(); a guest must supply the normalized email and the same 256-bit key, which are both SHA-256 checked against the matching order_command_receipts identity scope/key hash and order ID. The client retains order ID + key in session-scoped state for reload/retry and never logs or places them in a URL. If a guest loses the key, email or the six-digit order_code alone does not grant self-service status access; staff assistance is required. The projection returns order_code, pickup_at, fulfilment_status, payment_status and total only. Email, phone, guest name and note are never returned. The six-digit order_code is not an access token.
8. Payment V2 must have a provider idempotency key scoped to the order and payment attempt, and webhook de-duplication by provider + provider_event_id. The current pay_order_test does not satisfy this. Before a real provider is selected and separately approved, remain test/off only; never accept card data in AZAL.
9. After a submit timeout, the customer sees “Checking whether we received your order”; retry uses the same identity/key/payload and resolves to the original order. After a payment timeout, the customer sees “Payment status not confirmed yet”; query the authoritative status projection and wait for a verified payment event. Never infer paid, declined or failed from a network timeout. Kitchen actions remain blocked until server payment_status is paid.

### 9.5 T-32 — authorization and RLS

- Public/anon may call only the customer menu projection and place_order_v2. It cannot SELECT raw orders, order_items, payment_events or another customer's profile.
- order_command_receipts has RLS enabled and no direct SELECT/INSERT/UPDATE/DELETE/TRUNCATE for anon/authenticated. Its only permitted lifecycle is one transaction-local incomplete→complete transition guarded by a deferred commit-time constraint; identity/key hashes and completed results are immutable. Only the order RPC/status RPC may use it.
- Authenticated Customer A may read only A's orders; Customer B must receive no row for A even when the order UUID is known. The guest email + idempotency-key capability is scoped to one order and never grants list/search access.
- Staff may read/update orders only through the existing branch-authorized kitchen contract; forged branch IDs and unassigned branch orders are denied server-side.
- Manager may read only assigned-branch operational/report projections using azal_manager_can_access; do not grant customer PII, payment credentials or raw cross-branch tables.
- Admin retains owner-gated all-branch access. No customer or Manager may call staff_update_order.
- RLS tests must use SET ROLE authenticated with two distinct JWT subjects; assertions after RESET ROLE are not RLS evidence.

### 9.6 T-33 — existing migration mismatch and disabled state

The current 0005 migration is not the proposed pending-request state machine:
- reservations.status currently permits confirmed, seated, completed, cancelled and no_show; it has no pending or rejected.
- reserve_table currently creates status=confirmed immediately, consumes capacity under the branch-day advisory lock and inserts a guest_confirmation outbox row in the same transaction.
- cancel_reservation(code,email) is the existing guest cancellation path; it rate-limits IP/code, locks the reservation, returns the same not_found response for wrong code/email, replays already-cancelled, and only cancels a confirmed reservation before start.
- staff_set_reservation_status currently uses azal_staff_can_access and permits branch Staff/Admin to seat, cancel, no_show (after 15 minutes) and complete. That is not the conservative role contract below.
- reservation_settings.booking_enabled defaults false, and the existing RPC refuses requests while it is false. Keep it false. Do not call reserve_table or staff_set_reservation_status from a public booking UI.

A new migration and replacement RPCs are required before T-33 can be considered ready. Reuse the existing server-generated unique reservations.code as request_code (unique constraint remains authoritative; it is not an access token). Extend the status CHECK to pending, confirmed, rejected, cancelled, seated, no_show and completed. The proposed state machine is pending → confirmed/rejected/cancelled and confirmed → cancelled/seated/no_show; seated → completed. Rejected/cancelled/completed/no_show are terminal. Pending never consumes confirmed capacity and never produces a “confirmed” customer message.

### 9.7 T-33 — exact proposed RPCs, idempotency and capacity boundary

| Function | Proposed signature / input | Authorization and transaction |
|---|---|---|
| reservation_availability | Existing reservation_availability(p_branch text, p_day date, p_party integer default 2) | Public read projection; returns no rows while booking_enabled=false; server validates branch, date, party, hours, closure, lead/window and capacity. |
| request_reservation | request_reservation(p_branch text, p_starts_at timestamptz, p_party integer, p_name text, p_email text, p_phone text, p_idempotency_key text) | Public request creation only while booking_enabled=true. Validates branch-local grid/hours/lead/window and contact fields; creates pending; does not consume capacity and does not enqueue confirmation. |
| reservation_status_for_customer | reservation_status_for_customer(p_code text, p_email text) | Public narrow status projection after normalized code+email match and rate limit; no PII returned. |
| cancel_reservation_v2 | cancel_reservation_v2(p_code text, p_email text, p_idempotency_key text) | Customer/guest may cancel only the matching reservation before cutoff; same normalized email + key scope; replay is safe. |
| admin_decide_reservation | admin_decide_reservation(p_reservation uuid, p_decision text, p_reason text, p_idempotency_key text) | Owner-gated Admin only. p_decision is exactly confirm, reject or cancel; reject/cancel require a bounded reason. Locks reservation row; pending→confirm acquires branch-day capacity lock and rechecks availability; pending→reject/cancel does not consume capacity; confirmed→cancel releases capacity. Other transitions return bad_transition. Event and outbox writes commit atomically. |

Request idempotency scope is normalized guest_email + a cryptographically random 32-byte key (64 lowercase hex characters); request_hash includes branch, starts_at, party_size, normalized name/email/phone. Same key/hash replays the same pending reservation; different hash returns idempotency_conflict. Add reservation_command_receipts keyed by (scope_key, operation_name, idempotency_key_hash), where idempotency_key_hash is SHA-256 of the key: scope_key is guest:<SHA-256 of normalized email> for public request/cancel commands and admin:<auth.uid()> for Admin decisions, so receipt keys do not store guest email in plaintext. Store request_hash, result_json, created_at and completed_at; the decision hash includes reservation ID, decision and reason. Same key/hash replays; changed hash returns idempotency_conflict; a second conflicting decision returns bad_transition. Protect the receipt table with RLS and no direct client DML; permit only one transaction-local incomplete→complete transition with a deferred commit-time completeness trigger.

Capacity boundary: reuse the exact current lock expression pg_advisory_xact_lock(hashtext('resv-day|' || branch_slug || '|' || branch_local_date::text)) for Admin confirmation, then call the capacity calculation inside the same transaction and update pending→confirmed only if capacity remains. The transaction includes lock, recheck, status update, reservation_events insert and outbox insert. The existing azal_reservation_fits counts confirmed/seated rows; pending/rejected/cancelled rows do not consume capacity. A request may be pending even if the slot later fills; Admin confirmation is the only capacity-consuming decision. Do not use a browser “check then insert”.

Response envelopes: availability returns {branch_slug, local_date, timezone, slots:[{starts_at, remaining_capacity, available}]}; request_reservation returns {reservation_id, request_code, status:'pending', starts_at, party_size, replayed}; reservation_status_for_customer returns {request_code, status, starts_at, party_size, branch_label, can_cancel}; cancel_reservation_v2 returns {reservation_id, status:'cancelled', replayed}; admin_decide_reservation returns {reservation_id, status, decision_at, replayed}. None returns guest name, email or phone.

Cancellation auth: guest/customer supplies reservation code + normalized email + idempotency key; attempts are rate-limited by IP and code and return the same not_found for wrong code/email. Pending or confirmed may be cancelled before the configured cutoff; confirmed cancellation frees capacity. Already-cancelled returns replayed=true. After cutoff, return too_late without changing state. Admin may cancel any branch with required reason and audit event. If a pending request exists for a slot that has since filled, it remains pending and consumes no capacity; Admin confirmation rechecks under lock and returns slot_full without changing it.

### 9.8 T-33 — role × branch matrix

| Actor | Availability / request | Read own status | Read host stand | Confirm / reject | Cancel |
|---|---|---|---|---|---|
| anon / guest | Yes, while booking_enabled | Code + email only | No | No | Matching code + email before cutoff |
| authenticated Customer A | Yes | Own code + email only | No | No | Own matching reservation |
| Customer B | Yes | Cannot read A by UUID/code without A's email | No | No | Cannot cancel A |
| Staff assigned branch | No reservation-table access in V1 unless separately approved | No | No by default | No | No |
| Manager assigned branch | No reservation-table access in V1 unless separately approved | No | No by default | No | No |
| Owner-gated Admin | All active branches | All | All | Yes | Any branch with reason |

If a later owner decision grants Manager or Staff host-stand access, add a separate least-privilege read-only or operational role row and tests; do not silently inherit permissions from azal_staff_can_access.

### 9.9 T-33 — notification outbox and customer truth

- Pending request may create a request_received outbox row only after its transaction commits. The message must say “request received”, never “reservation confirmed”.
- Admin confirmation commits status + event + guest_confirmation outbox row atomically. Rejection and cancellation have their own reason-safe outbox kinds.
- A sender worker uses service-role access only; clients cannot read/write outbox rows. A failed send is retryable and does not roll back the reservation.
- booking_enabled remains false and sender remains disabled until separate owner gates, real sender verification and end-to-end acceptance. No test in this design sends real email.

### 9.10 Additional acceptance tests and readiness decision

**T-31:** public projection excludes cost/private fields; wrong branch/inactive branch returns no catalog; locale fallback is explicit; modifier min/max/required rules are enforced on server; Manager assigned branch can update only branch price/availability; unassigned Manager and Staff are denied; Storage upload/replace/remove failure preserves old image; stale revision and changed-payload idempotency conflicts are pinned.

**T-32:** current place_order replay returns same order_code; same key/different hash fails; duplicate concurrent submits create one order; incomplete receipt cannot commit and direct receipt access is denied; modifier forgery/retired option/required-group omission fails; price revision/total mismatch returns price_changed before order insert; stale slot returns slot_full/closed/too_soon without order; guest email + key hash cannot read another order; Customer A/B RLS is tested under authenticated role; payment timeout never fabricates a payment outcome; no kitchen transition occurs while unpaid.

**T-33:** pending request does not change capacity; a pending request for a slot that fills remains pending and Admin confirmation returns slot_full; two concurrent Admin confirmations for the final capacity yield at most one confirmed row; branch-day lock and capacity recheck occur in one transaction; same request key replays; changed request hash conflicts; Customer A cannot read/cancel B; Manager/Staff denied by default; Admin decision is audited; sender-off creates no false sent state; DST spring gap/autumn overlap are tested; booking flag false blocks every direct RPC.

**Readiness:** T-31, T-32 and T-33 remain DESIGN IN PROGRESS / NOT READY FOR IMPLEMENTATION until schema additions, exact helper grants, independent review, fresh PostgreSQL 16 RLS/concurrency tests and complete AR/EN/FR browser acceptance are delivered. T-33 remains OFF. No implementation card is promoted, no migration is applied, and no real order, payment, reservation or email is activated by this addendum.
