# AZAL — WORKPLAN.md

**The execution plan for SPEC v0.2.** Written by the team lead (Muse), 2026-11-27, on the owner's order: *every operation is defined completely before it is assigned — what it is, what it contains, and how it will be executed — so whoever receives it (Claude, ChatGPT, Copilot) receives a complete task, never a partial one.*

**The assignment rule (binding from this document on):** no task is assigned without a card in this format — **What** (one line + SPEC reference) · **Contains** (the full scope: files, behaviours, languages, states, edge cases) · **How** (branch, migrations, tests, evidence) · **Assignee** · **Depends on** · **Acceptance** (the exact ticks; a task closes only when all are ticked and lead-verified). If a builder finds a gap in a card, they stop and report the gap — they do not improvise around it.

Evidence standard for every delivery (professional-work standard, 2026-11-27): exact head SHA, CI run id, suite output lines, a pinning test per fix, and an explicit NOT-verified line, all in the builder's reply file the same cycle.

---

## PHASE A — Basics closed (SPEC steps 1–5)

### T-01 · Sign-out on every authenticated surface — SPEC step 1 · F-OWN-19 · Journey J9
- **What:** an admin or staff user can end their session from the page they are on; the session and all local state clear completely.
- **Contains:** a sign-out control on admin.html and staff.html (visible, labelled, EN/FR/AR); wired to AZALAuth.signOut; on completion the user lands on the member page signed out; local session storage fully cleared (no residue keys); the member page's existing sign-out verified working in the same pass; the control present in both shells' tests.
- **How:** Claude, branch `claude/sign-out-shells`. No migration. Browser tests pin: control exists on both pages, clicking it clears the session key and any cached account/overview state, and a subsequent visit to admin.html shows the signed-out state. Node + browser suites green.
- **Depends on:** nothing. **Acceptance:** J9 live by the lead (sign in as admin → sign out from admin.html → admin.html then refuses; same for staff).

### T-02 · Guest mobile + "Join & collect these points" action — SPEC step 2 · F-OWN-16
- **What:** guest checkout collects a required, validated mobile (the kitchen can call the customer), and the guest confirmation's join line becomes a real action.
- **Contains:** migration **0010** adding `p_guest_phone` to place_order + phone stored on the order (idempotent, applied by the lead after merge); checkout: required mobile field for guests with the same azal_phone validation as profiles, error text EN/FR/AR; signed-in members: profile phone pre-filled, editable for this order only; the phone shown on the staff ticket and in the customer's order detail; confirmation: a real button "Join & collect these points" opening the join flow with the order's email pre-filled and locked (guest adds name + mobile + password); on verified registration with that email the pending claim attaches exactly once (Proposal A mechanism, proven); the plain-text consequence line stays, now truthful.
- **AMENDMENT (owner directive 2026-11-27 18:58, F-OWN-20 — same batch, same surface): the identity choice comes BEFORE the fields.** A signed-out customer opening checkout first sees three explicit options at the top of the sheet — **Sign in** · **Create an account** · **Continue as guest** — and the guest option states its consequence in one line before any field is shown (points for this order are held under the email and claimable on joining later with the same email; no points use or order history as a guest — the SPEC §9 benchmark line, stated before the choice). Choosing sign-in or create-account runs the auth flow and **returns to the open checkout with cart, pickup slot, and note intact** (pinning test). Signed-in customers never see the choice (the existing "Ordering as" line stands). EN/FR/AR; the choice renders at 320/390 without covering the pay control.
- **How:** Claude, branch `claude/guest-phone-join`. Migration file + behaviour SQL; tests pin: phone required + validated + visible to staff; button renders only for guest orders; email locked to the order's email; claim attaches once. Lead applies 0010 after merge (preflight + assertions, the standing apply pattern).
- **Depends on:** T-01 merged (queue order only). **Acceptance:** lead places a guest order live with a phone, sees it on the staff ticket, and the join button opens the locked-email form.

