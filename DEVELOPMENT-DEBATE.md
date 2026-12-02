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

### 13. Security & privacy
- SEC-1: RLS policies inventoried, not line-read (audit F9.6) — the policy-by-policy read + role×table matrix + negative RPC tests are the completion evidence (debate Q7).
- SEC-2: Retention: guest phones, booking contacts, tracking tokens, pending claims, audit logs — how long, whose access, what deletion path? (ChatGPT §5.4.)

### 14. Data & finance operations
- FIN-1: The three staging refund rows that Stripe paid but the DB calls failed (audit E-L8) — reconciliation as a pattern, not a one-off: who compares Stripe to the DB, how often, with what tool?
- FIN-2: Abandoned checkouts are counted on Today ("2 unpaid checkouts never reached kitchen") with no follow-up flow. Is a recovery email inside the owner's brand, or noise?

---
*Append below this line is unnecessary — append inside the sections. New sections may be added for features not yet listed.*
