# A8 leftovers — coverage check against current main (2026-12-05)

Read-only. Main at `8324b83`. No code, test, config or request was changed or filed.

**Scope note (read first).** The label "A8" is not defined anywhere in the repo or in `docs/audit-2026-12-01/` (the only hit is an unrelated test ID in `docs/p3-test-design.md`). The owner chose this scope: **both** (a) every open item in the Feature map of `DEVELOPMENT-DEBATE.md` (STF/MEN/CHK/PAY/TRK/RES/MB/KIT/ADM/EML/LNG/PLT/SEC/FIN IDs, CHK-1 among them) and (b) the audit-register and roadmap items in `FULL-AUDIT.md` (E, F, G) and `CTO-REVIEW-CLAUDE.md`. Items in both lists are one row.

**Status key.** COVERED = settled by a request, PR or current code. **COVERED (spec only)** = a numbered request or owner decision specifies it, but current code on main does not implement it (the Muse "Check" lines of #28–#52 record that builds had not landed). STILL OPEN = nothing settles it; the code state proves it. OBSOLETE = overtaken by an owner decision. UNVERIFIABLE = needs a source outside the repo.

**Method / NOT verified.** Evidence comes from reading current files and `MUSE-REQUESTS.md`, using three read-only search passes; I re-checked the cells that drive the ranking (MB-1, MB-3, CHK-1, KIT-3, TRK-1, PLT-2). NOT verified: anything live (production/staging database, Stripe dashboard, deployed Supabase settings), any browser behaviour, any test run.

| ID | Item (short quote) | Status | Evidence |
|---|---|---|---|
| STF-1 | "No street address or directions" | STILL OPEN | No address in `index.html`/`story.html`; `DEVELOPMENT-DEBATE.md:28` waits on the owner's address. Owner input. |
| STF-2 / E-L7 | "Story page has no photography" | STILL OPEN | `story.html` has a banner only; no request or decision picks photography vs. illustration. |
| MEN-1 | "no favourites, no dietary/allergen tags" | OBSOLETE (allergen part); favourites STILL OPEN | D7 (allergy flagging) cancelled by the owner 2026-12-05 (`MUSE-REQUESTS.md` ~1950): allergies stay in the order note. No favourites feature and no request (roadmap). |
| MEN-2 | "3 dishes with no photo" | COVERED | No-photo placeholder card renders (`script.js:586,606`). Real photos are an owner step. |
| CHK-1 / E-M1 | "Guest checkout requires a mobile number" | STILL OPEN | `checkout.js:659`: `if (guestMode && !rawPhone) { showError("phone_required") … }`. Debate only says remove it "if the owner's decision is name+email only" (`DEVELOPMENT-DEBATE.md:4702`); no owner decision or request found. |
| CHK-2 / E-M10 | "Test-card numbers printed in checkout copy" | STILL OPEN | `checkout.js:242,264` print the test card numbers; `checkout.js:505` selects Stripe copy by mode but the test copy is not gated. |
| CHK-3 | "points visibility before checkout, 10,000 minimum" | COVERED (spec only) | Held for owner (`DEVELOPMENT-DEBATE.md:38`); #45 adds a points line on sign-in (spec). Checkout enforces 10,000 steps (`checkout.js:98,129`). Pre-checkout visibility undecided. |
| PAY-1 / E-C1 | "Live enablement is a code change, not a key swap" | COVERED (refusal); enablement COVERED (spec only) | Live-mode refusals present and tested (`supabase/functions/_shared/stripe-core.mjs:115,144,191,194`, PR #128). First-live-week watcher and rollback still named open in the debate (`:41`). |
| E-C2 | "Stripe activation 10%, sole proprietorship" | UNVERIFIABLE | Stripe dashboard state. Settled by an owner/Muse dashboard check. |
| PAY-2 | "End-of-day tie-out card" | COVERED (spec only) | Specified (`DEVELOPMENT-DEBATE.md:42`); no such card in `admin.js`. |
| TRK-1 / E-M3 | "Three promised times; 'p.m..'" | STILL OPEN | Tracking uses `ready_by` when cooking, else the slot (`track.js:113,141`); same column-split family as PR #178. `oneDot()` exists only in `script.js:843` (pickup note), not in `track.js`. Not reproduced in a browser. |
| TRK-2 / E-M4 | "Tracking page does not live-update" | COVERED | Polls every 20 s while visible (`track.js:199`). |
| TRK-3 | "Resilience to sleeping tabs" | COVERED (spec only) | Design recorded (`DEVELOPMENT-DEBATE.md:49-50`); no visibility-resume handler in `track.js`. |
| RES-1 / E-M9 / RES-3 | "Client hardcodes 30-day window and slot step" | COVERED (spec only) | RES-3 design adopted; `reserve.js:167-169` still `windowDays = 30` and local step. See PR #192 for the order-slot analogue. |
| RES-2 | "No notes field; seat count placeholder 50" | STILL OPEN | No notes field in `reserve.js`; seat count 50 is still an owner input. |
| MB-1 / E-C3 | "Founder +30% promised, unimplemented" | STILL OPEN | No migration mentions founder earning (`grep -i founder supabase/migrations` empty); `auth.js:342` only labels founder numbers. No request implements it. |
| MB-2 | "points history in customer language" | COVERED | #47 basis; `member-history.js:132-152` renders customer-language points history. |
| MB-3 / E-M2 | "5,000-pt tier in server default" | COVERED | `0007_points_increments.sql:29-43` sets the 10000:1000 tier and trigger `app_settings_guard_redeem_tiers`; the CTO review refuted the claim. Live DB value not read. |
| MB-4 / E-M11 | "remember-me, inactivity timeout, sign-out everywhere" | COVERED (spec only) | #47; `auth.js` has none of these controls. |
| KIT-1 / E-H5 | "Tablet reality pack; chime defaults OFF" | COVERED (spec only) | Acceptance adopted (`DEVELOPMENT-DEBATE.md:4111-4123`); `staff.js:157` keeps sound state in memory; no last-synced/offline state. Real-tablet test not evidenced. |
| KIT-2 / E-M5 | "History cards omit item options" | COVERED | `staff.js:347-348` renders `optionsLine(i)`. |
| KIT-3 | "Board is one column at 1919px" | COVERED | Three-column board `staff.js:334-340`. |
| ADM-1 / E-H1 | "Today contradicts Reports" | COVERED (spec only) | ADM-5 acceptance adopted; `admin.js` still has client `summarise()/overview()` beside RPC `salesReport()` (`:24-35,55-62,88-95`). |
| ADM-2 / E-M6 | "Orders History date columns collide at desktop widths" | STILL OPEN | No request or fix located (`admin.js:258-263`). Not reproduced. |
| ADM-3 | "Admin-only per-day sequential counter" | STILL OPEN | Debate question (`:106`); only random `order_code` exists. |
| ADM-4 | "'Reporting gate' and other internal wording; 'Preview site'" | STILL OPEN | Footer still "Preview site" (`script.js:217`). |
| EML-1 / E-H4 | "Auth emails on built-in sender ~3/hour" | COVERED (spec only) | #40 specifies custom SMTP; production still built-in. Owner step. |
| EML-2 | "Failure alerting / dead-man's switch" | COVERED (spec only) | #34–#37; not built (`MUSE-REQUESTS.md:1224`). |
| EML-3 | "Resend free tier 100/day" | COVERED (spec only) | #37 records the owner's Pro-at-launch decision; account action, no code. |
| LNG-1 | "Every feature ships trilingual or FR/AR drifts" | OBSOLETE | LNG-3: English-only launch, switcher hidden (`DEVELOPMENT-DEBATE.md:4444`). |
| LNG-2 | "Accessibility is untested" | COVERED (spec only) | PR #180 is a limited scan, not a pass; `tests/a11y-fr.test.mjs` checks French labels only. |
| PLT-1 | "Pages deploys on any push to main; freeze; rollback" | COVERED (spec only) | #26–#29, PR #187, runbook drafts #175/#190; no promotion gate in `site-check.yml`. |
| PLT-2 / E-H3 | "Cron schedules only in runbooks" | STILL OPEN | No `cron.schedule` in `supabase/migrations`; calls only in `docs/apply-0033.md`, `apply-0034.md`. |
| PLT-3 | "Backup/restore asserted, never proven" | COVERED (spec only) | #30–#33; no export or rehearsal evidence. |
| PLT-4 / E-L5 | "No client-side error telemetry" | STILL OPEN | #34–#37 cover job alerts, not browser errors; no reporting code in client JS. |
| SEC-1 | "RLS inventoried, not line-read" | STILL OPEN | `tests/sql/` has behaviour tests but no policy-by-policy review or full negative RPC suite. |
| SEC-2 | "Retention for guest phones, tokens, audit logs…" | COVERED (spec only) | Financial 6 years then de-identify (Request #46, `MUSE-REQUESTS.md` ~1668; draft PR #191). No retention job; non-financial data undecided. |
| FIN-1 / E-L8 | "Staging refund rows Stripe paid but DB 'failed'" | UNVERIFIABLE | Needs staging `refund_requests` compared with Stripe. |
| FIN-2 | "Abandoned checkouts, no follow-up" | STILL OPEN | No recovery flow. Roadmap. |
| E-H2 | "Production refund chain 0034 absent" | COVERED (spec only) | `supabase/production-applied.txt:18`: staging only, last step by the owner's ruling. |
| E-M7 | "Orders-list $0.00 symptom" | STILL OPEN | Not reproduced Dec 1; the audit's stale-state test was never added. |
| E-M8 | "staff_update_order overload split" | COVERED (spec only) | Rename deferred (audit G3); 2- and 3-arg overloads remain (0004, 0012). |
| E-M12 | "Staging order 131214 still open" | UNVERIFIABLE | Staging DB state; read that order's status on staging. |
| E-L1 | "Dead code (pulse.js, order-email.js, RESTAURANT_INBOX)" | COVERED | PRs #169, #159. Files may still exist unloaded; removal not confirmed here. |
| E-L2 | "26 files hand-versioned ?v=" | COVERED | PRs #168, #171; `tests/asset-versions.test.mjs`. No build step. |
| E-L3 | "No 0011; baseline outside migrations/" | STILL OPEN | Unchanged; cosmetic. |
| E-L4 | "normalizePhone duplicated; Toronto in many files" | STILL OPEN | Copies remain (`auth.js`, `reserve.js`). |
| E-L6 | "HANDED OVER vs Picked up" | STILL OPEN | `staff.js:136-138` vs `track.js:14`. |
| E-L9 | "livemode !== false pattern" | COVERED | `stripe-core.mjs` and `tests/stripe-core.test.mjs`. |
| E-L10 | "404 loads the full bundle" | STILL OPEN | `404.html:15` still loads the shared customer scripts. |
| Saved payment methods | "No saved payment method" | OBSOLETE | #47: evidence-gated after launch. |
| KDS print output | "Screen is the only kitchen ticket" | COVERED (spec only) | #41, #52, research PR #189; nothing printed from code. |
| Points expiry | "No expiry policy" | COVERED | Owner's rule is no expiry. |
| Delivery, multi-branch tooling, tier progress, targeted offers, referral, birthday reward | audit §F/G4 | STILL OPEN | Roadmap; no request adopts them. Not launch items. |

## STILL OPEN, ranked by launch impact

1. **PLT-2 / E-H3 — cron into a migration.** Closing it: one migration with both `cron.schedule` calls, proven on a fresh staging bootstrap.
2. **MB-1 / E-C3 — Founder +30%.** Migration in earn and guest-claim paths plus boundary tests; owner confirms timing.
3. **CHK-1 — guest mobile required.** Owner ruling (optional/required), then a `checkout.js` and server-contract change.
4. **CHK-2 + ADM-4 — test-card copy and internal wording.** Copy pass gated on `payments_mode`.
5. **TRK-1 — one promised time and "p.m..".** One server-side source and one formatter (see PR #178, #192).
6. **STF-1 — address and directions.** Owner input first, then a small visit block.
7. **SEC-1 — RLS line-read and negative RPC suite.** Policy matrix plus tests; longest item.
8. **PLT-4 / E-L5 — browser error telemetry.** Owner picks a collector (privacy/spend), then a small client hook.
9. **ADM-2, E-M7, E-L6 — admin/kitchen display fixes.** Column widths, a stale-state test, one "picked up" label.
10. **RES-2, ADM-3, STF-2, FIN-2 — design-first.** Each needs a decision before building.
11. **E-L3, E-L4, E-L10 and roadmap items.** Low or post-launch.

Launch-critical items that are COVERED (spec only), such as #40 SMTP, #33 restore rehearsal, #34–#37 monitoring, E-H2 and ADM-1, are specified but unbuilt and are not in this list.
