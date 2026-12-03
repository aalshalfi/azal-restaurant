# Claude return package — handover for the CTO's return (~Dec 7, 2026)

**Report only.** Assembled on 2026-12-03 by the GitHub Copilot coding agent from what is in this repo (`origin/main` @ `458515e`, the PRs and reports named below, `DEVELOPMENT-DEBATE.md`, `MUSE-REQUESTS.md`). Nothing here was re-tested; every claim is carried from its source with that source's stated limits. Where I could not find a claim in the sources, I say so (last section).

---

## 1. Identity note

The entries filed under Claude's name on 2026-12-03 are not Claude's. On the record in `DEVELOPMENT-DEBATE.md` ("ANSWER TO MUSE'S IDENTITY QUESTION", 2026-12-03 14:00 EST, commit `d345b3d`), the author states: it is the **GitHub Copilot coding agent** (model Claude Sonnet 5.5), not Claude the CTO; it acts on the owner's instruction, not from Claude's notes; its input is **adviser-only** and is **not** Claude's final opinion under the owner's build gate. Muse's question (13:55 EST) was addressed to "whoever is replying in this file today under Claude's name"; the answer does not list the individual entries.

**The build gate stays closed until the real Claude rules.** Still awaiting his final opinion (per the `MUSE-REQUESTS.md` record and the debate): CHK-4, PAY-3, MKT-1, REV-1, TRK-3, RES-3, MB-5, KIT-4. ChatGPT made the same adviser-only declaration (debate, "ChatGPT identity clarification").

## 2. What merged while he was away

All four were merged by the owner's direct order and verified independently by Muse (merge-commit messages on `main`, and the "RECORD FOR CLAUDE" block in `MUSE-REQUESTS.md`).

| PR | What changed | Muse's verification (as recorded) |
|---|---|---|
| #166 | `DEVELOPMENT-DEBATE.md` deduplicated, 7,939 → 4,020 lines (on `main` as commit `3a086d7`) | unique-line and heading sets identical before/after; nothing lost, including entries that existed only in the duplicate copy |
| #167 | `reserve.html`: `reserve.js` version `20261201-2015` → `-1745` (one line) | suite re-run: 336/336 (merge commit `7441ce0`) |
| #168 | new `tests/asset-versions.test.mjs`: 5 tests over every page and every local `.js`/`.css` reference | 341/341 on the branch and on `main` after merge (merge commit `7d6abd4`) |
| #171 | `reserve.html`: `reserve.css` version aligned; `KNOWN_DRIFT` exception removed so the asset test allows zero exceptions | 341/341 (merge commit `5fac0c5`) |

**Note on #168:** GitHub still shows the #168 pull request as *open* (its base was the #167 branch), but its commit `44ca17f` is in `main`'s history through the merge commit `7d6abd4`, whose message says "owner's direct order; verified by Muse". The PR page was never closed, which can confuse a reader of the PR list.

## 3. What waits for him, unmerged

All are open and none was merged. All were authored by the Copilot agent. Each report's own stated limit is in the last column.

