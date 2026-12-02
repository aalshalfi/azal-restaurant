# AZAL Restaurant — Complete End-to-End Audit

**Site:** https://aalshalfi.github.io/azal-restaurant/ (closed pre-launch preview)
**Codebase:** github.com/aalshalfi/azal-restaurant, branch `main`, commit `c68c03b`
**Date:** Monday, December 1, 2026 (Toronto)
**Auditor:** Muse — inspection only. **Nothing was modified**: no code, no database, no settings, no deployments. All production interactions were read-only or used the site's own test mode and the project's designated test accounts.

## Method and evidence base

| Evidence | Coverage |
|---|---|
| Full static code audit | All 9 HTML pages, 26 JS files (~10,900 lines), 3 CSS files, 39 migration files (0002–0040), 6 Edge Functions, shared cores. Findings labelled VERIFIED (read in code, file:line) or INFERRED. Full volume: `code-audit.md` in the audit working folder. |
| Responsive measurement run | The published site rendered in a real Chromium at **14 viewport sizes × 6 pages = 84 loads, 0 errors, 0 cases of horizontal overflow**. Pixel measurements (header/footer/main/buttons/modals) extracted from the live DOM; 24 screenshots captured. Raw data: `measurements.json`. |
| Live role inspection | Kitchen (staff.html) and Management (admin.html) inspected read-only under the admin session on the published site, Dec 1 ~17:49 EST. |
| Journey tests | Staging (safe test project) with the project's test accounts: member sign-in and points card, guest checkout to the payment step, reservation form. Plus the same-day verified production walks executed under the requests channel (#17–#25): paid orders, kitchen accept→ready→hand-over, refunds, bookings, emails — cited per finding. |
| Prior audit delta | The Nov 30 audit (`AZAL-CUSTOMER-AND-ADMIN-EXPERIENCE-AUDIT.md`) was re-checked item by item; §B notes what has been fixed since. |

**Status key:** ✅ Working · 🟡 Partially working · 🔴 Broken · ❓ Untested in this audit

---

## A. Overall assessment

AZAL is a **genuinely functional pre-launch system with an unusually strong backend**, held back from launch by a short, specific list: live payments are refused *by the code itself* (not just by configuration), one written promise to customers (the founder bonus) is not implemented, the management "Today" numbers contradict the Reports numbers, and a handful of customer-facing polish defects survive. Nothing found suggests the architecture is wrong; everything found is fixable inside the current design.

### Scores

| Dimension | Score /100 | Basis |
|---|---|---|
| **Overall** | **79** | Weighted view of the rows below |
| Design | 82 | Disciplined brand system, consistent across 9 pages incl. 404; loses points for three competing desktop breakpoints, an admin table whose date columns collide, and internal wording leaking onto staff/customer screens |
| Functionality | 78 | Ordering, membership, bookings, email, refunds all work end-to-end in test mode; loses points for live payments (absent by construction), founder bonus (absent), Today/Reports contradiction |
| Mobile | 85 | Genuinely phone-designed: bottom sheets, 44×44px minimum targets, collapsed reservation form, zero overflow even at 320px; loses points for a ~6,900px-long menu page and stacked sticky bars |
| Desktop | 72 | Public pages scale well (hero H1 76px at 1920); the kitchen ignores desktop width (single column), and the admin orders table columns overlap at 1919px |
| Security | 84 | RLS on 38/38 tables, `security definer` + fixed `search_path` discipline, server-side re-validation of every money rule, idempotency everywhere it matters; loses points for the unimplemented session policy and single-secret cron functions |
| Performance | 80 | Static hosting, all 84 measured loads completed cleanly, lazy images, Arabic font subsetted by unicode-range; loses points for no bundling (26 hand-versioned files), a 3,461-line inline menu data file, and the 404 page loading the full checkout bundle. *Observed, not benchmarked with lab tooling.* |
| Usability | 80 | Every core journey was completed by a test user; loses points for guest checkout demanding a phone number the adopted design doesn't require, three different promised times shown for one order, and a standalone tracking page that doesn't live-update |

### The five findings that matter most

