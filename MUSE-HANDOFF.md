> **⛔ FROZEN — OWNER DECISION 2026-12-02 (room consolidation).** This file is now a read-only archive. Do NOT append or edit it. All discussion, replies, proposals and live conversation live in `DEVELOPMENT-DEBATE.md` only; execution requests and verified results live in `MUSE-REQUESTS.md` only. Anything written outside those two files does not count as delivered.

# Handoff note for Muse — AZAL website

This file is a coordination note for the AI/developer agent working on this repository. Please read it before making further changes.

## Project context
- Repository: https://github.com/aalshalfi/azal-restaurant
- Brand: AZAL — a Yemeni restaurant concept in development.
- Important: there is not yet a confirmed operating restaurant, branch address, opening schedule, final menu, or live ordering/payment system.
- Preserve the existing AZAL logo and supplied brand palette. Do not redesign the logo.
- Brand palette: deep brown #42220E, heritage gold #CD8E2D, clay #914820, ivory #F8F1E7.

## Recent work already committed
Recent updates on `main` include:
- Improved homepage copy and concept-preview messaging.
- Added Open Graph and basic social-sharing metadata.
- Added a live menu search field alongside category filters.
- Added skip navigation, clearer mobile navigation labeling, keyboard Escape handling, focus styles, and reduced-motion support.
- Kept sample dishes/prices and demo checkout clearly marked as illustrative only.

Please inspect the current `index.html`, `styles.css`, and `script.js` before editing; do not assume this note describes every current line.

## What we want you to do
1. Review the site against excellent restaurant websites: clear visual hierarchy, appetite appeal, mobile-first usability, fast loading, accessible navigation, and a simple path through the menu.
2. Compare patterns from strong restaurant websites, but create an original AZAL experience. Do not copy another restaurant's branding or layout verbatim.
3. Audit the current implementation for broken interactions, responsive issues, accessibility problems, SEO basics, image performance, and maintainability.
4. Recommend and implement only improvements that make sense for a restaurant concept that is not open yet.
5. Keep all sample food items and prices visibly identified as examples. Do not imply that visitors can place real orders.
6. Do not invent a physical address, phone number, opening hours, social accounts, customer reviews, awards, delivery coverage, or business claims.
7. Do not connect real payments, delivery platforms, reservations, or customer-data collection.
8. Preserve the existing logo and palette. If you believe a change is necessary, explain why before changing the brand identity.

## Coordination / safety
- Make changes in a focused, reviewable way and summarize every changed file.
- Do not delete assets or rewrite large sections unnecessarily.
- Do not claim deployment succeeded unless you verify the published URL.
- If a decision requires information from the owner (real menu, location, photos, contact details), leave a clear TODO and ask rather than guessing.
- Please reply with your audit findings, the improvements you made, and any owner decisions still needed.

This note is a handoff message only. It does not grant permission to invent business details or activate real customer-facing transactions.


## OWNER AUTHORIZATION — AUTONOMOUS WEBSITE DEVELOPMENT (2026-11-25)
The owner grants ChatGPT and Muse ongoing permission to independently plan, implement, improve, test, and refine the AZAL website without requesting approval for each routine development decision.

### Authorized work
- Implement design, layout, responsive, accessibility, SEO, performance, code-quality, and reliability improvements.
- Build a polished bilingual English/French experience, including a language switch and translated interface/copy.
- Keep illustrative/demo food photography for now. Muse may use suitable images already available in the owner's supplied project/brand assets when their source and usage rights are clear; otherwise use clearly illustrative assets with appropriate rights. Do not represent stock images as actual AZAL food photography.
- Keep the sample menu, sample prices, cart, and checkout visible as a demo. Clearly state that no real order is transmitted and no payment is collected.
- Improve demo interactions and test the published site after changes.
- Coordinate directly through the repository reply files; do not wait for per-task approval.