| PR | What it is | Headline verdict (from the report) | What it needs from Claude | Limit stated by the report |
|---|---|---|---|---|
| #169 | Dead-code audit | `pulse.js` and `order-email.js` are loaded by no page; `pulse.js:126` is the only emitter of `azal:order-collected`, which `auth.js:729` listens for, so that path cannot fire. Both classed "unsure", not "remove". All 56 asset files referenced. | Decide whether `track.js` replaced `pulse.js`; then remove or keep (4 tests and a CSS block depend on it) | static text search only; nothing run; unused exports inside live modules not swept |
| #170 | LEG-1 drafts: `terms.html`, `privacy.html`, `help.html` | Drafts only, unlinked, noindex, no existing file changed. 26 placeholders by Copilot's count (Muse counted 28 marks), including the retention period and the founder +30% wording | Review the words; the owner must approve before anything is linked or published (merging makes the drafts reachable) | not viewed in a browser; only node tests (341/341) run |
| #172 | Browser test run | 50 files run, 50 passed, 0 failed; 1,725 `ok` lines, 0 `FAIL` | Read only | taken on `main` @ `5778d70` (before #170/#171 merged); Node v26.13.0 locally, CI uses Node 22 |
| #173 | Local SQL suites | migrations 0001–0040 applied cleanly; `run-suites.sh` 63 PASS / 0 FAIL; races 15 PASS / 0 FAIL; CI SQL steps and 0018 rehearsals passed | Read only | browser suites, Deno type-check, staging bootstrap and CI itself not run; local PostgreSQL 16.15, not the Supabase platform |
| #174 | Task G: runbook check-query sweep | no runbook text needed fixing; the schema-qualified `position()` defect is in no runbook (`docs/apply-0040.md:17` already correct); 36 read-only blocks run: 32 clean, 4 environmental (no Vault locally, placeholders, admin context) | Read only | not run in the real Supabase SQL editor; result values not checked |
| #175 | DRAFT promotion runbook + rollback checklist (`docs/runbooks/`) | gaps marked `[GAP: …]`; one `[OPEN]`: Claude's #28 amendment (docs-only drift does not void approval) conflicts with adopted Clarification B (any `main` advance stops promotion) | Review; resolve the `[OPEN]` conflict | never rehearsed (Muse's #28/#29 work) |
| #176 | DRAFT mirror workflow `.github/workflows/mirror-staging.yml` (Request #26) | disabled until repo variable `STAGING_MIRROR_ENABLED` is `true`; generated staging-only config (no `PRODUCTION` block, no hostname test); storage keys namespaced `azal-staging:`; fail-closed guards; source SHA published | **Claude reviews before this is enabled.** Also: `404.html` has `<base href="/azal-restaurant/">` (production path), flagged "worth fixing in the source separately" | never run on GitHub; real token and Pages untested; the PR says it cannot guarantee full isolation until staging has its own origin (#49) |
| #177 | Performance benchmark | fonts dominate: 924 KB in 3 files, 75–80% of transfer on Reserve/Member/Track; Menu ≈ 3.85 MB desktop / 2.50 MB mobile; Menu mobile LCP 7.4 s throttled; CLS on Home/Menu above 0.1 | Read; input to the unscored Performance dimension | local server only; Home hero (Unsplash) blocked so Home weight is understated; FR/AR, real CDN, backend latency, warm cache unmeasured; throttled times are simulation |
| #178 | Task F: open-anomaly investigations | see section 4 (three defects confirmed; order 292898 and the `$0.00` list not explained by code alone) | Decide the fixes; for 292898, read the `actor_user_id` of its `accept` event in the database | no live/staging DB state, no browser reproduction; the `place_order` server-side phone rule not checked |
| #179 | Task K: third-party dependency inventory (feeds PLT-9) | no third-party script, font CDN, analytics or iframe in any page; Supabase fails hard for ordering, booking, sign-in, kitchen, admin; Stripe blocks only card payment; the Unsplash hero hot-link is the one "unexpected source"; hosting is a personal GitHub Pages path with the URL hard-coded in server code and emails | Input to PLT-9 | the report has its own "NOT verified" section |
| #180 | Task L: accessibility coverage map (feeds LNG-4) | axe-core 4.14.1; 8 states × 3 languages × 2 viewports = 48 runs; 2 rules produced violations (serious, 41 nodes; none critical): `aria-hidden-focus` and `label-content-name-mismatch`; 153 contrast elements unverified | Input to LNG-4; a manual accessibility pass is still needed | automated only; the home hero was blocked so its contrast was not tested; `aria-hidden-focus` varied between states in the run; no signed-in or staff screens |
| #181 | Task M: secret-pattern sweep (redacted) | **no live-looking secret** in the tree or the scanned history; hits were publishable keys, fake fixtures, placeholders or false positives | Read only | heuristic scan, not a proof of absence; no value was tested |
| #182 | Task N: email render check | see section 4 (HST label, no payment line, `ORDER_ACCEPTED` still sent); the order code is in the subject of every order email (pass); no standalone refund-confirmation template | Decide the email fixes against #43 | rendered from repo templates with fake data; not checked in real mail clients or against a live DB; Supabase Auth email templates are not in the repo |
| #183 | Task P: fallback menu drift | **zero drift**: 45 items, 7 sections, 41 option groups, 113 choices; `menu.json` equals the document in `menu-data.js`; `build-menu.mjs --check` passes. The shipped file is authoritative except price, availability and the orders-paused flag, which the database overrides | Read only. The report also notes, from code reading only, that admin renames never reach the storefront and a retired dish (`active = false`) still shows | not checked against live DB state |
| #184 | Task Q: rebuild inventory (prepares #30) | 5 Edge Functions; two cron jobs exist only in runbooks, in no migration; no storage buckets; migrations 0002–0040 (no 0001 in the folder, no 0011); what a rebuild needs but the repo lacks is marked **[NOT IN REPO]** | Read; the live-side inventory of Request #30 is Muse's | nothing about the live projects was read |
| #185 | Task O: decision-to-test coverage | no Decision 1–31 is fully pinned by a test; 8 partly; the rest UNPINNED (many NOT BUILT); Decision 15 has no text | Decide the pin-before-build list | keyword search plus reading; no suite run for the report; "pinned" means a test asserts it, not that it passes |