1. **🔴 Live payments are impossible without code changes.** The Stripe layer hard-refuses live mode in four places (`stripe-core.mjs:115, 144, 191, 194` — a live key gets HTTP 503, live webhook events get HTTP 400). "Activate Stripe" is a code + redeploy task, not a dashboard task. Compounding this, the Stripe *live* account itself is at 10% activation (verified Dec 1: business type "in progress" as sole proprietorship, everything else not started, no bank account). Both halves must be scheduled before Jan 1.
2. **🔴 The founder +30% points bonus is promised in the UI and implemented nowhere.** No migration contains the word "founder"; the earn formula is a flat 10 pts/$1. The member page tells the first 100 members the bonus "starts when Majlis points open in full at launch." At launch this becomes a broken written promise (launch-gate defect D1).
3. **🟡 Management "Today" contradicts Reports.** Today says "0 picked up" and "Collected sales $0.00" on a day when Orders History and the Daily Report both show 2 collected orders, gross $70.00, refunds $70.00, net $0.00 (report math itself verified exact: subtotal $61.95 + HST $8.05 = $70.00). A manager reading only Today would believe nothing was collected.
4. **🟡 The refund chain does not exist on production.** Migration 0034 is staging-only by the owner's ruling — but the "last step before launch" is therefore a schema migration + Edge Function + cron deployment, and its root-cause fix (the livemode guard, PR #160) was only merged today. It must be rehearsed end-to-end on staging *as a production rehearsal* before launch week.
5. **🟡 Infrastructure lives in documents, not code.** The two per-minute cron jobs (email sender, refund processor) are defined only in runbook markdown. A database rebuilt from the migrations alone silently loses email and refunds (D4).

### What has been fixed since the Nov 30 audit (verified)

Real menu with real photos (45 items, 42 photos) replaced the example menu and stock photography · customer order emails exist and arrive (confirmation, accepted, ready, cancellation) · table bookings are live with guest + restaurant emails · the tip was removed end-to-end · the Stripe checkout carries AZAL branding · password reset works end-to-end · the orders-history totals render correctly (see E-M7 for the remaining nuance) · the reservation form was redesigned to the owner-approved collapsed form · the footer now carries navigation, hours and phone.

---

## B. Page-by-page audit