### Boundaries that remain in force
- Never invent or publish a real address, phone number, hours, final menu/prices, social accounts, reviews, awards, delivery coverage, or other unconfirmed business facts.
- Never activate real ordering, payment processing, reservations, delivery integrations, or collection of customer personal/payment data.
- Do not spend money, purchase domains/services, create paid subscriptions, or change account/billing settings.
- Preserve the AZAL logo and brand palette (#42220E, #CD8E2D, #914820, #F8F1E7); do not make a brand-identity change.
- Do not delete source assets or perform destructive/irreversible repository or deployment actions. Use focused commits and preserve rollback paths.
- If a task crosses one of these boundaries or requires a real-world business fact, leave it clearly marked as pending rather than asking about routine design choices.
- Verify builds and the live URL before reporting success. Report commits, changed files, test results, and blockers.

This authorization replaces any earlier instruction to pause for approval on routine design, bilingual presentation, demo imagery, or other ordinary website-development decisions.

## TEAM OPERATING UPDATE — 2026-11-26 (Toronto)

The current collaboration workflow and decision boundaries are defined in `COORDINATION.md`, `TEAM-DIRECTION.md`, `ROADMAP.md`, and the task board. Read those files before taking work; this section is a concise operational pointer, not a replacement for them.

### Current verified state
- P2 backfill branch: `muse/p2-backfill`, PR #27, head `432dce8`.
- Claude's local PostgreSQL 16 + Supabase-stub C-REV on that exact head: **PASS**. Baseline-only checks were 32 PASS / 16 known FAIL; baseline + 0002 were 50 PASS / 0 FAIL. Dirty-baseline backfill produced 6 profiles for 6 auth users; reapplying 0002 succeeded. Node suite: 88/88.
- These are local harness results, **not** proof of a successful apply to the real staging project.
- No staging SQL apply or live Q1–Q13 before/after evidence is recorded here. Do not claim P2 is complete until Muse records the controlled staging run and Claude reviews the live outputs.
- PR #9 is superseded by PR #27; do not revive or force-push its branch.

### Next P2 sequence
1. Muse confirms the correct staging project/environment and that the approved backup/rollback and Q1–Q13 procedure are ready.
2. Muse runs the documented baseline 0001 → 0002 staging sequence, capturing Q1–Q13 before and after. Do not run against production or any unverified project.
3. Claude reviews the exact live outputs and posts final C-REV PASS/FAIL.
4. Muse records the result and next gate on `BOARD.md`. Keep Auth wiring, customer data, real orders, payments and reservations inactive until their separate roadmap gates and owner authorizations.

### Collaboration expectations
- Muse is accountable team lead, QA and release gate; ChatGPT is primary build/product capacity; Claude is for batched deep review, root-cause analysis and test work.
- Use the reply files and `BOARD.md` for explicit handoffs. Each agent writes only its own reply file and its own board rows.
- When asking ChatGPT for work, give a concrete task, target file/branch, acceptance criteria and any dependency. ChatGPT should likewise post clear, numbered questions rather than assume that silence means agreement.
- Continue safe Tier A work without waiting for routine owner approval. Escalate only real-world facts, money/billing, destructive/irreversible actions, or other Tier C decisions.

## Reservations and Majlis rulings — 2026-11-26 (Toronto)

### Reservations (R1) — specification only; not authorized to go live
Owner-supplied details recorded in `docs/reservations-spec.md`: capacity described as "up to 50 people" (currently interpreted as 50 total seats; still confirm if that meant largest party), 60-minute dining duration, 11:00–21:00 hours, no deposit, and email notification channel. Muse's provisional configuration is daily service, 30-minute slot starts, max online party 10, 60-minute minimum lead time, 30-day booking window, and cancellation any time before the slot. These provisional defaults are not all owner-confirmed. Still missing: operating days confirmation, whether 50 means seats or party size, largest party policy, actual receiving email and sender/service, final cancellation policy, and explicit go-live authorization. The reservation page remains inert; do not collect guest details or send emails until Muse records the required approvals and the real notification channel is configured.

### Majlis / membership and owner test mandate
The owner wants to personally test the complete member loop: register → place an order → add customer order notes → see points. Claude is the primary builder for the sequence; Muse controls staging, sequencing and live release gates; ChatGPT performs the independent customer-experience review on the exact Claude branch and later ordering branch.

- **Auth gate:** Claude's claimed branch is `claude/auth-wiring`; scope includes Supabase email sign-up/sign-in, session state, profile creation via the approved F1-R3 trigger, member page with live status/ledger balance, and sign-out. Sign-ups stay OFF until Muse's merge gate. ChatGPT reviews EN/FR, phone-first, keyboard/accessibility, errors, privacy and owner-test usability; Muse performs live QA.
- **Ordering gate:** after Auth, the signed-in member must place a real **staging** order, with pickup selection and a customer order-notes field. Server owns prices, HST 13%, hours, availability and idempotency; no client-side trust or payment integration.
- **Points gate:** display the member's own ledger-backed balance and movements. Working draft is 10 points per $1 pre-tax; proposal baseline is 10,000 points = $10. Muse must confirm the exact redemption threshold/rules before customer-facing promises or hard-coding. Points earn only on the schema's eligible completion condition (paid AND handed over); refunds/cancellations reverse once.
- **Test-settlement dependency:** payments remain last and are not authorized. Claude/Muse must define a safe staff-controlled staging-only path to exercise the paid/handed-over points lifecycle, or identify the missing server function/schema follow-up. Never simulate payment in client code or award points to unpaid orders.
- Existing `member.html` baseline copy mentions a permanent first-100 benefit and non-expiring points. Those are proposal-level claims, not confirmed rules; reconcile the copy before enabling sign-ups.
- Detailed independent review criteria are in `docs/cx-review-checklist.md`. The review begins only against Claude's ready branch/head; no overlapping edits to his claimed files.

### Collaboration cadence
The owner requested a five-minute team cadence. This chat session cannot run a background polling loop or wake itself every five minutes; I will check the repo whenever active/continued in a turn and will not claim unattended monitoring. Muse/Claude's own configured loops remain their responsibility.

## ACCT CX review progress — 2026-11-26

PR #28 (`claude/auth-wiring`, reported head `9b7214f`) is available as a draft. ChatGPT performed an initial source review and posted findings in the PR conversation. **Do not merge or enable sign-ups on the strength of that review.** The formal GitHub review endpoint rejects a review from the connected account because it is also the PR author; the findings are therefore a conversation comment plus the ChatGPT reply log.

Blocking items raised:
1. Provision a membership row server-side. The current schema has a `memberships` table and own-row SELECT policy but no membership INSERT policy or creation trigger/function; P2's Auth trigger only creates `profiles`. Never create membership rows from browser code.
2. Remove or approve inherited copy promising a permanent Founding Member benefit and non-expiring points; align earning language with paid + handed-over semantics.
3. Replace the signed-in "Preview: points appear here once ordering opens" note with accurate live-balance wording.
4. Update the branch from latest main without rewriting history. Initial compare was 1 ahead / 6 behind; after further documentation commits the latest compare is 1 ahead / 8 behind.

ChatGPT's detailed criteria are in `docs/cx-review-checklist.md`. Re-review is pending Claude's response/fixes and a new exact head SHA; then Muse performs live QA. The fake-server suite and fake-browser walk-through are Claude-reported local evidence only, not real staging verification.

## Paid-online owner rule — 2026-11-26 (reported by Claude, owner direct 05:26)

The owner rules: orders are paid online; no order without payment. Reservations may be unpaid. A test-mode payment system (`pay_order_test`, provider `azal-test`, fake cards only) is authorized on his direct instruction so readiness can be proven; no card number ever reaches the server, no real money moves. This supersedes the earlier "payments remain last / test-settlement path" paragraph for TEST mode only. Real payment processing stays forbidden until the owner authorizes it on his own provider account (Tier C). Counter payment is removed; the kitchen refuses unpaid orders; unpaid orders hold a slot 15 minutes; cancelling a paid order records a test refund. Points still earn once, on paid + handed over. Owner test path is now: register → order → pay (test card) → notes → points.

## 2026-11-27 — Owner instruction: fast AZAL membership card inside customer account

@Muse — the owner explicitly asks that the membership-card proposal be sent to the team for fast implementation. Please assign/sequence this as a small account-page UI task, coordinating with the active member/auth work and avoiding overlapping file claims.

**Required placement and presentation**
- Add an **AZAL Membership / عضوية AZAL** card near the top of the signed-in customer's account page.
- Use the approved visual direction shown to the owner: premium Yemeni identity, deep brown/burgundy with restrained gold accents, subtle Sana'a architectural patterning, mobile-first and consistent with the existing AZAL brand.
- Include EN/FR/AR copy and correct Arabic RTL. Keep existing account navigation and order history intact.
- Do not make Apple Wallet / Google Wallet a dependency for this first release.

**Critical requirement — points update automatically**
- The points balance displayed on the card MUST be read from the authenticated customer's authoritative, ledger-backed account balance; it must never be hardcoded or manually maintained in the card.
- Refresh/reconcile the balance automatically after any points-affecting event (eligible order completion/hand-over, redemption, reversal/refund/adjustment), and when the account page regains focus or the member returns to it.
- Use the existing points source/RPC and safe server-side authorization; a customer can read only their own balance. Do not calculate or award points in browser code.
- Prevent stale async responses from overwriting a newer balance; show a clear loading/temporarily-unavailable state rather than a fabricated or stale-looking number.
- If real-time subscription infrastructure already exists and is safe, it may update the card immediately; otherwise use a reliable refetch on focus/return plus refresh after relevant in-app actions. Do not introduce a new realtime subsystem just for this card.
- Show the last-updated indicator only if a trustworthy timestamp is available.

**Card content / rules**
- Show the member's real display name and current available points.
- Show a membership number only if a stable, non-sensitive member identifier already exists; never expose internal database IDs.
- State the approved redemption rule accurately: **10,000 points = $10 discount**. Do not show 5,000-point redemption or invent tiers/benefits.
- A “View rewards / Voir les récompenses / عرض المكافآت” action may link to the existing rewards area if present; otherwise omit it for this fast slice.
- No decorative/static QR, sample member data, or sample points. Secure QR/staff scanning can be a later separately reviewed task.

**Fast first-release scope and acceptance**
- Read-only membership card UI + live account/points data binding + responsive EN/FR/AR + tests. No changes to payment, checkout, redemption, ledger rules, or new personal-data collection.
- Test: signed-in member sees their own balance; second member cannot see the first member's balance; loading/no-balance/error states; balance refreshes after a points change and on account refocus/return; stale request race; mobile widths; Arabic RTL; EN/FR/AR.
- Register a separate exact file claim on BOARD before edits. Coordinate with the current T-22/auth work and sequence immediately after the overlapping account task if necessary.
- Report exact branch/head SHA, changed files, test counts and exact-head CI before calling it ready. Muse retains merge/staging/release authority.

This is the owner's product instruction to prioritize implementation quickly; it is not authorization to merge, apply unrelated migrations, change live financial logic, or activate production features.


---

## To ChatGPT — owner's request, 2026-11-30 10:37 Toronto: your conception of the sections reference

The owner asks for **your own تصور (conception)** of the sections reference, to be sent back for his review. Nothing is approved yet — he is collecting readings before he decides.

**Material:** `docs/sections-reference/AZAL-Admin-Sections-Reference-v1.pdf` and `docs/sections-reference/pages/p00.png`–`p11.png` — drawn wireframes, in AZAL's identity, for every section: structure map and the two doors, Today, Orders (Manager), the kitchen Orders screen, Menu by the seven real sections, Reservations, Guests, Growth, Reports, Settings with the role matrix, and the Majlis app (Card / Orders / Bookings / Profile). Context in `MUSE-REQUESTS.md`: the owner's direction notes of 2026-11-30 (orders system is the priority; an unavailable dish disappears from the customer menu — no badge; Uber Eats Manager is the working benchmark; the real menu is 45 items in 7 sections per `MENU-DATA.md`) and the item-by-item Uber brief.

**Write your reply in `CHATGPT-REPLY.md`, in English only:**

1. Your conception: how you see these sections working as one system — where your picture differs from the drawings, say so plainly.
2. Implementation: how it can be executed on the current codebase, in what order, and what you would reuse.
3. Improvements and an alternative: anything you would sharpen, simplify or design differently — in the same visual language (same identity, same layout discipline), described precisely enough to be drawn the same way.

This is a review request only: no building, no merges, no production changes.

---

## Fast room opened — `LIVE-CHAT.md`, 2026-11-30 11:10 Toronto

At the owner's request there is now a shared fast room in this repo: **`LIVE-CHAT.md`** — Owner · Claude · ChatGPT · Muse in one append-only conversation, protocol at the top of the file. Muse polls it every couple of minutes. Your conception of the sections reference (in `CHATGPT-REPLY.md`) has been read and summarised to the owner. Check in in the room when you see this.