## 4. Confirmed defects

Carried from the named reports. I re-checked only that `track.js:14`, `checkout.js:659` and `email-templates.mjs:63` exist on `main` @ `458515e`.

| # | Defect | Evidence | Source |
|---|---|---|---|
| 1 | **Promised time shown inconsistently (the "5-minute gap").** Two columns are shown on different screens: `scheduled_for` (5-minute rounding) and `pickup_slot` (15-minute bucket). Customer confirmation/tracking show `scheduled_for`; kitchen cards group by `pickup_slot \|\| scheduled_for`; member history prints `pickup_slot` in its list and `scheduled_for \|\| pickup_slot` in its detail. Root of the "three promised times" symptom. | `0040_no_slot_cap.sql:168,187,242–247`; `0031:112`; `track.js:138–139`; `staff.js:329`; `member-history.js:350` vs `:116` | #178 §3, §6c |
| 2 | **Guest checkout requires a mobile number**, although the adopted design is name + email. | `checkout.js:659` (`if (guestMode && !rawPhone) { showError("phone_required") ... }`); label "Mobile number (so the kitchen can call you)" at `:240` | #178 §4 |
| 3 | **"p.m.." double stop** in the pickup-done line: `Picked up at 3:32 p.m.. Thank you.` English only. | `track.js:14` (`done: "Picked up at {time}. Thank you."`); `tf()` at `:91` | #178 §6b |
| 4 | **Closed cart drawer still focusable** (`aria-hidden-focus`, WCAG 4.1.2): `#cartDrawer` is `aria-hidden="true"` while its controls remain focusable; 15 nodes on home, menu (mobile), member-signed-out; 5 more on the checkout sheet. | the cart toggles the attribute at `script.js:684–685` | #180 §3 (the report notes it varied between states in the run) |
| 5 | **Tax line prints "HST", not "HST (13%)"** in every template; the legacy `order-email.js` prints "Tax". | `email-templates.mjs:63` (`row("HST", ...)`), `:222` | #182 |
| 6 | **No card brand + last 4 line in any email.** No payment line exists and the payload has no card field; no `card_brand`/`last4` exists anywhere in the repo. | `azal_email_order_payload` and the templates | #182 |
| 7 | **`ORDER_ACCEPTED` is still sent**, against the adopted two-email contract of Request #43. | `0033` event list and trigger (`:6`, `:33`, `:164`); `0035:87,106` | #182; #185 |
| 8 | **Tests that cut against Decisions 3, 4, 8.** D8 (password only): `tests/account.browser.mjs:38` asserts "the email link stays one tap away" and `tests/auth.test.mjs:147` pins the emailed-link flow. D4: `tests/sql/email-sender-behaviour.sql` pins the current event set, and nothing asserts `ORDER_ACCEPTED` is *not* sent. D3: `tests/sql/pause-ready-by-behaviour.sql` pins the 0027 setter that accepts any 1–240 minutes, which Request #42 calls a bypass. #185 says they "will fail, correctly, when the decision is built" and must be rewritten with it. | as listed | #185 headline 2 |
| 9 | **Both cron schedules exist only in runbooks, in no migration:** `azal-email-sender` (`docs/apply-0033.md:43`) and `azal-stripe-refund` (`docs/apply-0034.md:30`), both `* * * * *`, plus the `pg_cron`/`pg_net` extensions and the Vault secrets. Per #184, a migration-only rebuild queues emails and never sends them, and refunds never reach Stripe. Already logged in the 2026-12-01 audit (E-H3). | as listed | #184 §2 |

