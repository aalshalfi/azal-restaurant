# AZAL — Code & Backend Audit (read-only)

**Scope:** repository `~/workspace/azal/repo`, branch `main`, commit `c68c03b` ("Merge pull request #159").
**Method:** static code inspection only. Nothing was modified, executed against a database, or deployed.
**Labels:** **VERIFIED** = read directly in the code at the cited location. **INFERRED** = conclusion drawn from code structure/absence; not independently proven.
**Companion facts** (from the project record, not re-derived here): production Supabase project `nrnkhnmlgkjytyryinlj`, staging `msvmrwxiatxnldqtxspw`; the published site is a closed pre-launch preview with `payments_mode = 'test'`.

---

## 1. Page inventory (VERIFIED)

Nine HTML pages at repo root. Every page loads `styles.css`, `supabase-config.js`, `script.js`, `auth.js`, `menu-data.js`, `menu-source.js`, `dish-options.js` unless noted — i.e. there is one shared customer bundle, not per-page bundles.

| Page | Title | Purpose | Page-specific JS/CSS |
|---|---|---|---|
| `index.html` | AZAL · Yemeni kitchen | Homepage: hero, featured dishes, story teaser, visit/hours | + `checkout.js`, `iftar.js`, `sharecard.js` |
| `menu.html` | Menu · AZAL | Full menu, cart, checkout entry, in-menu order tracking dialog | + `bread.js`, `checkout.js`, `removal.js`, `track.js`, `iftar.js`, `sharecard.js` |
| `order.html` | Your order · AZAL | Standalone order tracking page (token link target) | + `track.js`, `removal.js`, `reservation-config.js`; **no `checkout.js`** |
| `member.html` | Majlis · AZAL | Member page: sign-in/join, membership card, points, order history | + `member-history.js`, `role-door.js`, `track.js`, `removal.js`, `checkout.js`, `iftar.js`, `sharecard.js` |
| `reserve.html` | Book a table · AZAL | Table booking (collapsed form since PR #161) + guest cancel-by-code | + `reserve.js`, `reserve.css`, `reservation-config.js`, `iftar.js`, `sharecard.js` |
| `staff.html` | Kitchen orders · AZAL | Kitchen screen (branch orders account): queue/scheduled/history, accept/reject/ready/hand over, pause, removal proposals | + `staff.js`, `reservation-config.js`; no `checkout.js` |
| `admin.html` | Management · AZAL | Admin/staff management shell: Today, Orders, Bookings, Menu, Customers, Reports, Team & access | + `admin.js`, `admin-shell.js`, `admin-actions.js`, `admin-bookings.js`, `admin-menu.js`, `admin-team.js`, `admin-bookings.css`, `reservation-config.js` |
| `story.html` | Our story · AZAL | Brand story page with map | + `story-map.js`, `checkout.js`, `iftar.js`, `sharecard.js` |
| `404.html` | Page not found · AZAL | Error page | Loads the **full customer bundle including `checkout.js`** — unnecessary weight on an error page (VERIFIED) |

Findings:

- **F1.1 (VERIFIED)** `pulse.js` (135 lines) and `order-email.js` (95 lines) are loaded by **no** HTML page. `pulse.js` is referenced only by itself. Both are dead code shipped in the repo root (they are not served to visitors, but they confuse maintenance and audits).
- **F1.2 (VERIFIED)** There is no build step or bundler: 26 hand-maintained JS files are loaded with cache-busting `?v=` query strings edited by hand in each HTML file (e.g. `reserve.html` carries `?v=20261201-2015` on the two files changed that day and `?v=20261201-1745` on the rest). A missed stamp = stale code served to visitors; there is no mechanism that guarantees consistency across the 9 pages.
- **F1.3 (VERIFIED)** `menu-data.js` is 3,461 lines — the generated static menu (`menu.json` content inlined). See §6.4 for the drift risk this creates.

---

## 2. CSS architecture (VERIFIED)

Three stylesheets, **91 `@media` blocks total**: `styles.css` 86 (2,142 lines, partially minified, hand-maintained), `reserve.css` 3 (95 lines), `admin-bookings.css` 2 (65 lines). All admin styling other than Bookings lives inside `styles.css`; there are 13 CSS custom properties in `:root` (brand palette `--brown #42220E`, `--gold #CD8E2D`, `--clay #914820`, `--ivory #F8F1E7`, …).

Breakpoint inventory across all three files (value × count):

| Breakpoint | Count | Where |
|---|---|---|
| `@media (max-width:800px)` | 27 | styles.css |
| `@media (min-width:801px)` | 14 | styles.css |
| `@media (min-width:1000px)` | 11 | styles.css |
| `@media (max-width:480px)` | 9 | styles.css |
| `@media (prefers-reduced-motion: reduce)` | 6 | styles.css |
| `@media (max-width:520px)` | 5 | styles.css |
| `@media (min-width:900px)` | 4 | styles.css |
| `@media (min-width:801px) and (max-width:1100px)` | 4 | styles.css |
| `@media (max-width:999px)` | 3 | styles.css |
| `@media (max-width:600px)` | 2 | styles.css |
| `@media (max-width:1000px)` | 2 | styles.css |
| `@media (min-width:960px)` | 2 | reserve.css |
| `@media (min-width:1180px)` | 1 | styles.css |
| `@media (max-width:959px)` | 1 | reserve.css |

Findings:

- **F2.1 (VERIFIED)** Three different "desktop" thresholds coexist: **801px** (main site), **960px** (reserve), **1000px** (other components). Between 801–999px different parts of the same page switch layouts at different widths. This is the single largest structural inconsistency in the CSS.
- **F2.2 (VERIFIED)** The 800/801 pair and the 999/1000 pair overlap in intent (both are "small vs large" splits) but are used by different components — a component audit is needed to say which components use which; from the counts, both pairs are load-bearing.
- **F2.3 (INFERRED)** `styles.css` mixes readable and minified formatting (the `:root` block and many rules are single-line compressed). Hand-editing a 2,142-line partially-minified file with no source maps or preprocessor is error-prone; there is no CSS lint in the repo's test suite (tests are JS/SQL only).
- **F2.4 (VERIFIED, positive)** `prefers-reduced-motion` is respected (6 blocks); the Arabic webfont (Amiri, OFL) is subset and loaded only for Arabic glyph ranges via `unicode-range`, so EN/FR pages never download it.

---

## 3. JavaScript architecture (VERIFIED)

26 root JS files, ~10,900 lines total (excluding `menu-data.js`). Pattern: each file is an IIFE exposing a small API on `window` (e.g. `AZALAuth`, `AZALReservations`) and, for testability, `module.exports` when loaded in Node — the pure cores (checkout math, reserve validation, staff transitions) are unit-tested in `tests/*.test.mjs`.

Responsibilities:

| File | Lines | Role |
|---|---|---|
| `script.js` | 935 | Site shell: i18n (EN/FR/AR string tables), header/nav, cart drawer, menu rendering, checkout sheet hosting |
| `checkout.js` | 890 | Checkout core + sheet: totals/HST/tip math, guest validation, test-card tokens, redeem view, pickup-time logic |
| `auth.js` | 750 | Supabase Auth client: sign-in/register/profile, member card + Code 39 barcode (hand-rolled encoder at `auth.js:230`), points card, founder mark |
| `staff.js` | 526 | Kitchen client: order lists, actions via RPC, chime, pause, removal proposals |
| `admin-shell.js` | 462 | Management shell: navigation, reports, "needs attention" aggregation, EN/FR/AR admin strings |
| `member-history.js` | 414 | Member order history + reorder |
| `admin.js` | 391 | Management data layer (REST/RPC calls) + orders/customers painting |
| `reserve.js` | 387 | Booking client: rows/sheets/calendar, availability, reserve/cancel RPCs, EN/FR/AR strings |
| `admin-team.js` | 323 | Team & access UI (invites, roles, orders accounts, audit) |
| `dish-options.js` | 283 | Dish option groups (sizes/extras) shared by menu/checkout/track |
| `admin-menu.js` | 271 | Menu manager UI |
| `admin-bookings.js` | 260 | Management → Bookings (host view, seat/no-show/cancel) |
| `admin-actions.js` | 236 | Admin order actions (cancel/refund/points) UI |
| `track.js` | 224 | Order tracking (member view + standalone token page) |
| `sharecard.js` | 187 | Share-card generation |
| `menu-source.js` | 150 | Menu data: static generated menu + live DB refresh of price/availability |
| `removal.js` | 147 | Partial-availability customer decision flow |
| `iftar.js` | 134 | Seasonal (iftar) feature |
| `order-email.js` | 95 | **Dead — loaded by no page (F1.1)** |
| `pulse.js` | 135 | **Dead — loaded by no page (F1.1)** |
| `story-map.js` | 91 | Story page map |
| `role-door.js` | 65 | Post-sign-in routing by role (admin → admin page, branch staff → kitchen) |
| `bread.js` | 55 | Bread-timing helper for dine-in journey |
| `supabase-config.js` | 47 | Environment selection + publishable keys (see §9) |
| `reservation-config.js` | 22 | Booking display config (see §10) |

Findings:

- **F3.1 (VERIFIED) Duplicated logic.** `normalizePhone` is defined three times — `auth.js:210`, `checkout.js:31`, `reserve.js:11` — plus a fourth implementation server-side (the 0005 phone rule the reserve.js copy comments it mirrors). The string `"America/Toronto"` appears in **17** JS files; Toronto date math is re-implemented per module. Any rule change (e.g. phone format) must be made in 3–4 places; the copies can silently drift. (Today the three client copies implement the same rule as the server — VERIFIED by reading `reserve.js:11-17` against the 0005 check.)
- **F3.2 (VERIFIED) Error handling pattern.** Consistent and disciplined: RPC failures are thrown as `Error` objects carrying a machine `code` (`signed_out`, `slot_full`, `not_staff`, …), and each UI maps codes to localized strings (e.g. `reserve.js` `errText()` → `e_<code>` keys in EN/FR/AR). Fallback ladders exist for schema drift (e.g. `admin.js:126-129` retries the orders query with fewer columns on HTTP 400; `auth.js:188-189` steps down profile selects per migration). This is unusually careful — but it also means the client permanently carries compatibility shims for every historical schema version.
- **F3.3 (VERIFIED)** No client-side error reporting/logging pipeline exists (no telemetry endpoint in any JS file). Production client errors are invisible unless a user reports them.
- **F3.4 (INFERRED)** `script.js` (935 lines) concentrates i18n, cart, menu and checkout hosting; it is the highest-blast-radius file in the frontend — a defect there touches every page.

---

## 4. Supabase: migrations, schema, RLS, RPCs, triggers, cron

### 4.1 Migration inventory (VERIFIED)

`supabase/migrations/` holds **39 files, numbered 0002–0040 with NO 0001 and NO 0011**:

- The 0001 baseline lives outside the migrations folder at `docs/schema-reference/0001_azal_staging_baseline.sql`.
- **F4.1 (VERIFIED) Migration 0011 does not exist anywhere** — the sequence jumps 0010 → 0012 in both the folder and `supabase/production-applied.txt`. Harmless to Postgres, but any tooling that assumes a contiguous sequence will misreport.
- Per `supabase/production-applied.txt` (VERIFIED by reading it): production has every migration **except 0034** (`0034_stripe_refunds.sql` — "staging only, by the owner's ruling it is the last step"). Applied order is recorded in the file and is not numeric (e.g. 0019 before 0018; 0021–0023 and 0005/0037/0038 applied late, on 2026-12-01).
- **F4.2 (VERIFIED) Consequence of 0034's absence:** production has **no `refund_requests` table and no refund-processing chain** (see §6.3). Admin refunds on production today run through `azal_admin_order_refund` / `azal_admin_refund_effects` (0025) — the in-DB path — not the Stripe refund processor.

### 4.2 Schema & RLS (VERIFIED)

- 38 public tables created across baseline + migrations (orders, order_items, order_item_options, order_events, profiles, memberships, points_ledger, points_claims, menu_*, branch_*, reservations, reservation_*, order_outbox, reservation_outbox, payment_events, payment_sessions, payment_settlements, settlement_batches, refund_requests [0034], app_settings, azal_payments_lock, user_roles, staff_branch_access, branch_orders_accounts, admin_team_invites, admin_audit_log, marketing_consent_events, …).
- **RLS is enabled on all 38 tables** — VERIFIED by diffing the set of `create table` statements against the set of `alter table … enable row level security` statements: the sets are identical, no table is left without RLS.
- Defence-in-depth pattern (VERIFIED throughout): functions are `security definer` with `set search_path = ''`, fully schema-qualified references, and `revoke all … from public, anon` + targeted `grant execute … to authenticated` on client-callable RPCs (pattern visible e.g. `0028:83-84`, `0025:277`).
- 26 triggers (VERIFIED by inventory), including: `orders_assign_order_code` / `orders_keep_order_code` (immutable 6-digit code), `orders_track_token_on_paid`, `orders_customer_emails` + `order_outbox_queue_on_insert` + `orders_new_order_outbox` (email enqueue), `order_events_refund_request` (refund chain entry, 0034), `azal_latch_on_live_mode` / `azal_latch_on_real_provider` (payments latch, §6.2), `profiles_assign_member_number` / `profiles_keep_member_number`, `app_settings_guard_redeem_tiers`, `admin_audit_log_no_update_delete` (append-only audit), `orders_refuse_paused_branch`, `orders_ready_by_not_before_slot`, `orders_hold_while_customer_decides`.

### 4.3 Key RPCs and what they enforce server-side (VERIFIED)

- **`place_order`** — redefined 7 times (0004, 0006, 0010, 0019, 0021, 0023, 0040); the live definition is `0040_no_slot_cap.sql`. Enforces: menu prices/availability from DB (client prices ignored), option-group validity, HST, tip against `azal_tip_options()`, redeem validation (§8), branch-pause refusal, scheduled-slot guard (0036), and **idempotency**: a request fingerprint (`branch|lines|pickup|note|name|redeem`, 0040:136) returns the existing order instead of duplicating.
- **`staff_update_order` — TWO overloads with split semantics (VERIFIED, fragile):**
  - `(uuid, text)` — latest definition 0006: accept / preparing / ready / handed_over transitions, branch access via `azal_staff_can_access`, and the **points earn** on paid + handed_over (§8).
  - `(uuid, text, text)` — latest definition 0028: **reject-only** (`if p_action is distinct from 'reject' then raise exception 'bad_transition'`, 0028:56), reject allowed only from `placed` (pre-acceptance), reason required (trimmed, ≤500 chars).
  - `staff.js:113-122` routes by argument shape: non-reject actions send `{p_order, p_action}` (2-arg overload); reject adds `p_reason` (3-arg overload). **F4.3 (VERIFIED):** any future client change that sends `p_reason` with a non-reject action will be routed by PostgREST to the reject-only overload and fail with `bad_transition`. The split is invisible in the client code unless you read both migrations.
- **`reserve_table` / `reservation_availability`** (0005, amended 0038) — all booking rules are server-side settings, not constants: `reservation_settings` holds `seats` (default 50), `dwell_minutes` (60), `step_minutes` (30, check 15/30/60), `max_party` (10), `min_lead_minutes` (60), `window_days` (30). Availability walks the dwell window in step ticks and sums party sizes per tick (`azal_reservation_fits`, 0005:148-158). `booking_enabled=false` stops new bookings immediately.
- **Refund chain** — see §6.3.
- **Admin RPCs** — `azal_admin_order_cancel`, `azal_admin_order_refund`, `azal_admin_refund_effects`, `azal_admin_points_adjust` (0025; delta hard-capped server-side at ±100,000, 0025:249, reason required, audit-logged), `azal_admin_customer_directory_page` / `azal_admin_customer_contact` (0014; the orders **list** deliberately excludes contact fields — contact data is only returned by the per-order detail call, `admin.js:120-122` comment and 141), team management (0015: `azal_admin_team_assign/invite_revoke/remove/list`, `azal_apply_team_invite`), menu management (0024: `azal_admin_menu*`), reporting (0017: `azal_sales_report`).

### 4.4 pg_cron (VERIFIED — with a structural gap)

- **F4.4 (VERIFIED) No `cron.schedule` call exists in any migration.** The two per-minute jobs are defined only in runbook documents: `docs/apply-0033.md:43` (`azal-email-sender`, `* * * * *`, pg_net → email-sender function) and `docs/apply-0034.md:30` (`azal-stripe-refund`, `* * * * *`). A fresh project bootstrapped from the migrations + baseline alone (which is exactly what `production-applied.txt` says staging bootstraps do) will have **no email sending and no refund processing** until someone manually replays the runbook SQL. The schedules are infrastructure that lives in documentation, not in code.

---

## 5. Edge Functions (VERIFIED)

Six entries under `supabase/functions/`; shared logic in `_shared/` (`stripe-core.mjs`, `stripe-refund-core.mjs`, `email-sender-core.mjs`, `email-templates.mjs`). Auth model from `supabase/config.toml`:

| Function | verify_jwt | Real guard | Purpose |
|---|---|---|---|
| `admin-team-access` | **true** | Supabase JWT + admin check inside | Team invites/role management from the admin UI |
| `stripe-checkout` | false | Allowed-Origin check; `azal_stripe_begin` runs **as the caller**, so the DB decides who may pay which order and how much (config.toml comment) | Creates Stripe Checkout sessions (test mode only, §6) |
| `stripe-webhook` | false | Stripe-Signature HMAC verification inside (`verifyStripeSignature`, `stripe-core.mjs:170`, 300 s tolerance) | Marks orders paid via `azal_stripe_mark_paid` with the Stripe event id (idempotent) |
| `email-sender` | false | `x-azal-cron` shared secret (`EMAIL_CRON_SECRET`) checked inside | pg_cron-invoked outbox sender (§7) |
| `stripe-refund` | false | `x-azal-cron` shared secret (`REFUND_CRON_SECRET`) checked inside | pg_cron-invoked refund processor (§6.3) |

- Secrets are read from function environment (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_CRON_SECRET`, `REFUND_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `EMAIL_ENABLED`, `EMAIL_ALLOWLIST`, `AZAL_SITE_URL` — names enumerated in `email-sender/index.ts:8` and `stripe-refund/index.ts:7`). **No secret value appears in any function source file** (VERIFIED by grep, §9).
- **F5.1 (INFERRED)** The cron-secret functions' security rests entirely on one shared header secret per function; there is no IP allowlist or JWT. That is the standard Supabase pattern for pg_cron, but secret rotation has no runbook in the repo.
- **F5.2 (VERIFIED)** Deployment is manual via the Supabase dashboard editor (no CLI token, no CI deploy config in the repo). Deployed-vs-repo drift is therefore possible at any time; it was checked once by hand for stripe-refund on 2026-12-01 (identical), but nothing enforces it.

---

## 6. Stripe integration (VERIFIED)

### 6.1 Checkout flow
Client (`checkout.js`) → `stripe-checkout` function → `azal_stripe_begin` (DB, as caller) validates the order and amount → Stripe Checkout session (test) → Stripe redirects back → `stripe-webhook` verifies signature, refuses non-test events, calls `azal_stripe_mark_paid(p_order, p_session, p_event_id, p_amount, p_currency)` (`stripe-core.mjs:200`). Duplicate webhook deliveries are absorbed by the event-id-keyed DB write (INFERRED idempotency from the `p_event_id` parameter and payment_events design; the exact unique constraint was not re-read line-by-line).

### 6.2 The integration is test-only BY CONSTRUCTION (VERIFIED — the audit's most consequential Stripe finding)
`supabase/functions/_shared/stripe-core.mjs` hard-refuses live mode in four places:

- `stripe-core.mjs:115` — if `STRIPE_SECRET_KEY` is not a test key (`isTestSecretKey`, :18), the checkout function returns **503 `stripe_test_key_missing`**.
- `stripe-core.mjs:144` — a checkout session whose `livemode !== false` or whose id does not start `cs_test_` is refused (`not_test_mode`).
- `stripe-core.mjs:191` — webhook events with `livemode !== false` are refused (**400 `live_events_refused`**).
- `stripe-core.mjs:194` — session objects with `livemode !== false` are refused (`bad_payload`).

**Going live is therefore a code change, not a configuration change.** Supplying live keys alone would break checkout (503) and webhooks (400). This is deliberate pre-launch protection, but any launch plan that treats "activate Stripe" as a dashboard-only step is wrong.

### 6.3 Payments latch (0022, VERIFIED)
`app_settings.payments_mode` + the one-way `azal_payments_lock` table: test payments (`pay_order_test`, the site's own test-card path) are allowed only while `payments_mode = 'test'` **and** the latch is unlocked — a missing lock row counts as locked (0022:111-112). Triggers `azal_latch_on_live_mode` / `azal_latch_on_real_provider` lock test payments **permanently** the moment `payments_mode` is set to anything else or a real-provider payment event lands, unless the database is first tagged `azal.environment = 'production'` per `docs/apply-0022.md`. Per the production ledger, production today: `payments_mode = 'test'`, latch `locked = false`, environment **not set** — consistent with the owner's "payments stay test during the preview" ruling.

### 6.4 Refund chain and the livemode fix (VERIFIED)
Chain (0034, staging only): order event → trigger `order_events_refund_request` → `refund_requests` row (`unique(order_id, kind)`) → `azal_refund_claim` (lease, attempts < 8) → `stripe-refund` function (per-minute cron) → Stripe with `Idempotency-Key: azal-refund-<request id>` → `azal_refund_result` records the outcome.

- **The #14 root cause is fixed on main:** `stripe-refund-core.mjs:60` now reads `if (body.livemode === true)` (refuse only an explicitly live object), with the explanatory comment at :54 — because current Stripe API versions omit `livemode` from refund objects, and the old `!== false` guard read `undefined` as live and refused 100% of refunds. The real mode guarantee is the `isTestSecretKey` gate, which runs before any Stripe call. PR #160, merged 2026-12-01 (`92cedf6`).
- **F6.1 (INFERRED, latent risk):** the same `livemode !== false` pattern survives in `stripe-core.mjs:144/191/194` for checkout sessions and webhook events. Those object types currently do carry `livemode`, so the checks work today; if Stripe omits the field there too, the webhook would refuse every event. Same class of bug, not yet triggered.
- **F6.2 (VERIFIED)** The three staging refund rows that exhausted their 8 attempts remain `failed` in the DB although their Stripe refunds succeeded — a data-reconciliation loose end recorded under Request #14; no code reconciles DB state against Stripe after the fact.

---

## 7. Email (VERIFIED)

Design (0033, amended 0035/0037): two outbox tables — `order_outbox` (order lifecycle + restaurant notifications) and `reservation_outbox` (booking emails) — written by triggers/RPCs at the moment the business event happens, then drained by the `email-sender` Edge Function invoked every minute by pg_cron (see F4.4 for the scheduling gap).

- **Idempotency:** every send carries Resend header `Idempotency-Key: azal-outbox-<order uuid>-<row id>` (`email-sender-core.mjs:26`). The order-uuid prefix exists because staging and production share one Resend account and both number rows from 1 — a bare row id collided in production testing (409). Retries after a crash cannot double-send.
- **Claiming/retries:** `azal_email_claim` leases a batch for 5 minutes; failures retry at **2/4/8/16 minutes**, then stay `failed` with the error recorded. `azal_email_result` records each outcome.
- **Backlog protection:** rows queued before the sender was activated were marked `skipped` and are **never** sent retroactively (0033 design note, `docs/apply-0033.md:9`).
- **Cancellation honesty rule:** a cancellation email is `held` until its refund is actually recorded — the customer is never told money is coming back before it is (0033).
- **Allowlist (staging):** when `EMAIL_ALLOWLIST` is set, mail to any other address/domain **fails** the row (it is not silently dropped and not sent) — `email-sender-core.mjs:16,64`. Production runs with no allowlist.
- **Kill switches:** `EMAIL_ENABLED=false` env, or `cron.unschedule('azal-email-sender')`.
- **F7.1 (VERIFIED) Dead constant:** `RESTAURANT_INBOX = "order@azalrestaurant.com"` (`email-templates.mjs:15`, corrected by PR #159) is **referenced nowhere else** in the functions. Actual restaurant-notification routing is the DB settings `order_notification_settings.notify_email` / `reservation_settings.notify_email`. The constant is a trap for a future editor who changes it and believes routing changed.
- **F7.2 (VERIFIED)** Account (Auth) emails — join confirmation, password reset — do **not** use this pipeline; they go through Supabase Auth's built-in sender (default rate limit ~3/hour, Supabase sending domain) because production Auth custom SMTP is disabled. Transactional email is solved; account email is the weak leg (owner decision pending).

---

## 8. Points math (VERIFIED)

- **Earn:** exactly one live earn site — `staff_update_order` (uuid, text) as last defined in `0006_points_redeem.sql:345`: on `payment_status = 'paid'` **and** transition to `handed_over`,
  `points = ((subtotal_cents − discount_cents) × 10) / 100`, integer-floored — i.e. **10 points per $1 of pre-tax amount actually paid**, nothing on the portion paid with points. Idempotent: `points_ledger` unique index `points_ledger_one_earn_per_order_idx` (0002:48-50) + `on conflict do nothing`; `event_key = 'earn:<order id>'`.
- **Founder +30%: NOT IMPLEMENTED (VERIFIED).** The string `founder` appears **nowhere** in any migration. The only founder logic in the codebase is display: `auth.js:342` `isFounder = memberNumber ∈ [10001, 10100]`, rendering a founder mark and the note that promises "30% extra points on every order… The bonus starts when Majlis points open in full at launch." At the Jan 1 launch, either the earn formula in `staff_update_order` (and the guest-claim path) gains the ×1.3 multiplier for `member_number ≤ 10100`, or the site breaks a written promise to its first 100 members. This is a launch-gate defect, currently dormant only because points are not yet "open in full".
- **Redeem:** server rule is a settings table, not a constant — `azal_redeem_tiers()` parses `app_settings.redeem_tiers` ('points:cents' pairs); `place_order` (0040:70-73, 157, 236) enforces: members only (`redeem_members_only`), the requested points must match a configured tier **exactly** (`azal_redeem_cents` exact-match lookup, else `invalid_redeem`), balance must cover it (`points_insufficient`), and the discount may not exceed the subtotal (`redeem_exceeds_order`). Points leave the ledger only on payment; cancelling a paid order returns them once (`redeem_refund`, unique per order). Points also reduce the taxable amount (discount applied before HST in `place_order`'s totals check, 0006:37).
- **F8.1 (VERIFIED) Client/server redeem disagreement:** the seeded default is `redeem_tiers = '5000:500,10000:1000'` (`0006_points_redeem.sql:39`, `on conflict do nothing`) — a **5,000-point / $5 tier exists in the server's default configuration**, while the adopted product rule (and the client) is a 10,000-point minimum: `checkout.js:98` only sends `p_redeem_points` in multiples of 10,000, and `redeemView` (`checkout.js:128-135`) **filters out** any server tier not divisible by 10,000. Consequences: (a) the UI hides the 5,000 tier but a direct API caller can redeem 5,000 points for $5 against the server's own rules; (b) if either side's assumption changes, the two drift silently. Whether production's live `redeem_tiers` value still contains the 5,000 tier is a database-state question this static audit cannot answer — it must be checked in the DB.
- **Guest pending claims:** guest earns go to `points_claims` (not the ledger) at the same formula, keyed by order + guest email, expiring after `app_settings.claim_days` (**default 90**, 0006:352). Claim path: `claim_guest_points` / `my_pending_claims` (0018) after the guest verifies that email. Expired claims are simply never claimable — no sweep job was found in the migrations (INFERRED).
- **Expiry:** member points **never expire** — the ledger has no expiry mechanism (VERIFIED by absence across all migrations; matches the owner's "no expiry" rule).
- **Manual adjustments:** `azal_admin_points_adjust` (0025:233) — admin-only, reason required, delta hard-capped at **±100,000 server-side** (0025:249), matching the admin UI's cap. Earn reversals on refund run through 0025/0034 (`earn_reversal`, one per order by unique index).

---

## 9. Security observations

- **F9.1 (VERIFIED, healthy)** Client config (`supabase-config.js`) contains **only publishable (anon) keys** for both projects, with an explicit header comment forbidding secret keys. Environment is chosen by hostname: localhost/file:// → staging, anything else → production, with a fail-closed check (if the staging config ever pointed at the production URL, the config nulls itself). A visible "STAGING · test data only" tag is injected on staging pages.
- **F9.2 (VERIFIED)** Secret-shaped strings (`sk_live`, `sb_secret`, `whsec_`) appear **only** in `tests/*.test.mjs` (fake fixtures for the guard tests) and in `CLAUDE-REPLY.md`. No secret **value** was found in client JS, function sources, or migrations; function secrets are environment names only (§5). Per audit rules, no values are reproduced here. **(INFERRED)** The `CLAUDE-REPLY.md` occurrences are discussion of the test-key guard, not credentials — but a coordination log is a poor place for secret-shaped strings and will trip every automated scanner.
- **F9.3 (VERIFIED)** Admin gating is server-side: `azal_is_admin()` (latest definition 0015:56, `security definer`) backs the `azal_admin_*` RPC family; the client-side role checks in `admin.js`/`role-door.js` are routing cosmetics. Kitchen access is per-branch: `azal_staff_can_access(branch)` is checked inside `staff_update_order` (0028:59) and the kitchen RPCs, so the shared branch "orders account" can only act on its own branch. The orders list API deliberately withholds customer contact fields; contact details require the separate `azal_admin_customer_contact` call on opening one order (`admin.js:120-141`).
- **F9.4 (VERIFIED)** Tracking access: `order.html` takes `?o=<order uuid>&t=<track token>` (`track.js:212-214`); the token is minted by trigger `orders_track_token_on_paid` when the order is paid. The token is the only credential for guest tracking — anyone holding the link holds the order (by design, and the reason confirmation emails carry it). Token entropy/rotation was not assessed (generated server-side; the generating function was not read line-by-line — INFERRED adequate).
- **F9.5 (VERIFIED)** Session model is stock Supabase Auth (JWT in browser storage, auto-renew). The owner's requested session policy (remember-me choice, inactivity timeout, shorter staff sessions, sign-out-everywhere) is **not implemented in code** — no inactivity timer or session-list call exists in `auth.js` (VERIFIED by absence). A signed-in browser stays signed in until manual sign-out or token expiry.
- **F9.6 (INFERRED)** RLS policies themselves (the per-table `create policy` statements) were inventoried for presence (all tables have RLS on) but not each read line-by-line in this pass; the heavy enforcement demonstrably lives in the `security definer` RPC layer, which was read. A policy-by-policy review is the recommended follow-up.

---

## 10. Frontend/backend rule agreement (VERIFIED)

| Rule | Server (truth) | Client | Agreement |
|---|---|---|---|
| Booking window | `reservation_settings.window_days` = 30 (setting, range 1–365) | `reserve.js:167` **hardcodes `windowDays = 30`** | **Disagreement risk:** widen the server window and the calendar still offers 30 days; narrow it and the client offers days the server rejects with `e_too_far` |
| Slot step | `reservation_settings.step_minutes` = 30 (check 15/30/60) | `reserve.js` builds its full-slot grid from `reservation-config.js` `slotIntervalMinutes: 30` | **Disagreement risk:** a server step change makes the client grid mislabel gaps as "full" |
| Lead time | `min_lead_minutes` = 60, enforced inside `reservation_availability` | Not enforced client-side (slots simply never arrive) | Agree by construction |
| Party max | `reservation_settings.max_party` = 10 | `reserve.js:82` `cfg.maxPartySize || 10` from `reservation-config.js` | Agree today; two independent sources (config file vs DB setting) can drift |
| Party/seat capacity | `reservation_settings.seats` = 50 (placeholder per owner record) | `reservation-config.js` `totalSeats: 50` (display only) | Agree; both are placeholders for the real count |
| Opening hours | `branch_hours` table (server) | `reservation-config.js` claims 11:00–21:00 **every day** (display only, file admits "the server is the truth") | **Display config contradicts reality** on Sat (12–22) / Sun (12–21); harmless only as long as nothing renders from it |
| Points earn | 10 pts/$1 pre-tax at handed_over (0006) | Display only | Agree |
| Points redeem | `redeem_tiers` setting, seeded default includes 5000:500 | Multiples of 10,000 only; filters other tiers out of view | **Disagree (F8.1)** — server permits what the UI hides |
| Founder bonus | **Absent** | Promised in UI copy | **Disagree (launch-gate, §8)** |
| Tip | `azal_tip_options()` from `app_settings.tip_rates_bps` — currently `'0'` both projects (tip removed) | Checkout hides the tip control when rates = [0]; `place_order` refuses a non-zero tip against [0] | Agree; dormant tip code paths remain in `checkout.js` (`tipAmount`) and `orders.tip_cents` |
| Phone format | 0005 server check | Identical copies in `reserve.js`, `checkout.js`, `auth.js` | Agree today; 4 implementations to keep in sync (F3.1) |
| Test payments | `payments_mode` + one-way latch (0022) | `checkout.js` `TEST_CARDS` map (3 test numbers → tokens) and UI text that **prints the test card numbers to the customer** (`checkout.js:242, 264`) | Agree while in test mode; **the test-card instructions are production-shipped strings** — if the mode ever flips without removing them, the live checkout would advertise test cards |

**On disagreement, the server always wins** (VERIFIED pattern): every money/booking/points rule is re-validated in an RPC, and the client's pre-validation only affects which error message is shown. The failure mode of drift is therefore customer-facing confusion (options shown that the server then rejects), not corruption.

---

## 11. Broken, dead, or contradictory (summary of defects)

| # | Severity | Finding | Location |
|---|---|---|---|
| D1 | **High (launch-gate)** | Founder +30% promised in UI, implemented nowhere server-side | `auth.js:342,313` vs all migrations (absent) |
| D2 | **High (launch)** | Stripe code hard-refuses live mode in 4 places; live activation requires code changes + redeploys, not just keys | `stripe-core.mjs:115,144,191,194` |
| D3 | **Medium** | Server redeem default includes a 5,000-pt tier the product rule and UI forbid; API-reachable | `0006:39` vs `checkout.js:98,128-135` |
| D4 | **Medium** | pg_cron schedules exist only in runbook docs, not migrations; a migration-only bootstrap silently loses email + refund processing | `docs/apply-0033.md:43`, `docs/apply-0034.md:30` |
| D5 | **Medium** | Production has no refund chain (0034 unapplied) — by owner's ruling, but it means the "last step" is a schema + function + cron deployment, not a switch | `production-applied.txt` |
| D6 | **Medium** | `staff_update_order` overload split (2-arg full / 3-arg reject-only) is a routing trap for future client changes | `staff.js:113-122`, `0006`, `0028:56` |
| D7 | **Low** | Orders-list $0.00 totals (known open defect #5): **no divergent computation exists in code** — list (`admin.js:122,278`) and detail (`admin.js:141,297`) both render `orders.total_cents` from the same REST select. The symptom therefore originates in the data (rows whose `total_cents` is 0/NULL at list time) or in list staleness, not in a list-specific formula. INFERRED from code; needs a DB read to close | `admin.js:115-139, 271-278` |
| D8 | **Low** | Dead code: `pulse.js`, `order-email.js` loaded by no page; `RESTAURANT_INBOX` constant referenced nowhere | repo root; `email-templates.mjs:15` |
| D9 | **Low** | Client booking window (30d) and slot step (30m) hardcoded/config-filed while the server treats both as settings | `reserve.js:167`, `reservation-config.js` vs 0005 settings |
| D10 | **Low** | Three desktop breakpoints (801 / 960 / 1000) across components | `styles.css`, `reserve.css` |
| D11 | **Low** | Migration numbering gap (no 0011); baseline lives outside `migrations/` | `supabase/migrations/`, `docs/schema-reference/` |
| D12 | **Low** | Test-card numbers printed in customer-facing checkout copy (correct in test mode, dangerous if mode flips without a copy pass) | `checkout.js:242,264` |
| D13 | **Info** | `place_order` redefined 7 times; `staff_update_order` 4 times across 2 overloads — the "current" behaviour of the system can only be determined by replaying migrations in order, which the repo supports (production-applied.txt) but no single file states | migrations 0004–0040 |
| D14 | **Info** | Owner-requested session policy (remember-me, inactivity timeout, sign-out-everywhere) not implemented | `auth.js` (absence) |

### Strengths worth stating plainly (VERIFIED)
RLS on 38/38 tables; `security definer` + `search_path=''` discipline; server-side re-validation of every money rule; idempotency in `place_order` (request fingerprint), email (Resend key), refunds (Stripe key + unique row), webhook (event id); append-only admin audit log; contact-blind orders list; the payments latch's one-way design; backlog email suppression; cancellation-email honesty hold. The backend's integrity posture is substantially stronger than the frontend's consistency posture.

---

*End of code audit. Companion volumes (UX, responsive measurements, journey tests) are produced separately; nothing in this file is based on live interaction with the site or databases.*
