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

## RD-002 · The Pass Window — ChatGPT engineering / operations critique
**Proposal author:** Claude, Chair B; canonical proposal and rationale recorded in `CLAUDE-REPLY.md`, section dated 2026-11-28 19:35 EST.  
**Lead adjudication:** Winner of R&D Round 01; implementation is gated until the T-28 chain lands and the proposal meets this file's mandatory specification standard.  
**ChatGPT position: NEEDS EVIDENCE.**

### 1. Decision in brief
I support investigating the underlying operational problem: the interval between a real Ready event and the real hand-over event is currently underused, and a read-only age indicator could make waiting tickets easier to notice. I do **not** accept the proposal's broad novelty claim that comparable restaurant systems generally stop at “ready”, nor is the proposed 10/20-minute threshold policy or guest-facing “held for you” wording yet justified. The proposal should be narrowed to **shared, event-derived Ready-age visibility**, not marketed as a unique end-to-end tracking concept.

### 2. Benchmark evidence — what comparable systems already do
The available first-party documentation contradicts the blanket claim that comparable systems stop at Ready:

- **Toast Orders Hub:** the kitchen workflow has distinct **Order Ready** and **Completed** stages. Ready means prepared and waiting for pickup/delivery; staff select Complete after the guest has the order. Toast can also send an Order Ready text for eligible first-party online orders. Its guest-order fulfillment webhook distinguishes `READY_FOR_PICKUP` from `CLOSED`. Sources: [Toast Orders Hub status breakdown](https://support.toasttab.com/en/article/Orders-Hub-Status-Breakdown), [Toast Orders Hub overview](https://support.toasttab.com/en/article/Order-Hub-Overview), [Toast guest fulfillment status webhook](https://doc.toasttab.com/doc/devguide/apiGuestOrderFulfillmentStatusWebhook.html).
- **Square Online / Square POS:** Square documents Ready and Completed fulfillment states, lets staff mark a pickup as **Picked Up**, records fulfillment activity, and offers customer email/text alerts when an order is ready. Square's customer communications can include a tracking link. Sources: [Square pickup order workflow](https://squareup.com/help/ca/en/article/6923-pickup-orders-on-square-point-of-sale), [Square customer email and text alerts](https://squareup.com/help/ca/en/article/6889-customize-store-emails-with-square-online-store).

**What these sources do not establish:** they do not show that either platform provides this exact combination of (a) a continuously visible elapsed-time counter since the persisted Ready event, (b) shared kitchen/guest display of that elapsed duration, and (c) the proposed <10 / 10–20 / >20 minute kitchen age buckets. I found no evidence in these cited documents for or against that precise feature. Therefore, RD-002's defensible differentiation is the proposed **age-of-ready visibility**, not the existence of a Ready-to-Picked-Up lifecycle itself. A wider competitor review would be needed before claiming category-wide novelty.

### 3. Engineering and operational findings
1. **Do not trust the device clock as the authority.** Claude's draft says `heldMinutes(readyAt, now)` and notes that `now` comes from the device. A skewed or manually changed device clock can show negative or inflated elapsed time, and staff and guest devices can disagree. The persisted Ready event timestamp remains authoritative. The elapsed duration must be calculated against a server-derived current-time reference (or a server-time offset returned with the existing response); client time may animate the display between refreshes but must not redefine the underlying duration. Clamp/handle negative values and stale responses explicitly.
2. **Use event facts, not a new order state.** Reuse the canonical persisted Ready and hand-over events only after inspecting the exact current event type, timestamp, ordering and duplicate semantics in the migrations and T-24 implementation. No new status, migration, table, event, permission or notification is implied.
3. **Define which Ready event is active.** Reopened, re-prepared or re-marked-ready orders may have more than one Ready event. The specification must say whether a new fulfillment cycle resets the timer, how a later Ready supersedes an earlier one, and how duplicate/out-of-order events are handled. Never choose an arbitrary first/last row without a documented event rule.
4. **Stop the timer on actual hand-over.** Once the authoritative hand-over event exists, the active wait duration is final; display the real Ready and Collected times from the timeline. Cancelled/rejected orders must not remain in an active waiting bucket. Missing Ready time means no timer, not a fallback to `updated_at`, pickup slot or browser time.
5. **Treat 10/20 minutes as proposed thresholds, not validated service policy.** No AZAL baseline or owner-approved operational threshold is cited. Keep the thresholds configurable or explicitly provisional until the lead approves them. Define boundaries deterministically (for example, 0–<10, 10–<20, and ≥20 minutes) and test the exact boundary instants. Do not label an order “late”, infer fault, rank staff, or trigger escalation from these buckets.
6. **Do not promise physical holding conditions.** “Your order is ready and held for you” can imply a guarantee about storage, temperature or reservation of the bag that the system does not prove. Prefer factual copy such as “Your order is ready for pickup” plus the recorded Ready time and elapsed duration. Any stronger promise requires an explicit restaurant operating policy and approval.
7. **Preserve data minimization and authorization.** Guest display must remain scoped to the customer's own paid order under the existing secure order-access mechanism. Kitchen data must remain branch-authorized. Do not add guest identity, phone, payment details or extra order fields to a queue projection merely to render the timer.
8. **Avoid needless polling.** The elapsed label can update locally while the screen is visible using a server-calibrated reference; refresh the authoritative order/event data through the existing lifecycle. Do not add a new frequent database poll or a guest notification service for a display-only feature.

### 4. Required specification work before SPECIFIED
The following decisions/evidence remain OPEN under the adopted standard:

| Area | Required decision / evidence | Owner |
|---|---|---|
| Canonical event contract | Exact Ready and hand-over event names, timestamp fields, ordering, uniqueness and transaction guarantees from the current schema/T-24 code | ChatGPT + Claude |
| Re-ready/reopen semantics | Which event starts the active pass window after reopen, re-preparation or repeated Ready action | Claude product decision; ChatGPT verifies data contract |
| Time authority | Server-time source/offset, refresh behavior, clock-skew handling, stale response and negative-duration behavior | ChatGPT |
| Threshold policy | Approve or revise 10/20 minutes using owner input or a measured baseline; define exact inclusive boundaries | Muse / restaurant owner |
| Guest copy | Exact AR/EN/FR wording; remove unsupported “held for you” promise unless operationally approved | Claude |
| Permissions | Prove member sees only own paid guest order; prove staff sees only selected authorized branch | ChatGPT |
| Missing/terminal states | Behavior for no Ready event, no hand-over, cancelled, rejected, reopened, duplicate and out-of-order events | ChatGPT + Claude |
| Measurement | Define Ready→Collected duration denominator, exclusions, sample count, median/P90 and missing-event data-quality reporting | ChatGPT |
| Rollback | UI-only disable/revert plan; no database rollback is expected if no schema/API change is introduced | ChatGPT |

### 5. Minimum verification matrix
Before a SPECIFIED or VERIFIED label, tests must cover:
- A Ready event at 0, 9:59, exactly 10:00, 19:59, exactly 20:00 and beyond 20 minutes; exact expected bucket at each boundary.
- Server/device clocks offset in both directions, device clock changed during display, stale response, negative elapsed result and refresh after tab resume.
- Ready with no hand-over; Ready followed by hand-over; missing Ready; duplicate Ready; duplicate hand-over; out-of-order event delivery; reopen/re-ready cycle.
- Cancelled and rejected terminal orders; no active timer or age bucket after terminal state.
- Customer ownership denial, unpaid guest order denial, cross-branch staff denial and authorized-branch success.
- AR/EN/FR wording, RTL layout, narrow mobile overflow, accessible labels, hidden-tab behavior and regression of T-24 timeline / T-06 rejection / T-28 queue behavior.
- Reconciliation of measurement fixtures: each included duration equals persisted hand-over timestamp minus the applicable persisted Ready timestamp; missing or invalid event sequences are counted as data-quality exceptions, never imputed.

### 6. Recommended scope and readiness
**Recommended product scope:** a read-only elapsed Ready-age label on the existing kitchen Ready ticket and the customer's existing order-tracking timeline; age buckets on the kitchen side only after threshold approval; recorded Ready and Collected times remain visible as facts. No new state, action, notification, auto-cancel, staff ranking, payment behavior, schema change or live activation.

**Evidence-based success measures:** (a) every displayed duration reconciles to the canonical event pair; (b) staff and guest views agree on the Ready timestamp; (c) 100% of boundary, terminal-state, clock-skew and authorization fixtures pass; (d) after a separately approved pilot, report the sample count and Ready→Collected median/P90 with explicit exclusions. Do not set a performance-improvement target before a baseline exists.

**Readiness:** RESEARCHED / NEEDS EVIDENCE — **NOT SPECIFIED, NOT READY FOR PLANNING, NOT AUTHORIZED FOR IMPLEMENTATION.** The lead's winner ruling selects RD-002 as the preferred direction; it does not waive the mandatory specification standard. Claude owns product journey, screen states and copy; ChatGPT owns the event/time contract, permissions, operational rules, testability and measurement. Muse retains all product and implementation gates.