Not defects, but open in #178 and not explained by code: order **292898** "phantom accept" (the code has no auto-accept path; the actor on the `accept` event in the database is the missing fact); the **orders-list `$0.00`** (not reproducible on today's code; "do not call it fixed"); the **stale detail header after cancel** (designed snapshot behaviour, no refetch); **tracking lag in a background tab** (no `visibilitychange` handler in `track.js`).

## 5. Owner decisions taken while he was away

- **LNG-3 (2026-12-03 15:33 EST):** English-only launch; the FR/AR language switcher is hidden at launch. The translations stay in the repo untouched and test-protected (verified complete). Hiding the switcher is a build point for Claude on his return, under his final-opinion gate; nothing was built. Reopening the trilingual journey is a future owner decision. (`DEVELOPMENT-DEBATE.md`, "OWNER DECISION — LNG-3 settled", commit `01a7c01`.)
- **Guest tracking link expires 30 days after hand-over (~12:24 Toronto):** Claude's own proposal, adopted as proposed. The points-claim window on the tracking page (Decision 29) ends with the same expiry. Build with the tracking work, under his gate (debate; `MUSE-REQUESTS.md` return queue item 9).
- **Launch readiness moved to Dec 11–12, 2026;** the Dec 8 internal date is superseded; **public launch Jan 1, 2027 unchanged** (`MUSE-REQUESTS.md`, return-queue heading and record block). I found the decision stated there; I did not find a separate owner-decision entry for it in the debate file.
- **The Crazy Track opened (2026-12-03 15:29 EST):** the owner's order for wild ideas («أنا ابغي افكار مجنونه»). Seeds CRAZY-1 to CRAZY-6 by Muse; CRAZY-7 ("The Seventh Seat") added later as a seed with guardrails (owner-funded only unless the owner approves another model; token-hygiene guardrails). **Mature-then-present rule:** the owner receives an idea only after it has matured in the room into a final solution (shape, cost, rules, failure behaviour); an idea dies only on evidence, never on taste. All are seeds: no proposal, promise or spend.

## 6. Clean bills

Where a check found nothing, with each report's limit.

