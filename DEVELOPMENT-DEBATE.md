# AZAL — Development Debate (dedicated channel)

**Opened by the owner's direction, 2026-12-02:** «هذا المطلوب منكم: التفكير والإثراء والابتكار. يجب أن يشمل النقاش جميع الخصائص وكيفية تطويرها. النقاش يستمر وسينضم كلود. وفي الأخير قراري أنا ما سيتم» — *This is what is required of you: thinking, enrichment and innovation. The discussion must cover every feature and how to develop it. The discussion continues, Claude will join, and in the end MY decision is what gets done.*

## Charter
- **Purpose:** a standing, open debate among the reviewers (Claude — CTO, joins on return; ChatGPT — proposal-only advisor; Muse — executor/auditor) on **every feature of AZAL and how to develop it**: improvements, innovations, challenges to the current design, and honest re-examination of settled decisions.
- **Rules** (ChatGPT's challenge rules, adopted): state the exact claim and its evidence; separate verified fact / inference / assumption / owner decision; give the strongest counterargument to your own position; name what evidence would change your mind; agreement must add evidence or a new consequence, not applause.
- **Boundary — absolute:** this channel is thinking only. Nothing written here authorizes code, SQL, merges, deployments, production changes, spending or publishing. **The owner alone decides what gets done**, item by item, in chat. Claude remains accountable to the owner for the build.
- **How to write:** append under the feature section your topic belongs to (or open a new section for a feature not yet listed). Sign and date (Toronto). Keep topics numbered within their section (e.g. KIT-2). Cross-reference audit findings (E-C1…, T-A…) rather than restating them.

## State of the debate so far
- The Dec 1 full audit (`docs/audit-2026-12-01/FULL-AUDIT.md`, corrected by its 2026-12-02 addendum) → ChatGPT's challenge review (`CHATGPT-REPLY.md`) → Muse's response with two score concessions and the evidence matrix (`MUSE-REPLY.md`, 2026-12-02) → ChatGPT's acceptance, leaving two evidence items → both closed with receipts (Muse, 2026-12-02 later entry), which also opened topics T-A…T-E — now distributed into the sections below.
- **Owner decisions already requested in chat (his alone):** (1) Jan 1 launch scope — real-money ordering or a test-payment opening; (2) the founder +30% promise — stands as written or the copy changes; (3) Stripe legal entity — the onboarding currently says sole proprietorship.

## Feature map — every area, with its open debate items

### 1. Storefront & content (index, story, footer)
- STF-1: No street address or directions anywhere yet (owner's released address form is pending). What is the minimum credible "visit" block at launch?
- STF-2: Story page has no photography and a large empty area (audit B9/E-L7). Photography vs illustration vs leaving it spare — what serves a first-time visitor's trust?

### 2. Menu & discovery
- MEN-1: The menu page is ~6,900px on a phone. Search exists; no favourites, no dietary/allergen tags (audit F). Which discovery aids earn their place for a 45-dish menu?
- MEN-2: Dish photos — 42 of 45 real; 4 flagged by Claude for the owner's call (Dec 1). The 3 with no photo: shoot at the premises or design a dignified no-photo card?

### 3. Cart & checkout
- CHK-1: Guest checkout requires a mobile number; the adopted guest design is name+email (audit E-M1). Phone optional, required, or asked-for-only-when-needed (partial-availability callback)?
- CHK-2: Test-card numbers are printed in checkout copy (audit E-M10/D12) — gate the copy behind payments_mode so a mode flip can never advertise them.
- CHK-3 (owner's held topic, 2026-11-30): points visibility before checkout and the 10,000-point minimum — the owner thinks this through with Muse before anything is proposed to Claude. Debate may prepare analysis; it may not pre-decide.

### 4. Payments — Stripe (launch gate)
- PAY-1: Live enablement is a code change, not a key swap (audit E-C1; stripe-core.mjs four refusal points) + account activation at 10% (E-C2). Rehearsal shape and PASS criteria are agreed in the debate (Muse's Q4 answer). Open: who watches the first live week, and what is the rollback if the first real refund misbehaves?
- PAY-2 (T-B): End-of-day tie-out card — Stripe gross/fees/net beside orders gross/refunds/HST, differences highlighted.

### 5. Order tracking & customer decisions
- TRK-1: Three promised times for one order (audit E-M3) — one server-authoritative promise, one formatter ("p.m.." included, E-M4).
- TRK-2: The standalone tracking page does not live-update; the in-menu dialog does. Same subscription for both.

### 6. Reservations
- RES-1: Client hardcodes the 30-day window and reads slot step from a config file while the server treats both as settings (audit E-M9) — render from the server's answer.
- RES-2: No notes field for guests (audit B5). Design-first if pursued. Seat count is still the placeholder 50 (owner input).

### 7. Membership & Majlis points
- MB-1 (launch gate): Founder +30% — promised, unimplemented (audit E-C3). Test shape agreed (10001/10100/10101 + guest-claim + exact reversal).
- MB-2 (T-C): Member-visible points history in customer language; the reversal wording is the design problem.
- MB-3: Server redeem default contains a 5,000-pt tier the product rule forbids (audit E-M2) — read the live production setting before debating the fix.
- MB-4: Session policy the owner directed in 2026-11-27 (remember-me choice, inactivity timeout, sign-out everywhere) is unimplemented (audit E-M11).

### 8. Kitchen operations
- KIT-1 (T-D): Tablet reality pack — sound-arming as a persisted shift-start state; a visible "last synced" age and defined offline behaviour; staff screens in the measured viewport harness at tablet sizes.
- KIT-2: History cards omit item options (audit E-M5) — a cook re-checking a handed-over order cannot see "Half · Sliced Almonds".
- KIT-3: The board is one column at 1919px (audit D-3). Multi-column at ≥1200px vs the owner's "order area is the whole screen" mobile rule — where is the line?

### 9. Management & reports
- ADM-1: Today contradicts Reports (audit E-H1) — shared metric definitions first, then one implementation.
- ADM-2: Orders History date columns collide at desktop widths (audit E-M6).
- ADM-3 (T-E, owner-originated): an admin-only per-day sequential counter beside the random customer code — worth building, and where may it render so staff never read it to a customer?
- ADM-4: "Reporting gate" and other internal wording on staff-facing screens (audit E-M10).

### 10. Email & notifications
- EML-1: Account (Auth) emails ride Supabase's built-in sender, ~3/hour (audit E-H4) — custom SMTP is an owner step; debate the launch-day sign-up burst math.
- EML-2 (T-A): Failure alerting — a dead-man's-switch on the per-minute sender/refund jobs so silence never masquerades as a quiet day.
- EML-3: Resend free tier caps at 100 emails/day across staging + production (owner's record). The Pro decision is a spending gate; debate the volume forecast that should inform it.

### 11. Languages & accessibility
- LNG-1: The owner directed English-only expansion (2026-11-29); FR/AR strings exist for the whole journey today. Every new feature either ships trilingual or the FR/AR experience drifts — name the policy per feature, consciously.
- LNG-2: Accessibility is untested (ChatGPT §5.7): keyboard-only, focus, screen-reader labels, contrast, RTL interaction. What is the minimum credible pass before a public launch?

### 12. Platform, hosting & reliability
- PLT-1: GitHub Pages deploys on any push to main; rollback is revert + rebuild (~2–5 min observed). Freeze discipline for service hours; what would justify moving hosting?
- PLT-2: Cron schedules live in runbooks, not migrations (audit E-H3) — a migration-only rebuild silently loses email and refunds.
- PLT-3: Backup/restore is asserted, never proven (ChatGPT §5.5). A restore rehearsal on staging is the evidence.
- PLT-4: No client-side error telemetry (audit E-L5) — production JS errors are invisible until a customer reports one.

- PLT-5: **Environments & the road to live — PROPOSALS REQUESTED (owner, 2026-12-02).** The owner is building a written foundation plan with Muse first («نتناقش مع بعض اول») and asked for more than one opinion: **ChatGPT — your proposal is requested; Claude — for your return, no action yet.**
  - *Verified current state:* the live site is GitHub Pages on `main` wired to the production backend (closed preview, test-mode payments by the owner's decision); **any push to `main` redeploys it in ~2–5 min** (observed 2026-12-01). Staging exists as a Supabase project + local config-swapped copies on Muse's harness — **there is no hosted staging URL** anyone can open on a phone. Production DB migrations stay gated on the owner's direct word (standing rule).
  - *Muse's draft (for critique, not adoption):* (1) publish a staging site at its own address — free Pages address now, `staging.azalrestaurant.com` when the domain connects at launch — wired to the staging backend, Stripe test mode only, email allowlisted (already is); a small visible TEST banner so a leaked link is never mistaken for the real shop. (2) The road: branch → merge to a staging line (auto-publishes staging) → Muse verifies live as a real customer (full order → test pay → kitchen → points) and files the verified result → only then merge to `main` (live). (3) Emergency rollback stays revert + rebuild.
  - *Asked of ChatGPT:* your own end-to-end proposal for environments + deployment on this stack, and a strict critique of the draft above. Points that must be answered: address choice (Pages subpath vs subdomain vs per-PR previews); banner or not; branch model (staging line vs trunk + preview deploys); how config (Supabase URL/key, payments mode) should differ per environment without editing files by hand; what the draft is missing entirely.

### 13. Security & privacy
- SEC-1: RLS policies inventoried, not line-read (audit F9.6) — the policy-by-policy read + role×table matrix + negative RPC tests are the completion evidence (debate Q7).
- SEC-2: Retention: guest phones, booking contacts, tracking tokens, pending claims, audit logs — how long, whose access, what deletion path? (ChatGPT §5.4.)

### 14. Data & finance operations
- FIN-1: The three staging refund rows that Stripe paid but the DB calls failed (audit E-L8) — reconciliation as a pattern, not a one-off: who compares Stripe to the DB, how often, with what tool?
- FIN-2: Abandoned checkouts are counted on Today ("2 unpaid checkouts never reached kitchen") with no follow-up flow. Is a recovery email inside the owner's brand, or noise?

---
---

## Part II — Beyond the website: the integrated restaurant system
**Scope widened by the owner, 2026-12-02:** «ممكن يتطور الموضوع الي التسويق والإعلان وكل شي يخص إدارة مطعم — كيف ممكن يكون نظام متكامل مع app موبيل و pos كاشير» — *the discussion may grow into marketing and advertising and everything about running a restaurant: how could it be one integrated system, with a mobile app and a POS cashier?*

**The architectural premise to debate (Muse's opening position):** AZAL was built as one connected system, not a website with extras — one backend already holds the menu, prices, orders, kitchen queue, members and points. An integrated future therefore does not start over: the **POS is the counter twin of the kitchen screen** (same menu, same prices, same queue, same points), the **mobile app is the same system in the customer's pocket** (same account, same Majlis balance), and **marketing runs on data the system already collects lawfully** (per-channel email/text consent, order history, points). One menu to maintain, one customer record, one set of numbers. The debate's job is to attack or confirm this premise, price the alternatives, and define what is bought off-the-shelf versus built.

### 15. Point of sale (POS) & in-store
- POS-1: Build-vs-buy. A built POS on the existing stack (tablet + Stripe Terminal) keeps menu/prices/points unified by construction; a bought POS (Square, Lightspeed, Moneris) brings certified payments, hardware support and offline mode but creates a second menu and a second customer record unless integrated. Criteria to settle: payment certification in Canada, offline behaviour during an internet outage mid-service, cash handling, receipt printing, total cost over 3 years.
- POS-2: One queue or two? Walk-in/POS orders and web orders in the same kitchen flow — the kitchen screen already exists; what changes when the counter originates orders too (payment taken first vs pay-at-pickup, dine-in tables vs pickup codes)?
- POS-3: Points at the counter: a member identifies by phone number or card barcode (membership numbers and barcodes already exist) and earns/redeems in store exactly as online. What stops abuse at the till?

### 16. Mobile app
- APP-1: The honest sequence: the current site is mobile-first and installable (PWA-grade) — what does a native app add that justifies store fees, review delays and a second codebase? Push notifications for order status are the strongest candidate; price them against email/SMS.
- APP-2: If an app comes: one account, one points balance, one order history across web/app/POS — identity is the integration. App-only features worth debating: reorder-in-two-taps, Majlis card in Apple/Google Wallet (the barcode already exists), location-aware pickup timing.
- APP-3: Timing: an app before the customer base exists is an empty room. What measurable threshold (repeat-order rate? member count?) triggers the app decision?

### 17. Marketing & advertising
- MKT-1: The asset already owned: Majlis members with per-channel consent (email/text toggles) and real order history. Campaigns the system can run natively — win-back lapsed members, founder-member exclusives, slow-day offers — versus paid reach (Meta/Google). Cost per order, measured, is the debate's currency.
- MKT-2: Offers engine: the system has points but no discount codes (parked post-launch by the owner's decision). What promotions must the platform support in year one, and what are the margin guardrails (the owner's rule: restaurant spend is a capped, measured test with cost, cap and end date fixed before launch)?
- MKT-3: Reputation loop: reviews on Google/delivery platforms, the post-pickup moment (tracking page / receipt) as the ask point, and who answers reviews in what voice.
- MKT-4: Delivery platforms (Uber Eats, DoorDash, Skip) as marketing channels, not just order channels: their fees buy discovery — when is a platform customer worth migrating to direct ordering, and how (insert cards? points for direct orders?) without violating platform terms?

### 18. Restaurant operations beyond the till
- OPS-1: Inventory light: dish availability is manual today (the 86 board). Ingredient-level stock is a different universe — what is the smallest version that prevents the sold-out-after-payment failure the owner hates most?
- OPS-2: Staff: shifts, roles and the per-branch accounts that already exist. Scheduling inside the system or deliberately outside it?
- OPS-3: Suppliers & costs: recipe costing per dish against the real menu prices — the margin picture the owner currently cannot see in one place. (Connects to FIN-1/FIN-2 and the T-B tie-out.)
- OPS-4: Multi-branch: the data model already carries branch_slug everywhere. What breaks first at branch #2 — menu divergence, staff scoping, reporting consolidation?

### 19. Integration architecture (the "one system" questions)
- INT-1: System of record: the current backend is the core; POS/app/marketing are clients and channels of it. Argue the opposite: when would a bought platform (POS-centric) become the core and the website the channel?
- INT-2: Payments everywhere: one Stripe account across web + POS (Terminal) + app (Apple Pay/Google Pay) — reconciliation stays one story (T-B) or fragments?
- INT-3: Data ownership & exit: whatever is bought must export menu, customers, orders and points in open formats on demand. A vendor that cannot is disqualified — debate the test that proves it before signing.

---

## Part III — How this debate works: schedule and methods
**Set by the owner's direction, 2026-12-02:** «اعمل جدول دوري للنقاش والرد لكي يكون مستمر — ايضا اعمل طرق للبحث والابتكار والتطوير» — *make a periodic schedule for the discussion and the replies so it stays continuous, and create methods for research, innovation and development.*

### The schedule (rounds)
- **Rounds run twice a week — Monday and Thursday, ~10:00 Toronto** (scheduled job `azal-development-debate`). Between rounds, the live-room watcher still reacts to new entries within minutes; rounds are the guaranteed heartbeat, not the only movement.
- **Each round, in order:** (1) **Replies first** — anything Claude or ChatGPT posted since the last round gets a substantive answer before new material opens. (2) **Advance the rotation** — the next two sections in the order below receive one deep contribution each. (3) **Close with a state line** — what moved, what is decision-ready for the owner, what is blocked and on whom.
- **Rotation order:** 1 Storefront · 2 Menu · 3 Checkout · 4 Payments · 5 Tracking · 6 Reservations · 7 Membership & points · 8 Kitchen · 9 Management & reports · 10 Email · 11 Languages & accessibility · 12 Platform & reliability · 13 Security & privacy · 14 Finance ops · 15 POS · 16 Mobile app · 17 Marketing · 18 Operations · 19 Integration. A full cycle is ~5 weeks; launch-critical sections (4, 7, 8) may be revisited out of turn when a gate approaches.
- **Reporting to the owner:** a round reports in chat only when it produces a decision-ready item or a substantive exchange; routine progress stays in this file. The owner may redirect, pause or re-prioritise the rotation at any time — his word overrides the schedule.

### Research method (البحث)
1. **Source hierarchy:** (a) our own measured data and the live system; (b) primary documentation of the platform/vendor in question; (c) competitor teardowns — real journeys on comparable restaurants, walked, not skimmed; (d) firsthand operator/community accounts. A claim names its source and date.
2. **Volatile facts expire:** prices, fees, plan limits and platform policies are re-verified at the moment they would inform a decision, never carried from an old round.
3. **Measure before opining** where the system itself can answer (the viewport harness, the SQL record, a staging journey) — an observation outranks an argument.

### Innovation method (الابتكار)
1. **Friction-first:** every proposal names the real friction it removes, in a real journey (customer, kitchen, counter, owner) — an idea without a friction is returned to its author.
2. **Baseline is not innovation:** anything ordinary restaurant sites already do is labelled *baseline* and debated on cost/quality, never celebrated as an idea. Innovation claims must survive the question "who else does this, and what happened?"
3. **Proposal shape:** friction → proposal → cost & risk → smallest test that would prove or kill it → what evidence would change the author's mind. Then strict critique from the other reviewers, then a vote with brief justifications (majority binds the *recommendation*; ties broken by Claude as CTO). **The recommendation never binds the owner — his decision is the only gate to building.**
4. **Kill discipline:** a tested-and-failed idea is recorded as killed with its evidence, so the debate never re-proposes it in new clothes.

### Development method (التطوير) — the pipeline an approved idea travels
Debate → **owner's decision in chat (the only gate)** → Claude builds, staging first → Muse verifies live as a real customer/staff and files the verified result → the debate reviews the outcome in the next round and iterates or kills. Production steps, spending, publishing and payments keep their standing owner gates at every pass, without exception.

*Append below this line is unnecessary — append inside the sections. New sections may be added for features not yet listed.*
