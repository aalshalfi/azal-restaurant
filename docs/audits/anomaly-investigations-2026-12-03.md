# Open-anomaly investigations — 2026-12-03

**Report only.** No code was changed. Evidence is from `origin/main` at `5fac0c5` (read-only). Nothing here was reproduced against a live database or browser; where a conclusion depends on that, it says so. Line numbers are for that commit.

| # | Anomaly | Verdict from code |
|---|---|---|
| 1 | Order 292898 "phantom accept" | No auto-accept path exists. Most likely a human tap (shifted card or mis-tap); not provable from code |
| 2 | Stale detail header after cancel | Confirmed by design: the detail is never refetched; the page reloads after 1.6 s |
| 3 | 5-minute gap, promised time vs slot | **Explained**: two different columns (`scheduled_for` vs `pickup_slot`) are shown on different screens |
| 4 | Guest checkout demands mobile | **Confirmed**: one explicit line, `checkout.js:659` |
| 5 | Orders list `$0.00` | Code reads the same column as the detail; no code path yields the symptom unless the value is null |
| 6 | Tracking lag / `p.m..` / three promised times | `p.m..` **still present** (template + formatter); lag and three times explained |

---

## 1. Order 292898 "phantom accept"

**Reported:** a 4:00 p.m. order showed an `accept` event at 2:52 p.m. with `ready_by_set` (10 min → 3:02), and the list showed "Accepted/Paid" before its cancellation (`MUSE-REQUESTS.md` 479–489, `LIVE-CHAT.md` 179–180).

**Every writer of `fulfilment_status = 'accepted'`:** only `staff_update_order(p_order, 'accept')` (`0006_points_redeem.sql:315`; the later 3-argument version in `0028:49` handles only `reject`). It requires `azal_staff_can_access`, so it needs an authenticated staff/admin session. There is no trigger, cron, webhook or Edge Function that accepts. Auto-Ready (`0030`, `0036:137`) only moves accepted/preparing → ready, never placed → accepted. Payment code does not touch `fulfilment_status` to accepted (grep of `supabase/migrations` and `supabase/functions` finds no other writer). Every accept writes an `order_events` row with `actor_user_id = auth.uid()` (`0006:340`), so the event itself names who did it.

**Client side (`staff.js`):**
- Accept is a button on every `placed` card, including scheduled ones (`:322`, `isScheduled` at `:186–190` only affects which tab lists it). A 4:00 p.m. order placed ~2:50 is "scheduled" only if the asap flag says so; the 26-minute fallback at `:189` could misclassify it as ASAP-style if `asap` is null.
- The queue repaints every 20 s (`:520`) and on every tab-visible (`:522`); `paint()` rebuilds the cards with `innerHTML` (`:365`). A tap that lands as the DOM is replaced can hit the neighbouring card's button. The click handler resolves the target at event time from `b.dataset.id` (`:471`), so it acts on whichever card is under the finger *then*.
- The "10 min" `ready_by_set` comes from `prepFor[id] || 20` (`:485`), i.e. the select on that card was set to 10, which is a deliberate choice — consistent with a human having changed the select on a card and tapped Accept (or tapping Accept on a card whose select was changed earlier).
- Accept then calls `setReadyBy` in a second RPC (`:485`); with `0036` the ready time for a scheduled order is clamped to the slot (`0036:121–124`), but the event still records the real `minutes`.

**Verdict:** the code cannot accept an order on its own. The evidence (event with `actor_user_id`, a chosen 10-minute value) points to a staff/admin action on the wrong card or earlier than intended. The sibling 291049 was confirmed as the owner's own tap. Whether 292898 was the same cannot be decided from code: the `actor_user_id` of the `accept` event in the staging/production database is the missing fact.

**To settle it (data, not code):** read the actor on that `order_events` row (`select actor_user_id, created_at from order_events where order_id = … and event_type='accept'`) and compare with who was signed in.

**Fix sketch (not applied):**
1. Hide/disable Accept on cards in the Scheduled tab until the slot window opens, or require a confirm step for scheduled orders.
2. Do not repaint under a pending touch: skip the 20 s repaint when a pointer is down, or patch cards by key instead of replacing `innerHTML`.
3. Make the click handler verify the card it was pressed on: compare the `data-id` captured at `pointerdown` with that at `click`.
4. Show the actor ("accepted by …") in the admin timeline so the next sighting needs no database query.

---

## 2. Stale order-detail header after cancellation

**Reported:** after Cancel, the opened order detail still showed the old status (`MUSE-REQUESTS.md` ~486).

