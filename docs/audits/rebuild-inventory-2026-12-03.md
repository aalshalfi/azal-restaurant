# Rebuild inventory — everything needed to rebuild AZAL from zero, derived from the repo (2026-12-03)

Prepares Foundation Request #30 (MUSE-REQUESTS.md). **Report only. Nothing was changed, no live system was read, and no secret value appears here (names only).** Base: `origin/main` @ `458515e`. Items a rebuild needs that the repo does not contain are marked **[NOT IN REPO]**.

## Headline

1. **The repo alone cannot rebuild the system.** It holds the code, the schema (with a gap: see section 6), the menu seed, the Edge Functions and runbook text. It does not hold the two scheduled jobs (they exist only as SQL pasted in runbooks), any Supabase dashboard settings (Auth, SMTP, redirect URLs, secrets, Vault), the Stripe and Resend account setup, DNS, the GitHub Pages setting, or any live data.
2. **A migration-only rebuild silently loses email and refunds.** The two `cron.schedule` jobs (`azal-email-sender`, `azal-stripe-refund`, both `* * * * *`) and the extensions they need (`pg_cron`, `pg_net`, Vault) appear only in `docs/apply-0033.md` and `docs/apply-0034.md`, in no migration. This was already flagged in the 2026-12-01 audit (E-H3); it is still true on `main`.
3. **Two of the five Edge Functions' secrets are shared cron secrets** that a rebuild must regenerate **and** store twice (function secret and Vault secret), or the scheduler gets 401.

## Method

Repo-only reading: `supabase/` (functions, `config.toml`, migrations, seeds, `production-applied.txt`), `docs/` runbooks, `tools/`, `.github/workflows/`, root `*.js`, `*.html`. Searches for `Deno.env.get`, `env.NAME`, `process.env`, `cron.schedule`, `create extension`, `storage`/`bucket`, `auth/v1/`, `api.stripe.com`, `api.resend.com`. Counts come from `ls` and `grep` on the checkout. Facts about live projects are not asserted; where the repo only says "documented", the text says so.

## 1. Edge Functions (5)

All are Deno functions: a thin `index.ts` plus shared plain-JS cores in `supabase/functions/_shared/` (the `.mjs` files are imported by the functions and by the Node tests). `supabase/config.toml` holds only the `verify_jwt` settings.

| Function | `verify_jwt` | Real guard (inside the function) | Called by | Secrets it reads (names) |
|---|---|---|---|---|
| `stripe-checkout` | false | allowed `Origin` (`AZAL_SITE_ORIGINS`); DB RPC `azal_stripe_begin` runs as the caller | the browser, with the publishable key | `STRIPE_SECRET_KEY`, `AZAL_SITE_ORIGINS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| `stripe-webhook` | false | Stripe signature | Stripe | `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| `email-sender` | false | header `x-azal-cron` equals the secret | the database scheduler (`pg_cron` + `pg_net`) | `RESEND_API_KEY`, `EMAIL_CRON_SECRET`, `EMAIL_ENABLED`, `EMAIL_ALLOWLIST`, `AZAL_SITE_URL`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `stripe-refund` | false | header `x-azal-cron` equals the secret | the database scheduler | `STRIPE_SECRET_KEY`, `REFUND_CRON_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `admin-team-access` | **true** | caller's JWT, then admin checks | the Management screen | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |

- Deploy commands documented in runbooks: `supabase functions deploy <name> --project-ref <ref> [--no-verify-jwt]`. The repo has no deploy workflow; deployment is manual (runbooks say "redeployed through the dashboard editor" in one case, MUSE-REQUESTS #21 step 2). Whether the live functions equal the repo is **not** knowable from the repo.
- `stripe-core.mjs` and `stripe-refund-core.mjs` call `https://api.stripe.com/v1/checkout/sessions` and `/v1/refunds`. `email-sender-core.mjs` calls `https://api.resend.com/emails`.
- Code refuses Stripe live mode by design: only `sk_test_`/`rk_test_` keys and `livemode === false` events are accepted (`stripe-core.mjs` lines ~144, 191–194). **A production-money rebuild is not possible from this code without a change.**
- Stripe events the webhook acts on: `checkout.session.completed`, `checkout.session.async_payment_succeeded`; everything else answers `ignored`.

## 2. Scheduled jobs and time-driven behaviour

