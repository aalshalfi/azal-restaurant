# AZAL — Integration Review, Menu/Admin Contract & Customer Journeys

**Prepared by:** ChatGPT  
**Date:** 2026-11-28 (Toronto)  
**Reviewed baseline:** `main` at `9ffdd93b8c04ce7f7f7aa737708e545ebd96b2b5`  
**Status:** Architecture / integration review only. No application code, SQL, deployment, booking, payment, email or live-operation activation is authorized by this document.

## 1. Executive review

The repository has the main building blocks for a connected Pickup → Kitchen → Admin flow, but it is not yet a production-ready end-to-end operation:

- Pickup creates an order through server RPCs; the server validates the catalog/slot and calculates the authoritative price and tax. Payment remains test-mode only.
- Kitchen reads paid, open orders within the staff member's authorized branch and changes their lifecycle through a guarded server function.
- Admin uses server-derived roles, protected queries/RPCs and the T-27 shell. T-27B is merged; Muse's live look remains a separate lead check.
- The public menu is still explicitly presented as example content/prices. T-21 must supply the canonical managed catalog before the menu can become a live commercial source.
- Reservations have a separate server model and independent go-live locks, but the customer booking UI is disabled and the reservation email sender/admin workspace are not complete.
- The kitchen page still contains public customer navigation/cart/checkout markup on current main. COPILOT-3 is assigned to remove it and move profile/sign-out to the kitchen header. T-24 remains Claude-owned and blocks final ticket identity.

**Release recommendation:** keep T-28 HOLD. Finish COPILOT-3 and T-24 on their assigned branches, integrate them non-destructively, then rerun exact-head Node/browser/CI and perform the lead gate. Keep live ordering, reservations, payments and email activation behind their separate owner gates.

## 2. Integration review — Pickup → Kitchen → Admin

### 2.1 Customer menu and Pickup order creation

Observed implementation:
- `menu.html` labels the menu and prices as examples and states that ordering is not live yet.
- `checkout.js` creates an order using `place_order`, then calls `pay_order_test`; it reuses an idempotency key across retries.
- The checkout request sends product identifiers and quantities, pickup selection, guest/customer fields and an idempotency key. It does not send client-calculated prices or tax as authoritative values.
- Migration `0004_ordering_functions.sql` validates item/branch availability and pickup-slot capacity, computes price/tax server-side, stores order-item name/price snapshots, and creates the unpaid order. Payment is separately constrained to test mode.
- Migration `0017_reporting_aggregation.sql` adds immutable `paid_at` semantics from payment events for reporting.

Integration assessment:
- **Good boundary:** server-side price/tax and item validation; idempotent order creation; separate payment transition.
- **Release boundary:** a paid order is the only order that should enter the kitchen queue. No customer-facing success state should imply a real order/payment while the public preview or test-mode gates are active.
- **T-24 dependency:** checkout success currently includes the sigil alongside the six-character code. The owner's T-24 decision requires code-only identity; Claude owns that correction across checkout and other named surfaces.
- **T-21 dependency:** the public menu still needs one canonical published catalog from the admin-managed model. Do not maintain a second hard-coded price source in the browser.

### 2.2 Kitchen queue and lifecycle

Observed implementation:
- `staff.js` obtains the staff member's permitted branches through `azal_staff_my_branches` and checks access through `azal_staff_can_access`.
- The kitchen list is filtered to the selected branch, `payment_status=paid`, and orders not already handed over/cancelled; it is ordered by pickup slot.
- State changes go through `staff_update_order`, not direct client updates.
- T-26's `azal_staff_today_summary` is branch-scoped and returns staff-safe counts plus net collected cents.
- The T-28 shell is still Draft/HOLD. Its exact current head is `774185782895fcac7c1bb79f6bad239a7e91e6e1`; run `46178386397` failed only the browser job while SQL, reporting, edge-function and static jobs passed. The failure is the no-branch-access sign-out case: the test finds `#staffSignOut` but it remains hidden until the profile disclosure is opened (timeout at `tests/sign-out.browser.mjs:97`).
- The current `staff.html` on main still contains customer nav, cart, cart drawer and checkout markup. This is precisely COPILOT-3's assigned scope; ChatGPT must not duplicate it.
- `staff.js` still renders sigil/icon/words through `sigilHtml`. This is T-24's assigned identity change; do not duplicate it.

