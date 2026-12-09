# Decision-to-test coverage map (2026-12-03)

**Report only. No code or tests were changed.** Base: `origin/main` @ `458515e`. Scope: Owner Decisions 1–31 and Requests #41–#48 (`MUSE-REQUESTS.md`, `DEVELOPMENT-DEBATE.md`). `~/workspace/azal/owner-edit-notes` is not in this repo (searched; no file or reference found), so only in-repo text is used.

## Headline

1. **Most decisions from 2026-12-02 are not built yet, so no test can pin them.** Of the 31 numbered decisions, **none is fully pinned, 8 are partly pinned (D2, D7, D10, D11, D13, D20, D21, D31's arithmetic), and the rest are UNPINNED.** Many of those are NOT BUILT on `main`.
2. **Three existing tests pin the opposite of an adopted decision.** They will fail, correctly, when the decision is built, and must be rewritten with it:
   - D8 (password only, no email link): `tests/account.browser.mjs:38` asserts "the email link stays one tap away"; `tests/auth.test.mjs:147` pins the emailed-link flow.
   - D4 (two emails): `tests/sql/email-sender-behaviour.sql` pins the current event set; nothing asserts that `ORDER_ACCEPTED` is *not* sent, and `0035` still sends it.
   - D3 (capped extensions): `tests/sql/pause-ready-by-behaviour.sql` pins the 0027 setter that accepts any 1–240 minutes, which Request #42 itself calls a bypass.
3. **Highest-risk unpinned items are money and promise items:** the four locks on refunds (D20), append-only orders (D21), the points control (D31), the email contract (D4) and extension caps (D3).
4. **Decision 15 has no text** in either file (numbering jumps 14 → 16). Either an unrecorded decision or a numbering slip.

## Method and limits

Read the decision texts, then searched `tests/` (`*.test.mjs`, `*.browser.mjs`, `tests/sql/*.sql`) by keyword and read the matching lines; checked the source (`*.js`, `*.html`, `supabase/migrations/`) for whether each feature exists. This is **keyword matching plus reading, not execution**: no suite was run for this report, so "pinned" means "a test asserts it", not "passes today". A test that touches the topic without asserting the decided rule counts as UNPINNED. Decision texts are summarised; the wording in the two files governs.

Status words: **PARTLY** (part of the rule is asserted; the gap is named), **UNPINNED** (no test), **NOT BUILT** (feature absent from `main`, so UNPINNED is expected).

## Decisions 1–31

| # | Decision (short) | Status | Test(s) / note |
|---|---|---|---|
| 1 | Kitchen History + Queue shape (31-day cap, sales totals, options in detail) | UNPINNED, NOT BUILT as decided | `tests/staff.browser.mjs` pins today's queue only; no History tab or sales-totals code found |
| 2 | Kitchen can pause new orders; duration, countdown, who paused, auto-resume | PARTLY | `tests/sql/pause-ready-by-behaviour.sql` (server refuses orders while paused, resumes, who may pause); `tests/kitchen-service.browser.mjs`. "Who paused" is not in 0027 or `staff.html`: unpinned |
| 3 | Extensions +5/+10/+15, cap +30, after accept, before Ready | UNPINNED, NOT BUILT | no extension function in migrations; the old setter is pinned instead (headline 2) |
| 4 | Two order emails + exceptions only | UNPINNED, **not met** | `tests/sql/email-sender-behaviour.sql`, `tests/email-templates.test.mjs` pin confirmation/ready content; `ORDER_ACCEPTED` still sent (0035:87,106). See PR #182 |
| 5 | `order@` staff-only identity, confined at the server | UNPINNED, NOT BUILT | `tests/email-sender.test.mjs:57` checks only the From address |
| 6 | `info@` is an admin identity, no Majlis membership | UNPINNED | no classification or membership block found |
| 7 | One sign-in door, routing by role | PARTLY | `tests/admin.browser.mjs` ("one door, role-routed") pins admin landing; kitchen-direct-to-Queue not asserted |
| 8 | Password only; no email-link sign-in | UNPINNED, **contradicted** | `tests/account.browser.mjs:38`, `tests/auth.test.mjs:147` pin the link option; `auth.js`/`script.js` still ship it |
| 9 | Remove the "120 points — EXAMPLE" card; plain-words points rule | UNPINNED | no such card found in code, and no test of the plain-words line; cannot tell if removed or never present |
| 10 | Kitchen wake lock, default ON, truthful header status | PARTLY | `tests/kitchen-watch.browser.mjs:73-77` (sound on requests the lock; off releases it). Default-ON, header status, re-acquire, sign-out release: not asserted |
| 11 | New-order sound rings until accepted | PARTLY | `tests/kitchen-watch.browser.mjs`, `tests/kitchen-service.browser.mjs` (alarm for new orders; banner after 3 min). "Until accepted" stop rule unasserted |
| 12 | Sound details: two-tone, 4–5 s cadence, per-shift arming, test sound | UNPINNED | cadence, arming and stop-on-server-confirmation not asserted |
| 13 | Sold-out lasts the day, renews after Toronto midnight | PARTLY | `tests/live-sold-out.browser.mjs`, `tests/sql/menu-manager-behaviour.sql` pin `sold_out_until` (future = sold out, past = orderable). The Kitchen-owned midnight mark of #41 is not built |
| 14 | Two roles only at launch (Admin, Kitchen) | UNPINNED | `0015` still allows `manager`; `tests/sql/admin-team-access-behaviour.sql` tests the team model, not the absence of Manager |
| 15 | *(no text exists)* | n/a | see headline 4 |
| 16 | No owner-away mode | UNPINNED | a negative; nothing in code or tests mentions away mode |
| 17 | Two-account boundary + bookings relocation (#44) | UNPINNED, NOT BUILT | `azal_service_can_access` exists, but the Admin/kitchen confinement is not asserted |
| 18 | Pause is a persistent header control with countdown + who | UNPINNED | Muse's own check in #41 says not in the repo |
| 19 | Five-screen Management control room | UNPINNED, NOT BUILT | |
| 20 | Four locks on consequential actions | PARTLY | `tests/sql/cancel-refund-points-behaviour.sql` ("every action writes one audit row"); a written reason is in 0025. Impact preview and the other locks: not found |
| 21 | Append-only history; compensating entries | PARTLY | `tests/sql/admin-team-access-behaviour.sql:177`, `tests/sql/review-behaviour.sql:86` (ledger append-only; no DELETE grant). `admin_audit_log` has a no-update/delete trigger (0015:119) but I found no test of it; orders unpinned |
| 22 | Disabling an account revokes access at the server at once; owner recovery | UNPINNED | no disable/revoke code or test found |
| 23 | Weekly "Owner decisions" mirror | UNPINNED, NOT BUILT | |
| 24 | Photo method (HEIC rule, upload, states) | UNPINNED, NOT BUILT | no HEIC or upload code; only a `.photo-slot` placeholder |
| 25 | Unified My Account home | UNPINNED | `tests/account.browser.mjs` tests today's account, not the adopted layout |
| 26 | Quantity → dish → options → price everywhere | UNPINNED | no test asserts the order |
| 27 | Checkout sheet pattern and step order | UNPINNED | |
| 28 | Guest first, no identity wall | UNPINNED | the string "How would you like to order" is still in `checkout.js`; I did not find a test asserting its absence |
| 29 | Active points invitation on the tracking page | UNPINNED, NOT BUILT | |
| 30 | Three visible photo states | UNPINNED, NOT BUILT | |
| 31 | One compact "Use points" line | PARTLY (arithmetic only) | `tests/points-redeem.browser.mjs`, `tests/sql/points-redeem-behaviour.sql` pin redemption maths, not the control's shape; the "Use points" line is not in `checkout.js` |

## Requests #41–#48

| Request | Built on `main`? | Pinned by tests |
|---|---|---|
| #41 K1 Kitchen History/Queue | partly (wake lock, alarm, pause; no History) | see D2, D10, D11, D13 |
| #42 K2 Extensions | no | none; old setter pinned |
| #43 K3 Two emails | no (accepted email still sent) | none for the contract |
| #44 K4 Staff-only identity | no | none |
| #45 K5 One door | partly (role routing exists) | D7 partly; tests pin the old link option |
| #46 K6 Control room | no | none (audit log and ledger rules partly, D21) |
| #47 C1 My Account home | no | none |
| #48 C2 Checkout sheet | no | none |

## UNPINNED items grouped by risk

**Money**
- D20 impact preview and the remaining locks on refund/cancel/price changes.
- D21 append-only for orders and security events (audit-log trigger exists but is untested).
- D31 the control's shape (arithmetic is tested; shape is not).
- D4 refund-confirmation email (no template exists; see PR #182).

**Availability**
- D13 Kitchen-owned midnight renewal.
- D2/D18 "who paused" and the persistent header Pause.
- D3 extension caps (the 1–240 minute setter is the open bypass).
- D12 alarm stop conditions; D10 wake lock default-ON and sign-out release.

**Customer-facing promise**
- D4 two-email contract (accepted email still sent).
- D3 original promise shown beside the current one.
- D8 password only (the link option is still offered).
- D9 plain-words points rule; D28 no identity wall; D29 points invitation; D30 photo states; D24 photo rules; D25/D26/D27 account home, line grammar, sheet pattern.

**Internal**
- D1 History; D5/D6/D14/D17 identity and role classification; D19 control room; D22 revocation and recovery; D23 decision mirror; D16 no away mode; D15 missing text.

## Suggested order for pinning (suggestion, not a fix)

Pin before building: D4 (assert no `ORDER_ACCEPTED`), D3 (cap), D22 (revocation), D20 (locks), D21 (orders). Each should fail on today's `main`, then pass with the build. Rewrite the three contradicting tests together with their builds.

## NOT verified

- No suite was run for this report; "pinned" means a test asserts it, not that it passes.
- Keyword search can miss a test that pins a decision under other words, and can over-count one that merely mentions the topic. I read the matching lines, not all 105 files in `tests/`.
- Decision wording is summarised; where `MUSE-REQUESTS.md` and `DEVELOPMENT-DEBATE.md` differ in detail, I did not reconcile them.
- "Built" is judged from `main`'s source by search; a feature under unexpected names would be missed.
- The live site was not checked.