| Job | Expression | What it calls | Where defined | In a migration? |
|---|---|---|---|---|
| `azal-email-sender` | `* * * * *` (every minute) | `net.http_post` to `/functions/v1/email-sender` with header `x-azal-cron` from Vault secret `azal_email_cron_secret` | `docs/apply-0033.md` step 5 | **No** |
| `azal-stripe-refund` | `* * * * *` | same, to `/functions/v1/stripe-refund`, Vault secret `azal_refund_cron_secret` | `docs/apply-0034.md` step 4 | **No** |

- Needed to schedule: extensions `pg_cron`, `pg_net`, and Vault (`vault.create_secret`). `create extension if not exists pg_cron; … pg_net;` is in `apply-0033.md` only. No migration creates any extension except `pgcrypto` (in the 0001 baseline).
- GitHub Actions has **no** `schedule:` trigger. `site-check.yml` runs on push and PR; `staging-migrations.yml` is `workflow_dispatch` only.
- **Not cron, but time-driven by design** (a rebuild gets these from migrations, nothing to schedule): "settle on read" for removal-proposal expiry (0029) and automatic Ready at the promised time (0030, driven by the kitchen screen's 20-second refresh); the booking reminder and stale-row skipping happen inside the sender's own claim calls (0033, 0037).
- A rebuilt database with 0033 and 0037 applied but no cron job queues emails and never sends them; refunds are recorded in `refund_requests` and never reach Stripe.
- The live schedule "as deployed" (Request #30 asks for it) cannot be read from the repo. Query for Muse (read-only): `select jobid, jobname, schedule, active from cron.job;` on both projects.

## 3. Environment variable and secret NAMES the code reads

Names only. "Platform" means Supabase injects it into every Edge Function.

| Name | Read by | Kind |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | functions (per-function use is listed in section 1) | platform-provided |
| `STRIPE_SECRET_KEY` | `stripe-checkout`, `stripe-refund` | function secret |
| `STRIPE_WEBHOOK_SECRET` | `stripe-webhook` | function secret |
| `AZAL_SITE_ORIGINS` | `stripe-checkout` (comma-separated allowed origins) | function secret/config |
| `RESEND_API_KEY` | `email-sender` | function secret |
| `EMAIL_CRON_SECRET` | `email-sender` | function secret; **must equal** Vault `azal_email_cron_secret` |
| `REFUND_CRON_SECRET` | `stripe-refund` | function secret; **must equal** Vault `azal_refund_cron_secret` |
| `EMAIL_ENABLED` (`"true"` to send), `EMAIL_ALLOWLIST`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `AZAL_SITE_URL` | `email-sender` | function config (defaults exist in code: from `AZAL <order@…>`, reply-to `info@…`, site URL the GitHub Pages address) |
| `STAGING_DB_URL` | `tools/staging/*`, `staging-migrations.yml` | GitHub secret on environment `staging` |
| `SITE_ORIGIN` | `tools/staging/stripe-e2e.mjs` | workflow input |
| `DATABASE_URL`, `REHEARSAL_*`, `PGPASSWORD`, `HOST`, `PORT`, `DBNAME` | `tests/sql/*` scripts and CI | test harness only |
| `STAGING_MIRROR_TOKEN` | **not on main**: appears only in the unmerged mirror workflow draft (PR #176) | GitHub secret (planned) |

Database-level settings, also names a rebuild needs: Vault secrets `azal_email_cron_secret`, `azal_refund_cron_secret`; custom DB setting `azal.environment` (`alter database postgres set azal.environment = 'production'`, `0022`); `app_settings` key `payments_mode` (`off` / `test` / `stripe_test`).

Browser-side configuration has no environment variables: `supabase-config.js` (URL + publishable key per environment, chosen by hostname) and `reservation-config.js` (provisional defaults). Both are in the repo.

## 4. External services the code integrates

| Service | Used for | Where | Account / setup in the repo? |
|---|---|---|---|
| Supabase (two projects: production, staging) | Postgres, Auth, Edge Functions, Vault, `pg_cron`, `pg_net` | `supabase-config.js`, `supabase/` | project refs are in `supabase-config.js` and `docs/staging.md`; dashboard settings **[NOT IN REPO]** |
| Supabase Auth endpoints used directly | `/auth/v1/signup`, `token` (password, refresh), `otp`, `recover`, `verify`, `user`, `logout` | `auth.js` and other page scripts | sign-in methods, SMTP, templates, redirect URLs, site URL **[NOT IN REPO]** |
| Stripe (test mode only) | hosted Checkout, refunds, webhook | `stripe-*` functions | keys, webhook endpoint, events: documented in `docs/apply-0023.md` (endpoint `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`, two events); the account itself **[NOT IN REPO]** |
| Resend | outbound email | `email-sender-core.mjs` | domain verification and API keys **[NOT IN REPO]**; `docs/apply-0033.md` step 2 describes them |
| GitHub Pages | hosts the static site; any push to `main` deploys | `docs/owner-readiness.md` line ~191 | the Pages setting itself **[NOT IN REPO]**; no deploy workflow; no `CNAME` file |
| GitHub Actions | CI (`site-check.yml`), manual staging migration (`staging-migrations.yml`), environment `staging` | `.github/workflows/` | environment and its secret **[NOT IN REPO]** |
| Domain `azalrestaurant.com` | sender/reply mailboxes (`order@`, `info@`), Resend DKIM/SPF records | `email-sender-core.mjs` defaults; `docs/email-notifications-brief.md` | DNS records and mailbox hosting **[NOT IN REPO]** (the brief names GoDaddy) |
| Unsplash | one hero image in `styles.css` | `styles.css` (see PR #179) | external; has a fallback |
| healthchecks.io | planned heartbeat monitor, Request #36 | MUSE-REQUESTS.md only | not integrated in code |

## 5. Storage buckets

**None found.** No migration, function, config or page script references Supabase Storage (`storage.buckets`, `createBucket`, `.storage.from(`, `/storage/v1/`). The dish photographs (`assets/dishes/`, 42 files), fonts, logos and the email PNG all ship in the repo and are served by GitHub Pages.

- Any bucket created by hand in the dashboard would not be visible here: **[NOT IN REPO]**, to be settled by the read-only query for #30: `select id, name, public from storage.buckets;` and a count from `storage.objects`.

## 6. Migrations, in order

Folder: `supabase/migrations/`, **38 files, numbered 0002–0040, with no `0001` and no `0011`.** The 0001 baseline lives outside the folder at `docs/schema-reference/0001_azal_staging_baseline.sql` (413 lines; "NOT FOR PRODUCTION" header; creates `pgcrypto` only). No `0011` exists anywhere in the repo (audit finding D11 of 2026-12-01; still true).

Rebuild order, as `tools/staging/bootstrap.sh` does it: the 0001 baseline, then the files listed in `supabase/production-applied.txt` **in the order listed there**, which is **not numeric**. For example `0019` is listed before `0018`, `0021`–`0023` after `0036`, and `0005`, `0037`–`0040` last. The file records the order in which production was changed; a fresh build in numeric order needs each file's own "Apply after …" note checked. `0034` is deliberately absent from that list.

| # | File | What it says it is | Production apply position (`production-applied.txt`) |
|---|---|---|---|
| 0002 | `0002_p2_fixes.sql` | AZAL P2-FIX incremental patch for the already-created staging schema. | 1 |
| 0003 | `0003_membership_provisioning.sql` | membership provisioning (Claude, ACCT; found by ChatGPT's PR #28 review). | 2 |
| 0004 | `0004_ordering_functions.sql` | real pickup ordering + test-mode payments + guest points claims (Claude). | 3 |
| 0005 | `0005_reservations.sql` | table reservations (Claude). Apply after 0001-0004. Idempotent: safe to run twice. | 33 |
| 0006 | `0006_points_redeem.sql` | Majlis points redeemed at checkout (F-OWN-4, owner first test 2026-11-27) (Claude). | 4 |
| 0007 | `0007_points_increments.sql` | forward-only rewards correction. Keep 0006 immutable. | 5 |
| 0008 | `0008_profile_contact.sql` | name + mobile on the member profile (F-OWN-2, F-OWN-8; owner first test 2026-11-27) (Claude). | 6 |
| 0009 | `0009_order_notifications.sql` | idempotent NEW_ORDER restaurant alert outbox (Muse-approved ChatGPT slice). | 7 |
| 0010 | `0010_order_contact_phone.sql` | a contact mobile on every order (T-02 / F-OWN-16, owner 2026-11-27: "the kitchen must be able t | 8 |
| 0012 | `0012_kitchen_reject.sql` | (no header comment) | 9 |
| 0013 | `0013_member_number.sql` | 0013 T-23 membership number (owner order 2026-11-27 20:19; Claude). | 10 |
| 0014 | `0014_admin_customer_directory.sql` | 0014 T-08: admin-only customer directory email read. | 11 |
| 0015 | `0015_admin_team_access.sql` | 0015 T-14 ADM-4 + Muse A1/A2. | 12 |
| 0016 | `0016_t14_service_role_grants.sql` | 0016 F-T14-1: least-privilege table access for the Admin Edge Function. | 13 |
| 0017 | `0017_reporting_aggregation.sql` | 0017 T-25/T-26: immutable payment timestamp + role-shaped server-side summaries. | 14 |
| 0018 | `0018_claim_links_orders.sql` | AZAL 0018 (T-03, F-OWN-18): claimed guest orders enter the member's history. Claude. | 16 |
| 0019 | `0019_order_code.sql` | a persisted, unique, six-digit numeric order code (T-24) (Claude). Apply after 0001-0017. Idemp | 15 |
| 0020 | `0020_menu_trilingual.sql` | the menu becomes the site's single source of truth, in all three languages (Claude). | 17 |
| 0021 | `0021_tip_and_hst.sql` | T-30 (owner, 2026-11-29 14:07, binding) | 30 |
| 0022 | `0022_test_payments_guard.sql` | the test-payment stub can never mark a real order paid (Claude, 2026-11-29). | 31 |
| 0023 | `0023_options_and_stripe_test.sql` | dish options and extras priced on the server, and Stripe Checkout | 32 |
| 0024 | `0024_menu_manager.sql` | Menu manager (T-21, phase 1 of the admin rebuild) (Claude, 2026-11-29). | 18 |
| 0025 | `0025_admin_cancel_refund_points.sql` | Cancel, refund and points adjustment for the Admin (T-20 and T-13, phase 1c) (Claude, 2026-11-3 | 19 |
| 0026 | `0026_menu_identity_repair.sql` | every dish the site sells has a row it can be ordered under (Claude, 2026-11-30). | 20 |
| 0027 | `0027_pause_orders_ready_by.sql` | the kitchen can pause new orders, and promises a ready time when it accepts one (Claude, 2026-1 | 21 |
| 0028 | `0028_asap_flag_reject_before_accept.sql` | the kitchen sees ASAP orders in its Queue, and can reject an order only before accepting it (Cl | 22 |
| 0029 | `0029_partial_availability.sql` | when part of an order is unavailable, the customer decides (Claude, 2026-11-30). | 23 |
| 0030 | `0030_auto_ready.sql` | an order moves itself to Ready at the time the kitchen promised (Claude, 2026-11-30). | 24 |
| 0031 | `0031_order_tracking.sql` | the customer follows the order live, member or guest (Claude, 2026-11-30). | 25 |
| 0032 | `0032_member_offers_reorder.sql` | the member's own choice about offers, and "Order again" (Claude, 2026-11-30). | 26 |
| 0033 | `0033_email_sender.sql` | the order emails go out (Claude, 2026-12-01). Apply after 0031. Idempotent. | 27 |
| 0034 | `0034_stripe_refunds.sql` | refunds reach Stripe (Claude, 2026-12-01). Apply after 0023 (Stripe test), 0025, 0029 and 0033. | **not listed**: "NOT on production yet" |
| 0035 | `0035_email_fixes.sql` | two email fixes from Muse's staging trial of #13 (Claude, 2026-12-01). Apply after 0033. Idempo | 28 |
| 0036 | `0036_scheduled_slot_guard.sql` | a scheduled order keeps to its pickup time in the kitchen (Claude, 2026-12-01). | 29 |
| 0037 | `0037_reservation_emails.sql` | the table-booking emails go out (Claude, 2026-12-01). Apply after 0005 and 0033. Idempotent. | 34 |
| 0038 | `0038_reservation_host.sql` | the Management "Bookings" screen (Claude, 2026-12-01). Apply after 0005, 0015 and 0037. Idempot | 35 |
| 0039 | `0039_track_item_options.sql` | the order page shows each dish's size and extras (Claude, 2026-12-01). | 36 |
| 0040 | `0040_no_slot_cap.sql` | no limit on orders per pickup time (Claude, 2026-12-01). | 37 |

Seeds, in `supabase/seed/`:

| File | Role | Order note |
|---|---|---|
| `azal-menu-real.sql` | the real menu: 7 sections, 45 items, Ottawa prices, hours; retires the five provisional dishes | after `0020`; re-runnable |
| `azal-menu-options.sql` | 41 option groups, 113 choices, Ottawa option prices | after `0023` and after the menu seed |
| `azal-menu-provisional.sql` | older illustrative menu (9 dishes) | **`tools/staging/bootstrap.sh` loads this one**, not the real seed |
| `staging-sample-menu.sql` | retired 9-dish sample, ids `a2a10000-…` | never on production; every conflict is `DO UPDATE` |

## 7. Configuration and data rows a rebuild needs

In migrations (present after the migrations run): `app_settings` keys `payments_mode` (starts `off`), `claim_days`, `redeem_tiers`, `tip_rates_bps`, `scheduled_window_minutes`; tables `reservation_settings`, `order_notification_settings`, `azal_payments_lock` (one-way production latch, 0022).

**[NOT IN REPO]** (live data or dashboard state, never in a migration or seed as a value):

- The notification addresses currently set in `reservation_settings` and `order_notification_settings` (MUSE-REQUESTS #21 records them as routed to the kitchen inbox; the values are data).
- `reservation_settings.booking_enabled` and the payment mode as they stand live.
- The admin and staff accounts: `auth.users`, `user_roles`, `staff_branch_access`, `admin_team_invites`. No migration seeds an admin; accounts come from sign-up plus an invite or a manual role insert.
- All guest, order, payment, points, refund and reservation history.
- The HST registration number statement (`docs/owner-readiness.md` A5).
- The business facts the site still labels illustrative (street address, phone, final hours): BOARD.md "Pending owner".

## 8. Everything the rebuild needs that is NOT in the repo (consolidated)

1. The two cron jobs as real SQL in a migration **[NOT IN REPO: only as runbook text]**.
2. Extensions `pg_cron`, `pg_net`, Vault enablement.
3. Vault secrets `azal_email_cron_secret` and `azal_refund_cron_secret`, equal to the function secrets.
4. All Edge Function secret values (section 3). The repo has the names and the runbooks; the values live only in the dashboard and with the owner.
5. Supabase Auth configuration: providers, custom SMTP, email templates, redirect/site URLs, rate limits.
6. The database setting `azal.environment` on production.
7. Stripe account, test keys, webhook endpoint and its signing secret.
8. Resend account, domain verification, API keys.
9. DNS for `azalrestaurant.com`, and the `order@` / `info@` mailboxes.
10. GitHub: Pages source and branch, environment `staging` and its secret, branch protection.
11. Storage buckets, if any exist live.
12. Live data and the admin accounts (section 7).
13. The `0011` migration, if one ever existed outside the repo (only the owner or Muse can say).
14. A deploy workflow for the Edge Functions (deployment is manual today).

## 9. Risks a rebuild would hit (from the code, not tested)

- Hard-coded `https://aalshalfi.github.io/azal-restaurant/` as the default site URL in `email-sender-core.mjs`, `email-templates.mjs` and `order-email.js`, and in runbooks. A moved site needs `AZAL_SITE_URL` and `AZAL_SITE_ORIGINS` set, and the email logo URL follows it.
- `supabase-config.js` chooses production vs staging by hostname. A rebuilt or renamed host that is not listed there is treated as production.
- Bootstrap loads the provisional menu, so a rebuild by the script gives the wrong menu until the real seed and options seed are run.
- `production-applied.txt` is the apply record, but its order is not numeric, and `0034` (refunds) is not on production according to it (as of its last edit).
- Stripe live mode is refused in code (section 1).

## NOT verified

- Everything about the live projects: deployed function list and versions, `cron.job` rows, Vault contents, Auth settings, buckets, row counts, extension state. No credentials were used or available.
- That the runbook SQL for the cron jobs still matches what is deployed.
- That a bootstrap from `tools/staging/bootstrap.sh` plus this list yields a working system (not run; no database).
- Whether `production-applied.txt` is current beyond `0040`; it says `0034` is not on production, which I did not check.
- Names of variables read only by code paths I did not execute, for example conditionals in `*.js` files, were found by search, not by running; a dynamic name would be missed.