Integration assessment:
- **Good boundary:** paid-only kitchen visibility, branch-scoped reads, guarded state transitions, and a distinct staff summary.
- **Blockers:** remove public commerce chrome; put account/sign-out behind the kitchen header disclosure; complete T-24 code-only ticket identity and browser coverage.
- **Required cross-check:** an order created and paid in test mode must appear exactly once in the correct branch queue, progress through the allowed state transitions, disappear from the open queue after handover/cancellation, and appear in Admin history with its immutable item/financial snapshots.

### 2.3 Admin order operations and reporting

Observed implementation:
- `admin.js` derives role from server-side `azal_is_admin` and role records; it does not trust a client-selected role.
- Admin order/customer reads use protected REST/RPC paths and server-side RLS/role scope. Customer directory uses server-side paging.
- `admin-shell.js` creates role-shaped navigation: Admin gets Home, Orders, Customers, Reports, More; Manager gets Orders and Reports only.
- T-27B / PR #100 is merged at `cfee02ec762e099cd2565c0c319ee0d845b05bdc`. Exact-head run `46183936872` for `ddbf235ebe670e43233849e048354597ee26b41e` completed **5/5 SUCCESS** (static, reporting, edge-function, browser, SQL). Muse records lead-suite results of 235/235 at the head and merged tree 235/235. The two presentation changes are pending the lead's final live look, not an unverified CI state.
- **Spec reconciliation item:** the current Home attention implementation in `admin-shell.js` collects pending invitations and all paid active orders in placed/accepted/preparing/ready states. The earlier adjudicated description named pending invitations and ready-uncollected orders. Muse's live look should explicitly decide whether the broader active-order alert is intentional or should be narrowed to ready-uncollected only.

Integration assessment:
- **Good boundary:** Admin is not the authority for kitchen state transitions; it reads the same server-backed order records and preserves order snapshots.
- **Required cross-check:** after a kitchen transition, Admin Active/History views must reflect the same status; opening a record must preserve the six-character code and customer/order detail boundaries; role restrictions must remain enforced server-side regardless of hidden navigation.

### 2.4 Reservations — deliberately separate from Pickup

Observed implementation:
- `reserve.js` calls `reservation_availability`, `reserve_table` and `cancel_reservation`; it reserves a table only, with party size, date/time, name, phone and email — no dishes, cart, payment or deposit.
- `reservation-config.js` has both `bookingEnabled: false` and `goLiveAuthorized: false`. Migration `0005_reservations.sql` also defaults `reservation_settings.booking_enabled` to false.
- Migration 0005 uses a separate `reservations` table, event log and email outbox; the email sender is not built yet.
- The current migration status constraint is `confirmed, seated, completed, cancelled, no_show`. WORKPLAN T-33 currently describes a future Pending/Confirmed/Rejected/Cancelled workflow. These are not the same state machine and must be reconciled by Muse before implementation; do not silently map or invent states.
- Command Center design adopts Reservations as a nested Orders workspace, separate from Pickup order records and sales. The UI is not yet implemented.

Integration assessment:
- Keep reservations as a separate operational domain and separate records from orders.
- Do not enable the public booking UI until the owner gate, server setting, real sender and end-to-end delivery evidence are complete.
- Before the Admin workspace is built, settle the reservation lifecycle, cancellation/rejection authority, capacity conflicts and staff permissions.

## 3. Menu-to-Admin integration plan (T-21 contract with T-31)

### 3.1 Ownership and source of truth

T-21 owns the canonical menu model and Manager/Admin management workflows. T-31 owns the public menu presentation and its read contract. The browser must not become a second source of truth.