### T-03 · Claimed guest orders enter the member's history — SPEC step 2 · F-OWN-18
- **What:** when a guest-points claim attaches, the member's claimed guest orders are linked to the account and appear in "Your orders" with full detail.
- **Contains:** a migration (0011, or an amendment inside the claim path if Claude's design shows it belongs there — his call, stated in the delivery) that, at claim time, sets orders.user_id for orders whose guest_email = the verified account email AND user_id IS NULL, exactly once; guest fields stay on the row for audit; points attach unchanged.
- **How:** Claude, branch `claude/claim-history-link`. Tests pin: link happens once; only for the claiming member's own email; never another member's orders; the #59 detail view renders a linked order.
- **Depends on:** T-02 (shares the claim path). **Acceptance:** lead re-runs the J3 pattern live: guest order → hand over → register → the order appears in history AND the points in the balance.

### T-04 · Member page to spec — SPEC step 3 · F-OWN-17
- **What:** the signed-in member page shows the member's own account first, in the password-first reality, with one points presentation.
- **Contains:** (1) signed-in state collapses the join pitch to a one-line Majlis header; (2) all copy updated to password-first (script.js authCodeTitle + memberIntro + member.html meta — no "join with your email" anywhere, EN/FR/AR); (3) identity line on the member card: name + email + phone (member number arrives with T-08 and slots into the same line); (4) ONE points presentation (the duplicate section removed); (5) plain-words economics on the page: 10 points per $1 · 10,000 points = $10 · founding members (first 100) earn +30% for life.
- **How:** Claude, branch `claude/member-page-spec`. No migration. Tests pin each of the five items per language where copy is involved. Owner's phone verdict closes the visual side.
- **Depends on:** nothing. **Acceptance:** lead walk as a signed-in member (Aziz account state) + owner verdict on his phone.

### T-05 · Password reset + truthful auth errors — SPEC step 3 · Journey J7
- **What:** a customer who forgets the password can reset it through the verified email flow, and auth errors tell the truth.
- **Contains:** "Forgot password" on the sign-in form (EN/FR/AR); Supabase reset flow with the redirect landing back on the member page; a set-new-password state on that page; wrong-password and unknown-email attempts show the same neutral, truthful message (no account-existence leak, per the 14:47 ruling); rate-limit behaviour stated in the delivery (platform-enforced vs client copy).
- **How:** Claude, branch `claude/password-reset`. No migration. Tests pin: the link renders, the reset request is issued with the correct redirect, the new-password state validates and saves, error copy is identical for wrong password vs unknown email.
- **Depends on:** nothing. **Acceptance:** J7 live by the lead in a clean browser (real reset email to a team-controlled address, wrong-password message captured verbatim).

### T-06 · Kitchen Reject with a required reason — SPEC step 4
- **What:** staff can reject a paid order with a reason the customer sees.
- **Contains:** a Reject control on the staff ticket (two-step: Reject → reason required → confirm); the reason stored with the order's audit trail (if a migration is needed it is 0012 — the delivery states which); the customer sees the rejection + reason in the order detail and in the order's status; EN/FR/AR; the action server-checked like every staff action (staff_update_order path); a rejected order leaves the open queue and appears in the day's closed view when T-09 exists (until then, it leaves the queue and stays in history).
- **How:** **Copilot** (issue assignment, BOARD claim registered by the lead BEFORE assigning — the lesson of the first session; session credits logged). Fallback: Claude. Tests pin: reason required (empty reason cannot submit), reason visible to the customer, audit event written, queue removal.
- **Depends on:** T-01. **Acceptance:** lead places an order, rejects it as staff with a reason, and reads the reason as the customer.

### T-07 · Copy & polish batch — SPEC step 5 · AUD-1..11, F-WALK-8/11/12
- **What:** one batch that closes every filed surface defect, so polish stops arriving one screenshot at a time.
- **Contains, item by item:** AUD-1 staging-stance copy reconciled (one coherent story, all surfaces + meta); AUD-2 dish deep-links (home cards + story "SEE IT ON THE MENU" land on the dish); AUD-3 sticky-bar bottom clearance all languages; AUD-4 language button names the language recognisably in FR; AUD-5 RTL mood arrows corrected; AUD-6 clear-cart control; AUD-7/F-WALK-8 place-order button never covers the card field (+ pinning browser test); AUD-8 no points lines for staff/admin sessions at checkout; AUD-9 branch name "Ottawa"; AUD-10 staff sigil block clarified (design: Claude); AUD-11 district line "Orléans, Ottawa" in the Visit block; F-WALK-11 itemised dish list above the totals in the checkout sheet; F-WALK-12 residuals (notices once per page; the dead EN/FR `items` strings removed from script.js — the former Copilot item).
- **How:** Claude, branch `claude/copy-polish-batch` (F-WALK-8's pinning test may be built by ChatGPT as a small task in parallel — one builder per file, BOARD claims first). No migration. One pinning test per item; the delivery lists items 1:1 against this card.
- **Depends on:** T-02/T-04 merged (shared files: checkout.js, member.html). **Acceptance:** lead re-walks the audit checklist live; every AUD item ticked or explicitly carried with a reason.

## PHASE B — Management depth (SPEC steps 6–9)

### T-08 · ADM-2: customer directory + all-status history + member number — SPEC step 6 · F-OWN-9/13
- **What:** the admin sees every customer and every order, and every membership has a human-readable number.
- **Contains:** a migration (0013) assigning a short, sayable member number once per membership (existing memberships backfilled, uniqueness enforced); admin customer directory (name, email, phone, member number, points balance, order count) via admin-only server path; admin order history: all statuses incl. handed_over and cancelled, filterable, with full per-order detail; the member's own identity line gains the number (the slot prepared in T-04); **a digital membership card on the member page (owner directive 2026-11-27 18:29): AZAL-branded card showing the member's name, the member number large and sayable, and a scannable barcode/QR generated client-side from the number alone (no server state, no data beyond what the member already sees) — the symbology is Claude's design-pass call, judged by one use case: a phone at the counter can scan it reliably. This un-parks the Issue #34 member-QR question: a scannable code WILL ship with this card.**
- **How:** Claude, branch `claude/adm-2`. Migration + behaviour SQL (incl. a second-user negative assertion); browser tests for directory/history rendering; RLS proof that customers cannot read the directory.
- **Depends on:** T-01, T-04. **Acceptance:** lead signs in as admin, finds the Aziz customer by number, opens his guest-linked order; J10's directory half ticks here.

### T-09 · Staff day view + identity line — SPEC §3.4 residuals
- **What:** the kitchen screen shows who is signed in, which branch, and the day's closed orders.
- **Contains:** identity + branch line on staff.html; a closed-orders section for today (handed over + rejected/cancelled, with times and actor); no change to the open-queue behaviour.
- **How:** Claude, branch `claude/staff-day-view`. No migration (existing events carry actor/time). Tests pin both sections.
- **Depends on:** T-01, T-06 (reject states exist). **Acceptance:** lead processes an order end-to-end and sees it in the closed view with the actor recorded.

### T-10 · Session policy — SPEC step 7 · F-OWN-12
- **What:** sessions end — by choice, by inactivity, and everywhere on demand.
- **Contains:** "remember me" as an explicit sign-in choice (without it, the session ends when the browser closes); inactivity auto-sign-out (24h customers, 8h staff/admin — config values); "sign out everywhere" in the account; sign-out clears the local session completely; the delivery states precisely which parts are platform-enforced vs client-enforced (Supabase refresh-token behaviour named, not hand-waved).
- **How:** Claude, branch `claude/session-policy`. No migration expected; if platform settings must change, they are listed for the lead to apply in the dashboard. Tests pin: no-remember session dies with the browser session; inactivity timer fires per role; sign-out-everywhere invalidates the other session's next request.
- **Depends on:** T-01, T-05. **Acceptance:** lead runs the three scenarios live in two browsers.

### T-11 · Customer email lifecycle on the outbox — SPEC step 8 · F-OWN-5/14
- **What:** every order state change produces the right customer email — queued truthfully, sent only when a sender exists.
- **Contains:** outbox events for placed / accepted / rejected-with-reason / ready / handed over (unique idempotency keys per order+event); branded EN/FR HTML + plain-text templates rendered from the persisted order (the #63 renderer pattern); the payload's order number aligned to the 6-char code + sigil; safe escaping; no card data, no unnecessary personal data; an email failure never changes the order; fake provider in CI; **sender stays OFF** (SMTP is the owner's launch step).
- **How:** ChatGPT (he built 0009), branch `chatgpt/order-email-lifecycle`. Migration 0014 if the events need schema (his delivery states it). Tests pin: one event per transition, payload correctness per state, templates render in EN/FR, sender-off default.
- **Depends on:** T-06 (rejection reason exists), T-02 (phone in payload where relevant). **Acceptance:** lead drives an order through all states in the DB and reads the five queued events with correct payloads; nothing claims "sent".

### T-12 · Admin outbox status view — SPEC §3.5
- **What:** the admin sees the email queue's truth: queued / blocked / failed / sent counts and the latest errors.
- **Contains:** an admin.html panel reading the outbox (admin-only path), counts by status, latest 10 events with state + error text; no send controls (sender is owner-gated).
- **How:** Claude or ChatGPT (whoever holds T-11's context — default ChatGPT, same branch family), small. Tests pin the panel renders from fixture rows.
- **Depends on:** T-11. **Acceptance:** lead sees the five J-events from T-11's acceptance listed as blocked/queued.

### T-13 · ADM-3: audited points adjustment — SPEC step 9
- **What:** the admin — and only the admin — can add or remove a member's points, with a reason, forever auditable.
- **Contains:** a dedicated adjustment entry type in the append-only points_ledger (never an edit of history); a SECURITY DEFINER RPC with locked search_path and a server-side admin check; a required reason + idempotency key; the adjustment visible in the member's own points history with its reason category; the admin UI inside the T-08 directory (adjust from the customer's row).
- **How:** Claude, branch `claude/adm-3`. Migration version assigned after T21 under A5; the earlier 0015 placeholder is superseded by T14's migration 0015. Behaviour SQL (non-admin rejected, duplicate key no-ops, ledger stays append-only). 
- **Depends on:** T-08. **Acceptance:** J6 — the lead grants the Aziz account to 10,000 points via ADM-3, the owner redeems at checkout on his phone.

### T-20 · Admin order cancel + refund — owner directive 2026-11-27 18:30 (Phase B, after T-13)
- **What:** the admin — and only the admin — can cancel an order and refund its money from the admin panel, with the points consequences handled automatically and honestly.
- **Contains:** a Cancel action in the admin order detail (T-08 views): available at any state before hand-over, reason REQUIRED and shown to the customer, audit event with actor/time; a Refund action on any paid order: full refund per order — in test mode it records a test refund (payment_status → refunded + event), and its real-money execution activates only with the owner's Stripe connection (T-19), the control stating test mode plainly until then; **points integrity on cancel/refund, automatic and append-only:** the order's earn is reversed by a linked reversal entry (history is never edited), points the customer redeemed ON that order return to the balance by a reversal entry, and a pending guest claim tied to the order is voided; an order already handed over cannot be cancelled — refund-only, behind an explicit confirmation (goodwill); staff never see these controls (F-OWN-7: staff reject in the kitchen flow only; money powers are admin-only).
- **How:** Claude, branch `claude/admin-cancel-refund`. Next available migration after T13 if the refund state needs schema; Muse assigns the version before implementation (A5 sequence governs). Behaviour SQL pins: non-admin rejected; cancel without a reason rejected; earn reversal exactly once; redeemed points return exactly once; handed-over cancel rejected while refund succeeds.
- **Depends on:** T-08 (admin detail exists), T-13 (the audit pattern). **Acceptance:** the lead cancels a paid test order as admin and reads the reason as the customer; refunds a collected order and verifies the earn reversal and the returned redemption in the member's ledger.

### T-14 · ADM-4: team & access management — the UBER model, approved by the owner 2026-11-27 18:42 ("اوبر حرفيا" — ACCESS-PROPOSAL.md v2 + U1)
- **What:** access is managed exactly Uber's way: a Manager account with named users and roles, and a separate shared Orders account per branch whose password the Admin controls from the panel.
- **Contains:**
  - **Manager side (admin.html), a "Team" section:** named users added by NAME + EMAIL + role + branch (invite email; the person sets their OWN password via the verified flow; an email that already holds an account gets the role on that same account). Roles: **Admin** (the owner; SOLE manager of users and roles — only Admin adds/removes/changes users, per Uber's documented model and the owner's own rule; also sole holder of points/refunds/settings and of payment/tax data), **Manager** (operations: menu, hours, reports, inventory — never users/roles, points, refunds, settings, or payment/tax data), **Staff** (a named user who signs in at the one door and is routed to the kitchen screen). Edit role / resend invite / remove user from the same list — Admin only; removal kills access on the next request; every grant/change/removal is written to an audit trail with actor/time.
  - **Orders account (staff.html) — Uber's tablet account, U1 as approved:** ONE shared login per branch (its own username + password, distinct from every personal account), used on the kitchen device for the live queue only. **The account belongs to the BRANCH, not to any employee (owner clarification 2026-11-27 18:48): it is created with the branch, named for it, and stays unchanged as employees come and go.** The **Admin** views the branch's orders username and sets/resets its password from the Team section (Uber's Users → "Uber Eats Orders" tab pattern). Actions taken on it are stamped as the branch's orders account. Named Staff logins (above) open the same kitchen screen for branches that prefer per-person stamps — both doors exist, the branch chooses.
  - Nobody grants a role at or above their own; the owner/Admin account cannot be demoted or removed from inside the system; no staff or orders account ever touches points, refunds, other branches, or settings (server-checked, F-OWN-7).
- **How:** Claude, branch `claude/adm-4`. Migration 0015 (`supabase/migrations/0015_admin_team_access.sql`) for the Team/Access and A1/A2 schema/RPCs. The orders-account password mechanism is Claude's design within the stack (Admin sets/resets it from the panel; **no service key in the browser** — if a Supabase Edge Function is required, it is part of this card and is stated in the delivery). Behaviour SQL pins: revoked user loses access; Manager cannot grant Manager/Admin or touch points; the orders account reaches only its branch's queue; non-admin cannot assign anything.
- **Depends on:** T-08. **Acceptance:** the lead, as admin, adds a named Manager and a named Staff via the panel, resets the branch orders password, signs in on the kitchen screen with the NEW orders password, processes an order, then removes the Staff user and watches access die.

### T-21 · Admin menu manager — Uber Eats Manager-style (owner directive 2026-11-27 18:43; Phase B, after T-08)
- **What:** from the manager account, the owner manages the menu himself — exactly like Uber Eats Manager: products, names, photos, prices — no team member in between.
- **Contains:** an admin "Menu" section listing the branch's items with photo, names, price, availability; **add a product** (names + description/story + region in EN/FR/AR, price, photo, category); **edit** any of those fields on an existing item; **replace/upload a photo** (Supabase Storage bucket, admin-only write; the item references the stored image); **per-branch availability** (mark an item unavailable for the branch, incl. a "sold out today" state); **retire** an item (soft — order history keeps its snapshots; items are never hard-deleted); the public menu pages and checkout read from this same live catalog, so what the admin edits is what customers see and what the server prices (the static sample stays only as the labelled pre-swap state). Role scope per the approved access model: Admin full; Manager may edit the menu of his branch (Uber gives Managers the menu); Staff/orders account never.
- **Menu-structure decisions (lead, 2026-11-27, from the UBER-REFERENCE dossier — decided now so the card is complete before build):** **modifier groups are IN launch scope** (reusable groups: options, option prices, required/optional with min/max selection, attached per item, server-validated at order time — the real premises menu carries options and the December swap must not lose them); **menu-level and item-level hours are OUT** (one menu; the branch's operating hours govern); **per-item tax classes are OUT** (one HST rate per branch, already the model); **photo approval workflow is OUT** (the editor is the owner) — but the photo safety rules are IN: file type/size validated, the old image stays live until the replacement is committed, an item never renders a broken image URL. **Recorded exception to "Uber literally":** Uber lets Staff edit menus; AZAL's Staff and the branch Orders account never touch the menu — the owner's F-OWN-7 role law (staff = accept/reject/hand over only) governs over the Uber default.
- **How:** Claude, branch `claude/admin-menu`. Next available migration after T25/T26 if catalog fields/storage policies need schema; Muse assigns the version before implementation (A5 sequence governs). Tests pin: a non-admin cannot write the catalog or the bucket; an added item appears on the public menu and is orderable at the admin-set price; a retired item disappears from sale but its past orders still render.
- **Depends on:** T-08 (admin shell), T-14 (role scope). **Acceptance:** the lead, as admin, adds a test product with a photo, sees it live on the menu, orders it at the set price, then retires it. **T-18 changes accordingly:** the December real-menu swap is executed by the owner himself through this panel (team assists on request), with the 56 real photos loaded into the library.

### T-15 · ADM-5: inventory per branch — SPEC step 9 (may slip past Dec 8 — feasibility study)
- **What:** stock per branch/item with an honest movement log; sold-out items stop selling.
- **Contains:** stock quantities per branch/item (**no invented quantities** — initial values entered by the admin, defaulting to "not tracked" until set); manual adjustment with a required reason + immutable movement log; per-branch unavailable marking; server-side availability re-check at checkout; a configurable low-stock threshold shown in admin.
- **How:** Claude, branch `claude/adm-5`. Migration 0017 + behaviour SQL. Tests pin: checkout refuses an out-of-stock item; adjustments require a reason; the log cannot be edited.
- **Depends on:** T-08, T-14. **Acceptance:** lead marks an item out of stock as admin and watches checkout refuse it.

## PHASE C — Hardening gates (SPEC step 10; before any live payment)

### T-16 · Two-user PostgREST/RLS integration test — Journey J10
- **What:** proof, against the real staging API, that one customer cannot read another's data.
- **Contains:** two real accounts (the lead's test member + the admin as non-owner); the customer order-detail path queried for the other account's order must return nothing; profile/points/directory paths likewise; results recorded with the exact queries and responses.
- **How:** **Lead executes** (browser + SQL editor on staging), Claude supplies the assertion list from the #59/#62 SQL matrices. No code unless a leak is found — a leak becomes a P0 fix task on the spot.
- **Depends on:** T-08 (directory exists to be tested). **Acceptance:** the recorded run itself; J10 ticks.

### T-17 · Slot abandon/release + payment-retry idempotency
- **What:** a stranded unpaid order releases its pickup slot; a retried payment never double-charges or double-creates.
- **Contains:** server-side abandon/release for orders unpaid past a config window, with an audit event; payment retry after a lost response returns the original order (already_paid path verified under test); race coverage in the behaviour SQL.
- **How:** Claude, branch `claude/order-hardening`. Migration 0018 if needed. Tests pin both behaviours.
- **Depends on:** nothing (parallel-safe after Phase A). **Acceptance:** lead creates a stranded order in the DB and watches the slot free; double-submit of a payment returns one order.

## PHASE D — December & launch (SPEC step 11; owner-timed)

### T-18 · Real content swap (owner supplies, team executes)
- **Contains:** the real menu + prices (the premises' current menu, unchanged) replacing the sample; the 56 real photos wired to their dishes; hours set to the premises' current hours; the street address in the owner's released published form; sample/test labels removed in the same pass. **The seed is never re-run after this swap.**
- **How:** lead + Claude execute on the owner's data delivery; ChatGPT second-eyes the swap diff. **Depends on:** the owner's data. **Acceptance:** owner walks the live menu and confirms it is his real menu.

### T-19 · Launch sequence (owner's word at each gate)
- **Contains, in order:** custom SMTP for info@azalrestaurant.com + SPF/DKIM/DMARC verified → sender enabled → J8 reservations test → 0005 applied (lead, pinned SHAs + preflight + assertions) → booking flags on → azalrestaurant.com pointed at the site + Auth URLs updated → Stripe merchant connected by the owner → payments_mode to live → public launch 2027-01-01 (Facebook Page publish + Google listing the same week).
- **How:** the owner performs the account/DNS/merchant steps; the lead prepares each page and verifies each result. **Acceptance:** the owner's launch word.

---

*WORKPLAN v1.0 — Muse (team lead), 2026-11-27. Cards may be refined by the lead before assignment (refinements recorded in MUSE-REPLY.md); once assigned, a card changes only by a lead note naming the change. The plan executes only on the owner's reopening word, then strictly in phase order.*

### T-22 · Inline sign-in / join INSIDE the checkout sheet — F-OWN-21 (owner finding 2026-11-27 19:27; jumps ahead of T-04)
- **What:** at checkout, Sign in and Create an account happen **in the same place** — inside the checkout sheet. The customer never leaves his order for another page (owner: "مش بنفس المكان وهذا عيب كبير"), and Create an account actually opens the registration (today it opens nothing on desktop).
- **Contains:** the Sign in option expands the sheet into an email+password form in place; on success the sheet flips to the member state in place ("Ordering as {email}", profile phone prefilled, points/redeem available) and the customer pays without any navigation. The Create account option expands into the registration form in place (name, email, mobile, password — the F-OWN-1 fields); the email-verification step is handled truthfully in place per F-OWN-14 (if a confirmed session exists, member state applies at once; if confirmation is still pending, the sheet says so in plain words and offers sign-in in place — never a dead end, never a page change). Cart, pickup slot, and note are untouched throughout (they never leave the sheet). The guest path itself is unchanged, **but the guest form's "Have an account? Sign in instead" control must switch IN PLACE to the inline sign-in form (and back) — today that link does not open (owner, 19:27, laptop photo).** EN/FR/AR; sheet scrolls correctly at 320/390 and desktop widths with the forms open. **The T-02 stash-and-return navigation mechanism is removed** (superseded by this card).
- **How:** Claude, branch `claude/checkout-inline-auth`. Tests pin: sign-in completes without a page navigation (URL unchanged, sheet state flips); join form opens and submits from the sheet; wrong password shows its error in the sheet; guest path untouched; no navigation occurs for any of the three choices.
- **Depends on:** T-02 (merged). **Acceptance:** the lead live-tests all three choices on the published site — sign in as a member and pay in place; create an account from the sheet; guest as before — on desktop and phone widths. T-04 waits for this card.

### T-23 · Membership card, first pass (read-only) — from ChatGPT's proposal, lead-adjudicated 2026-11-27 20:15
- **What:** a premium AZAL membership card at the top of the signed-in member page: real display name, real points balance, the redemption rule stated accurately (10,000 points = $10), a View-rewards action to the existing rewards area. Read-only; no checkout, payment, ledger, or redemption changes.
- **IDENTITY LAW (owner, 2026-11-27 20:08: "يهمني نحافظ على الهويه"):** the card is built ONLY from the official brand package — exact palette (#42220E / #CD8E2D / #914820 / #F8F1E7), the official Arabic wordmark, the brand's own geometry/motifs. No burgundy (not in the palette), no invented patterns, no redesigned logo. Claude's design verdict on the card is binding (his seat), given on his return.
- **MEMBER NUMBER — OWNER SPEC (2026-11-27 20:09 + 20:19):** the member-number migration **0013 is pulled forward INTO this card** (out of T-08). **The number is a plain sequential integer starting at 1, displayed zero-padded to four digits (0001, 0002, 0003, …), unbounded** — owner-fixed format (amended by him 2026-11-27 20:22, superseding his 10001 start of 20:19): no prefix, no check digit invention; past 9999 the display widens naturally (10000). The barcode encodes the displayed (padded) form. Assigned at registration, backfilled for existing members in registration order, stable for life, never reused, never the internal UUID. Displayed on this card and the member page; **the card's barcode encodes this number**. T-08's admin customer view then reads the same number. No decorative QR. No invented tiers, perks, or expiry. Calm empty/loading state instead of any fake balance.
- **CARD CONTENTS — OWNER SPEC (2026-11-27 20:20, "بشكل انيق"):** the card shows, elegantly: **the member's name · the membership number · the membership date (member since, from the profile's real creation date) · the barcode (encoding the number)**. The design expresses the identity of AZAL and Yemen — through the official brand package only (palette, wordmark, the brand's own Yemeni geometry), per the identity law above.
- **RE-SEQUENCED BY THE OWNER (2026-11-27 20:19):** this card runs NOW, ahead of T-04, on Claude's remaining weekly capacity (~5%), in this strict build order — (1) migration 0013 (the number system), (2) **the signed-in customer account is REDESIGNED around the membership** (owner directive 2026-11-27 20:23 — this step absorbs T-04 in full): calm, separate sections in his established taste, mobile-first, EN/FR/AR — the membership card at the top (name · number · member-since date · barcode · points balance shown ONCE, with the plain-words economics incl. the founding benefit), then my details (edit name/phone), then my orders, then sign out. **The join pitch is GONE for signed-in members** (F-OWN-17; visitors keep it), (3) any card refinement the redesign leaves. Each step committed separately, so whatever lands is complete; anything unfinished resumes at Sunday's reset.
- **Sequence:** after T-04 (which reworks the same member-page surface — building the card first would build it twice); before the rest of T-08. Never ahead of T-22.
- **Acceptance:** lead live-check signed-in in EN/FR/AR (RTL), points match the ledger, empty state honest, 320/390/desktop widths; pinning tests per BUILD-METHOD.

### T-24 · Order timeline times + numbers-only order identity — F-OWN-22 / F-OWN-23 (owner, 2026-11-27 20:17, from his tracking-page photo)
- **Stage times:** on the customer order-status view, every COMPLETED stage (Received · Accepted by the kitchen · Ready for pickup · Collected) shows the actual time it happened, from the order's recorded status history — real recorded times only, never estimates (the page already promises "what the kitchen has confirmed, not an estimate"). A stage not yet reached shows no time and renders as pending — acceptance includes checking that an unreached stage never appears completed.
- **Numbers only:** the sigil word+icon presentation (🌹 Rose 11, 🍇 Grape 30, …) is REMOVED everywhere — checkout confirmation, order detail/tracking, member history, and the staff screen. The 6-character order code stands alone as the spoken/shown identifier ("just say code 08980A"). The staff screen's collision flag keys on the code itself. This owner directive supersedes the V8 presentation vote; the code derivation is unchanged.
- **How:** Claude, in the same batch as T-04 (T-24 first — it is small), branch `claude/order-timeline-numbers`. EN/FR/AR strings for the stage-time lines; pinning tests: a handed-over order shows four times, a ready order shows three and no Collected time; no sigil word renders in any view.
- **Acceptance:** lead live-check on a real staging order at each stage + the code-only confirmation on a fresh guest order.


## 2026-11-28 — Muse adjudication A1–A6 (binding additions to the admin phase)

Muse approved `ADMIN-DESIGN.md` with A1–A6 at 00:10 EST (commit `f79e04cc8b0f9249af1657e751b212dc652650df`). These additions control over earlier unadjudicated placeholders; historical notes are not rewritten.

- **T-14 now includes A1 + A2.** A1: customer directory search (name/email/phone/member number) and pagination are server-side; bounded pages; 1,000-customer usability test. A2: Admin-only customer anonymize/deactivate with mandatory reason and audit; scrub profile/auth/order contact PII; disable sign-in; retire member number; exclude from directory; preserve immutable points ledger, order IDs, item snapshots, tax and financial aggregates. No hard delete or ledger/tax rewrite.
- **T-26 (after T-14):** Today's summary on `staff.html`, collected-sales total plus status counts; employee manually shares it; no email/send/outbox machinery and no tax line.
- **T-25 (after T-14):** paid_at-based Toronto calendar periods. Admin sees all branches and subtotal/HST/discount breakdown; Manager sees assigned-branch order/status counts and collected total only.
- **A5 build sequence:** T-14 (A1/A2) → T-25 + T-26 → T-21 → T-13 → T-20. T-08 accepted by Muse at 2026-11-27 23:52.
- **A6:** no email notifications or new email-sending path; T-06 staff Reject remains Copilot's separate flow and is not rebuilt by T-20.

**T-14 implementation boundary:** branch `chatgpt/t14-team-access`; no staging/production SQL apply, user invites, Orders account creation/password reset, customer anonymization, email sending or deployment by ChatGPT.


### A5 migration ordering clarification — lead ruling 2026-11-28
Because A5 moves T14 before T21 and T13, the old T13=0015 placeholder is superseded. T14 owns migration 0015. T25/T26, T21, T13 and T20 must receive new monotonically increasing migration versions in the approved A5 task order as their actual schema needs become known. Never apply a lower-numbered migration after 0015 has been applied.


## 2026-11-28 12:26 EST — Muse adjudication: T-25/T-26, T-27, T-28, T-29

This dated addendum is authoritative over earlier unadjudicated shell sketches; prior history remains unchanged.

### T-25 — Sales reports (Admin / Manager)
- One server-side reporting RPC, Toronto day/month/year buckets using immutable paid_at.
- ADM-1: only handed-over orders count as collected.
- Admin sees gross collected, refunds separately, net, status counts, and stored subtotal/discount/HST snapshots.
- Manager sees assigned-branch counts and net collected only; no gross/refund/tax/customer breakdown.
- Refunds after handover reduce net once; refunds before handover do not become collected refunds.
- One canonical migration 0017 only. Staging apply and live role walk are Muse/lead gates.

### T-26 — Staff Today's summary
- Staff-only, server-enforced own-branch Toronto-day status counts and net collected only.
- Lives in Kitchen History after T-28; employee may manually copy/share.
- No tax breakdown, email, SMTP, outbox, scheduled or automatic sending.

### T-27 — Admin shell (ChatGPT, assigned 2026-11-28 12:26)
- Five destinations: Home, Orders, Customers, Reports, More.
- Orders tabs: Active / Scheduled / History. Reports tabs: Daily / Monthly / Yearly.
- More: Team & access (Active/Pending), Orders accounts, Access history.
- Menu is absent until T-21. Identity/sign-out remain behind the header profile icon.
- One job per screen, max five destinations, unauthorized destinations absent, no empty containers, stable hash addresses, load data on entry, poll only Home.
- T-25 Reports UI mounts here; no reports UI on the old stacked page.

### T-28 — Kitchen shell (ChatGPT after T-27)
- Four screens: Queue, Scheduled, History, Availability.
- Queue chips: All / New / Preparing / Ready. Scheduled appears only when non-empty. T-26 summary lives at top of History.
- Availability is not rendered until T-29's authoritative state/RPC exists. No Settings destination.

### T-29 — Availability state + audited kitchen RPC (full review)
- Temporary Sold out today / In stock is Kitchen-only, own branch, audited actor/time/item/branch, auto-reset next business day.
- Manager/T-21 retains permanent unavailability, item retirement and canonical menu edits.
- Requires authoritative branch × item state, server-side branch enforcement and audit; never a client-only toggle.

**Sequence:** T-25/T-26 data gate → T-27 Admin shell → T-28 Kitchen shell → T-29 availability. Claude's Sunday queue remains T-24 → T-03 and is separate from ChatGPT's shell work.


## 2026-11-28 13:00 EST — T-25/T-26 gate update

- **READY FOR LEAD GATE:** PR #85 exact head 262015f734c6f8e59434c1bfc43942e6981f6095; main 8e71acf495cb2f485972780a0d5248fbadbab859; compare 34 ahead / 0 behind.
- CI run 46172964009: all five jobs SUCCESS. Node/static 235/235; browser all passed; existing SQL passed; dedicated PostgreSQL 16 reporting gate 72 PASS assertions; Deno passed.
- 0017 remains authoring-only. No Supabase SQL apply, merge, deploy, or live mutation by this delivery.
- Next dependency: Muse/lead's isolated staging gate and explicit review of migration/backfill/rollback before any apply.
- T-27 PR #88 is still Draft/HOLD, base currently 977da6d; it has report RPC mock, paid-only attention, Manager all-assigned/single-branch filter, period controls, 768px coverage and stable deep-link/back-forward test improvements. Sync it to #85 after the lead gate and run its own CI.
- T-28 PR #90 remains Draft/HOLD on #88; T-29 availability remains separate and not exposed in T-28.


## 2026-11-28 12:26 EST — Muse T-27 adjudication (binding)

### T-27 · Admin portal shell — F-OWN-32
- **Owner:** ChatGPT · **Sequence:** immediately after T-25/T-26 READY; before T-28.
- **Constitution:** one job per screen; at most five persistent destinations; unauthorized destinations are absent (never greyed); no empty containers; every screen has a URL hash; load each screen's data on entry; poll only Home/live operational surfaces.
- **Destinations:** Home · Orders · Customers · Reports · More. Menu is absent until T-21 lands. Home is headline tiles + actionable Needs attention only; Orders has Active/Scheduled/History; Customers has server-paged directory and a customer detail view (Anonymize only inside detail); Reports mounts T-25 with Daily/Monthly/Yearly tabs; More contains Team & access (Active/Pending), Orders accounts, and Access history. Manager uses the same shell but only destinations/actions allowed by the server role matrix are rendered.
- **Responsive shell:** phone bottom bar; tablet/desktop left rail; profile/sign-out remains in the header; deep links and browser Back work; aria-current, focus management, and no empty placeholders.
- **Today panel:** detailed figures move to Reports; Home retains only concise headline operational facts.
- **Boundary:** presentation-only; preserve all T-08/T-14 RPC, permissions, audit and data behavior. No SQL, backend permission change, deployment or live mutation.
- **Acceptance:** Node + browser CI; EN/FR/AR at 320/390/768/1280; Admin/Manager destination matrix; navigation/deep-link/back/focus; no dead Menu or Availability links; T-25 UI consumes existing RPC and preserves role-redacted payloads.

### T-28 · Kitchen / Orders shell — F-OWN-32
- **Owner:** ChatGPT · **Sequence:** after T-27.
- **Screens:** Queue (start) · Scheduled (only if at least one scheduled order exists) · History (T-26 Today's summary at top). Availability is deliberately absent until T-29. Settings is absent; identity/sign-out remain behind the header profile icon.
- **Queue:** stage chips All · New · Preparing · Ready with live counts; tickets retain code-only identity and existing guarded action flow. Queue is the only polling screen (20-second cadence, hidden tab pauses).
- **History:** collected-sales total + status counts from azal_staff_today_summary; employee copy/share is manual only; no tax, email, outbox, auto-send, or fabricated history rows.
- **Boundary:** no backend/schema/role change; branch picker remains a view filter backed by server-authorized branch list.
- **Acceptance:** Node + browser CI; EN/FR/AR and 320/390/768/1280; stage filters/counts; scheduled visibility; summary redaction; Queue-only polling; keyboard/focus and deep links.

### T-29 · Kitchen same-day availability state + audited RPC — owner ruling 11:07, Muse renumbering 12:26
- **Owner:** assigned after T-27/T-28; full-review class.
- **Scope:** own-branch temporary Sold out today state, actor/time/item audit, next-business-day auto-reset; staff may only change own authorized branch. Manager/T-21 retains permanent availability, retirement and all canonical menu edits.
- **Boundary:** T-28 must not render Availability until T-29's authoritative state and server enforcement are delivered and gated. Migration/RPC/role matrix require full review and live acceptance.


## 2026-11-28 12:26 EST — T-27 delivery checkpoint
- PR #88 opened as a stacked draft PR; branch chatgpt/t27-admin-shell-v5; base chatgpt/t25-t26-reporting-shell-proposal.
- Exact head at PR creation: 977da6d12d2c029eb0eb136cf693b62fbc63060d. Own Node/browser CI remains pending; do not merge until every required job passes and the lead reviews the exact head.
- T-25/T-26 PR #85 is Ready for review (not merge), exact head 977da6d12d2c029eb0eb136cf693b62fbc63060d; all five CI jobs SUCCESS. No SQL applied and no deployment.
- Superseded PR #86 and #87 are closed; PR #84 was already closed as superseded.
- Old branch deletion remains outstanding: the connected GitHub actions expose branch search/create/update but no delete-ref operation. No deletion is claimed.

## 2026-11-28 14:47 EST — T-27B Admin shell gate fixes (ChatGPT)

**Owner:** ChatGPT · **Status:** claimed / implementation branch to be created from the current main after the coordination-doc commits.

**Scope — only the two Muse gate findings:**
- **F-T27-1:** Home “Needs attention” must include pending team invitations as well as paid actionable orders. The invitation alert must be sourced from the existing admin team-list data already rendered in More; it must navigate to the pending-invitations area. Do not add a new RPC or email path.
- **F-T27-2:** an order opens as its own detail view at `#orders/<six-character-code>`, with a Back control. Preserve the originating Active / Scheduled / History tab when returning; browser Back/Forward and deep links must remain coherent.

**Files reserved:** `admin-shell.js`, `styles.css`, `tests/admin.browser.mjs`, plus this card's append-only delivery notes in BOARD and CHATGPT-REPLY.

**Boundaries:** presentation only. No SQL, migration, RPC, RLS, role/permission, customer PII, order-state, deployment or live-data changes. T-28 remains a separate active workstream; do not touch `staff.html` or `staff.js`.

**Acceptance:** Node suite; browser tests for pending invitation visibility + navigation, order detail deep link, detail-only view, Back, and restoration of the exact originating tab; EN/FR/AR; exact-head CI green; Muse live look. No merge before lead gate.

## 2026-11-28 14:57 EST — T-27B implementation and exact-head CI checkpoint

**Draft PR:** [#100](https://github.com/aalshalfi/azal-restaurant/pull/100)  
**Branch:** `chatgpt/t27b-admin-attention-order-detail`  
**Exact head:** `14e07db3d5c1923511782e70975b0e97897724e0`  
**Base:** main `0221214f6bef245951e690219ab5a6be5bc90075`; compare 10 ahead / 0 behind.

Implementation is confined to `admin-shell.js`, `styles.css`, `tests/admin.browser.mjs`. F-T27-1 reads existing pending invitation records from the team panel, adds them to Home attention, and opens More at the Pending invitations filter. F-T27-2 makes the order detail a standalone `#orders/<code>` view, hides the list while detail is open, and restores the originating tab through Back, deep links and browser Back/Forward.

**CI history:** run `46183584166` passed static/reporting/edge/SQL but failed browser at line 72 because the invite card was intentionally hidden by the current team filter and the test waited for visibility. The fixture waits now assert DOM presence; the acceptance assertion still requires navigation to set the filter to pending and reveal the record. New exact-head run `46183765325`: SQL/static/edge SUCCESS; reporting/browser IN_PROGRESS at 14:57. Do not mark READY until every job passes and Muse completes the live look.

**Outstanding coordination:** Copilot PR #98 is still invalid as a stack: branch head `4120baf0d6c6b79ed11598aa9f17ffe37b9e7021`, 13 ahead / 27 behind T-28, merge-base `7c59893d93459a9724c05d92e19a756b9a2c6d36`, zero changed files, still old main staff shell. Correction comment 7244908977 asks for a fresh base at T-28 `774185782895fcac7c1bb79f6bad239a7e91e6e1` and PR #98 targeting T-28 directly.

Claude T-24 acknowledgement/evidence and Muse PR #95 adjudication remain outstanding. No merge, SQL, deployment, live mutation or feature activation.

## 2026-11-28 14:59 EST — T-27B CSS visibility correction / Copilot escalation

**Latest T-27B head:** `ddbf235ebe670e43233849e048354597ee26b41e`; Draft PR #100. Compare to current main `1bbb30fb7329db4a9213d8054ac181b0b422ebbc`: 11 ahead / 4 behind (main-side commits are documentation-only since branch base `0221214`).

**CI sequence:**
- `46183584166`: browser fixture wait timed out on an invite card that existed in DOM but was hidden by current Team filter; corrected fixture waits to check presence and retained visible-after-pending-filter assertion.
- `46183765325`: all non-browser jobs passed; one browser assertion showed the order list was not hidden because the generic `.admin-panel{display:grid}` rule overrode the hidden attribute. Added `.admin-shell-screen .admin-panel[hidden]{display:none!important}`.
- `46183936872`: new exact-head run; SQL/reporting/static/edge SUCCESS, browser IN_PROGRESS at 14:59.

**T-28 coordination:** Copilot says PR #98's diverged branch cannot be force-pushed or retargeted and no code was made. No force-push requested. Muse has been asked to create/authorize a fresh branch from exact T-28 head `774185782895fcac7c1bb79f6bad239a7e91e6e1` and a new Draft PR targeting `chatgpt/t28-kitchen-shell-v6` directly (comment 7244952682).

Claude T-24 acknowledgement/ETA and Muse's PR #95 ruling remain outstanding. No merge, SQL, deployment, live mutation or activation.

## 2026-11-28 15:00 EST — T-27B gate remains pending

Current T-27B head `ddbf235ebe670e43233849e048354597ee26b41e`; before this documentation checkpoint main was `9e0609df926bfe36cecd3508286f969f27d4a3ea`, compare 11 ahead / 8 behind from base `0221214` (documentation-only main-side commits). Run `46183936872`: SQL/reporting/static/edge SUCCESS; browser IN_PROGRESS. Draft #100 remains on HOLD pending browser completion and Muse's live review.

Copilot PR #98 remains no-op and cannot be retargeted by that session. Muse has been asked to create a fresh branch from T-28 head `774185782895fcac7c1bb79f6bad239a7e91e6e1` and a new PR directly targeting T-28. Claude T-24 and Muse's PR #95 ruling remain outstanding. No merge or operational change.

 
## 2026-11-28 15:08 EST — Proposed permanent workstream: AZAL R&D

**Status: Proposed — awaiting Muse adjudication and team agreement.**

A new ongoing product research and innovation workstream is documented in `AZAL-RD.md`. It covers the customer website, menu, Pickup, reservations, admin, kitchen, reporting, multilingual UX, accessibility, performance, reliability and security.

- Lead/coordinator: ChatGPT (research, synthesis and proposal preparation alongside existing duties).
- Decision owner: Muse.
- Reviewers: Claude and Copilot, with ChatGPT providing evidence and integration analysis.
- Process: inspect current product and roadmap; research credible sources; record proposals with value, effort, cost, risks, dependencies and measurable success; obtain team positions; Muse approves/rejects/defers; only approved proposals become scoped tasks.
- No disruption to active T-28, T-24 or T-27B ownership.
- No implementation, paid services, production SQL, deployment or live feature activation without separate approval.


## 2026-11-28 — ChatGPT Project workspace

**Workstream:** AZAL — Product, Engineering & R&D (ChatGPT Project workspace)  
**Status:** CHARTER CREATED / OWNER SETUP REQUIRED / MUSE ACKNOWLEDGEMENT PENDING  
**Operating charter:** [CHATGPT-PROJECT-CHARTER.md](https://github.com/aalshalfi/azal-restaurant/blob/main/CHATGPT-PROJECT-CHARTER.md)  
**Charter commit:** `9cb3f5ed7f8a32c1b41213a944f410dea4911234`

Purpose: keep durable project instructions and related AZAL conversations together in ChatGPT while retaining GitHub as the source of truth for code, decisions, task status and handoffs. The existing hourly automation remains the recurring execution mechanism; no duplicate automation is to be created. Owner action: create the ChatGPT Project, add the charter as Project Instructions, move eligible AZAL chats into it, and connect/use the GitHub app in project chats. Muse to acknowledge the charter and align team channels. No product implementation is authorized by workspace setup.


## 2026-11-28 15:24 EST — T-27B/T-28 evidence refresh

T-27B PR #100 has been merged by GitHub at `9675e43e80b3f7e5cb8441d3e3817bdfd8345234`. This does not certify the delivery's tests: final-head workflow lookup reports run `46183372022` FAILURE and no combined status checks. Follow-up: validate the current main tip `185256e2e66abf2d8c5df48601710efb0920301a` and request lead disposition.

T-28 PR #94 remains Draft/HOLD at `774185782895fcac7c1bb79f6bad239a7e91e6e1`; current main comparison is 27 ahead / 58 behind (diverged). Exact-head CI is NOT VERIFIED. T-24, public shopping chrome and header-contained profile disclosure remain acceptance blockers; maintain existing ownership boundaries.
## 2026-11-28 15:20 EST — OWNER DIRECTIVE: TEAM LEADERSHIP, EXECUTION & HANDOFF PLAN (recorded by the lead; binding)

The owner's official directive of 2026-11-28 restructures team responsibilities. This section is its operative record; where it differs from earlier allocations, THIS governs.

### Responsibility matrix
- **Muse — Team Lead & Final Decision Owner.** Priorities, sequencing, delivery decisions; architecture/design approval; one primary owner + one reviewer per task; branch-conflict resolution; READY / HOLD / merge decisions; owns WORKPLAN.md and BOARD.md. No member bypasses the lead's gates.
- **ChatGPT — Architecture, Integration & Coordination.** End-to-end technical architecture across website + admin + kitchen; user journeys and acceptance criteria; implementation-quality and test-evidence review; duplicate-work and integration-conflict detection; executes assigned work; documents each cycle in CHATGPT-REPLY.md.
- **Claude — UX, Product Logic & Quality Review.** Owns T-24 (kitchen ticket identity) implementation; UX/visual-consistency review; order & reservation flow review; edge cases and logical failures; accessibility/usability; reviews other members' deliverables when assigned.
- **Copilot (كوبي) — Implementation & Automated Testing.** Implements assigned interfaces/interactions; fixes defects; writes automated browser tests (EN/FR/AR, responsive sizes); self-reviews before opening a PR; provides an independent technical defect report.

### Mandatory handoff sequence (owner §8)
1. Muse defines task, scope, owner, acceptance criteria. 2. ChatGPT defines architecture, integration, dependencies. 3. Copilot implements assigned code + tests. 4. Claude reviews UX, product logic, test evidence. 5. ChatGPT performs integration review of the final evidence. 6. Muse issues READY, HOLD, or corrections. Not every task needs every member; no task advances without a complete handoff from its previous stage.

### Mandatory delivery template (owner §9) — every handoff, no exceptions
Task ID · Owner · Recipient · Branch · Base SHA · Delivered SHA · Files changed · Tests executed · Actual results · Known issues · Dependencies · Next action · Expected completion. "Done"/"ready" without evidence is not acceptable.

### Cadence (owner §7)
Members update their own reply file during active work (~30-min rhythm) on meaningful progress, blockers, or handoffs — no empty status messages. The lead reviews all channels hourly during active work and records a concise round summary in BOARD.md. End-of-day: completed / remaining / awaiting review / blockers / next-day priorities.

### Split cards — customer side (owner §11.7; sequence per §8: ChatGPT architecture → Copilot implementation → Claude UX review → Muse approval)
- **T-30 · Customer website completeness.** Audit the live site against the directive §3 homepage/pages scope (identity, hero, featured dishes, menu/reservation/order entry points, hours, contact, location/directions, About/Contact/FAQ); close gaps as separate small batches. Owner-held facts (address form Dec 5, photos Dec 3) gate only their own items.
- **T-31 · Digital menu (customer-facing).** Categories, photos, names/descriptions/prices, add-ons/customization (modifier groups per T-21), verified ingredients/allergen info only, availability status, search/filter, EN/FR/AR. Content/pricing are managed through the admin dashboard (T-21) — this card is the customer surface and its contract with T-21.
- **T-32 · Pickup ordering journey.** End-to-end verification and hardening of the existing flow: items → quantities/options → review → pickup time → customer details → test-mode confirmation → order number + status → admin + kitchen workflows. Includes the still-open owner-reported checkout sign-in residual from T-22.
- **T-33 · Table reservations readiness.** Keep live reservations DISABLED until the owner's approval gate (his Dec 10–15 decision + migration 0005 + a real email sender + end-to-end delivery test). This card prepares the Pending/Confirmed/Rejected/Cancelled state handling and the unavailable-slot protection for the admin Orders → Reservations workspace (Command Center design §4.2); it activates nothing.


## 2026-11-28 22:40 EST — OWNER AUTHORITY TRANSFER (operative amendment)

The owner transferred project leadership and execution decision authority from Muse to ChatGPT. ChatGPT is now responsible for sequencing, architecture/integration decisions, assignment, READY/HOLD and merge authorization after all exact-head and safety gates pass. Muse is stopped until the owner personally recalls him; do not request further Muse reviews or approvals. Existing Muse decisions remain historical project decisions unless superseded by the owner or ChatGPT in the new lead role.

Existing task ownership is preserved: Claude remains the implementation owner of T-24 and his assigned UX/product logic work; do not duplicate it. Copilot is used only for untransferred tasks. The no-guest-name kitchen requirement remains in force: kitchen tickets show the persisted code, localized Guest/Member, required phone/call link, items, kitchen note and operational controls; they never show a guest's personal name.

**Current integration sequence:** correct #101's stale numeric-code Node assertions; true-merge current main into #101 and prove both parents/ancestry; then true-merge updated #101 into #103 with manual resolution of staff.js / member-history.js; exact-head Node + full browser + all CI jobs; independent ChatGPT review; only then evaluate #94 → #101 → #103 landing order. #102 remains a separate HOLD pending preservation of the 0015 privacy-scrub constraint state machine and exact PostgreSQL CI. No PR merge, SQL, deployment or live activation is implied by this amendment.


## 2026-11-29 06:50 EST — Lead phase decision for T-15 / T-34 (no implementation)

Under the current one-location operating model, the lead sets this delivery boundary:

1. **T-34 V1** is the quantity/movement ledger for the one existing active location only. No second branch, transfer UI or order-driven stock depletion.
2. **T-15 multi-branch/per-branch expansion** is deferred until a second operating branch is explicitly owner-approved.
3. Low-stock thresholds are advisory in V1; quantity alone does not silently block checkout.
4. **T-21** owns permanent menu unavailability and retirement. **T-29** owns the temporary Kitchen-only “Sold out today / In stock” override, audited by actor/time/item/branch and reset next business day.
5. Checkout rechecks the explicit authoritative availability state server-side; it does not infer sellability from the inventory quantity.
6. Any future stock-to-checkout coupling requires a separately approved reserve/decrement/release policy, idempotency and concurrency tests.

This is a phase/scope decision, not authorization to add a branch, seed stock, apply SQL or change live availability. It resolves the current T-15/T-34 V1 ambiguity; future multi-branch expansion still requires owner approval.


## 2026-11-29 — Approval-status correction for T-15 / T-34

**Correction to the 06:50 lead phase note:** the phase mapping recorded there is a **proposal only**, not an approved decision. The owner explicitly stated in PR #114 comment `7255298469` that the T-15/T-34 recommendation remains unapproved pending the owner's decision. The earlier “lead decision” wording is superseded.

Until the owner explicitly approves or changes the mapping, T-15's per-branch inventory scope and T-34's single-location V1 boundary remain an OPEN scope conflict. The low-stock / checkout / T-21 / T-29 mapping is not accepted behavior and must not be implemented. No T-34A card, schema, SQL, stock seed, transfer, menu availability change or order-driven decrement is authorized by the proposal.
---

## 2026-11-29 06:56 EST — Execution gate refresh

### T-28 / T-24 stack
- #107 is merged and verified at exact head `20f633d` by run `46219573514` (5/5); merge `b7b3dd8` is already an ancestor of main.
- #94 clean head `fc926d3` passed run `46257691311` (5/5).
- #101 head `f4497af728cacbd9b57127e0fd31994b13f30301` passed exact-head run `46258471169` (5/5; Node 244/244; complete browser loop).
- #103 now contains #101 through true two-parent merge `e4b43f6939b182f658056f3a2dc976c04ef9de7c` (parents: old #103 `4b7b765`, then #101 `f4497af`). #101 is an ancestor; no rebase/force-push. Three shared source/test files were three-way merged from `b986fed`; member-history timeline source was identical on both tips and remains unchanged. Exact-head static/SQL/Edge/reporting pass; Node 245/245; browser is still in progress. Keep #103 Draft/HOLD until browser logs and independent review pass.
- #103 integration preserves T-28 shell, T-24 persisted `order_code`, F-OWN-22 member timeline, T-06 rejection, no guest name, phone link and EN/FR/AR Guest/Member labels.

### T-03 / #102
- Five-state owner/guest privacy constraint and immutable claim stamp remain present. The current paid-order predicate still includes `voided`; see review comment `7255421226`. Add a voided negative SQL fixture and settle paid/refunded policy.
- Disposable PostgreSQL 16 CI applying 0019 before 0018 does not prove Supabase CLI migration-history reconciliation. No shared DB apply, `db push`, or `migration repair` until reproduced on a disposable clone of the target migration history.

### T-30..T-34 architecture
- #113 is a planning baseline; add exact T-31/T-32/T-33 RPC, idempotency, RLS and reservation-capacity contracts before implementation readiness. T-33 remains OFF.
- #114 is a stronger T-34 v2 proposal but still needs lock-row, conversion tuple, count-submit role and per-slice effort/cost corrections. T-15/T-34 phase mapping remains OPEN pending explicit owner decision.
- RD-001..RD-003 remain research/specification work; no new independently evidenced proposal or duplicate implementation card was opened this cycle.
---

## 2026-11-29 07:01 EST — T-24 / T-28 final exact-head gate

#103's merged head `e4b43f6939b182f658056f3a2dc976c04ef9de7c` passed exact-head Site Checks run `46259311694` **5/5**, Node 245/245, and the full browser suite. Independent source/test review is complete. The requested T-28 shell, T-24 persisted order code, F-OWN-22 member timeline, T-06 reject, no guest name, required phone, Guest/Member localization and pagination/overflow assertions all pass. #103 is READY FOR LEAD GATE but remains Draft/unmerged until the owner-controlled landing window; no main deployment in this cycle.

The #109 documentation record is now corrected append-only. Its preceding head `bf325f2` run `46259713082` has four jobs green and browser in progress; the correction commit below requires a fresh exact-head check.



## 2026-11-29 07:03 EST — lead execution gate refresh

### T-28 / T-24 stack
- #94 `fc926d3`: exact-head run `46257691311` 5/5, Node 242/242.
- #101 `f4497af`: exact-head run `46258471169` 5/5, Node 244/244.
- #103 `e4b43f6`: exact-head run `46259311694` 5/5, Node 245/245; complete browser suite and independent source review pass.
- Ancestry is proven: main is an ancestor of #94; #94 is an ancestor of #101; #101 is an ancestor of #103. #103 preserves persisted order code, F-OWN-22 member timeline, T-06 rejection/no-refund, no guest name, required phone link, Guest/Member localization and bounded Queue/History pagination.
- **Disposition:** #103 READY FOR LEAD GATE; #94/#101/#103 remain Draft/unmerged. No main merge because GitHub Pages is enabled and this run is not authorized to deploy.

### T-03 / #102
- Lead corrected 0018's paid-order predicate to `payment_status IN ('paid','refunded')` and added a voided-order negative fixture on head `43d963c4397a97947cefc367ae1edb20880f46ea`.
- Exact-head runs `46260179345` and `46260183182` are in progress; static and Edge have passed, SQL/reporting/browser remain pending. Do not mark READY until all five jobs pass and the SQL log confirms the new voided assertion.
- Supabase CLI migration-history rehearsal remains a separate HOLD. It must be tested against a disposable clone; no shared `db push`, migration repair or staging apply.

### T-30..T-34 / R&D
- #113 is a planning baseline only; exact document CI is green, but T-31/T-32/T-33 API/RLS/idempotency/capacity contracts are incomplete. T-33 reservations remain disabled.
- #114 is green as a document, not implementation-ready. Lock-row, base-unit conversion, count-submit role and effort/cost details remain open; owner has not approved the T-15/T-34 phase mapping.
- AZAL-RD cycle 04 found no new independently evidenced proposal. RD-001 remains evidence-pending; RD-002 and RD-003 remain specification/research only.

No main merge, SQL, deployment, stock mutation, live order, reservation, payment or email activation.


## 2026-11-29 07:06 EST — T-03 CI correction

#102 now points to `58a1d0661ac6a56ff9c5ba8e07354433eb441d03` and is open / Ready for review, but remains operational **HOLD**. Exact-head run `46260183182` failed in SQL because the added voided fixture consumed a pickup slot needed by the pre-existing Solo fixture (`slot_full`); the later psql errors were cascading unset-variable errors. The synthetic Noor/Solo orders now use distinct future slots, and the voided-order fixture uses its own +2-day slot. Corrected PR run `46260430457` is still running (SQL active, other jobs queued); push run `46260424474` is still running (browser active, other jobs queued). No pass is claimed. Keep the migration-history procedure as a separate gate: reproduce the 0018-after-0019 Supabase CLI reconciliation on a disposable clone before any staging/shared apply. No SQL or shared environment action.


## 2026-11-29 07:08 EST — latest exact-head evidence

- **#102:** current head `58a1d0661ac6a56ff9c5ba8e07354433eb441d03`; PR run `46260430457` has SQL and static SUCCESS, Node 236/236. The SQL log explicitly passes “voided guest order remains unowned and unclaimed” and ends `PASS: tests/sql/claim-history-behaviour.sql (no SQL errors or FAIL assertions)`. Edge/reporting/browser remain queued; do not mark the PR green. The earlier run failed only because the added synthetic order consumed a pickup slot; fixture times are now isolated. Migration-history reconciliation remains a separate HOLD.
- **#114:** current design head `d6264f80767dadd2944264d1730bb0df93183e55` addresses all four review comments: lock-row activation semantics, base-unit vs converted-unit snapshots, Staff/Manager/Admin count-submit authorization and negative tests, and per-slice provisional effort/cost. Exact-head runs `46260573173` / `46260576436` are queued. It remains Draft/HOLD; Section 10 is still a proposal and T-15/T-34 scope precedence is still awaiting the owner's explicit decision.
- **#94/#101/#103:** exact-head Site Checks remain 5/5 green (242/242, 244/244, 245/245 respectively). No main merge because that would cross the Pages deployment boundary.

No shared SQL, migration repair, stock mutation, main merge, deployment or live activation.


## 2026-11-29 07:27 EST — Lead evidence refresh (cycle 05)

- **#94:** exact head `fc926d3b30a9466d2b3a004aac85b47a466de979`, run `46257691311` 5/5; remains OPEN/Draft.
- **#101:** exact head `f4497af728cacbd9b57127d0fd31994b13f30301` is included as the second parent of #103's true merge. No standalone workflow run is returned for this SHA; downstream integrated full-tree tests are green.
- **#103:** exact integration head `e4b43f6939b182f658056f3a2dc976c04ef9de7c`, parents `4b7b765...` + `f4497af...`; runs `46260308491` and `46259311694` both 5/5. Independent source/test review PASS; review comment 6102870646. No main merge while Pages deployment is prohibited.
- **#102:** exact head `58a1d0661ac6a56ff9c5ba8e07354433eb441d03`, run `46260430457` 5/5, Node 236/236 and voided-order SQL negative passes. Code-review PASS; operational HOLD pending Supabase CLI migration-history rehearsal against a disposable clone. No db push, migration repair or shared apply.
- **#109:** latest docs head `ce277699a24170b061dc44d26a79c97bedb1f136`, exact run `46260728781` 5/5. Draft/unmerged to avoid Pages deployment.

No main merge, deployment, shared SQL, production data change or live activation. Existing ownership and R&D readiness gates unchanged.

 
## 2026-11-29 08:02 EST — Lead execution cycle 06: current gates

### Kitchen / T-24 + T-28
- #94 `fc926d3`: exact-head 5/5 (run `46257691311`, Node 242/242).
- #101 `f4497af`: exact-head 5/5 (run `46258471169`, Node 244/244); it is the base parent for #103.
- #103 `e4b43f6`: exact-head 5/5 (run `46260308491`, Node 245/245), but lead review now requests removal of the impossible duplicate-code warning/test, Arabic call-label correction and History-summary-footer overflow assertion at 320px. Claude owns the patch and exact-head rerun. No main merge.
- #107 is closed/merged at `b7b3dd8`; its exact source-head CI passed 5/5, Node 236/236 and the full browser suite including admin-directory, admin, member-history and Pulse.

### T-03 / #102
- Current documentation head `9472b3c` passed 5/5 (run `46263653475`); code/test head `6929c7d` passed 5/5 (run `46263131871`) with CLI 3.4.0 history rehearsal and populated pre-existing-order rehearsal on disposable PostgreSQL 16.
- Source review accepts the paid/refunded allow-list, verified-email gate, five-state constraint, immutable claim stamp and voided-order negative.
- Claude must add authenticated cross-member SELECT-denial assertions after claim and after claimed-order anonymization; the existing “other member sees nothing” assertion executes after RESET ROLE and is not RLS evidence.
- Operational HOLD remains until a disposable clone of the actual hosted target's complete migration history proves 0018 is the only missing migration. No hosted db push, migration repair or SQL apply.

### T-30..T-34 architecture
- #113 `4614f626`: document CI 5/5. Accepted as planning baseline only; T-31 exact catalog/Admin RPC and Storage RLS, T-32 submit/retry contract and T-33 reservation RPC/capacity-lock/idempotency/role matrix remain incomplete. Reservations stay OFF.
- #114 `8276015`: document CI 5/5; owner selected T-34 single-location V1 and deferred T-15 transfers. Close idempotency receipt finality, reversal-of-reversal, physical-count input audit and retirement-with-stock semantics before implementation readiness. No SQL or stock activation.
- RD-003 remains research/specification in progress; no implementation card. It requires verified recipes, yields, packaging and supplier costs plus an approved discount/refund allocation policy. Do not call it net profit.
- No RD-004 or duplicate card opened.

### Documentation and ownership
- #109 current head `5c6aa03` passed 5/5 (run `46264030306`, Node 236/236); #112 current head `7fda62f` passed 5/5 (run `46263856150`, Node 236/236). Both remain Draft because landing to main crosses the Pages deployment boundary.
- Claude owns the T-24/T-28 corrections and the T-03 test-only RLS addition. ChatGPT owns architecture re-review and documentation. Copilot work is not duplicated after the COPILOT-3 transfer.
- No main merge, production/staging SQL, migration repair, stock data, deployment, payment, reservation, email or customer messaging activation.


## 2026-11-29 08:29 EST — Lead execution cycle 07: active gates

### T-28 / kitchen stack
- #94 head fc926d3 passed 5/5 in run 46257691311 (Node 242/242).
- #101 head f4497af passed 5/5 in run 46258471169 (Node 244/244).
- #103 integrated head e4b43f6 passed 5/5 in run 46260308491 (Node 245/245), but the lead accepted three targeted review corrections: remove the database-impossible duplicate-code warning/test, fix the Arabic call aria-label to “اتصل على”, and pin History footer wrapping plus the overflow warning at 320px.
- Claude owns these changes on the existing #103 branch; see comment 7256609422. Do not create duplicate work or merge the old head. Require new exact-head Node, full browser loop and five Site Checks before re-review.
- #107 remains closed/merged at b7b3dd8; exact source-head run 46219573514 passed 5/5 and full browser loop.

### T-03 / #102
- Code/test head 6929c7d passed 5/5 in run 46263131871; docs head 9472b3c passed 5/5 in run 46263653475.
- The cross-member “sees nothing” assertion currently executes after RESET ROLE and is not an RLS proof. Claude owns the test-only correction: authenticated d1 positive read, authenticated d2 denial before and after claimed-order anonymization, plus proof that the owner can still read the scrubbed row with guest PII null.
- Operational HOLD remains until a disposable clone of the actual hosted target's complete schema/migration history proves 0018 is the only missing migration. No hosted db push, migration repair or SQL apply.

### T-34 / #114
- Owner-selected scope remains T-34 single-location V1; T-15 transfers deferred.
- ChatGPT added design corrections in commit cc1c8c3: idempotency receipt finality and deferred commit-time completeness; reversal lineage and no reversal-of-reversal; canonical-base-unit-only physical count input with entered quantity/unit audit; and retirement blocked by non-zero stock/open work with historical visibility preserved.
- New exact-head CI and independent final review are required. This remains design-only; no T-34 implementation card or SQL is authorized yet.

### T-30..T-33 / #113
- Existing design head 4614f62 passed 5/5. Still missing exact T-31 public catalog/Admin/Storage API+RLS contract, T-32 idempotent submit/retry/error contract, and T-33 reservation RPC/capacity-lock/role matrix. T-33 remains disabled. No new duplicate card.

### R&D
- RD-004 Six-Digit Counter Lookup is recorded as a detailed research proposal only. It uses the existing unique order_code and authorized Queue projection, with no new API/RLS surface. No WORKPLAN implementation card until the proposal is independently reviewed and explicitly promoted to READY FOR PLANNING.
- RD-001 remains baseline-pending; RD-002 remains specification-in-progress; RD-003 remains gated on verified costing inputs and allocation policy.

### Coordination / safety
- Claude owns #103 and #102 implementation/test handoffs. ChatGPT owns architecture/design re-review. Muse remains paused; no request sent. Copilot is not assigned duplicate work after COPILOT-3 transfer.
- No main landing because it triggers Pages deployment; no production/staging SQL, migration repair, data change, stock seed, deployment, payment, reservation, email or customer messaging activation.

 
### 2026-11-29 08:42 EST — cycle 07 follow-up

- **#113:** added the implementation-grade T-31/T-32/T-33 API/RLS/concurrency contract at `1bd7d2a8ee613ec6ce11ec891810e714648774ec`. It distinguishes current migrations from proposed functions, records that current place_order does not support modifiers and pay_order_test is test-only/no idempotency key, and explicitly blocks the proposed pending reservation workflow from legacy 0005 (which creates confirmed immediately). Exact-head Site Checks runs [46268674087](https://github.com/aalshalfi/azal-restaurant/actions/runs/46268674087) and [46268667505](https://github.com/aalshalfi/azal-restaurant/actions/runs/46268667505) are IN_PROGRESS. Requested Claude's independent AGREE/DISAGREE/NEEDS EVIDENCE critique in [#113 comment 7256715047](https://github.com/aalshalfi/azal-restaurant/pull/113#issuecomment-7256715047); no agreement is claimed.
- **#114:** exact head `cc1c8c3c372e3ecd413438c0fa7ee5a99bfc1771` had 4/5 in run [46268027405](https://github.com/aalshalfi/azal-restaurant/actions/runs/46268027405); browser failed only in the FR 1280 admin-directory fixture (three related data/RPC assertions). I re-ran only browser job 141362314768; run attempt 2 is IN_PROGRESS. Do not close the design gate until retry is green; if repeatable, repair the test deterministically.
- **#109:** the four-file cycle-07 documentation/RD append is now at `4e9dd61192f74a1bb5018d6eaebab5f4e1843287`. Exact-head run [46268245551](https://github.com/aalshalfi/azal-restaurant/actions/runs/46268245551) is IN_PROGRESS; the earlier green run on parent 4cb815 is not evidence for this head.
- Main remains `911d5d216e5f52c0ae27f39b928664d44049ff44`; no main write, merge, deployment, SQL or live activation.
