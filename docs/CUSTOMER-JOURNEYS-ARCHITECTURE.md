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