Recommended logical domains (final table/RPC design remains with Muse's T-21 card):
1. **Catalog item:** stable UUID, category, lifecycle state, localized names/descriptions, verified ingredient/allergen fields, image reference and display order.
2. **Branch offering:** branch-specific price in integer cents, publication/availability state and branch association. Admin can manage all authorized branches; Manager only assigned branches.
3. **Modifier groups/options:** stable IDs, localized labels, required/optional selection rules, min/max selections, option price deltas in cents, ordering and active state.
4. **Audit/version:** actor, branch, item, changed fields, reason where required, timestamp and request/idempotency reference. Preserve prior order snapshots.
5. **Temporary kitchen availability:** explicitly separate T-29 state, not a client-side toggle or an unreviewed T-21 shortcut.

### 3.2 Read and write flow

1. Manager/Admin opens Menu in the admin shell only after T-21 lands; role and branch scope are enforced by the server.
2. Save operations validate required translations, non-negative integer prices, category membership, modifier constraints, image ownership/type/size, and branch authorization. Mutations are atomic and audited.
3. The customer menu reads only published items for the current branch, with localized content, price, modifier options and current availability. Draft/retired items never leak into the public read model.
4. Checkout sends item IDs, modifier IDs, quantities, selected branch, pickup time and idempotency key — never a trusted client price.
5. Server checkout revalidates publication, branch offering, price, modifiers, modifier limits, availability and pickup capacity in the same transaction boundary that creates the order.
6. The server calculates tax/total and stores immutable item, modifier, name, price and tax snapshots. Admin and Kitchen display order snapshots, not current menu joins.
7. Later menu edits do not rewrite historical orders. Retiring an item prevents new orders but does not remove its historical snapshot.
8. T-29's temporary Sold out today state is independently audited and expires at the next business day; do not ship its UI until its authoritative state and server path exist.

### 3.3 Acceptance contract between T-21 and T-31

- One canonical catalog; no duplicate client price list.
- Admin/Manager role × branch matrix is tested server-side, including forbidden writes and cross-branch access.
- Every new customer-visible string and catalog field supports EN/FR/AR; missing translations have an explicit fallback policy and do not display raw keys.
- Modifier selections are validated server-side; price deltas and historical snapshots are deterministic.
- Customer menu reflects published changes after a bounded refresh/cache policy; no stale price can be charged.
- Unavailable/retired items cannot be newly checked out even if an old browser tab is open.
- Order snapshots remain unchanged after item, price, modifier or translation edits.
- Audit history identifies who changed what and when.
- No live menu mutation, SQL apply or public publication until Muse's task-specific gate.

## 4. Customer journey acceptance criteria

### T-30 — Customer website completeness

**Journey:** Home → Menu / Story / Visit → Pickup or Table reservation entry point.

Acceptance:
- AZAL identity, logo, typography and palette are consistent across Home, Menu, Story, Visit, Contact and FAQ.
- Home clearly presents the restaurant proposition and the two distinct actions: Pickup order and table reservation; no delivery/courier affordances.
- Hours, phone, address, map/directions and opening status use owner-confirmed facts only. Placeholders remain visibly provisional until the owner supplies the facts; no inferred location or fabricated hours.
- Featured dishes use approved AZAL photography and verified descriptions; illustrative stock/commons photos are clearly credited and not represented as AZAL food photography.
- EN/FR/AR copy is complete and meaning-first; Arabic RTL mirrors navigation, forms, icons and focus order.
- Responsive checks at 320 / 390 / 768 / 1280 px; no horizontal overflow, clipped CTAs or inaccessible overlays.
- Keyboard navigation, skip link, visible focus, form labels/errors, semantic headings, contrast and reduced-motion behavior are tested.
- SEO metadata, canonical URLs, social previews, sitemap/robots and page titles are consistent; staff/admin pages remain noindex.
- All links and actions have explicit loading, empty, error and disabled states; preview/test-only behavior is labelled honestly.

### T-32 — Pickup ordering journey

**Journey:** Menu → choose items/options → cart → guest/member identity → pickup time → review → test-mode payment → confirmation/code → Kitchen → Admin.

Acceptance:
- Menu items, modifiers, branch price and availability come from the T-21 canonical read model.
- Cart quantity/options and totals update deterministically; no client total is trusted by the server.
- Guest/member paths have clear validation and preserve cart/pickup selection through sign-in; the known T-22 checkout sign-in residual is explicitly tested.
- Pickup time is Toronto-time/DST-aware, constrained by opening hours, prep lead time and slot capacity; full/closed/too-soon slots return actionable errors.
- Order creation is idempotent across double taps, retries and network interruption; a single intent cannot create duplicate orders.
- Server rechecks item/modifier/price/availability and calculates tax; order remains unpaid until the payment step succeeds.
- Only successful test-mode payment makes the order visible in the paid kitchen queue. Declined/expired payment never appears as a kitchen ticket.
- Kitchen transitions are authorized and auditable; Admin and Kitchen see the same status and immutable order snapshot.
- Handover triggers points exactly once according to the existing ledger/claim rules; cancellation/decline never grants points.
- EN/FR/AR, responsive, accessibility, duplicate-submit, stale-tab, race and unauthorized-branch cases pass.
- Production payment/live ordering remains disabled until the separate owner approval and exact release gate.

### T-33 — Table reservations readiness

**Journey:** Reserve → choose party/date → server availability → time slot → name/mobile/email → confirmation code → cancellation by code + email → future Admin Orders → Reservations workspace.

Acceptance:
- Reservation is for a table only: no dishes, cart, order record, payment, deposit or points.
- Availability is calculated server-side from branch hours, closures, duration, slot interval, party-size limit and existing active reservations.
- Concurrent attempts for the last capacity are serialized/transactionally guarded; only a valid slot can be confirmed.
- Duplicate submissions are idempotent; abuse limits and normalized phone/email rules are enforced server-side.
- Guest receives a clear confirmation code and cancellation instructions; cancellation is authenticated by the established code/email contract and produces an audit event.
- Admin workspace is a separate nested Orders view and cannot mix reservation counts with Pickup sales/order reports.
- Staff/Manager/Admin permissions and branch scope are explicit; status transitions and rejection/cancellation reasons are audited.
- Resolve the state-machine mismatch between WORKPLAN's Pending/Rejected language and migration 0005's confirmed/seated/completed/cancelled/no_show before building UI or changing schema.
- Email outbox processing, sender credentials, retries, delivery failure and duplicate-send protection are tested end-to-end before booking opens.
- Booking remains disabled in both client config and server settings until the owner's Dec 10–15 approval gate and all release evidence pass.

## 5. Prioritized findings and owners

| Priority | Finding | Owner / next action |
|---|---|---|
| P0 | T-28 exact-head browser test fails at no-access staff sign-out; branch is 62 ahead / 27 behind main and diverged | ChatGPT integrates only after Copilot-3 + Claude T-24; Muse owns final gate |
| P0 | T-24 six-character numeric-only identity not delivered; staff/checkout still render sigil | Claude; do not duplicate |
| P0 | Staff page still includes public navigation/cart/checkout | Copilot-3; clean stacked branch from designated T-28 SHA |
| P1 | T-21 canonical menu/admin source and T-31 public read contract not yet implemented | Muse to open T-21 card after sequence gate; ChatGPT architecture above |
| P1 | Home Needs-attention scope may be broader than adjudicated ready-uncollected rule | Muse live look / disposition |
| P1 | Reservation status contract differs between WORKPLAN and migration 0005 | Muse + Claude product logic before T-33 implementation |
| P1 | Reservation sender and Admin Reservations workspace absent; booking intentionally disabled | T-33; owner gate remains binding |

## 6. Handoff / completion

**ChatGPT assignment acknowledged and delivered in this document:**
- Integration review of order → kitchen → admin: completed as a source-level review; no live end-to-end transaction was run.
- Menu-to-admin integration plan: completed as architecture only; no schema or code changed.
- T-30/T-32/T-33 customer journey acceptance criteria: completed.
- Next: after Copilot-3 PR and Claude T-24 evidence arrive, review the exact delivered SHA, tests and integration behavior, then send a full evidence handoff to Muse.

**Evidence limitation:** This review inspected source and migration files on main. It did not connect to Supabase, create an order/reservation, execute SQL, run local Node/browser suites, or exercise live payment/email. Those remain NOT VERIFIED here.