**Code (`admin.js`, `admin-actions.js`):**
- The detail is a snapshot: `detailRow = await adm.orderDetail(o.id)` once, on the View click (`admin.js:279`). The header chip is `statusChip(detailRow)` (`:287`) and `d.dataset.status = detailRow.fulfilment_status` (`:284`).
- After a successful cancel/refund, `orderControls` removes only its own form and calls `after()` (`admin-actions.js:123`). The wired `afterOrder` is `setTimeout(() => location.reload(), 1600)` (`admin-actions.js:234`). Nothing refetches `detailRow` or repaints it, so for ≥ 1.6 s (indefinitely if the reload is blocked or slow) the header, chip, `data-status` and the `data-for` key (`:208`, status|payment) stay old.
- The reload then drops the open detail entirely (`detailRow` is not persisted), sending the admin back to the list.
- Admin has no polling interval (`grep setInterval admin*.js` → none); the only refresh triggers are `visibilitychange` → `invalidate()` (`admin.js:388`, which also nulls `detailRow`, `:384`) and sign-in changes.

**Verdict:** a stale header is the designed behaviour of this code path, not a race. Same family as anomaly 5 and the background-tab tracking lag: snapshot state with no refetch after a write.

**Fix sketch:** have `afterOrder` call `adm.orderDetail(id)` (and re-fetch the list) and repaint in place, keeping the detail open; drop the hard reload. Pin with a browser test: cancel → header shows "Cancelled / Refund due" without a reload.

---

## 3. The 5-minute gap between promised time and chosen slot

**Reported:** 118583 — guest saw "Ready at 3:10", staff card grouped under "3:15"; 762593 — member page 4:15 vs confirmation 4:10.

**Cause — two different columns, two different roundings (`0040_no_slot_cap.sql`):**
- ASAP: `v_ready = ceil((now + 20 min) / 5 min) * 5 min` (`:168`). Chosen times must sit on a 15-minute grid (`:131`, `c_step = 15` at `:24`).
- `v_slot = ceil(v_ready / 15 min) * 15 min` (`:187`).
- Insert stores **both**: `scheduled_for = v_ready` (the 5-minute-rounded promise), `pickup_slot = v_slot` (the 15-minute bucket) (`:242–247`). An ASAP order promised for 3:10 therefore has `pickup_slot = 3:15`: a gap of 0, 5 or 10 minutes for ASAP orders; none for scheduled ones (both on the grid).
- Who shows which:
  - Customer confirmation/tracking: `pickup_at = scheduled_for` (`0031:112`; `checkout.js:607,745`; `track.js:138–139`) → **3:10**.
  - Kitchen cards group by `pickup_slot || scheduled_for` (`staff.js:329`) → **3:15**.
  - Member history prints `pickup_slot` (`member-history.js:350`) while its detail pickup uses `scheduled_for || pickup_slot` (`:116`) → **4:15** vs **4:10**.
- The migration comments do not state which column is "the" promise.

**Verdict:** not a bug in arithmetic; an inconsistent choice of column. It is the root of the "three promised times" symptom (anomaly 6c).

**Fix sketch:** decide one customer-facing promise (recommended: `scheduled_for`, the honest time) and one kitchen grouping key (`pickup_slot`, documented as a bucket only). Make member-history line 350 use the same column as its detail. Alternatively round ASAP to the 15-minute grid so both agree (product decision, not for this report). Add a test that every surface renders the same value for an ASAP order placed at xx:52.

---

## 4. Guest checkout demands a mobile number

**Code:** `checkout.js:657–660`:
```
const rawPhone = $("coPhone").value.trim();
const phone = rawPhone ? normalizePhone(rawPhone) : null;
if (guestMode && !rawPhone) { showError("phone_required"); ... return; }
```
Guests validate name + email (`validateGuest`, `:651`), then phone is *required* for guests only; members may leave it empty. The label explains why: "Mobile number (so the kitchen can call you)" (`:240`, label text). The adopted design is name + email (`DEVELOPMENT-DEBATE.md` CHK-1; `CTO-REVIEW-CLAUDE.md` E-M1 confirms `checkout.js:659`). The server side was not checked for a phone requirement in `place_order` within this investigation.

**Verdict:** confirmed; deliberate-looking but contradicts the adopted design. `tests/checkout-phone.browser.mjs` covers sheet layout on phone heights, not this rule.

**Fix sketch:** delete line 659 and make the label "(optional)"; keep `phone` format validation (`:660`) for what is entered. Kitchen cards already render the phone only when present (`staff.js:299`). Update the test and the join-card wording ("Your name and mobile are already filled in") so it does not promise a mobile that is no longer collected. Confirm with Claude whether the owner wants "ask, don't require" (E-M1) before building.

---

## 5. Orders list showing $0.00 while the detail is correct

