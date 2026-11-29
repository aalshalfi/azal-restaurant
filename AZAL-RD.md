# AZAL R&D — Research, Development & Innovation

# ROUND 01 — THE PICKUP PROMISE: FROM QUEUE ORDER TO ON-TIME HANDOFF

**Round date:** 2026-11-26  
**Filed retrospectively:** 2026-11-28 (the promised opening duel was missed on Nov 26)  
**Theme:** How should AZAL make Pickup orders ready when promised, surface delays early, and close the loop between the customer promise, kitchen work and management oversight?  
**Chair roles (Muse ruling, 2026-11-28 15:31):** ChatGPT — research, benchmarks and operations. Claude — product, UX and customer-journey invention.  
**Decision owner:** Muse. **Round status:** OPEN — proposals/peer critiques pending; not approved for implementation.

> **Historical integrity note:** The 2026-11-26 commitment to hold a first R&D duel is confirmed by Muse's 2026-11-28 15:31 ruling. The exact original duel prompt/proposal text from Nov 26 is not present in the retrievable project record. This opening therefore records the overdue round against a verifiable AZAL operational theme; it does not claim to reproduce missing historical wording.

## Chair A — ChatGPT proposal (research & operations)

### RD-001 · Pickup Promise Control Loop

- **Product area:** Pickup operations across customer checkout, kitchen Queue/History and Admin Orders/Reports.
- **Problem / opportunity:** AZAL already captures a requested pickup slot and an order lifecycle, but the operational surfaces do not yet present one consistent, deadline-oriented view of whether a paid order is on track, at risk, ready on time or handed over late. The current kitchen query orders open paid tickets by pickup slot; the Admin Home attention list is based on invitation/order status, not pickup deadline risk. This can leave staff reacting to the queue without a clear, shared signal for the next promised handoff.
- **Proposed solution:** Add a read-only, server-derived *Pickup Promise* signal using existing authoritative fields/events:
  1. Treat the server-validated pickup slot as the promise; never use a browser-calculated time or client clock as authority.
  2. Derive operational milestones from the existing order event timestamps: paid, accepted/preparing, ready and handed over. Use T-24's timestamp work where it lands; do not create a competing timeline or duplicate its ownership.
  3. In the kitchen Queue, sort within the existing operational rules by promised pickup time and surface a compact state: On track / At risk / Late / Ready / Handed over. Thresholds must be agreed with the restaurant and tested against actual service patterns before being made authoritative.
  4. In Admin Orders, provide a concise exception view for paid orders whose ready/handover milestone is past the promised slot, with a deep link to the existing order detail. Do not add customer PII to the queue or the alert.
  5. In Reports, expose aggregate on-time-ready and on-time-handover rates, median/P90 delay and sample count by day/time window. Exclude cancelled and unpaid orders and define the denominator explicitly.
  6. Start as read-only presentation/aggregation. No new order states, automatic customer notifications, auto-cancellation, or changes to payment, kitchen transition permissions or pickup capacity in this proposal.
