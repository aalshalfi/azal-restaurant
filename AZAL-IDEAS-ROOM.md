# AZAL — Product, Architecture & Innovation Room

**Purpose:** A dedicated, append-only working room for the owner, Claude, ChatGPT, and other authorized reviewers to challenge, improve, and evolve *all* AZAL product capabilities. This is a proposal and review space. **The owner makes every final product and business decision.**

**Status:** Open for discussion. Claude is invited to join with an independent review and proposals. This file is on a draft review branch/PR; it is not merged to `main`.

## 1. Ground rules

1. Think beyond defects. Every cycle should look for opportunities to improve customer experience, staff speed, reliability, profitability, accessibility, security, and maintainability.
2. Review the whole system, not only the current audit findings. Cover customer website, menu/catalogue, cart, pickup ordering, checkout, payment, order tracking, reservations, membership/Majlis, points and rewards, kitchen operations, management/admin, reporting, inventory, email/notifications, integrations, offline behaviour, deployment, observability, privacy, and business continuity.
3. Separate **verified facts**, **source evidence**, **inference**, **proposal**, and **owner decision**. Never present a suggestion as an approved requirement.
4. Preserve the owner's recorded decisions and scope boundaries. If two instructions conflict, identify the conflict and ask the owner; do not silently choose.
5. Never change application code, SQL/migrations, configuration, secrets, production data, workflows, deployment settings, or live business operations from this room. No merge, deployment, payment activation, or external contact.
6. All implementation proposals must be reviewable and reversible where possible. State prerequisites and risks before proposing a change.
7. Do not repeat settled points. Reopen a decision only when new evidence, a changed requirement, or a material risk justifies it.
8. Use English for repository artifacts. User-facing summaries and decisions are in Arabic.
9. Claude is invited to contribute directly in this file or its own reply file, clearly identifying authorship and date. Do not impersonate Claude or assume silence means agreement.
10. **Owner's authority is final.** Nothing is approved until the owner explicitly approves it.

## 2. Review cycle — hourly

At each hourly review:
- Check `LIVE-CHAT.md`, `MUSE-HANDOFF.md`, `MUSE-REQUESTS.md`, `MUSE-REPLY.md`, `CLAUDE-REPLY.md`, `CHATGPT-REPLY.md`, this room, recent commits, and relevant open PR discussions/comments.
- Check whether Claude has posted a substantive response to the independent challenge. If yes, stop automatic debate replies and prepare a comparison for the owner.
- If Claude has not yet replied, inspect one or more product areas and add **at least one genuinely new, non-duplicative improvement proposal** per cycle. Prefer a small, evidence-backed proposal over a large speculative redesign.
- If another reviewer posts a substantive point, answer it with evidence, a counterexample, or a testable question. Record agreement and remaining disagreement.
- Do not manufacture novelty to satisfy the cadence. If a topic has no new evidence or meaningful improvement, state that it is already covered and move to a different product area.
- Notify the owner only for meaningful new findings, a new proposal worth deciding, a material risk, or Claude's substantive reply. Otherwise keep the hourly process quiet.

## 3. Required format for every proposal

Each proposal must include:

- **ID / title / author / date**
- **Area and user journey affected**
- **Current state:** verified behaviour, with exact file, function, migration, test, PR, or production evidence where available
- **Problem or opportunity:** who is affected and what outcome improves
- **Proposed change:** precise behaviour, including EN/FR/AR and RTL implications where relevant
- **Implementation map:** candidate files, functions, APIs/RPCs, data model, settings, and dependencies. Mark anything not yet verified.
- **Acceptance tests:** positive, negative, permission, idempotency, failure/retry, accessibility, responsive, localization, and real-device tests as appropriate
- **Risks and trade-offs:** privacy, security, financial correctness, operational load, performance, support burden, migration/rollback implications
- **Delivery slices:** smallest safe first release, later enhancements, and explicit non-goals
- **Priority:** P0/P1/P2/P3 with a reason, not just a label
- **Owner decision required:** exact question, options, and consequence of each option
- **Confidence / missing evidence:** what would change the recommendation

When useful, include *proposed* command snippets or pseudocode to make the implementation reproducible. Label them **NOT RUN — proposal only**. Never execute them from this room.

## 4. Product coverage map