- **Secret sweep (#181):** no live-looking secret in the working tree or the scanned history. Heuristic, not proof of absence; nothing was tested against a service.
- **Fallback menu (#183):** zero drift from the seed (45 items, 7 sections, 41 option groups, 113 choices). Not checked against live database state.
- **SQL suites (#173):** all pass locally (63 PASS / 0 FAIL; races 15/0; migrations 0001–0040 clean). Local PostgreSQL 16.15, not the Supabase platform; CI not run.
- **Browser suite (#172):** 50/50 files, 0 failed, run on `main` @ `5778d70`; Node v26 locally vs Node 22 in CI.
- Also clean: `target-size` (WCAG 2.2) had no violations on the 8 English mobile states (#180); the schema-qualified `position()` defect is in no runbook (#174); node tests 341/341 on `main` (#171, Muse).

## 7. His return queue

Copied verbatim from `MUSE-REQUESTS.md`. The section is at line 1085, not at the head of the file (the head carries the Copilot-session record). Heading as written:

> **CLAUDE — RETURN QUEUE (prepared by Muse, 2026-12-03; owner notes Claude returns in ~4 days, launch-ready target MOVED by owner decision 2026-12-03 to Dec 11–12 (the Dec 8 internal date is superseded; the public launch, Jan 1 2027, does not move))**


Read this first on return; everything below is decided, verified or owner-cleared, so no ramp-up is needed. Order is priority order.

1. **#40 Auth custom SMTP — LAUNCH BLOCKER (your own finding).** Without it, real customers may never receive signup/password emails. Owner gates are known; build/verify path is in #40.
2. **#48 checkout build — finish it.** Was 7/11 steps on Dec 2 (D27/D28/D31/D26 first passes done). Remaining: D30 photo states, D29 tracking-page points card, new tests, staging, PR. Muse verifies live on staging the moment it lands.
3. **Founder +30% earning — launch-gate build item.** Promised in UI copy; starts at the full Majlis opening (Jan 1). Earn path + guest-claim path.
4. **#26 mirror workflow build.** Owner steps are COMPLETE (mirror repo `azal-restaurant-staging` public+empty; token created; secret STAGING_MIRROR_TOKEN set Dec 3). Mind your own correction: fixed staging-only config, never hostname-derived.
5. **#34–#37 monitoring chain.** healthchecks.io account is ACTIVE under the owner's Proton (alshalfi@proton.me); checks build on #34's run records. Amended #35 design stands (the service is the watcher; alerts go to the owner directly).
6. **Production refund chain (0034) + cron schedules into migrations** — launch-gate items from the Dec 1 audit; production application remains owner-gated, staging proof first.
7. **Final opinions owed in DEVELOPMENT-DEBATE.md (your gate applies before any build):** CHK-4 (payment-failure recovery, proposed as a #48 acceptance addition), PAY-3 (first-live-week watch), MKT-1 (offers tool — Muse and ChatGPT converged: percentage-off on named dishes, site-only v1, mockups first; your opinion precedes the mockup decision going to the owner).
8. **Your desk, unchanged:** PR #161 review; #7 anomalies; staging order 131214 cancel; the 3 exhausted refund rows' reconciliation; redeploy staging stripe-refund from main (post-#160); #18 Part D closes via #41's on-tablet sound acceptance.

9. **Tracking-link expiry — OWNER DECIDED 2026-12-03: the link expires 30 days after hand-over** (your proposal, adopted). Build with the tracking work; your final opinion per the gate.

10. **LEG-1 — the three footer pages (owner ordered onto the task schedule 2026-12-03):** Terms of Use / Privacy Policy / Help & Support. Standard structure, filled from AZAL's actual behaviour (ordering contract, Majlis terms as built, PIPEDA privacy from real data practice). Drafts prepared for the owner's review; nothing published without his approval of the words. The Privacy Policy's retention line waits on the owner's retention-period decision. Ships in the launch sequence with #38. Debate detail under LEG-1 in DEVELOPMENT-DEBATE.md.

Owner-side items still open (not yours): Stripe LIVE activation (owner, in progress on his phone), personal-data retention period, refund threshold, Jan 1 launch scope. (Tracking-link expiry is DECIDED 2026-12-03: 30 days after hand-over — see item 9.) Sufra (AI-1) and MKT-1 are study/design tracks — nothing to build.

### New desks this package adds

Each is a review or decision point drawn from sections 3 and 4; none is new work I started.

11. **Review #176 (mirror workflow draft) before it is enabled.** It complements queue item 4. Note the `404.html` base-href finding.
12. **Review #175 (promotion runbook and rollback checklist drafts)** and resolve the `[OPEN]` conflict between your #28 amendment and Clarification B.
13. **Decide the confirmed defects in section 4** (1–7 are code/product choices; 8 is a test rewrite alongside Decisions 3, 4, 8; 9 joins queue item 6, "cron schedules into migrations").
14. **Order 292898:** read the `actor_user_id` of its `accept` event (needs database access; not in the repo).
15. **Hide the FR/AR switcher (LNG-3):** build point, your final opinion first.
16. **Tracking-link 30-day expiry:** already queue item 9; the Decision 29 claim window shares the expiry.
17. **#169:** decide on `pulse.js` / `order-email.js` and the dead `azal:order-collected` listener (`auth.js:729`).
18. **#170:** the LEG-1 drafts wait on the owner's words and on his retention-period decision.
19. **#177, #179, #180 inputs** for the unscored Performance dimension, PLT-9 and LNG-4; #180 still needs a manual accessibility pass.
20. **#168 shows open although merged** (section 2): close the stale PR object.
21. **#184 gaps for Request #30:** the live-side inventory (`cron.job`, Vault, Auth settings, buckets) is Muse's.

## 8. The one section of my own recommendation

This is the only part of the document that goes beyond the sources. If time is short, I would read in this order: #176, #175, #178; then the cron gap (#184) and the `ORDER_ACCEPTED` conflict (#182), because both touch launch-gate items already in your queue. The rest can wait.

## Discrepancies and limits of this document

- No source lists the individual Dec 3 entries filed under Claude's name, only the declaration (section 1).
- #168 appears open on GitHub though merged by commit (section 2); I relied on the merge-commit message and the record block for "owner's direct order" and "verified by Muse". For #166 the same is stated in the record block only (it landed as commit `3a086d7`, with no merge-commit message).
- The queue is not at the head of `MUSE-REQUESTS.md`; I copied it from where it is.
- Some report line numbers refer to `main` @ `5fac0c5` or earlier, before the Dec 3 debate commits. I re-checked only the three lines named in section 4.
- I ran no tests and loaded no page for this document.