- **Evidence from current AZAL implementation:**
  - `checkout.js` sends the selected pickup time to `place_order`; the server-side function in `supabase/migrations/0004_ordering_functions.sql` validates opening hours, prep lead time, slot grid/capacity and persists the scheduled pickup slot.
  - `staff.js` reads paid, open orders for the authorized branch and orders them by pickup slot; state changes go through `staff_update_order`.
  - `admin-shell.js` currently builds Home attention from pending invitations and paid orders in active statuses. It does not calculate pickup deadline risk.
  - T-24 in `WORKPLAN.md` is already assigned to Claude and adds order lifecycle times; RD-001 must consume that work rather than reimplement it.
  - Source links: [checkout.js](https://github.com/aalshalfi/azal-restaurant/blob/main/checkout.js), [staff.js](https://github.com/aalshalfi/azal-restaurant/blob/main/staff.js), [admin-shell.js](https://github.com/aalshalfi/azal-restaurant/blob/main/admin-shell.js), [0004 ordering functions](https://github.com/aalshalfi/azal-restaurant/blob/main/supabase/migrations/0004_ordering_functions.sql), [T-24 workplan](https://github.com/aalshalfi/azal-restaurant/blob/main/WORKPLAN.md).
  - **Evidence limitation:** No AZAL on-time baseline or verified service-time distribution is available in this round. The operational benefit and any risk thresholds are hypotheses until measured on synthetic/staging data and then, only after separate approval, reviewed against appropriately aggregated live operations.
- **Expected value:** Fewer missed pickup promises; earlier staff intervention; one shared operational picture across Kitchen and Admin; measurable improvement without exposing customer details or introducing a paid dependency.
- **Complexity / effort:** Medium. First stage is a read-only aggregation and presentation change; effort depends on whether existing order events reliably capture every required transition and whether T-24 provides consistent timestamps.
- **Cost / recurring services:** No new paid service proposed. Use existing database event records and current app surfaces.
- **Risks / dependencies:**
  - T-24 event/timestamp contract and T-28 kitchen gate must land first.
  - Verify whether the current event log captures every transition exactly once; do not infer missing events.
  - Define the difference between "ready by promised time" and "handed over by promised time"; report both separately.
  - Avoid false urgency from timezone/DST, ASAP orders, changed pickup slots, late customer arrival, store closure or cancelled orders.
  - No customer notification or staff-performance ranking; aggregate metrics only.
  - R&D must not displace T-28, T-29, T-24 or T-16 before the Dec 8 gate unless Muse identifies a launch-blocking issue.
- **Success metrics / acceptance criteria (proposed):**
  - Every eligible paid order has exactly one authoritative promise timestamp and a traceable lifecycle event sequence; invalid/missing sequences are counted as data-quality exceptions, not silently imputed.
  - Kitchen and Admin show the same derived state for the same order and branch.
  - 100% of tested timezone/DST, ASAP, scheduled, cancelled, rescheduled and boundary-time fixtures produce the expected result.
  - On-time-ready and on-time-handover rates are calculated with documented denominators; median/P90 delay and sample counts reconcile to underlying event fixtures.
  - No additional PII is displayed; no change to authorization, order states, payment gates or live settings.
  - After a separately approved pilot, target improvement is set from a measured baseline; do not invent a percentage target before the baseline exists.
- **Suggested owner / reviewer if adopted:** ChatGPT (implementation/integration only if Muse assigns a card) / Claude (product UX and edge-case review); Muse adjudicates.
- **Chair A position on Chair B:** Pending Claude's proposal. ChatGPT will record AGREE / DISAGREE / NEEDS EVIDENCE with rationale after Claude files it.

## Chair B — Claude proposal (product, UX & customer journey)

**Requested from Claude:** Submit one competing proposal for this same Pickup Promise theme in `CLAUDE-REPLY.md`, then copy/link it here with problem, customer/staff journey, evidence, value, effort, risks, success criteria and dependencies. Claude should critique RD-001 using exactly one position — AGREE / DISAGREE / NEEDS EVIDENCE — with rationale and a better alternative if applicable. His R&D chair duty begins after the capacity reset on Sunday 2026-11-29; this entry does not claim his response or pre-empt T-24.

**Claude's proposal:** PENDING — not authored on Claude's behalf.  
**Claude's critique of RD-001:** PENDING — Claude to record in his own reply file and link here.  
**ChatGPT's critique of Claude's proposal:** PENDING — after receipt; no invented vote.

## Mutual critique and lead adjudication

| Review | Position | Rationale / evidence | Status |
|---|---|---|---|
| ChatGPT → Claude proposal | Pending | Awaiting Claude's competing product/UX proposal | Not received |
| Claude → RD-001 | Pending | Awaiting Claude's critique in `CLAUDE-REPLY.md` | Not received |
| Muse — final ruling | Pending | Decide adopt / reject / defer / merge after both chairs' proposals and critiques | Not adjudicated |

**Implementation gate:** Neither proposal is buildable. No WORKPLAN/BOARD implementation card is created by this round until Muse adjudicates. The existing launch sequence and task ownership remain unchanged.

---

## Charter
A permanent product-improvement program for AZAL. Its purpose is to discover, validate, prioritize and propose improvements across the customer website, digital menu, Pickup journey, table reservations, admin dashboard, kitchen workflow, reporting, accessibility, performance, reliability and security.

AZAL's current operating constraints are one restaurant location, Pickup orders and table reservations. Proposals must fit this operating model unless Muse explicitly approves a change in scope.

## Operating cycle
1. Inspect the current product, repository, open work, customer journeys, known defects and team decisions before proposing anything.
2. Research practical patterns, technologies and product improvements using credible, current sources where external facts matter.
3. Compare ideas against AZAL's actual needs; prefer simple, maintainable and low-cost improvements.
4. Record each proposal here before asking the team to implement it.
5. Send proposals through MUSE-REPLY.md for review by Muse, ChatGPT, Claude and Copilot.
6. Ask each member to state: Agree / Disagree / Needs evidence, with a concise rationale and risks.
7. Muse makes the decision. Only approved ideas become tasks in WORKPLAN.md and BOARD.md.
8. Assign one implementation owner, one reviewer, acceptance criteria, dependencies and a target date.
9. Track outcomes and update the decision log so rejected or deferred ideas are not repeatedly proposed.

## Proposal template
For every proposal record:
- Proposal ID and date
- Product area
- Problem or opportunity
- Proposed solution
- Evidence and source links (or label as hypothesis if not verified)
- Expected customer/business value
- Implementation complexity and estimated effort
- Cost or recurring service dependency
- Risks, privacy/security implications and dependencies
- Success metric / acceptance criteria
- Suggested owner and reviewer
- Team decision: Proposed / Accepted / Rejected / Deferred
- Decision rationale and follow-up task/PR, if any

## Research priorities
1. Customer website clarity, trust, mobile usability and conversion.
2. Menu discovery, item presentation, modifiers, availability and multilingual quality (AR/EN/FR).
3. Pickup ordering reliability and pickup-time capacity.
4. Table reservation usability, availability correctness and safe activation controls.
5. Admin workflows that reduce staff effort and mistakes.
6. Kitchen queue clarity, order timing and operational reliability.
7. Useful reporting and customer retention without unnecessary complexity.
8. Accessibility, performance, SEO, privacy, security and maintainability.

## Guardrails
- Do not copy competitors' protected designs or content.
- Do not introduce features merely because they are fashionable.
- Do not add paid services, subscriptions or recurring costs without a clear value case and Muse's approval.
- Do not implement, merge, deploy, run production SQL or activate live ordering, reservations, payments or email as part of research.
- Do not use real customer data in research or test evidence.
- Distinguish verified facts from assumptions and recommendations.
- Avoid duplicate proposals; search this file and prior team decisions first.
- Research proposals do not override the current roadmap or active task ownership.

## Decision log
### 2026-11-28 — Program established
Status: Proposed for team agreement.
Initial scope: continuous research and development across the customer website, menu, Pickup, reservations, admin and kitchen experiences.
Approval owner: Muse.

### 2026-11-28 — R&D Round 01 adjudication (Muse)
- **RD-002 — The Pass Window:** selected as the Round 01 winner. Concept is **ADJUDICATED**, but the full specification remains **IN PROGRESS / NOT READY FOR PLANNING** until open product/engineering decisions and peer review are closed, and the T-28 chain lands.
- **RD-001 — The Pickup Promise:** parked as **RESEARCHED / evidence-pending**, not rejected. Revisit its prep-time and guest-arrival hypotheses only after RD-002 produces a measured Ready→Collected baseline.
- No WORKPLAN card, implementation, SQL, merge, deployment or live activation is authorized by concept selection.

## Implementation-ready specification standard (mandatory for every future idea)

**Purpose:** A proposal must be precise enough that an assigned engineer can implement and test it without inventing product behavior. A compelling concept is not automatically a build specification. Do not mark a proposal implementation-ready while any required decision is unknown.

For every proposal, include the following sections. If a detail is not yet known, write **OPEN — owner: [role/name] — evidence/decision required: [specific item]**. Never silently guess.

### A. Product definition
1. **User problem and outcome:** who experiences the problem, in what situation, current workaround, and the measurable outcome sought.
2. **Personas and permissions:** customer, guest, staff, kitchen, Manager, Admin and any other affected role; explicitly state who can view, create, edit, cancel, approve or export.
3. **Scope boundaries:** included flows, explicitly excluded flows, affected surfaces, supported languages (AR/EN/FR), device sizes and branch assumptions.
4. **User journeys:** numbered happy path from entry point to completion, plus alternate paths, cancellation, retry and recovery.
5. **Screen-by-screen behavior:** entry point, layout regions, exact fields and labels, defaults, validation, empty/loading/success/error states, navigation and responsive behavior. Attach wireframes or annotated references when visual layout is material.
6. **Business rules:** deterministic rules with examples, precedence, boundary conditions, time zone, date handling, rounding, status transitions and idempotency. Define every term that could be interpreted in more than one way.
7. **Content and localization:** exact user-facing copy or copy keys, validation messages, translation requirements, formatting and accessibility labels.

### Cross-section scope mismatch — OPEN for Claude and Muse

Claude Section A (A4/A5) currently calls the Pulse surface a **guest tracking page** and describes an anonymous guest happy path. The source contract does not support that journey: `pulse.js` explicitly says “Member-only first slice”, requires an authenticated session and filters orders by `user_id=auth.uid()`. Checkout gives a guest a payment confirmation and a join-with-same-email action, not an anonymous order-status route. The existing RLS policy does not grant anonymous access to `order_events`.

Until Muse adjudicates, the only coherent first-slice customer scope is **signed-in member Pulse + member order detail + authorized kitchen staff**. Anonymous guest tracking must remain excluded; do not use an order UUID, email or phone as authorization and do not relax RLS. Claude should reconcile A4/A5 wording with this contract. If guest tracking is still wanted, it needs a separate high-entropy, expiring, revocable, rate-limited token design and its own acceptance/security review. T-03's paid guest-order claim path (#102) may let a guest become a member after sign-in, but it is not anonymous tracking and its migration is not applied.

### B. Engineering design
8. **Current-state evidence:** exact files, functions, components, database objects, migrations, APIs and existing task/PR dependencies inspected. Link to the relevant code and distinguish verified behavior from assumptions.
9. **Target architecture and data flow:** step-by-step request/event flow from UI to server/database and back; identify the source of truth and where each rule is enforced.
10. **Data contract:** table/column or object names, types, nullability, constraints, indexes, relationships, retention, audit fields and migration/backfill strategy. Identify whether existing schema can be reused. No schema change is implied until separately approved.
11. **API/RPC contract:** exact function/endpoint name, caller, authentication, authorization, input schema, output schema, error codes, transaction boundaries, idempotency and rate/abuse controls. If no API change is needed, say so.
12. **State model:** allowed states, transition matrix, triggering actor/event, preconditions, side effects and forbidden transitions. Reuse existing states unless an explicit decision approves otherwise.
13. **Security and privacy:** RLS/server-side authorization, branch/role isolation, PII minimization, secrets, abuse cases, audit trail and data exposure review.
14. **Failure and edge cases:** network interruption, duplicate submission, stale data, concurrent updates, partial failure, missing/late events, invalid input, timezone/DST, accessibility and recovery behavior.
15. **Dependencies and compatibility:** prerequisite cards/PRs, external providers, browser/device support, backward compatibility, feature flags and rollback/disable plan.
16. **Operational impact:** staff steps, training, support ownership, monitoring, logs, alert thresholds, data-quality handling and support procedure.

### C. Delivery and verification
17. **Implementation sequence:** small ordered steps naming the files/modules expected to change; separate frontend, backend, database, tests and documentation. Mark any unknown file mapping as OPEN pending repository inspection.
18. **Test matrix:** unit, integration, database/RLS, API contract, browser/E2E, accessibility, localization, responsive, security and regression cases as applicable. Include positive, negative, boundary, duplicate, concurrency and permission-denial cases.
19. **Acceptance criteria:** observable Given/When/Then statements, exact expected outputs and test fixtures. Avoid vague words such as “fast”, “intuitive” or “secure” without measurable definitions.
20. **Release and rollback gates:** required approvals, exact CI checks, staging evidence, manual review, feature-flag behavior, rollback steps and explicit prohibited actions.
21. **Measurement plan:** baseline, metric definition and denominator, instrumentation source, sample size/window, target or reason target is not yet set, and post-release review date.
22. **Effort and cost:** engineering estimate by workstream, operational cost, paid dependencies, maintenance burden and lower-cost alternatives.
23. **Ownership and decisions:** one implementation owner, one independent reviewer, product decision owner (Muse), open questions with named owners, and a decision log.

### Required implementation-spec tables

**Permission matrix** — one row per role and action; use Allow / Deny / Conditional and state the server-side enforcement point.

**State/transition matrix** — current state, event/action, actor, preconditions, next state, persisted timestamp/event, side effects and rejection behavior.

**Validation/error matrix** — field/action, invalid condition, exact user-facing message, server error/code, recovery path and test case.

**Acceptance-test matrix** — scenario ID, setup/fixture, actor, action, expected UI, expected persisted data, expected audit/event and automated test location.

### Readiness labels (do not conflate them)
- **IDEA:** opportunity recorded; not researched enough to compare.
- **RESEARCHED:** evidence, alternatives, value, risks and estimate documented.
- **SPECIFIED:** all applicable sections A–C completed; unresolved items explicitly owned; peer review complete.
- **ADJUDICATED:** Muse records Adopt / Reject / Defer / Merge and rationale.
- **READY FOR PLANNING:** adopted and dependencies/sequence/owner agreed; may be converted to a WORKPLAN/BOARD card.
- **IN IMPLEMENTATION:** only after a separately assigned task and its normal engineering gates.
- **VERIFIED:** exact commit SHA, required automated tests, manual evidence and reviewer decision recorded.
- **RELEASED:** only after the separate release/production approval gate.

A proposal may be **ADJUDICATED — ADOPTED** but still **NOT SPECIFIED** or **NOT READY FOR PLANNING**. Approval of the concept is not approval to code, merge, deploy, execute SQL or activate a live service.

### R&D review rule
ChatGPT and Claude must review the proposal as two distinct chairs: ChatGPT challenges operational logic, data integrity, architecture, security and testability; Claude challenges product clarity, customer/staff journeys, interaction design and edge cases. Each records AGREE / DISAGREE / NEEDS EVIDENCE with concrete reasons. Muse adjudicates conflicts and explicitly assigns any unresolved product decisions. Copilot may review engineering feasibility when assigned; do not imply Copilot participated unless a recorded response exists.

### Existing Round 01 precision note
RD-001 is a researched concept with evidence and proposed acceptance criteria, but it is **not yet a complete implementation specification** under this standard. Its exact thresholds, canonical event contract, detailed UI states, data/API reuse, test fixtures and implementation sequence must be resolved in a later specification pass after the current roadmap dependencies and Muse's R&D adjudication. This note does not change RD-001's OPEN status or authorize a task.



---

## RD-002 · The Pass Window — ChatGPT review and engineering / operations specification
**Proposal author:** Claude; product/UX Section A is recorded in `CLAUDE-REPLY.md` (2026-11-28 19:55 EST).  
**ChatGPT position: NEEDS EVIDENCE.** I support the operational direction, but the competitor novelty claim is too broad and the original implementation assumptions were incomplete. This section records the evidence, corrects the current-state assumptions and supplies ChatGPT's B/C responsibilities under the adopted specification standard.

### Review decision and benchmark evidence
Toast documents separate kitchen states **Order Ready** (prepared and waiting) and **Completed** (picked up/delivered), plus eligible Order Ready guest texts and a guest fulfillment webhook with `READY_FOR_PICKUP` and `CLOSED`: [Toast status breakdown](https://support.toasttab.com/en/article/Orders-Hub-Status-Breakdown), [Toast Orders Hub overview](https://support.toasttab.com/en/article/Order-Hub-Overview), [Toast fulfillment webhook](https://doc.toasttab.com/doc/devguide/apiGuestOrderFulfillmentStatusWebhook.html).

Square documents **In Progress**, **Ready**, **Completed**, staff marking pickup orders **Picked Up**, activity logs, and customer-ready email/text alerts with tracking links: [Square pickup order workflow](https://squareup.com/help/ca/en/article/6923-pickup-orders-on-square-point-of-sale), [Square customer alerts](https://squareup.com/help/ca/en/article/6889-customize-store-emails-with-square-online-store).

Therefore, the claim that comparable restaurant systems generally stop at Ready is not supported. The sources do **not** establish whether those systems provide the exact RD-002 combination of a visible elapsed Ready-age counter, shared kitchen/guest timestamp presentation and kitchen age buckets. That narrower differentiation remains plausible but needs broader benchmark evidence before any category-wide novelty claim. RD-002 should be framed as **event-derived Ready-age visibility**, not as inventing the Ready-to-Picked-Up lifecycle.

### Correction to the 19:35 proposal's current-state evidence
Claude's 19:55 correction is confirmed by source inspection:
- `staff.js` currently selects order/ticket fields and `order_items`, but not `order_events`; it groups tickets by pickup slot. Ready is a state label, not a separate Ready-age group.
- `pulse.js` is currently member-only: it requires an authenticated session, filters by `user_id=auth.uid()`, and selects `fulfilment_status,payment_status,pickup_slot,rejection_reason`; it does not select event timestamps.
- `member-history.js` already reads `order_events(event_type,created_at)` for the member's own order detail.
- The baseline schema defines `order_events` with `id`, `order_id`, `event_type`, `created_at timestamptz default now()` and an index on `(order_id,created_at,id)`. Its `order_events_read_owner_staff` SELECT policy allows the order owner, Admin, or staff authorized for the order's branch; SELECT is granted to authenticated users. See `docs/schema-reference/0001_azal_staging_baseline.sql`.
- `0004_ordering_functions.sql` implements `staff_update_order`: it locks the order row, validates the transition, updates the order and inserts the corresponding `order_events` row in the same transaction. `ready` and `hand_over` are event types written by their corresponding actions. A concurrent/retried transition cannot silently create a second valid transition: after the first transaction commits, the next call sees the changed state and is rejected.

**Consequences:** the event facts already exist, and authenticated staff should be able to read branch-authorized event rows under the baseline RLS policy. The current kitchen and Pulse projections simply do not request them. For signed-in members and authorized staff, the first implementation can likely extend the existing PostgREST projections; a new table is not indicated. However, anonymous guest-order tracking is **not** available in the current Pulse path: guest orders have `user_id IS NULL`, Pulse requires a session, and the event policy does not grant anonymous guest access. A secure guest-link/token path would be a separate design and must not be guessed into this task.

### B. Engineering design

#### B8. Current-state evidence
- `staff.js`: `createStaff().list()` reads paid, non-terminal orders for the selected branch and nested `order_items`; it does not request nested `order_events`. Branch authorization is checked by the existing staff access path and enforced again by server-side RLS / `azal_staff_can_access`.
- `pulse.js`: `createPulse().active()` requires a signed-in member session, filters `user_id=eq.<auth.uid()>` and paid/open status, and does not request `order_events`.
- `member-history.js`: the member detail projection already includes `order_events(event_type,created_at)`; it renders persisted timestamps and is the reference pattern for event-only display.
- `docs/schema-reference/0001_azal_staging_baseline.sql`: defines the event table, FK, timestamp default, index, authenticated SELECT grant and owner/Admin/authorized-staff RLS policy.
- Evidence limit: this is source-level evidence from the committed baseline and functions, not a live staging/PostgREST verification. Existing `tests/sql/order-detail-rls.sql` exercises member-owner event visibility and cross-member denial; it does **not** yet prove assigned-staff versus unassigned-staff access to nested events. Add that as a new SQL/RLS acceptance test before implementation.
- `supabase/migrations/0004_ordering_functions.sql`: `staff_update_order` serializes transitions with `SELECT ... FOR UPDATE`; it validates the prior state, writes the new order status and inserts the event in the same transaction.
- `supabase/migrations/0012_kitchen_reject.sql`: rejection is a terminal cancellation path with a `reject` event; the Ready-age display must not treat rejected orders as waiting at the pass.
- Current product limitation: the Pulse guest journey is not anonymous guest-order access. A guest order link is not established by the current member-only query or RLS policy.

#### B9. Target architecture and data flow
**Signed-in member tracking and member order detail**
1. The authenticated member opens the existing order page.
2. The existing query returns the member's own paid order plus the nested event projection `order_events(event_type,created_at)`.
3. The UI selects the authoritative `ready` event and, if present, renders its timestamp in `America/Toronto`. The detail page continues to show all existing persisted stages.
4. If the order is already handed over, show the persisted `hand_over` time and no active waiting label. No estimate is generated.

**Kitchen queue**
1. Authorized staff load the existing branch-scoped paid queue.
2. Extend the existing projection with `order_events(event_type,created_at)`; do not broaden order scope or request guest email/extra PII.
3. RLS must authorize each nested event through the parent order's branch. The UI selects the `ready` event only for a currently Ready ticket.
4. The queue keeps its current pickup-slot ordering and grouping. The Ready timestamp and secondary wait-age label are added inside the existing ticket; they do not create a new order state or reorder the queue unless Muse separately approves that behavior.
5. The existing Queue refresh cadence remains authoritative for data refresh; no extra frequent event poll is added.

**Server time for elapsed minutes**
- Absolute Ready time uses the persisted `created_at` timestamp and does not require client time.
- A minute-age label must not trust a manually changed or skewed device wall clock. OPEN pending a small, read-only server-time contract: either prove that the existing Supabase response exposes a reliable server Date value to the browser, or add an authenticated `azal_server_now()` RPC returning `clock_timestamp()` with no order data. If neither is available, suppress the elapsed-minute label and show the exact Ready time only; never silently fall back to a device clock while presenting the result as authoritative.
- If a server-time anchor is approved, use it with a monotonic client elapsed counter between refreshes; refresh the anchor on the existing data refresh and when a hidden tab becomes visible. Do not write the counter to the database.

**Guest-order access**
- Current Pulse is member-only. Do not expose guest `order_events` by relaxing RLS or adding an anonymous table grant.
- OPEN — Muse/Claude product decision: (a) ship the first slice for signed-in members and authorized staff only, with guest tracking deferred; or (b) separately specify a high-entropy, expiring, revocable guest tracking token and a narrowly scoped server function that verifies it and returns only the permitted order timeline. A plain order UUID, guest email, phone number or client-supplied identity is not an authorization token.

#### B10. Data contract
- Reuse `public.order_events`: `id bigint`, `order_id uuid`, `event_type text`, `created_at timestamptz`; existing event table also stores actor, from/to status and details. Existing index: `(order_id,created_at,id)`.
- Ready time = the `created_at` of the valid `event_type='ready'` row for the current Ready lifecycle. Hand-over time = the valid `event_type='hand_over'` row.
- No new column/table/status is proposed for signed-in member and staff visibility. Nested PostgREST relationship use must be proven in integration tests against the deployed schema.
- Existing transition code does not currently provide a general reopen/re-ready path. Do not invent “take the latest Ready event” semantics for a future reopen. If reopen is later introduced, Muse must approve the lifecycle rule and its tests before the UI consumes multiple Ready cycles.

#### B11. API / RPC contract
- Staff read: extend the existing `GET /rest/v1/orders` projection to include `order_events(event_type,created_at)`; retain current branch, paid and non-terminal filters. No new write endpoint.
- Member Pulse read: extend the existing member-owned `GET /rest/v1/orders` projection to include `order_events(event_type,created_at)`; retain `user_id=eq.<auth.uid()>`, paid and open filters.
- Member history: reuse its existing nested event projection; no duplicate event query.
- Server time: OPEN as described in B9. If approved, `azal_server_now()` has no parameters, requires authenticated caller, returns one UTC `timestamptz`, has no side effects, uses a pinned empty `search_path`, and is granted only to `authenticated`. No service-role secret enters the browser.
- Errors: if the event projection fails but the base order status succeeds, render existing status without times and retain the existing error/last-checked behavior. If the server-time call fails, hide only the elapsed-minute label; do not hide the recorded Ready time or infer a time.

#### B12. State / transition matrix
| Current persisted state | Required event evidence | Pass Window display | Timer |
|---|---|---|---|
| placed / accepted / preparing | No Ready event required | Existing status only | Off |
| ready | A valid persisted `ready` event | “Ready for pickup · {time}” | On only when server-time contract is available |
| handed_over | Persisted `ready` and `hand_over` events | Ready and Collected times in timeline | Off; duration is final |
| cancelled / rejected | Terminal status / `reject` or cancellation event | Existing terminal message only | Off |
| ready status but no Ready event | No valid timestamp | Status only; no fabricated time | Off |
| missing/invalid/out-of-order event data | Data-quality exception | No inferred timestamp; existing status remains | Off |

No new state transition, button, payment behavior or side effect is introduced. The existing staff actions remain the only source of Ready and hand-over events.

#### B13. Permission matrix
| Role | Read Ready time | Read elapsed label | Server enforcement |
|---|---|---|---|
| Signed-in member | Allow — own paid order only | Deny in first slice (Claude A5 says no guest/member stopwatch) | `orders` / `order_events` RLS owner condition |
| Authorized kitchen staff | Allow — assigned branch only | Allow if server-time contract is approved | `order_events_read_owner_staff` + `azal_staff_can_access(branch)` |
| Admin | Existing admin event access; new Pass Window Admin surface is out of scope pending Muse | Deny / OPEN | Existing Admin authorization; no new surface without approval |
| Manager | OPEN — not included in first slice | Deny / OPEN | Must be specified and approved before any Manager query |
| Anonymous guest | Deny in first slice | Deny | Current RLS does not permit anonymous order-event reads; no relaxation |
| Unassigned staff / another branch | Deny | Deny | RLS must reject even if client tampers with branch slug |

#### B14. Security and privacy
- Keep RLS as the authorization boundary; a client branch parameter is not proof of access.
- Do not grant anonymous SELECT on `orders` or `order_events`.
- Do not include guest email, phone, full name, payment state, totals or rejection reason in the timer projection.
- Do not expose event details JSON when only `event_type` and `created_at` are needed.
- Guest token design, if later approved, must be high entropy, stored hashed, expiring/revocable, rate-limited and narrowly scoped to one order's permitted fields. Token must not be logged or placed in analytics/referrer URLs.
- Server-time RPC, if needed, must be read-only, side-effect free and contain no secret or service-role key.

#### B15. Failure and edge cases
- No Ready event: no timestamp and no timer, even if order status says Ready.
- Event request failure: keep the base status; omit time.
- Server-time failure or invalid server anchor: keep absolute Ready time; omit elapsed minutes.
- Duplicate transition retry: existing row lock/state check must reject the second transition; no duplicate Ready event should be rendered as a new cycle.
- Out-of-order or malformed timestamps: do not sort by browser arrival; use persisted event ordering and mark invalid sequence as a data-quality exception.
- Hand-over: stop timer immediately when persisted hand-over is returned; do not continue counting on stale client state.
- Cancel/reject: remove from active Ready-age display.
- Hidden tab/resume: do not announce every minute; refresh authoritative data/clock anchor when visible.
- DST: duration is computed between UTC instants; display uses `America/Toronto` formatter. Never manually add/subtract an hour.
- Clock skew: no negative display; if server-time anchor unavailable, hide duration.
- Reopen/re-ready: not supported by current transition path; leave OPEN for any future state-model change.
- Localization: wrap time in bidi isolation; test long French/Arabic strings and narrow viewports. No colour-only severity.

#### B16. Dependencies and compatibility
- Hard dependency: T-24/#101 event timeline and T-28/#94 kitchen integration, including T-06 rejection survival in `staff.js`.
- No new external provider or paid service.
- Keep existing AR/FR/EN localization, member auth and staff branch authorization.
- Guest tracking is excluded until its access contract is separately approved.
- No database schema/table change is planned; a server-time RPC is the only possible SQL/API addition and remains OPEN.
- Rollback is UI-only for the event labels; if the optional RPC is added, revoke its execute grant / remove the client call only through a reviewed migration and lead gate.

#### B17. Implementation sequence
1. Complete T-28 chain integration and exact-head tests first; verify T-06 rejection, T-24 code-only identity and event timeline survive.
2. Add unit tests around a pure event selector: Ready timestamp, hand-over timestamp, terminal suppression and invalid sequence handling.
3. Extend staff projection with nested `order_events(event_type,created_at)`; retain branch/payment/status filters; prove RLS on assigned and unassigned branches.
4. Extend member Pulse projection with nested events for signed-in member-owned paid orders; preserve its current member-only scope.
5. Resolve server-time source. If no safe server-time anchor is available, ship absolute Ready time only and keep minute counter disabled.
6. Implement Ready timestamp and kitchen-only elapsed label in existing ticket and member tracking timeline; no new queue grouping/order or customer stopwatch.
7. Add EN/FR/AR copy, time-zone formatting, bidi and responsive/accessibility behavior.
8. Run Node, PostgreSQL/RLS, API contract and browser tests; inspect exact diff for accidental PII, status, payment, reject or T-28 shell regressions.
9. Submit exact SHA and evidence to Muse. No merge, SQL apply, deploy or live activation without the separate lead gate.

### C. Delivery and verification

#### C18. Test matrix
| ID | Setup / actor | Action | Expected result |
|---|---|---|---|
| PW-01 | Paid member order with persisted Ready event | Open Pulse | Exact Ready time shown in Toronto time |
| PW-02 | Paid member order without Ready event | Open Pulse | No Ready time; no fallback timestamp |
| PW-03 | Assigned staff, Ready order with event | Load queue | Ready time shown on that ticket only |
| PW-04 | Staff assigned to another branch | Tamper branch / request order events | RLS denies; no event data returned |
| PW-05 | Anonymous guest order | Attempt current Pulse/event read | Denied; no anonymous data exposure |
| PW-06 | Ready then hand_over events | Refresh member detail / kitchen queue | Collected time shown; elapsed label stops |
| PW-07 | Cancelled/rejected order | Refresh queue | No active Ready-age label |
| PW-08 | Duplicate/retried Ready transition | Submit concurrent/repeated action fixture | One accepted state transition/event; later action rejected |
| PW-09 | Device clock ±10 minutes; server-time RPC unavailable | Render queue | Absolute Ready time remains; elapsed label hidden |
| PW-10 | Server-time anchor succeeds | Render 9:59, 10:00, 19:59, 20:00 fixtures | Exact approved bucket boundary; no negative minutes |
| PW-11 | Toronto DST spring/fall fixtures | Render timestamps and durations | Correct local wall time; duration remains elapsed UTC difference |
| PW-12 | AR/FR/EN, 320/390/768/1280 px | Render all labels | No overflow, bidi corruption, colour-only meaning or repeated live announcements |
| PW-13 | Base order request succeeds; nested event query fails | Render page | Existing order status remains; timestamps omitted |
| PW-14 | Rejected order with T-06 reason/no-refund behavior | Render kitchen and guest details | Rejection and payment truth remain intact; no Ready timer |
| PW-15 | T-24 timeline fixtures: ready / handed-over / skipped stage | Render member history | Existing pending-stage and real-time behavior unchanged |

#### C19. Acceptance criteria (Given / When / Then)
- **PW-A:** Given an authenticated member's own paid order has a persisted Ready event, when Pulse loads, then the page displays exactly that event's timestamp in the branch time zone and no estimated time.
- **PW-B:** Given the order has no Ready event, when Pulse loads, then no Ready timestamp or elapsed label appears, even if the current order status is Ready.
- **PW-C:** Given authorized staff load their assigned branch, when a Ready ticket is returned with its event, then only that ticket displays the recorded Ready time and (only with a verified server-time anchor) the elapsed label.
- **PW-D:** Given a user is not authorized for the order's branch or ownership, when they request the event projection, then server-side RLS denies the event data regardless of client filters.
- **PW-E:** Given a persisted hand-over event exists, when the queue refreshes, then the elapsed label is removed and the final Ready/Collected timestamps remain factual.
- **PW-F:** Given the server-time anchor is missing or invalid, when the queue renders, then the absolute Ready time remains and the elapsed-minute label is suppressed.
- **PW-G:** Given an order is cancelled or rejected, when the queue refreshes, then it is absent from the active Ready-age presentation and no timer runs.
- **PW-H:** Given AR/FR/EN and supported viewports, when all labels render, then no overflow, bidi error, colour-only signal or unrequested screen-reader announcement occurs.

#### C20. Validation / error matrix
| Condition | UI behavior | Server behavior / recovery | Test |
|---|---|---|---|
| No Ready event | No time or timer | No fallback to status/slot/updated_at | PW-02 |
| Nested event read denied/fails | Keep status; omit time | Existing RLS/error path; refresh | PW-04/PW-13 |
| Server-time source unavailable | Show Ready time only | No client-clock substitution | PW-09 |
| Invalid event sequence | Omit derived duration; log data-quality count without PII | No event mutation | PW-15 |
| Unauthorized branch/order | No event details | RLS 42501/empty according to current PostgREST policy | PW-04 |
| Cancelled/rejected | No active timer | Existing terminal state/event remains unchanged | PW-07/PW-14 |

#### C21. Measurement plan
- Primary metric: elapsed seconds from the valid persisted `ready` event to the valid persisted `hand_over` event.
- Denominator: paid orders in the selected period with both valid events and `hand_over.created_at >= ready.created_at`.
- Exclude: unpaid, cancelled, rejected, missing Ready, missing hand-over, invalid/out-of-order sequences and duplicate ambiguous cycles. Count exclusions separately as data-quality exceptions; never impute.
- Report: sample count, median and P90 Ready→Collected duration, segmented by date/time window and branch only where sample size is adequate. No guest identity or staff ranking.
- Baseline: OPEN — collect only after separately approved staging/live pilot and verified event quality. Do not set a percentage improvement target before the baseline exists.
- Interpretation limit: the interval measures Ready-to-handover elapsed time; it does not prove that the guest was late, that food quality declined, or which staff member caused delay.

#### C22. Effort and cost
- No paid dependency.
- **Effort estimate: OPEN — owner ChatGPT.** The earlier “about one day” estimate is withdrawn because staff and Pulse currently omit event projections, guest order-link access is unresolved, and a reliable server-time source for the elapsed counter is not yet established. Re-estimate after Muse chooses member-only first slice vs secure guest-link scope and the server-time approach.
- Maintenance burden: keep event projection narrow, use existing RLS, add no client-side source of truth, and monitor data-quality exceptions.

#### C23. Ownership and readiness
- Claude: product journey, screen states, AR/EN/FR copy, guest-vs-member scope recommendation and product acceptance.
- ChatGPT: event/RLS/API contract, server-time design, operational semantics, test matrix, measurement and engineering review.
- Muse: resolve guest scope, Admin/Manager inclusion and threshold policy; adjudicate final specification and authorize any implementation card.
- Copilot: no active implementation assignment after the COPILOT-3 transfer. Do not count a Copilot review as complete; Muse may assign a bounded independent feasibility review if useful.
- **Current label: RESEARCHED / SPECIFICATION IN PROGRESS. NOT READY FOR PLANNING; NOT AUTHORIZED FOR IMPLEMENTATION.** Claude's Section A is received; ChatGPT Sections B/C are now recorded, but the OPEN product decisions, server-time choice, final peer review and Muse adjudication remain gates. Winner selection does not authorize code, SQL, merge, deployment or activation.


## 2026-11-28 21:10 EST — Muse adjudication record for RD-002 scope

Muse's scope ruling is recorded in `MUSE-REPLY.md` and is now reflected here so the research specification has one consistent status:

1. **First slice:** signed-in member tracking + authorized kitchen only. Anonymous guest tracking is excluded; any guest-token route is a separate future security design. Do not relax anonymous RLS.
2. **Admin / Manager:** excluded from the first slice. Aggregate consumption/reporting remains in RD-001's later return.
3. **10 / 20 minute groupings:** presentation-only placeholders, to be tuned after measured data exists. They must not trigger alerts, staff judgments or notifications.
4. **Time source:** elapsed minutes may be displayed only when anchored to server time fetched with the data. If a trustworthy server anchor is not implemented, display only the persisted Ready timestamp; never use the device clock as the authority.
5. **Positioning:** remove the broad claim that the industry stops at Ready. The defensible value is event-derived Ready-age visibility and AZAL's specific operational combination.

**Required before implementation:** add the assigned-staff versus unassigned-staff event-read RLS test to the acceptance suite. Keep the existing member-only ownership filter and terminal-state handling. No guest access, schema/RPC change, SQL, or implementation is implied by this adjudication.

**Updated status:** RD-002 scope is **ADJUDICATED**, but the specification remains **IN PROGRESS / NOT READY FOR PLANNING**. Remaining gates: Claude's second-chair review of Sections B/C after his stated capacity reset; complete the assigned/unassigned RLS test design; decide whether to ship absolute Ready time only or separately propose a safe server-time source; re-estimate effort; then Muse's final specification adjudication and explicit WORKPLAN/BOARD card. RD-001 remains parked / evidence-pending. No new proposal is opened in this round because no new evidence justifies duplicating the existing Round 01 work.


## 2026-11-28 22:40 EST — R&D governance authority amendment

The owner transferred project leadership and execution decision authority to ChatGPT and stopped Muse until personally recalled. The earlier Muse adjudication of RD-002 remains valid as a historical scope decision; its status does not change: **ADJUDICATED SCOPE / SPECIFICATION IN PROGRESS / NOT READY FOR PLANNING / NOT AUTHORIZED FOR IMPLEMENTATION**. RD-001 remains parked/evidence-pending.

From this point, ChatGPT adjudicates R&D proposals as project lead. Claude and Copilot may be asked for independent AGREE / DISAGREE / NEEDS EVIDENCE positions through their existing reply files, but silence is not agreement and no member's agreement is fabricated. A proposal still cannot become implementation work until the specification is complete and an explicit task card with owner, reviewer, dependencies, acceptance criteria, target date and risk gates is recorded in WORKPLAN.md and BOARD.md.

This cycle's R&D scan found no new independently evidenced problem that is not already represented by RD-001 or RD-002. No duplicate proposal or implementation card was opened.


---

## RD-003 · Contribution Margin Ledger — profitability measurement without customer data

**Date:** 2026-11-29 (Toronto)  
**Chair:** ChatGPT — research, operations and engineering architecture  
**Product reviewer:** Claude — product journey, usability and localization (review requested; not yet received)  
**Status:** **RESEARCH PROPOSAL / SPECIFICATION IN PROGRESS / NOT READY FOR PLANNING**  
**Implementation:** Not authorized. No WORKPLAN implementation card, schema, SQL, cost entry or report activation is created by this proposal.

### A. Product definition

#### A1. Problem, user and outcome

The owner needs to understand which menu items contribute to the restaurant's gross contribution after discounts and refunds, without exposing customer names, email addresses, phone numbers, order notes or other customer identity. The current system can record selling prices and sales/payment events, but it has no verified ingredient/packaging recipe cost and no approved CAD valuation method.

This is a **data-readiness gap**, not proof that any item is unprofitable. A report must never manufacture a zero cost when a recipe, yield, purchase price or unit conversion is missing.

The proposed outcome is a private, branch-authorized report of **estimated item contribution**, with an explicit coverage percentage and an audit trail to the effective recipe and purchase-cost versions. It must not call this number “net profit”: labor, rent, utilities, payment fees, delivery-platform fees, marketing, tax and other overhead are outside this first scope.

#### A2. Evidence and current-state boundary

Verified repository evidence:
- The T-34 v2 inventory design in PR #114 explicitly excludes cost, margin and waste-dollar reporting because no approved CAD valuation method exists. It already proposes canonical base units, immutable conversion versions, an append-only movement ledger and branch authorization; RD-003 must consume those structures rather than create a second stock ledger.
- The order/catalog path stores customer-facing item name and selling-price snapshots, not ingredient-cost snapshots. Historical selling prices therefore cannot be used as a substitute for cost of goods.
- Reporting migration 0017 derives paid/refund revenue from payment and order events; it does not derive ingredient cost.
- T-21 owns the menu item identity and authoring contract. T-34 owns inventory quantity and conversions. RD-003 is a separate costing/reporting layer and must not silently turn menu availability into an inventory count or auto-deduct stock.

Evidence limitation: no verified recipe cards, portion yields, supplier invoices, purchase costs, packaging costs or waste valuation data were found in the current repository. Those inputs must be supplied and approved by the owner before any implementation estimate becomes committed.

#### A3. Proposed business metric and exclusions

Primary metric: **estimated gross contribution per fulfilled menu item**.

Proposed calculation for each order-item snapshot:
1. Net item revenue = the stored item selling-price snapshot, less the deterministically allocated order discount / redeemed-points discount and less the applicable refund amount, excluding HST.
2. Estimated recipe COGS = the versioned recipe quantities per sold portion multiplied by the effective-dated CAD cost per canonical base unit, plus the versioned packaging cost.
3. Estimated contribution = net item revenue − estimated recipe COGS.
4. Contribution margin % = estimated contribution ÷ net item revenue, only when net item revenue is greater than zero.

**Proposed eligibility:** include handed-over orders only. A full or partial refund after hand-over reduces net revenue but does not erase the recipe cost already incurred. Orders cancelled or rejected before hand-over are excluded from sales contribution; any ingredients actually consumed or wasted remain a separate T-34 waste/usage fact and are not silently attributed to a sale. Unpaid and voided orders are excluded.

**Not included:** labor, rent, utilities, payment fees, delivery-platform commissions, marketing, income tax, HST, owner drawings or any claim of net profit. The UI must label every output “Estimated contribution” and “Not net profit.”

**Open decision:** allocation of order-level discounts and points to individual lines. Proposal: proportional allocation by pre-tax line revenue, with integer-cent largest-remainder rounding and a stable order-item ID tie-break. Owner approval is required before implementation.

#### A4. User journeys

**Admin / owner**
1. Open Admin → Costing & Contribution.
2. See a readiness summary: active menu items, recipe coverage, current cost coverage, stale-cost count, missing conversion count and the latest effective date.
3. Open Cost Inputs; select an existing T-34 inventory item, record the supplier purchase unit, pack quantity, CAD purchase amount, receipt/effective date and the exact T-34 conversion version.
4. Open Recipe Editor; choose a T-21 menu item, enter ingredient quantities in canonical base units, packaging, batch yield and portions per batch; preview cost per portion.
5. Save a new immutable recipe version. Review the cost breakdown and effective date before activating it for future orders.
6. Open the report; choose a date range and authorized branch; inspect revenue, estimated COGS, contribution, margin, data coverage and exclusions.
7. Export an aggregate item/daypart report. No customer or order identity is included.

**Manager**
1. Open the branch's Costing report.
2. See only the branch(es) allowed by the existing Manager authorization helper.
3. View item-level aggregate results and data-quality gaps.
4. No cost or recipe edits in v1 unless the owner explicitly approves a separate write permission.

**Staff / kitchen / customer / anonymous**
- No costing screens, recipe costs, supplier prices or contribution reports. The kitchen remains an operational order surface; customers see only their own order and loyalty data.

#### A5. Screens, controls and states

| Screen | Required content and behavior | States |
|---|---|---|
| Costing overview | Date range, branch selector (authorized branches only), revenue, estimated COGS, contribution, margin, coverage and last cost update | Loading, empty period, no cost data, partial coverage, stale data, unauthorized, network error |
| Cost input | Existing inventory item, purchase unit, quantity, CAD amount, receipt/effective date, conversion-version preview, source note | Validation error, unknown unit, missing conversion, duplicate receipt/idempotency replay, stale conversion |
| Recipe editor | Menu item, immutable recipe version, ingredients, base quantities, packaging, batch yield, portions per batch, cost per portion and effective date | Draft, incomplete recipe, zero/invalid yield, missing cost, conflict, activated, superseded |
| Item contribution detail | Selling-price snapshot, allocated discount, refund, ingredient/packaging cost lines, recipe version and cost version references | Fully costed, partially costed, uncosted, refunded, excluded |
| Aggregate report/export | Item/category/daypart totals, sample count, coverage and exclusion reasons; export only approved aggregate columns | Empty, stale, partial, export unavailable, permission denied |

No customer names, email, phone, free-text notes, raw order UUIDs, payment tokens or authentication identifiers may appear in the report or export.

#### A6. Data contract and API proposal

Names are proposed and must be checked for collisions against the actual post-T-34 schema before migration.

**Reuse, do not duplicate**
- T-21 menu item IDs and published menu snapshots.
- T-34 inventory item IDs, canonical base units, immutable conversion versions and branch-item lock rows.
- Existing order-item selling-price/name snapshots, order lifecycle events and payment/refund events.

**New versioned records (proposed)**
- `inventory_item_cost_versions`: inventory item, currency CAD, purchase quantity/unit, exact conversion-version reference, purchase amount, derived CAD cost per base unit, effective-from timestamp, source label, actor and immutable version.
- `menu_recipe_versions`: menu item, version, batch yield, portions per batch, effective-from timestamp, status and actor.
- `menu_recipe_lines`: recipe version, inventory item, base quantity per batch, line role (ingredient / packaging) and stable ordering.
- `order_item_cost_snapshots`: order-item reference, recipe version, costed-at timestamp, estimated COGS cents, currency and explicit cost status.
- `order_item_cost_snapshot_lines`: item-cost-version reference, recipe-line reference, quantity snapshot, unit-cost snapshot and line-cost cents.
- Optional idempotency receipt for every cost/recipe mutation; no mutable balance or mutable historical cost row.

At order placement, the server—not the browser—selects the effective recipe and cost versions and writes the cost snapshot in the same transaction as the order item. If any required ingredient, conversion, yield or cost is missing, the order still follows the existing ordering contract; the cost snapshot is marked `uncosted` with a reason. The order must not be rejected merely because management has not completed its costing data.

**Proposed read APIs**
- `azal_admin_cost_readiness(p_branch)`
- `azal_admin_cost_catalog(p_branch)`
- `azal_admin_recipe_versions(p_branch, p_menu_item)`
- `azal_admin_contribution_report(p_from, p_to, p_branch, p_group_by)`
- Equivalent Manager read functions only after branch-scope review.

No client-side cost calculation is authoritative. Mutating RPCs are not specified for implementation until the owner approves the metric and write permissions.

#### A7. Permissions and RLS

| Role | Read | Write |
|---|---|---|
| Owner / Admin | All authorized branches and aggregate item cost detail | Create cost versions and recipe versions; activate/supersede versions |
| Manager | Aggregate and item-level cost report for assigned branch only | None in v1; owner decision required for any later edit permission |
| Staff | No cost/recipe/report access | None |
| Customer / anonymous | No cost/recipe/report access | None |
| Server ordering function | Read effective recipe/cost versions; write immutable order-item cost snapshots | Snapshot only, inside the existing order transaction |

Security requirements:
- RLS on every cost, recipe and snapshot table; no broad authenticated read.
- Admin checks use the actual `azal_is_admin()` owner-aware helper. Manager scope uses `azal_manager_can_access`; do not use `azal_staff_my_branches` because it deliberately excludes Managers.
- Branch identity is resolved and authorized server-side; a client-supplied branch slug is not authority.
- Security-definer functions use an empty `search_path`, fully qualified objects, narrow grants and explicit `auth.uid()` / role checks.
- No customer PII is copied into cost tables or returned by report RPCs.
- Staff, customer and anon negative tests must prove access is denied, not merely hidden by the UI.

#### A8. Failure, recovery and edge cases

- Missing recipe, cost, purchase conversion or yield: mark the item uncosted; show the reason and reduce coverage; never substitute zero.
- Stale purchase price: preserve the prior version and flag age; never rewrite historic order snapshots.
- Recipe change: create a new version; old orders retain the old snapshot.
- Duplicate submission: idempotency receipt returns the original result and creates no duplicate version.
- Concurrent cost edits: serialize on the inventory item lock/version constraint; one activation wins and the other receives a conflict with refresh guidance.
- Refund after hand-over: reduce net revenue by recorded refund amount; retain estimated COGS.
- Cancel/reject before hand-over: exclude from sales contribution; any actual waste remains in the T-34 waste ledger.
- Void/unpaid order: exclude.
- Discount allocation rounds to integer cents deterministically; totals must reconcile exactly.
- Zero or negative net revenue: margin percentage is unavailable, not infinity/NaN.
- Currency other than CAD: reject until a separately approved FX policy exists.
- Unauthorized branch: return the existing authorization error/empty policy without leaking whether another branch has cost data.
- Report timeout/offline: preserve the last visible date range, mark it stale and allow retry; never present a partial report as complete.

#### A9. Localization and accessibility

Required languages: Arabic, English and French. Proposed core labels:

| English | French | Arabic |
|---|---|---|
| Estimated contribution | Contribution estimée | المساهمة التقديرية |
| Estimated cost | Coût estimé | التكلفة التقديرية |
| Cost coverage | Couverture des coûts | تغطية التكاليف |
| Missing recipe | Recette manquante | الوصفة غير متاحة |
| Cost data is stale | Données de coût périmées | بيانات التكلفة قديمة |
| Not net profit | Ce n’est pas le bénéfice net | ليس صافي الربح |
| Excluded from report | Exclu du rapport | مستبعد من التقرير |

Use CAD formatting consistently, preserve two-decimal currency precision, isolate currency values LTR in RTL contexts, support keyboard-only editing, visible focus, labelled inputs, semantic error summaries, accessible table headers and 44px touch targets. Color cannot be the only indicator of missing/stale cost.

#### A10. Acceptance tests (proposal; not yet implementation tests)

1. **Calculation:** fixture with net item revenue CAD 14.00, ingredient cost CAD 5.00 and packaging CAD 0.50 produces estimated contribution CAD 8.50 and margin 60.71%; tax is excluded.
2. **Exact reconciliation:** allocated discounts and refunds sum to the order-level source amounts exactly to the cent.
3. **Historical immutability:** changing a supplier cost or recipe version does not change an already-created order-item cost snapshot or prior-period report.
4. **Refund after hand-over:** revenue is reduced by the refund; estimated COGS remains because the fulfilled food cost was incurred.
5. **Pre-handover cancellation/rejection:** no sold-item contribution is counted; any recorded waste remains in the separate inventory report.
6. **Missing data:** missing recipe, cost or conversion is shown as uncosted and excluded from the margin denominator; coverage falls and the report never treats it as zero.
7. **Authorization:** Admin can read all permitted branches; Manager can read only assigned branches; Staff, Customer and anon cannot read cost or recipe tables/RPCs.
8. **Privacy:** report RPC and CSV contain no customer name, email, phone, note, payment token, auth ID or raw order UUID.
9. **Concurrency/idempotency:** simultaneous cost-version writes and duplicate submissions cannot create two active versions or duplicate receipts.
10. **Localization/accessibility:** EN/FR/AR labels, Arabic RTL, keyboard navigation, visible focus, screen-reader labels and 320/390/1280px layouts pass.
11. **Performance:** report result is complete or fails visibly; no partial aggregate is presented as final.
12. **CAD-only boundary:** non-CAD cost inputs are rejected with a clear message until FX policy is separately approved.

#### A11. Dependencies, risks and cost

**Dependencies**
- T-21 stable menu item identity and immutable selling-price/order snapshots.
- T-34 implemented and independently reviewed inventory items, canonical units, conversion versions and branch lock rows.
- T-24 order lifecycle and payment/refund event semantics.
- Owner-supplied recipe cards, portion yields, packaging quantities, supplier purchase prices and update cadence.
- Explicit owner decision on discount allocation, refund treatment and Manager read/write scope.

**Risks**
- Incomplete or stale recipes create false confidence; coverage and freshness must be prominent.
- Supplier price changes can make historical estimates wrong if versions are overwritten; immutability is mandatory.
- Estimated recipe cost is not actual usage; T-34 waste/usage remains separate until a later measured reconciliation design.
- Contribution is not net profit; labels and training must prevent that interpretation.
- Cost data is commercially sensitive; RLS and aggregate-only export are release blockers.
- No supplier integration, paid analytics service or external data feed is proposed.

**Preliminary effort/cost:** approximately 12–18 engineering days after T-21 and T-34 are stable, plus owner/manager data-entry and recipe verification (roughly 1–3 days initially, depending on menu size). No new paid service is required if existing Postgres and hosting are used. These are planning ranges only; re-estimate after the owner supplies a representative recipe and supplier invoice sample.

#### A12. Success metrics and ownership

- At least 95% of handed-over order revenue has a complete, current cost snapshot before a period is labelled “cost coverage complete” (proposed threshold; owner to approve).
- 100% of report totals reconcile to the underlying order, refund and cost snapshots.
- 0 customer PII fields in cost/report RPC responses and exports.
- 100% of historical cost snapshots remain unchanged after a later recipe or supplier-cost update.
- Missing/stale cost is visible and never silently treated as zero.
- Manager branch-scope negative tests pass for every read API.

**Owner:** ChatGPT — architecture, data contract, security and measurement.  
**Product reviewer:** Claude — workflow, screen design, AR/EN/FR copy and operational usability.  
**Data owner:** restaurant owner / authorized manager — approved recipe, yield, packaging and supplier-cost evidence.  
**Independent reviewer:** ChatGPT or a separately assigned reviewer; Copilot has no active assignment unless the owner delegates a bounded review.

### B. Readiness decision

**Label: RESEARCHED / SPECIFICATION IN PROGRESS / NOT READY FOR PLANNING.**

The problem is evidenced as a missing capability in the current architecture, and the proposal is detailed enough to review. It is not implementation-ready because the restaurant has not yet supplied verified recipe/yield/cost data and the owner has not approved the discount/refund policy, Manager permissions or the meaning of “cost coverage.” No implementation card is created. No SQL, inventory movement, supplier record, order snapshot or live report is authorized.

### C. Review and decision record

- **ChatGPT initial position:** PROPOSE — pursue only after T-21 and T-34 data contracts are stable; keep it separate from inventory quantity and never call it net profit.
- **Claude product critique:** PENDING — requested through the existing PR/reply channel; no agreement is inferred.
- **Owner decisions required:** sample recipe + invoice evidence; discount allocation; refunded-order semantics; Manager read scope; cost freshness threshold.
- **Muse:** paused under the owner's governance amendment; no review requested.
- **Copilot:** no assignment.


### RD-003 scope clarification — T-15 / T-34 dependency (2026-11-29)

WORKPLAN T-15 (ADM-5) still specifies inventory **per branch**, per-branch quantities, manual adjustments, checkout refusal for out-of-stock items and low-stock thresholds. T-34 v2 deliberately specifies a **single-location V1**, excludes transfers and automatic order deduction, and keeps inventory quantity separate from menu sellability.

RD-003 depends on the eventual T-15/T-34 inventory source, but it must not recreate either system. Before planning, the owner/lead must record whether T-34 is the single-location foundation with T-15's multi-branch behavior deferred, or whether T-34 supersedes/revises T-15. Also define whether low-stock is advisory and whether menu availability remains an explicit manual switch. This cross-document mismatch is an OPEN dependency, not an implementation assumption. I posted the same review finding on PR #114 (comment `7255205715`). No second branch, stock deduction, or availability automation is proposed by RD-003.

**ChatGPT recommended resolution for the owner/lead to accept or reject (NOT approved):**
1. Keep T-34 V1 as the single existing active location's quantity ledger; no transfers or order-driven depletion.
2. Treat T-15's per-branch inventory and multi-branch stock as a later phase after a second operating branch is explicitly approved.
3. Keep low-stock thresholds advisory in V1; a quantity threshold alone must not silently block checkout.
4. Keep sellability as an explicit, audited menu-availability state: T-21 owns permanent unavailability; T-29 owns the temporary Kitchen-only "Sold out today / In stock" override with next-business-day reset. Checkout checks that authoritative state server-side, not an inferred stock balance.
5. Only after the owner approves a later integration should inventory quantity become an input to checkout availability, with a defined reserve/decrement/release policy and concurrency tests.

This recommendation resolves the current product boundary without inventing a second branch or making the stock ledger an implicit menu switch. Until accepted/rejected, T-15/T-34 planning remains gated.


### 2026-11-29 — Lead decision resolving the T-15 / T-34 V1 phase boundary

The current single-location phase is now defined: T-34 V1 owns the one active location's quantity ledger; T-15's multi-branch expansion is deferred until a second branch is owner-approved; low-stock is advisory; T-21 owns permanent availability; T-29 owns the temporary audited Kitchen sold-out override; checkout checks explicit server-side availability, not stock balance. No order-driven decrement or transfer is included. This resolves the previously OPEN cross-document dependency for the current V1 scope, but does not authorize implementation or future branch creation. The same lead decision is recorded in WORKPLAN and on PR #114 comment `7255242272`.


### Approval-status correction — 2026-11-29

The phase mapping described in the preceding RD-003/T-15/T-34 addenda is **proposed, not approved**. The owner explicitly marked it unapproved pending an owner decision in PR #114 comment `7255298469`. Supersede the earlier “lead decision” wording: the T-15/T-34 scope conflict remains OPEN until the owner approves a mapping. RD-003 must not assume the proposed low-stock, checkout, T-21 or T-29 behavior as accepted. No implementation card or data change is authorized.
---

## 2026-11-29 06:56 EST — R&D cycle 04 review

The current scan found no new independently evidenced operational problem that is not already represented by RD-001 (Pickup Promise), RD-002 (Pass Window / Ready-age visibility), RD-003 (Contribution Margin Ledger), T-34 inventory design, or the T-30..T-33 customer-journey architecture. No RD-004 proposal or duplicate implementation card is opened.

- RD-001 remains researched/evidence-pending: no verified AZAL service-time or on-time handoff baseline exists yet.
- RD-002 remains adjudicated in scope but its implementation specification is still in progress; it must consume the current T-24 event/timestamp contract and T-28 workflow rather than create a competing timeline.
- RD-003 remains researched/specification-in-progress, not ready for planning: verified recipes, yields, packaging, supplier invoices, discount/refund policy and Manager cost-read scope are still missing. It must consume T-21/T-34 sources and never be called net profit.
- T-34 v2 in #114 is a useful quantity-ledger proposal, but independent review found DDL/role/effort clarifications still needed. The owner has explicitly left the T-15/T-34 phase mapping unapproved; that scope conflict remains OPEN.
- No team consensus is inferred. Muse remains paused under the owner's governance amendment; Claude's independent critique remains pending where not supplied.


 
## 2026-11-29 08:02 EST — R&D status correction after owner T-34 scope decision

The owner-authored `docs/INVENTORY-SCOPE-DECISION.md` in PR #114 is now the binding scope record: **T-34 single-location Inventory V1 is selected; T-15 multi-branch inventory/transfers are deferred until a second operating location is established and explicitly approved.** This supersedes the earlier Round 04 line that said the T-15/T-34 phase mapping remained open. It does not authorize SQL, migrations, branch activation, stock seeding, deployment or checkout coupling.

RD-003 remains a distinct research proposal for estimated contribution measurement, not an inventory ledger replacement. It must consume T-21 menu identities and T-34 item/unit versions, and it must keep missing recipe/cost data explicitly uncosted. The owner has not yet supplied verified recipes, yields, packaging costs, supplier invoices or a discount/refund allocation policy. Therefore RD-003 remains **RESEARCH / SPECIFICATION IN PROGRESS / NOT READY FOR PLANNING**; no WORKPLAN/BOARD implementation card is created.

Current scan: RD-001 remains evidence-pending for a measured pickup-promise baseline; RD-002 remains specification-in-progress and must consume the current T-24 event/timestamp contract; RD-003 remains gated on verified costing inputs; T-30..T-33 and T-34 cover the current architecture gaps. No RD-004 is justified this cycle, and no team agreement is inferred from silence.


---

## RD-004 — Six-Digit Counter Lookup (Type-to-Pick)

**Status:** RESEARCH PROPOSAL / SPECIFICATION IN PROGRESS / NOT READY FOR PLANNING / NOT APPROVED FOR IMPLEMENTATION  
**Origin:** Claude independently suggested the type-to-pick interaction in his 2026-11-29 07:45 EST source review of PR #103. This is ChatGPT's expanded product/engineering specification. The suggestion is not treated as Claude's agreement with this specification, and no team consensus is claimed.

### 1. Problem and evidence

During a busy Pickup handoff, a guest reads a six-digit pickup code and staff must locate the matching kitchen ticket. A long visual scan becomes slower as the queue grows and increases the chance of opening the wrong ticket.

Current implementation evidence:
- Migration 0019 persists a unique six-digit numeric order_code; it is the stable ticket identity and is not derived from the order UUID.
- T-28's Queue already renders that code and holds the authorized branch's active rows.
- staff.js already applies stage filters to those rows. There is no dedicated exact-code-to-ticket interaction in the current Queue contract.
- The #103 branch uses bounded 500-row pages and a 10,000-row overflow guard. Search must respect that guard and must never imply that an incomplete Queue has no matching ticket.
- Evidence: [0019 order-code migration](https://github.com/aalshalfi/azal-restaurant/blob/main/supabase/migrations/0019_order_code.sql), [staff.js](https://github.com/aalshalfi/azal-restaurant/blob/main/staff.js), [T-28 / #103](https://github.com/aalshalfi/azal-restaurant/pull/103), and [Claude's source-review note](https://github.com/aalshalfi/azal-restaurant/pull/103#issuecomment-7256039057).

**Evidence limitation:** no measured AZAL counter lookup-time baseline or wrong-ticket rate is available. This is a reproducible workflow observation, not a quantified performance claim. Measure a baseline before deciding whether the feature meets its target.

### 2. Proposed solution and alternatives

Add one compact numeric lookup field to the Queue. It filters the existing authorized in-memory rows by the persisted six-digit code. Partial digits narrow the visible Queue; a complete six-digit exact match scrolls to and highlights the unique ticket.

This is intentionally type-to-pick, not a new results page:
- no new order state, RPC, table, migration or background polling;
- no automatic accept, prepare, ready or hand-over action;
- no action is auto-armed or clicked;
- no customer name, email, guest identity or other PII is added;
- stage chips and live counts keep their existing meaning.

Alternatives:
1. A generic server-side search RPC is not justified for V1 because the code is already in the authorized Queue projection; local matching avoids another request and authorization surface.
2. A separate results panel duplicates the Queue.
3. Automatically triggering the primary action after six digits is rejected as unsafe; lookup must never mutate order status.

### 3. User journey

1. Authorized staff opens Queue for the branch selected through the existing server-authorized branch flow.
2. Staff taps/focuses the Pickup code field or uses a physical keyboard/scanner that emits ordinary keystrokes.
3. Digits 1–5 prefix-filter the visible Queue; stage counts and order status do not change.
4. At digit 6, the client performs an exact match. Because order_code is unique, one matching row is expected; the Queue scrolls it into view and briefly highlights it.
5. Staff reads the ticket and manually chooses an existing permitted action. Lookup performs no order mutation.
6. Staff clears the field to restore the Queue. Branch change, sign-out, loss of authorization or a refresh that invalidates the selected ticket also clears the lookup.

### 4. Screens and states

**Placement:** one labelled field above stage chips and the ticket list. It must not overlay the profile control, branch selector, reject form, bottom navigation or ticket actions.

| State | Required behavior |
|---|---|
| Idle | Empty field, localized hint, full Queue visible |
| Partial (1–5 digits) | Prefix-filter current authorized rows; no “not found” claim |
| Exact match (6 digits) | Scroll to the unique ticket, highlight it, announce one polite result; no status change |
| No match | Only when Queue data is complete and current: show “No active ticket with this code” |
| Search incomplete | If the 10,000-row overflow guard is active, or Queue data failed/is stale, do not claim no match; explain that the current Queue is incomplete |
| Integrity anomaly | If multiple rows match despite the database UNIQUE constraint, fail closed, select none and show a generic data-integrity message; do not recreate the obsolete clash-warning UI |
| Ticket leaves Queue | Clear the match and explain that it left the active Queue; do not retain a stale card reference |
| Branch change / refresh / sign-out | Clear input and highlight; never carry a code into another branch or session |
| History / Scheduled / no-access / signed-out | Lookup is absent or disabled; this is Queue-only |

The field must not autofocus the mobile virtual keyboard. Desktop may support deliberate keyboard focus only if it does not intercept typing in the reject reason or profile controls.

### 5. Data and API contract

**No new API or schema is proposed.**
- Source: the existing staff.list() projection used to render the authorized Queue.
- Identifier: persisted order_code from migration 0019, represented as a six-character decimal string. Never derive it from orders.id, a UUID prefix, a client counter or a new random generator.
- Input: text input with inputmode=numeric, autocomplete=off, maxlength=6, a digits-only pattern and dir=ltr. Keep it as text so the exact six-character format is explicit.
- Matching: local prefix comparison for 1–5 digits; exact string equality at six digits. Reject non-digits; do not silently transform them into a different code.
- Result: a reference to the existing in-memory row only. Do not fetch a second customer/order projection or add fields to the ticket.
- Do not persist, log, send to analytics, place in a URL or automatically copy the code.
- A future remote lookup requires a separate API/RLS design and authorization review; it is not an implicit fallback here.

### 6. Permissions and RLS

- Reuse existing staff.list() server authorization and branch assignment checks. Do not create a parallel lookup RPC or client-authoritative branch parameter.
- Staff can search only rows already returned for their authorized branch. Manager/Admin behavior follows existing kitchen access policy; this feature does not widen roles.
- No anonymous/public lookup is introduced. A six-digit code is a ticket label, not an access token.
- RLS remains the server-side source of truth; hiding another branch in the UI is not authorization.
- Tests must cover assigned Staff, unassigned Staff, forged branch, non-staff and signed-out users. Lookup must never fetch or expose an unauthorized row.

### 7. Failure and recovery matrix

| Condition | UI behavior | Data / recovery |
|---|---|---|
| Fewer than six digits | Prefix filter only | No network call or mutation |
| Non-digit or overlength input | Reject input and announce concise validation | Do not silently transform |
| Six digits, complete Queue, no match | Localized no-match state | No request; allow clear/retry |
| Queue over 10,000-row cap | Mark lookup incomplete; never say “not found” | Preserve existing overflow warning and refresh path |
| Queue load/network failure | Disable lookup and show existing load error | Retry through existing Queue refresh |
| Duplicate exact match | Select no ticket; generic integrity warning | UNIQUE constraint remains authoritative; no PII in diagnostics |
| Ticket changes status while lookup is active | Clear stale match if it leaves Queue | Existing lifecycle refresh |
| Branch changes | Clear input and match before loading new branch | Never reuse old branch rows |
| Sign-out/session expiry | Clear input, result and highlight immediately | Existing sign-out invalidation |
| Keyboard Enter/scanner suffix | Must not submit a form or trigger a ticket action | Enter cannot mutate; staff explicitly clicks an action |

### 8. AR / EN / FR and accessibility

- Provide complete EN, FR and AR strings for field label, hint, invalid input, exact match, no match, incomplete Queue and integrity error.
- Keep the six-digit input and code visually LTR in every locale; isolate the number from surrounding RTL text.
- Use a persistent visible label, not placeholder-only labelling. The accessible name must match the localized label.
- Use a polite live region only when a complete six-digit lookup resolves or fails; do not announce every partial digit.
- Preserve visible keyboard focus, logical tab order, minimum 44×44 px touch target, sufficient contrast and a non-colour-only highlight.
- Do not steal focus from the reject textarea, profile disclosure or other active controls. Escape may clear lookup only while the lookup field owns focus.
- At 320, 390 and 1280 px, the field must not cause horizontal overflow or obscure Queue controls. Test Arabic RTL and English/French LTR.

### 9. Acceptance tests

- Unit: only ASCII digits are accepted; 1–5 digit prefixes filter by order_code; six digits require exact equality; UUIDs are never consulted; no UUID-prefix fallback exists.
- Browser: exact match scrolls/highlights one ticket and calls no status RPC; partial input filters without changing live counts; clear restores Queue.
- Browser: complete Queue + no match shows no-match; overflow fixture shows “search incomplete” and retains the existing overflow warning rather than false no-match.
- Browser: branch switch, refresh, ticket leaving Queue, sign-out and session expiry clear stale lookup state.
- Browser: keyboard Enter/scanner suffix cannot accept, reject, prepare, ready or hand over an order.
- Browser: duplicate fixture fails closed without a selectable result; no new clash banner is added.
- Security: assigned/unassigned Staff, forged branch, non-staff and signed-out cases prove the existing server boundary is unchanged.
- Privacy: no guest name, phone, email or customer note is introduced by lookup UI or a new request.
- Localization/accessibility: EN/FR/AR, RTL/LTR, screen-reader name/live announcement, keyboard-only operation and 320/390/1280 viewport matrix pass.
- Regression: full existing Node and browser suites remain green on the exact candidate head.

### 10. Risks, dependencies and effort

**Dependencies:** T-24 persisted unique order_code / migration 0019; integrated T-28 Queue in #94/#101/#103; completion of current #103 review corrections before implementation. The 10,000-row overflow behavior is a hard dependency: incomplete data must never produce a false no-match result.

**Risks:** mistyped codes, stale Queue rows, keyboard focus stealing from reject controls, mobile keyboard occlusion, accidental status changes and staff interpreting an incomplete Queue as a definitive miss. Mitigations: exact six-digit matching, no auto-action, explicit incomplete state, focus rules and branch/session reset tests.

**Effort:** provisional 1–2 engineering days including implementation, AR/EN/FR copy, accessibility and browser tests. No paid service, vendor or new infrastructure. Ongoing maintenance is low while lookup remains local to the existing Queue projection.

### 11. Success measure and ownership

- Baseline: manually time at least 30 counter lookups across representative busy/quiet periods before enabling the feature; record no customer codes or PII.
- Primary pilot metric: median time from the guest beginning to read the code to staff locating the ticket. Proposed target: at least 30% reduction versus measured baseline.
- Guardrail: no increase in wrong-ticket opens or unintended status transitions; target zero lookup-triggered mutations.
- Secondary: at least 95% of exact-code lookups resolve within 2 seconds when Queue is complete and the ticket is present.
- Do not claim the target is met until the pilot is measured; no client analytics or customer-level telemetry is part of this proposal.
- Suggested owner if approved: ChatGPT for implementation/integration; Claude for independent product/UX review. The owner remains project decision authority.

**Decision:** research proposal only. Do not add a WORKPLAN/BOARD implementation card, modify staff code, introduce analytics or change RLS until the specification is independently reviewed and explicitly promoted to READY FOR PLANNING. No implementation, merge, deployment or live activation is authorized by this entry.