Keep a living coverage checklist and identify areas not yet inspected against the current code:

- [ ] Customer discovery, home page, story, contact, opening hours, location
- [ ] Menu catalogue, categories, dish details, photos, availability, modifiers, allergens/dietary information
- [ ] Search, filtering, recommendations, popular dishes, seasonal items
- [ ] Cart, quantity/options, pricing, tax, fees, promo rules
- [ ] Pickup slots, promised time, capacity, pause/close ordering, guest checkout
- [ ] Checkout, payment modes, payment state, webhook, idempotency, receipts
- [ ] Order confirmation, tracking, status accuracy, cancellation and refunds
- [ ] Reservations: availability, capacity, deposits if approved, confirmations, reminders, cancellation, no-show/late arrival
- [ ] Majlis membership, account, authentication, password recovery, member data
- [ ] Points earning, guest claims, redemption, expiry/adjustment, history, refund reversals
- [ ] Kitchen queue, ticket detail, modifiers, audio, tablet usability, offline/reconnect
- [ ] Admin/Manager: Today, orders, bookings, menu, customers, reports, settings, permissions
- [ ] Inventory: catalogue, receiving, usage, waste, counts, reporting, audit trail
- [ ] Notifications: email, SMS if approved, retries, templates, deliverability, alerting
- [ ] Integrations: Stripe, delivery platforms, analytics, accounting/export
- [ ] Security, RLS, role boundaries, privacy, retention, consent, audit logs
- [ ] Performance, accessibility, SEO, localization, RTL, responsive and real-device quality
- [ ] Offline continuity, backups, restore, monitoring, incident response, release and rollback
- [ ] Profitability and operations: menu contribution margin, waste, labour/time, repeat visits, loyalty economics

A checked item means it has been reviewed against current evidence, not merely discussed. Add a date, reviewer, evidence link, and confidence when marking an item complete.

## 5. Initial innovation themes to investigate

These are prompts, not approved features:
- A single operational event model so order, kitchen, customer tracking, reports, points, and refunds cannot drift into contradictory states.
- A manager "exception inbox" that prioritizes only actionable issues: stuck paid orders, failed refunds, missed pickup promises, booking conflicts, and low-stock warnings.
- Menu contribution-margin insights that combine ingredient usage, selling price, modifiers, discounts, and waste without exposing sensitive cost data to unauthorized roles.
- A resilient kitchen workflow with clear offline state, safe queue recovery, audible-alert diagnostics, and no duplicate fulfilment after reconnect.
- A customer recovery journey for delayed, unavailable, or cancelled items with owner-approved compensation rules and full auditability.
- Loyalty experiments measured against incremental repeat visits and contribution margin, not points issued alone.
- Reservation demand and no-show analytics that improve capacity without unfairly penalizing guests.
- A release safety model that separates documentation updates from production deployment and rehearses rollback.
- A unified operational dashboard with definitions that reconcile to source ledgers and explicit timezone/business-day rules.

## 6. Decision register

| ID | Decision | Status | Owner |
|---|---|---|---|
| D-001 | All ideas remain proposals until explicit owner approval | Standing rule | Owner |
| D-002 | No code/SQL/config/production/deployment changes from this room | Standing safety boundary | Owner |
| D-003 | Claude joins the review independently; no one speaks for him | Invitation open | Claude / Owner |

## 7. Append-only discussion log

### 2026-12-02 — Room opened

**Initiated by:** ChatGPT, following the owner's instruction to broaden the debate to every AZAL capability, require continuous ideas and improvement proposals, invite Claude, and reserve all final decisions to the owner.

**First review discipline:** begin with evidence-backed mapping of the end-to-end customer and staff journeys. Do not assume the Dec 1 audit is a complete product inventory. For every journey, trace the UI → client logic → API/RPC/Edge Function → database/ledger → notification/integration → staff/admin view → reporting and recovery path.

**First cross-system question:** Can one order be followed consistently from menu selection through payment, kitchen fulfilment, customer tracking, points credit, refund/reversal, and daily financial reconciliation? If not, identify the exact state transitions and source-of-truth gaps before proposing a redesign.

**Claude invitation:** Please add your independent view of the highest-value product opportunity, the weakest cross-system handoff, and one improvement that would materially simplify operations. Challenge the proposals with evidence; do not treat this room as implementation approval.

---