### B1. Homepage — `index.html` ✅
**Does:** hero, featured dishes, story teaser, visit/hours, footer with nav + hours + phone.
**Works:** loads cleanly at every viewport; hero H1 scales 34px→76px; the "Open now · until 9:00 p.m." line is live from branch hours; footer (fixed since Nov 30) carries Menu/Story/Reserve/Majlis/Visit, hours and +1 (343) 999-6199.
**Broken:** nothing found.
**Missing:** no street address anywhere on the site (the address's published form is an owner input due Dec 5); no social links; no email contact shown.
**Improve:** when the address is released, add it with a directions link; the page is 2,647px tall at 320×568 — acceptable, but the featured-dishes section duplicates the menu page's first screen.

### B2. Menu — `menu.html` ✅ (the strongest page)
**Does:** search box ("Dish or ingredient"), sticky category rail (49px tall on mobile), 45 dishes in 7 sections with photos, prices, option dialogs (sizes/extras), cart drawer, checkout, in-menu tracking dialog.
**Works:** all 45 dishes orderable to completion (verified live Dec 1, orders 397336 staging / 258627 production guest); unavailable dishes disappear entirely (owner's rule, enforced server-side); test-mode banner is honest ("Test mode: pay with a test card; no real money moves"); when the kitchen is paused, a clear banner says so with the reopening time.
**Broken:** nothing functional. The page is very long on phones (~6,943px at 768×1024; similar order on mobile) — the category rail mitigates this.
**Missing:** no favourites/reorder shortcut on the menu itself (reorder exists in member history); no dietary/allergen tags.
**Improve:** the cart drawer is full-screen on mobile (390×844 measured) — fine — but the sticky category rail + sticky header + cart bar stack three fixed layers; check the cart bar never covers the last dish card's add button (not observed in this run; flagged for the kitchen-tablet check).

### B3. Dish dialog & cart & checkout — `script.js`, `checkout.js` 🟡
**Works:** option groups enforce required choices ("Size — Required · choose 1"); totals show subtotal, HST 13%, total once, pay button directly under (owner's adopted layout); points redemption is one tappable line in $10 steps; place_order re-validates everything server-side and is idempotent (request fingerprint, `0040:136`) — a double-tap cannot create two orders.
**Broken:** guest checkout **requires a mobile number** although the adopted guest design is name+email only (finding from #12, still open); the checkout copy **prints the test card numbers to the customer** (`checkout.js:242, 264`) — correct in test mode, dangerous if the mode flips without a copy pass (D12).
**Missing:** no saved payment method; no Apple Pay/Google Pay (Stripe live will bring them); no order-notes field prominence issue — notes exist and reach the kitchen.
**Improve:** remove the phone requirement for guests or make it optional; gate the test-card copy behind the same payments_mode flag that gates the test path.

### B4. Order tracking — `order.html` + in-menu dialog 🟡
**Works:** token link opens the order signed-out (verified Dec 1: "Copy link" → same order in a fresh tab); timeline shows placed/accepted/ready/picked-up times; item options are shown in the detail ("1× Chicken Mandi · Sliced Almonds · Half · $24.90", #23); partial-availability decisions happen on this page with per-item refunds (verified #9).
**Broken:** the standalone page does **not** live-update while open (the in-menu dialog does — verified Dec 1); timestamps render "1:57 p.m.." with a double full stop (known defect); across one order's life, three different promised times were observed (slot, accept-screen, tracking) — #11 finding, still open.
**Missing:** no handed-over email (by design — the journey ends on the page); no "call the restaurant" action on the tracking page despite the phone being public.
**Improve:** subscribe the standalone page to the same refresh the dialog uses; fix the time formatter once, centrally (it is re-implemented per module — F3.1).

### B5. Reservations — `reserve.html` ✅ (redesigned Dec 1)
**Does:** collapsed form — three rows (Guests / Day / Time, 342×76px each at 390px wide) opening bottom sheets; day sheet is a calendar month bounded by the 30-day window; Lunch/Dinner slot groups; guest confirmation + cancellation emails; cancel-by-code for guests; host view in Management.
**Works:** full cycle verified on production (#21: bookings Z2A6RXDJ, 8BKR4VGR; emails sent; host cancel built and merged as PR #156); all rules (dwell 60, step 30, lead 60, party ≤10, seats) enforced server-side in `reserve_table`/`azal_reservation_fits`.
**Broken:** nothing found in the flow. Client/server drift risks are structural (D9): the client hardcodes the 30-day window (`reserve.js:167`) and reads the slot step from a config file while the server treats both as settings — change a setting and the calendar silently disagrees.
**Missing:** no notes field on the booking form (a guest cannot say "high chair" or "quiet corner"); seat count is still the placeholder 50 (owner input pending); no reminder email timing control visible to the host.
**Improve:** read window/step from the server settings the availability call already returns; add an optional notes field (design-first rule applies).

### B6. Member page (Majlis) — `member.html` 🟡
**Does:** join/sign-in (password-first, email verification after), membership card with number, member-since date and Code 39 barcode, points card, order history with full detail and reorder, profile editing, marketing-consent toggles.
**Works:** the full loop verified repeatedly (register → order → points → history); points math verified to the point (424 → +323 on a $32.30 subtotal → −323 on refund, Dec 1); the points card shows balance, "10,000 more points to $10.00 off", and the founder note; consent toggles are per-channel (email/text) — CASL-correct.
**Broken:** the founder bonus the page promises is not implemented server-side (D1); the owner's requested session policy (remember-me choice, inactivity timeout, sign-out everywhere) is not implemented (D14) — a signed-in browser stays signed in.
**Missing vs. the big programs:** no points *history* view (balance only — a member cannot see a ledger of earns/reversals); no tier progress display beyond the founder mark; no saved cards/addresses; no referral or birthday mechanics (future, §F).
**Improve:** add a points-history list (the ledger exists — `points_ledger` — it is a display task); show the balance inside the profile panel as well as the Majlis page (raised by the owner Dec 1; he directed no change — recorded, not actioned).

### B7. Kitchen — `staff.html` 🟡 (see role audit §C3)
Measured/observed on the published site Dec 1: tabs Queue / Scheduled / History; pause banner with reason and remaining minutes; chime with a "Turn on sound" gate; History cards show code, status, time, items — **without item options** (order 754432 shows "1× Chicken Mandi" although the order carried Half + Sliced Almonds); the "Today's summary" panel shows internal wording: *"Today's summary is not available yet. It will appear after the reporting gate is completed."*

### B8. Management — `admin.html` 🟡 (see §C4)
Sidebar: Today, Orders, Bookings, Menu, Customers, Reports, More (~210px wide at 1919px). Orders is a table (CODE/STATUS/ITEMS/PLACED/READY BY/TOTAL); Reports figures are arithmetically exact; the Today header contradicts them (finding A3); PLACED and READY BY columns collide on Nov 30 rows at desktop width.

### B9. Story — `story.html` ✅
Brand story with region tabs and a stylised map. Works at all viewports; still no photography (Nov 30 finding V-5, unchanged) and a large empty area before "THE MAP" heading. Low priority for launch; it is the page a first-time visitor reads to decide whether the restaurant is real.

### B10. 404 — `404.html` ✅ with a waste note
On-brand ("This page isn't on the menu.") but loads the full customer bundle including `checkout.js` (F1.1 companion) — unnecessary weight and surface on an error page.

### B11. Languages — EN ✅ · FR ✅ · AR ✅ (with a governance note)
The string tables cover the full journey in EN/FR/AR including the kitchen, admin and reservation flows; Arabic renders RTL with a subsetted Amiri font loaded only for Arabic glyph ranges; plural rules are locale-correct (Arabic one/two/few/many implemented, `script.js:846`). The header toggle cycles languages on every page. **Governance note:** the owner directed English-only expansion on 2026-11-29 (existing FR/AR strings stay, untouched) — so new features may ship English-first and the FR/AR experience will drift behind unless each feature's strings are maintained. That is a policy consequence to accept consciously, not a defect found.

---

## C. Role-by-role audit

### C1. Guest ✅
Journey: visit → menu → dish with options → cart → guest checkout (name+email+phone) → test payment → confirmation with pickup time → token tracking → decision page if an item is unavailable. **Tested end-to-end Dec 1** (production order 754432: $33.50, emails at 13:53/13:57, kitchen-operated to hand-over). Guest points accrue as a pending claim on the email, claimable on verification, expiring in 90 days (`points_claims`, 0006/0018). Frictions: the phone requirement (B3); no handed-over email; the tracking page's manual refresh (B4).

### C2. Member 🟡
Everything in C1 plus: points earned automatically at hand-over (10/$1 pre-tax, verified to the point), redemption at checkout in exact $10 tiers, full order detail, reorder, reservation history, profile editing, per-channel consent. **Tested end-to-end Dec 1** (member #10064, orders 722304 + staging 397336). Gaps: founder bonus (D1), no points-history view, session policy (D14), account emails still ride Supabase's built-in sender at ~3/hour on a Supabase domain (F7.2) — a member who resets a password at a busy moment may wait; the custom-SMTP decision is the owner's.

### C3. Kitchen / branch staff 🟡
Sign-in via the member door with the branch orders account (order@) lands directly on the kitchen; the account is denied admin.html. Queue/Scheduled/History separation works; ASAP orders enter the queue on arrival, scheduled orders show their slot (0036, verified with order 909720); Accept offers 10/15/20/30/45-minute prep choices; Reject exists only pre-acceptance and demands a reason; after acceptance, cancellation is an admin act with reason + refund; partial unavailability proposes item removal with per-item refund and the customer decides (all verified live, #8/#9/#18). **Peak-hour assessment:** the flow is 2 taps for accept, 1 tap per subsequent state — good. Risks at peak: (1) History cards omit item options — a cook re-checking a handed-over order cannot see "Half, no almonds" (options *are* shown on live queue cards and in detail; the omission is in History rendering); (2) the chime cannot be verified from a cloud browser and the sound starts OFF behind a "Turn on sound" button — on a fresh tablet, the first order of the day can arrive silently (Part D of #18 remains unverifiable without the physical tablet); (3) the kitchen does not use desktop/tablet-landscape width — one column at 1919px — so a busy queue is a long scroll; (4) the paused state ("Paused until 12:00 a.m. · Equipment · 371 min left") is prominent — good — but its reason text ("Equipment") is terse for a relief cook.
Permissions: staff can only accept/reject/ready/hand-over for their own branch (`azal_staff_can_access` enforced inside the RPCs) — no points, no balances, no refunds. ✅ correct by design.

### C4. Manager / Administrator 🟡
Admin (info@) gets the full panel: Today, Orders (active + history + detail + cancel/refund with reason), Bookings (seat/no-show/cancel per the approved design), Menu (availability, prices), Customers (directory, contact on detail-open only, points adjust ±100,000 hard-capped server-side with reason + audit), Reports (daily figures, verified exact), Team & access (invites, roles, orders accounts), settings. **Authorization is server-side** (`azal_is_admin()` behind the `azal_admin_*` RPC family); client role checks are routing cosmetics — an unauthorized user cannot reach sensitive functions by URL alone. ✅
Defects: the Today/Reports contradiction (A3); terminology drift — the same state is "HANDED OVER" in the kitchen and "Picked up" in admin; "reporting gate" internal language on the kitchen summary panel; column collision in Orders History at desktop width; the orders-list $0.00 symptom from Nov 30 did **not** reproduce today and the code shows list and detail read the same `orders.total_cents` (D7) — most consistent with stale list state, the same family as the background-tab tracking lag (#11). It should be closed with a forced-refresh test, not assumed fixed.

### C5. What each permission allows (verified from code)
| Role | Can | Cannot |
|---|---|---|
| Guest | Order, pay, track by token, book/cancel own table by code, claim points after email verification | See any account data; redeem points |
| Member | All guest abilities + earn/redeem points, history, reorder, profile/consent editing | Act on others' orders; staff functions |
| Branch staff (orders account) | Accept/reject (pre-acceptance, with reason)/ready/hand-over for own branch; pause own branch; propose item removals | Points, balances, refunds, other branches, admin pages |
| Admin (info@) | Everything: orders, refunds, points adjust (capped, audited), menu, bookings, customers, team, settings | Exceed the ±100,000 points cap in one adjustment (server refuses); delete order history (no such function — by design) |

---

## D. Responsive design report

**Run:** published site, Chromium, 14 viewports × 6 pages (index, menu, story, reserve, member, order), 84/84 loads succeeded. **Horizontal overflow: none, on any page, at any width — including 320px.** Screenshots: 24 files in the audit folder (`shots/`), including `menu-390x844.png`, `reserve-390x844.png`, `member-390x844.png`, `staging-member-390.png`, `staging-reserve-calendar-390.png`.

### D1. Measured constants
| Element | Mobile (≤800px) | Desktop (≥801px) |
|---|---|---|
| Header height | **64px** | **84px** |
| Header buttons (menu, language, account, cart) | 44×44px ✅ touch minimum | 44×44px |
| Footer height | 129–193px by page | 185–226px |
| Body font | 16px | 16px |
| H1 (home) | 34px class scale | 76px at 1920×1080 |
| Reserve form rows | 342×76px at 390px wide — generous, thumb-first | centred sheet dialogs |
| Menu category rail | 49px sticky under header | — |
| Cart drawer | full-screen 390×844 | side drawer |
| Admin sidebar | — | ≈210px at 1919px (observed) |
| Kitchen board | single column (owner's rule: order area is the whole screen on mobile ✅) | **still single column at 1919px** ❌ wasted width |

### D2. Per-viewport results (page height in px, scroll depth)
| Viewport | Index | Menu | Reserve | Member |
|---|---|---|---|---|
| 320×568 | 2,647 | ~6,900 class | short form ✅ | 1,324 |
| 390×844 | 2,396 | long (7 sections) | short form ✅ | 1,241 |
| 768×1024 | — | 6,943 | — | — |
| 1024×768 | — | 5,158 | — | — |
| 1440×900 | — | 5,158 | — | — |
| 1920×1080 | 2,126 tall main | — | — | — |

(Full per-viewport table with header/footer/main bounds, fixed elements and CTA sizes: `measurements.json`.)

### D3. Findings
- **D-1 ✅ Mobile is designed, not shrunk.** Bottom sheets, collapsed forms, full-screen cart, 44px targets, no overflow at 320px — this is real phone design.
- **D-2 🟡 Three desktop breakpoints compete** — 801px (site), 960px (reserve), 1000px (components) (F2.1). Between 801–999px different parts of one page switch at different widths; nothing visibly breaks today, but every future component must choose a side.
- **D-3 🟡 Desktop space is underused where it matters most.** Public pages use it well; the kitchen — the screen that runs all day on a big display — stacks one column at 1919px, and the admin orders table's date columns collide at the same width. The two staff screens are the weakest desktop citizens.
- **D-4 ✅ Modals fit.** Dish dialog, checkout sheet, reserve sheets and the cart all stayed inside the viewport at 390×844 and 320×568 in the runs and screenshots.
- **D-5 🟡 Fixed-layer stack on the menu page:** sticky header (64) + sticky category rail (49) + cart bar — three layers compete for a 568px-tall screen (320×568). Usable, but the smallest phones lose ~20% of height to chrome before the first dish.
- **D-6 ❓ Tablet landscape kitchen** (1024×768) was measured for public pages only; the kitchen at tablet sizes needs the physical-device pass (with the chime test, #18 Part D).

---

## E. Bugs and risks register

Severity: **Critical** = blocks launch or breaks a promise · **High** = must fix before launch · **Medium** = fix in launch window · **Low** = polish/backlog.

### Critical
| ID | Issue | Page / location | Evidence | Recommended solution |
|---|---|---|---|---|
| E-C1 | Stripe integration hard-refuses live mode in 4 places; live keys alone break checkout (503) and webhooks (400) | `supabase/functions/_shared/stripe-core.mjs:115,144,191,194` | Code audit §6.2 VERIFIED | Deliberate code change + redeploy as the launch step, rehearsed on staging with the live account in test-clock mode where possible |
| E-C2 | Stripe live account activation 10% complete; business type set to sole proprietorship; no bank account; no business details | Stripe dashboard, acct_1UhIrARrcStWmpMh | Live check Dec 1 | Owner completes activation on the correct legal entity this week; do not leave to launch week |
| E-C3 | Founder +30% promised, not implemented — becomes a broken promise the day points "open in full" | UI `auth.js:342,313`; absent from all migrations | Code audit §8 VERIFIED; live member #10064 earned plain rate (323 not ~420) | Migration adding ×1.3 for member_number ≤ 10100 in the earn path **and** the guest-claim path, before Jan 1 |

### High
| ID | Issue | Page / location | Evidence | Recommended solution |
|---|---|---|---|---|
| E-H1 | Management Today contradicts Reports (0 picked up / $0.00 collected vs 2 collected / $70 gross) | admin.html Today vs Reports | Live inspection Dec 1 17:49 | Align Today's counters with the report definitions (decide whether refunded pickups count as picked up — they were) |
| E-H2 | Production refund chain absent (0034) — launch step is a migration + function + cron deployment, untested as a set on production | `supabase/production-applied.txt`; code audit §6.4 | VERIFIED | Rehearse the exact production sequence on staging; apply on the owner's word in launch week, then prove with one real refund |
| E-H3 | Cron schedules exist only in runbooks — a migration-only rebuild silently loses email + refunds | `docs/apply-0033.md:43`, `docs/apply-0034.md:30` | Code audit F4.4 VERIFIED | Move `cron.schedule` calls into a migration |
| E-H4 | Account emails (join/reset) ride Supabase's built-in sender (~3/hour, Supabase domain) | Supabase Auth config | #18 Part B; code audit F7.2 | Owner's custom-SMTP decision; without it, launch-day sign-up bursts will queue |
| E-H5 | Kitchen chime unverifiable remotely; sound defaults OFF behind a button — first order on a fresh tablet can be silent | staff.html; #18 Part D | Partially tested | Physical-tablet test before launch; consider defaulting sound ON after first user gesture |

### Medium
| ID | Issue | Page / location | Evidence | Recommended solution |
|---|---|---|---|---|
| E-M1 | Guest checkout requires a mobile number vs the adopted name+email guest design | `checkout.js` guest validation | #12 finding, still open | Make phone optional for guests (kitchen callback is the only real use — ask, don't require) |
| E-M2 | Server redeem config default includes a 5,000-pt/$5 tier the product rule forbids; UI hides it, API allows it | `0006:39` vs `checkout.js:98,128-135` | Code audit F8.1 VERIFIED (seed); live DB value ❓ | Read production `app_settings.redeem_tiers`; if it contains 5000:500, correct the setting |
| E-M3 | Three promised times for one order (slot vs accept vs tracking) | track/staff/checkout time logic | #11 finding | Single source: promised time computed once server-side, rendered everywhere |
| E-M4 | Standalone tracking page doesn't live-update; "p.m.." double full stop | `track.js`, `order.html` | #11 + Dec 1 walk | Same refresh subscription as the in-menu dialog; central time formatter |
| E-M5 | Kitchen History cards omit item options | staff.html History rendering | Live inspection Dec 1 (order 754432) | Render options in History cards as on queue cards |
| E-M6 | Admin Orders History date columns collide at desktop width | admin.html Orders table CSS | Live inspection Dec 1 (Nov 30 rows) | Column min-widths / stacked date format |
| E-M7 | Orders-list $0.00 symptom (Nov 30) — not reproduced Dec 1; code shows one source (`orders.total_cents`) for list and detail | `admin.js:115-139,271-278` | Code audit D7 INFERRED | Close with a forced-refresh/stale-state test; likely the background-tab staleness family |
| E-M8 | `staff_update_order` overload split (2-arg full / 3-arg reject-only) is a routing trap for future client edits | `staff.js:113-122`, 0006, `0028:56` | Code audit F4.3 VERIFIED | Rename the reject action into its own RPC at the next migration touching staff actions |
| E-M9 | Client booking window/step hardcoded while server treats them as settings | `reserve.js:167`, `reservation-config.js` vs 0005 | Code audit §10 VERIFIED | Return window/step in the availability response and render from it |
| E-M10 | Internal wording on user screens: "reporting gate" (kitchen summary), "Preview site" (footer), test card numbers in checkout copy | staff.html, footer, `checkout.js:242,264` | Live Dec 1 | Copy pass gated on launch mode; replace with real text or hide the panel until the summary exists |
| E-M11 | Session policy (remember-me, inactivity timeout, sign-out everywhere) not implemented | `auth.js` (absence) | Code audit F9.5 VERIFIED | Implement per the owner's 2026-11-27 directive, shorter staff sessions first |
| E-M12 | Staging order 131214 still open ("Paid. Waiting for the kitchen") — needs Claude's admin-cancel key or a signed-in session | Staging DB | Member-page screenshot Dec 1 | Cancel it; test data hygiene before staging is used for launch rehearsal |

### Low
| ID | Issue | Location |
|---|---|---|
| E-L1 | Dead code shipped: `pulse.js`, `order-email.js` loaded by no page; `RESTAURANT_INBOX` constant referenced nowhere (`email-templates.mjs:15`) | repo root |
| E-L2 | No build step; 26 files hand-versioned with `?v=` stamps per page — a missed stamp serves stale code | all HTML |
| E-L3 | Migration sequence has no 0011; the 0001 baseline lives outside `migrations/` | `supabase/` |
| E-L4 | `normalizePhone` implemented 3× client-side + 1× server-side; "America/Toronto" in 17 files — drift risk on any rule change | F3.1 |
| E-L5 | No client-side error telemetry — production JS errors are invisible until a user reports them | all JS |
| E-L6 | Kitchen terminology "HANDED OVER" vs admin "Picked up" for the same state | staff/admin strings |
| E-L7 | Story page: no photography, large empty area before the map | story.html |
| E-L8 | Three staging refund rows sit `failed` in the DB although Stripe refunded them — unreconciled records | staging `refund_requests` (#14) |
| E-L9 | Latent: the same `livemode !== false` pattern guards checkout/webhook objects (`stripe-core.mjs:144,191,194`) — works today; if Stripe omits the field there too, webhooks refuse everything (the #14 bug class) | stripe-core |
| E-L10 | 404 page loads the full bundle including checkout | 404.html |

---

## F. Missing features (to reach a complete professional platform)

**Launch-blocking:** live payments (E-C1/C2) · founder bonus (E-C3) · production refund chain (E-H2) · custom SMTP for account email (E-H4) · street address + directions on the site (owner input) · physical-tablet kitchen test incl. chime (E-H5).

**Professional standard (the gap to the chains):** points-history (ledger) view for members · saved payment methods and wallet pay (arrives with Stripe live) · delivery option (pickup-only today — a deliberate scope choice, listed for completeness) · multi-branch rollout tooling (branch model exists; one branch live) · menu dietary/allergen tagging · reservation notes field · abandoned-checkout recovery (Today already counts "2 unpaid checkouts never reached kitchen" — the data exists, no follow-up flow) · client error telemetry + uptime monitoring · a status/pause reason vocabulary for the kitchen ("Equipment" is the whole vocabulary today) · print or KDS-style ticket output for the kitchen line (the screen is the only ticket) · end-of-day cash/card reconciliation export beyond the daily report.

**Member-programme depth (Starbucks/Tim Hortons tier):** tier progress visualisation · targeted offers (the consent toggles exist; no offer engine behind them) · referral · birthday reward · points expiry policy tooling (currently no-expiry by owner's rule — a policy, not a gap).

---

## G. Prioritized roadmap

Effort = engineering time estimate, excluding owner decisions and external waits. Every item: staging first, tests = the repo's node suites + the named browser suite + a live check by a real test account (the standing QA rule).

### G1. Critical fixes (before Jan 1)
| # | Task | Files | Depends on | Effort | Testing | Risk | Acceptance |
|---|---|---|---|---|---|---|---|
| 1 | Founder ×1.3 in earn + guest-claim paths | new migration amending `staff_update_order` (0006 def) + claim path (0018) | Owner confirms launch-gate timing | 0.5–1 day | points suites; live staging order by a founder test member shows ×1.3 | Over-crediting if member_number range is wrong | Founder order of $10.00 subtotal credits exactly 130 pts; non-founder 100 |
| 2 | Stripe live enablement (code) | `_shared/stripe-core.mjs`, function env, `payments_mode` sequence | E-C2 activation; owner word | 1–2 days | full staging rehearsal with live-account test clocks; one real low-value order + refund at launch | The one-way latch (0022) — rehearsal must not trip production's latch | Real card order completes; webhook marks paid; refund returns; test path locked |
| 3 | Production refund chain (0034 + function + cron) | migration 0034, `stripe-refund`, cron schedule | #160 already merged ✅ | 0.5 day | staging rehearsal of the exact sequence; production proof refund | Cron secret mismatch = silent non-processing | A production refund records `succeeded` within ~1 minute |
| 4 | Cron schedules into migrations | new migration with both `cron.schedule` calls | — | 1 hour | fresh staging bootstrap test | Double-scheduling if runbooks also replayed | Rebuilt project sends email without manual steps |
| 5 | Stripe activation completion | Stripe dashboard (owner) | Legal-entity decision | Owner's time | — | Wrong entity type (sole prop.) is painful to change later | Stripe shows charges + payouts enabled |

### G2. Essential improvements (launch window)
| # | Task | Files | Effort | Acceptance |
|---|---|---|---|---|
| 6 | Today/Reports counter alignment | `admin-shell.js` / report RPC 0017 consumers | 0.5 day | Today and Reports agree on a day with a refunded pickup |
| 7 | Custom SMTP for Auth email | Supabase Auth settings (owner step) + sender domain | 0.5 day | Reset email arrives from azalrestaurant.com within a minute at >3/hour |
| 8 | Guest phone optional | `checkout.js` validation + `place_order` contract | 0.5 day | Guest completes checkout with name+email only |
| 9 | Redeem tiers DB check + correction | `app_settings.redeem_tiers` (production read, then owner-approved write) | 1 hour | Server tiers == the adopted 10,000-pt rule |
| 10 | Single promised-time source + formatter fix ("p.m..") | `track.js`, `staff.js`, `checkout.js`, server ready-by | 1 day | One order shows one promised time on all three screens |
| 11 | Tracking page live refresh | `track.js` / `order.html` | 0.5 day | Standalone page updates on accept without reload |
| 12 | Kitchen History options + tablet/chime physical test | `staff.js` rendering; device test | 0.5 day + device | History card shows "Half · Sliced Almonds"; chime heard from another room |
| 13 | Admin table column fix | `styles.css` admin table rules | 2 hours | Nov-30-style rows render without overlap at 1280–1920px |

### G3. Professional enhancements (January)
Points-history view (`member-history.js` + ledger read) · session policy implementation (`auth.js`) · kitchen multi-column board for ≥1200px (`staff.css` in styles.css) · breakpoint unification to one desktop threshold · reservation notes field (design-first) · test-card copy gated behind payments_mode · dead-code removal (`pulse.js`, `order-email.js`, RESTAURANT_INBOX) · reject-RPC rename (E-M8) · booking window/step read from server (E-M9) · error telemetry (lightweight beacon to a Supabase table).

### G4. Future features
Delivery · offer engine behind the consent toggles · referral/birthday mechanics · KDS print output · multi-branch admin rollout · abandoned-checkout recovery emails.

---

## H. Competitor comparison (summary)

| Dimension | AZAL today | Chain standard (Starbucks / Tim Hortons / McDonald's) | Verdict |
|---|---|---|---|
| Ordering speed | Menu → paid in ~5 screens, options enforced | Comparable | **At standard** |
| Membership core | Card + barcode, number, points, consent | Card + balance + **history** + tiers | One display feature behind |
| Points economics | 10/$1, $10 per 10,000 — simple, legible | Opaque, expiring, tiered | **Simpler than standard (a virtue)** |
| Kitchen | Web board, chime, pause, partial-availability negotiation with the customer | Dedicated KDS hardware + printers | Behind on hardware, **ahead on the partial-availability flow** (chains just cancel) |
| Management | Full web admin, exact reports | POS-integrated back office | At standard for a single site |
| Payments | Test mode; live refused by code | Live + wallets + saved cards | **The launch gap** |
| Mobile web | No overflow at 320px, sheet-based | App-first; mobile web often worse than AZAL's | **At or above standard** |
| Trust signals | No address yet, "Preview site" footer | Full location/hours/reviews | Behind until launch inputs land |

**Bottom line:** AZAL's engine room — ordering integrity, points math, booking rules, email honesty, refund idempotency — is built to a standard many live restaurants do not meet. Its gaps are not engineering depth; they are the launch list in §G1 plus a layer of staff-screen polish. Close G1 and this is a credible professional platform for a single restaurant, with a cleaner loyalty proposition than the chains it was compared against.

---

*Appendices (working papers, available on request): `code-audit.md` (full code/backend volume with file:line references), `measurements.json` (84-load responsive dataset), `shots/` (24 screenshots), `admin-kitchen-evidence.md` (live staff-screen inspection notes).*

---

## Addendum — corrections after ChatGPT's challenge review (2026-12-02)

Filed during the reviewers' debate (see `MUSE-REPLY.md`, 2026-12-02 entry). The original text above is unchanged; the corrections are:

1. **Overall score:** as originally published ("weighted view", no weights shown), 79 was **not reproducible**. Withdrawn as framed.
2. **Security: 84 → 78.** The RLS policies were inventoried for presence, not read line-by-line (the code audit's own F9.6); the score now prices that limit.
3. **Performance: 80 → UNSCORED.** "Observed, not benchmarked" cannot carry a number; pending Lighthouse/Web Vitals.
4. **Recomputed overall:** the six scored dimensions (82, 78, 85, 72, 78, 80) average **79.2 → 79** — the headline stands, now as a reproducible simple mean with performance excluded.
5. **Baseline note:** the audit baseline `c68c03b` already contains the merges of PR #160 (`92cedf6`) and PR #161 (`c5fe507`) — verified by `git merge-base --is-ancestor`. The evidence matrix for the five headline findings is in the debate entry.