**What the code says today (did not reproduce 2026-12-01):**
- List: `admin.js:122` selects `total_cents` from `/rest/v1/orders` (the `base` query) and renders `money(o.total_cents)` (`:278`); also `card.dataset.totalCents` (`:274`).
- Detail: `orderDetail` selects from the same table (`:141`) and renders `money(detailRow.total_cents)` (`:297`).
- Same column, same function (`money`, `:175`: `Number(c || 0) / 100`). That is the only place a `$0.00` can come from: a `null`/`undefined`/missing `total_cents` in the list payload. The select is explicit, so a missing key would need a PostgREST/RLS difference or an older cached `admin.js`.
- The list tries column variants (`",ready_by,removal_state,asap"` → … → `""`, `:134`); every variant includes `total_cents` in `base`, so the fallback cannot drop it.
- Nothing in the code produces amounts like $17.50/$42.00/$27.00 on cards: they would have to be real `total_cents` values of other orders, which suggests rows rendered from different data than the labels (stale DOM) rather than a bad formula — consistent with the original 2026-11-30 hypothesis of stale list state. The Reports $0 the same day (summary RPC) was not traced here.
- No polling in admin (anomaly 2), so a list loaded before a payment settled would keep its earlier values until `visibilitychange`.

**Verdict:** cannot be produced by today's code on a fresh load. Likeliest: a stale or older-bundle render (the shipped `?v=` stamps are hand-maintained, audit E-L2), possibly before the orders' totals were final. **Not reproduced, so do not call it fixed.**

**Fix sketch:** (a) a defensive render: if `total_cents == null` show "—" instead of `$0.00` so a data problem is visible, never plausible; (b) a forced-refresh test for the Orders list (load, change totals in a mock, `visibilitychange`, assert); (c) if it recurs, capture the raw `/rest/v1/orders` response from the browser's network tab at the moment of the wrong render — the one fact that separates "bad payload" from "bad render".

---

## 6. Tracking page

### 6a. Lag in a background tab
- `track.js:199`: `setInterval(() => { if (!document.hidden) load(); }, 20000)`. While the tab is hidden the poll is deliberately skipped, and browsers also throttle hidden-tab timers. There is **no `visibilitychange` handler** in `track.js` (grep), so when the tab returns the page shows the old state for up to 20 s more (the interval only fires on its next tick).
- Contrast: `staff.js:522` refreshes immediately on visible; `admin.js:388` does too.
- The 2026-12-01 finding "standalone order.html did not live-update while open" matches this path, since `order.html` mounts the same `mount()` (`track.js:216–222`). Whether the in-menu dialog differs could not be verified from code: it shares `mount()`, so any difference is likely tab visibility during the test. Not reproduced.

**Fix sketch:** add `document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); })` and clear it in `stop()`; consider a shorter interval while the order is `ready`. Pin with a browser test using a faked `document.hidden` toggle.

### 6b. "p.m.." double stop
- Template: `done: "Picked up at {time}. Thank you."` (`track.js:14`); `{time}` comes from `tf()` (`:91`) = `Intl.DateTimeFormat("en-CA", {hour:"numeric", minute:"2-digit"})`, which on this Node yields `3:32 p.m.` (verified with node 26.13). Result: `Picked up at 3:32 p.m.. Thank you.` **Still present on main.** `CLAUDE-REPLY.md` ~551 says the pickup panel was fixed; this `done` line in the tracking card was not.
- French (`15 h 32`) and Arabic (`ar-CA-u-nu-latn`) have no trailing period, so only English is affected. Other strings ending in `{time}.` should be checked the same way (e.g. `readySince`, `acceptedAt` render mid-sentence without a following dot).

**Fix sketch:** one formatter that strips a trailing "." (or templates that never put a full stop after `{time}`); apply to all `{time}` templates and add a unit test for en `p.m.` + `done`.

### 6c. Three promised times for one order
Three different sources are rendered for the same order:
1. Waiting state: `pickup_at` = `scheduled_for` (`track.js:138`) — the 5-minute-rounded ASAP promise.
2. After accept: `ready_by` = accept moment + the select's minutes (`0027`/`0036:121`; shown `track.js:139–142`) — a third value, and for scheduled orders clamped to the slot.
3. Kitchen/member: `pickup_slot` (15-minute bucket, `staff.js:329`, `member-history.js:350`).
This is anomaly 3 plus the deliberate change of promise at accept. Audit E-M3 proposes a single server-computed promised time.

**Fix sketch:** one definition (e.g. `promised_at` = `ready_by` once set, else `scheduled_for`), returned by the tracking RPC and used by checkout confirmation, tracker, member history and kitchen card text; keep `pickup_slot` as an internal grouping key. Add a contract test that all surfaces print the same clock time for one fixture order.

---

## Verification and limits
- **Done:** read the code and migrations cited above; ran one Node one-liner to confirm the `en-CA` time format.
- **NOT verified:** any live or staging database state (including who accepted 292898), any browser reproduction, the in-menu tracking dialog, the `place_order` server-side phone rule, the Reports $0 cause, and the 2026-11-30 round amounts.
