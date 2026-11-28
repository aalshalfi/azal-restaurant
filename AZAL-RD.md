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
