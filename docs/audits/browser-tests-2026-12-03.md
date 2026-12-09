# Browser test run — 2026-12-03 (report only)

Nothing was fixed or changed. Author: GitHub Copilot agent (not Claude the CTO), at the owner's request.

## How it was run
- Source: `main` at `5778d70` (before #170 and #171 were merged).
- Command, the same loop CI uses, from the repo root: `for f in tests/*.browser.mjs; do node "$f"; done`. I added only a 240-second timeout per file and recorded each exit code and log.
- Tooling, installed outside the repo in `/tmp/pw`: `playwright@1.63.0` (the version CI pins) and its headless Chromium shell (Chrome Headless Shell 153.0.8010.12). The tests find Playwright through `NODE_PATH=/tmp/pw/node_modules`, which they support. No repo file was modified.
- Node v26.13.0 locally. CI uses Node 22, so the Node version differs from CI.
- Counts below are the number of `ok` and `FAIL` lines each test printed. "Passed" means exit code 0.

## Totals
- Files: **50 run, 50 passed, 0 failed, 0 could not run.**
- Assertion lines: **1,725 `ok`, 0 `FAIL`.**
- No timeouts.

## Per file
| File | Result | ok lines | FAIL lines |
|---|---|---|---|
| `tests/account.browser.mjs` | pass | 24 | 0 |
| `tests/admin-actions.browser.mjs` | pass | 29 | 0 |
| `tests/admin-bookings.browser.mjs` | pass | 36 | 0 |
| `tests/admin-directory.browser.mjs` | pass | 374 | 0 |
| `tests/admin-menu.browser.mjs` | pass | 26 | 0 |
| `tests/admin-polish.browser.mjs` | pass | 9 | 0 |
| `tests/admin-redesign.browser.mjs` | pass | 42 | 0 |
| `tests/admin-standalone.browser.mjs` | pass | 8 | 0 |
| `tests/admin.browser.mjs` | pass | 39 | 0 |
| `tests/arabic-fonts.browser.mjs` | pass | 13 | 0 |
| `tests/auth-link.browser.mjs` | pass | 7 | 0 |
| `tests/bread.browser.mjs` | pass | 8 | 0 |
| `tests/checkout-inline-auth.browser.mjs` | pass | 54 | 0 |
| `tests/checkout-phone.browser.mjs` | pass | 26 | 0 |
| `tests/checkout.browser.mjs` | pass | 24 | 0 |
| `tests/desktop-header.browser.mjs` | pass | 36 | 0 |
| `tests/guest-phone.browser.mjs` | pass | 24 | 0 |
| `tests/header.browser.mjs` | pass | 25 | 0 |
| `tests/iftar.browser.mjs` | pass | 15 | 0 |
| `tests/kitchen-service.browser.mjs` | pass | 64 | 0 |
| `tests/kitchen-watch.browser.mjs` | pass | 7 | 0 |
| `tests/live-layout.browser.mjs` | pass | 36 | 0 |
| `tests/live-sold-out.browser.mjs` | pass | 17 | 0 |
| `tests/member-card-refresh.browser.mjs` | pass | 15 | 0 |
| `tests/member-history.browser.mjs` | pass | 13 | 0 |
| `tests/member-number.browser.mjs` | pass | 13 | 0 |
| `tests/member-v2.browser.mjs` | pass | 44 | 0 |
| `tests/member.browser.mjs` | pass | 12 | 0 |
| `tests/menu-escape.browser.mjs` | pass | 29 | 0 |
| `tests/menu-full.browser.mjs` | pass | 28 | 0 |
| `tests/options-stripe.browser.mjs` | pass | 33 | 0 |
| `tests/order-detail.browser.mjs` | pass | 35 | 0 |
| `tests/order-tracking.browser.mjs` | pass | 32 | 0 |
| `tests/orders-paused.browser.mjs` | pass | 26 | 0 |
| `tests/password-reset.browser.mjs` | pass | 20 | 0 |
| `tests/points-redeem.browser.mjs` | pass | 25 | 0 |
| `tests/profile-panel.browser.mjs` | pass | 27 | 0 |
| `tests/removal.browser.mjs` | pass | 21 | 0 |
| `tests/reserve.browser.mjs` | pass | 39 | 0 |
| `tests/rtl.browser.mjs` | pass | 53 | 0 |
| `tests/sharecard.browser.mjs` | pass | 27 | 0 |
| `tests/sign-out.browser.mjs` | pass | 35 | 0 |
| `tests/site-look.browser.mjs` | pass | 24 | 0 |
| `tests/sold-out.browser.mjs` | pass | 26 | 0 |
| `tests/staff.browser.mjs` | pass | 82 | 0 |
| `tests/sticky-bar.browser.mjs` | pass | 4 | 0 |
| `tests/story-map.browser.mjs` | pass | 15 | 0 |
| `tests/tip-receipt.browser.mjs` | pass | 49 | 0 |
| `tests/unified.browser.mjs` | pass | 45 | 0 |
| `tests/walk.browser.mjs` | pass | 10 | 0 |

## What this does not show
- The tests use a fake Supabase and a local static server; they say nothing about the live site, real Stripe, real email or the staging database.
- Run on Node 26, not CI's Node 22, and on a different Chromium build than CI would download. CI itself was not run.
- The new draft pages (`terms.html`, `privacy.html`, `help.html`, PR #170) were not on `main` at the time and no browser test covers them.
- The suite was run once. I did not repeat it to look for flaky tests.
