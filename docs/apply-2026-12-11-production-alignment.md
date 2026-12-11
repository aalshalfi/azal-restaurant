# Production alignment and 0034, 2026-12-11

Applied by Claude through the Supabase connector, on the owner's word in the Claude project chat
("with the refund system"). Production project `nrnkhnmlgkjytyryinlj`; staging `msvmrwxiatxnldqtxspw` was only read.

## What ran on production
1. `docs/production-2026-12-11/align_functions.sql`: `CREATE OR REPLACE` for 51 functions, copied from staging.
   - `azal_admin_menu_set_active`: production's copy named 6 audit columns but gave 5 values, so retiring or
     restoring a menu item failed. Staging (and this repository's migrations) had the correct version.
   - Five kitchen wrappers (`azal_branch_pause_orders`, `azal_kitchen_propose_removal`,
     `azal_kitchen_set_ready_by`, `staff_update_order` x2): staging's copies use parameter names where this
     repository's migrations use `$1`/`$2`. Same behaviour; both projects now carry the named form.
   - 45 functions whose code was identical but whose stored text differed (indentation, older comments).
2. `docs/production-2026-12-11/stripe_refunds.sql`: migration 0034's refund system as staging has it
   (`refund_requests`, 4 functions, the `order_events` trigger, the newer `azal_admin_order_refund` and
   `azal_admin_refund_effects`). Written to be safe to run twice.
3. Production's `supabase_migrations.schema_migrations` now lists the 49 versions 0002-0051 (no 0011), exactly as
   staging's does. No table or data changed in this step.

Not changed: `payments_mode` stays `'test'` on production; the `backup_20261128` schema; cron jobs, vault secrets and
Edge Functions (production still has only `admin-team-access` and `email-sender`; the stripe-* functions are staging only).

## Checks
- Fingerprints of both projects after the apply (every table, column, default, constraint, index, RLS flag, policy,
  trigger, and every function's code, settings and grants) are equal. Two differences remain by design:
  `payments_mode` (`test` on production, `stripe_test` on staging) and the column order of `orders`
  (`rejection_reason` sits at a different position; same columns, types and defaults).
- `tests/sql/fresh-db.sh` built locally twice, with the `full` chain and with `production-applied.txt`'s order plus
  0034 last: both give the same schema as the two projects, apart from the five wrappers above (`$1`/`$2` here,
  named on both projects).

## Not verified
- No guest or staff journey was run on the live site after the apply.
- The refund queue only takes orders paid through Stripe, and production takes no Stripe payments yet. Nothing on
  production would send a queued refund to Stripe until the stripe-refund function and its cron job exist there.
