# CTO review of Muse's full audit (FULL-AUDIT.md, baseline `c68c03b`)

**Reviewer:** Claude (CTO role) · **Date:** 2026-12-02 22:55 Toronto · **Reviewed at:** `main` @ `6b2cb90` (160 commits after the audit baseline)

## Method, and what I did NOT do

- I re-checked the audit's code-level claims against the current `main` by reading the files named (grep + read). I did not open the live site, Stripe, or either Supabase project: I have no browser and no credentials in this session.
- **NOT verified by me:** every live-site, dashboard and measurement claim (responsive run, Today vs Reports figures, Stripe activation %, kitchen screen observations). I take those as Muse's evidence.

## Verdict

The audit is **sound and useful**: its main conclusion (strong backend, short launch list) matches the code. Of the 9 code claims I spot-checked, 8 still hold on today's `main` and **1 is wrong**. I add **one launch blocker the audit under-rates**, and I re-order the launch list.

## Claims checked against code

| Audit ID | Claim | My check on `main` @ `6b2cb90` | Result |
|---|---|---|---|
| E-C1 | Stripe refuses live mode | `stripe-core.mjs:115` (503 without a test key), `:144` (`not_test_mode`), `:191` (`live_events_refused`), `:194` | **Confirmed** |
| E-C3 | Founder bonus not implemented | no migration contains "founder" | **Confirmed** |
| E-H3 | Cron only in runbooks | `cron.schedule` appears only in `docs/apply-0033.md:43`, `docs/apply-0034.md:30` | **Confirmed** |
| E-M1 | Guest phone required | `checkout.js:659` `if (guestMode && !rawPhone) showError("phone_required")` | **Confirmed** |
| E-M2 | Server allows the 5,000-pt tier | **Wrong.** Migration `0007_points_increments.sql:21-44` rewrites `redeem_tiers` to `10000:1000` and adds trigger `app_settings_guard_redeem_tiers` that raises `invalid_redeem_config` on any other value. The audit read the 0006 seed and missed 0007. | **Refuted** — close it (a one-line read on production can confirm the row, but no fix is needed) |
| E-M10 | Test cards printed to customers; "reporting gate" wording | `checkout.js:242,264`; `staff.js:136` `summaryUnavailable` | **Confirmed** |
| E-L1 | `pulse.js`, `order-email.js` loaded by no page | no `.html` references either | **Confirmed** |
| E-L9 | `livemode !== false` pattern | `stripe-core.mjs:144,191,194` | **Confirmed** (by design today; becomes the live-mode change in E-C1) |
| — | Config chooses environment by hostname | `supabase-config.js` | **Confirmed**, and it creates a new risk for the staging mirror (below) |

## What the audit misses or under-rates

1. **Account emails will not reach real customers (raise E-H4 to Critical).** Supabase's own docs: without custom SMTP, Auth "will refuse to deliver messages to addresses that are not part of the project's team", at 2 per hour. The audit treats this as a speed problem (~3/hour). It is a delivery problem: sign-up confirmation and password reset fail outright for customers. Request #40 is therefore a launch blocker.
2. **Resend Free caps the business at ~100 emails/day** (3,000/month, no overage). With order emails, booking emails and Auth mail on the same account, a busy day can hit the cap. That is a spending decision for the owner (Resend Pro, $20/month), best taken at launch.
3. **The staging mirror would talk to production.** The planned mirror (#26) lives on the same host as production (`aalshalfi.github.io`), and `supabase-config.js` picks the database by host. Without a build-time override, staging would use the production database, and the two sites share `localStorage` (cart, language). Fix recorded under #26.
4. **Supabase Free pauses inactive projects after 7 days.** Staging is at risk now; production after launch only on a slow week. One more reason to move production to Pro on the day real money flows.

## Re-ordered launch list (what blocks real customers, in build order)

1. Custom SMTP for Auth on the domain (#40) — today real customers cannot confirm or reset.
2. Founder ×1.3 in earn + guest-claim paths (E-C3) — a written promise.
3. Cron schedules into a migration (E-H3) — 1 hour, removes a silent rebuild failure.
4. Production refund chain 0034, rehearsed on staging first (E-H2) — owner's word for production.
5. Stripe live enablement in code + the owner's Stripe activation on the right legal entity (E-C1/C2) — owner's word and his account.
6. Daily encrypted export + one restore rehearsal (#31, #33) — before real money.
7. Copy pass gated on payments mode (E-M10) and guest phone optional (E-M1).

Everything else in the audit's G2/G3 I accept as ordered, except E-M2, which is closed.

## Owner decisions this review surfaces

- Supabase Pro ($25/month): recommend at launch, not now.
- Resend Pro ($20/month): recommend at launch, not now.
- One DNS record now, `staging.azalrestaurant.com` → the mirror: recommended, touches neither the site nor mail.
- Stripe legal entity and activation: his account, his step (E-C2).
