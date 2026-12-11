# Apply 0052 — payment and refund fixes

**Status:** applied on staging and on production 2026-12-11 (owner's word in the project chat). Production payments_mode stays `test`.

## What it fixes

1. **The same points paid twice by card.** Two orders can be placed with the same points while both are unpaid. `pay_order_test` already locks and re-checks the balance, but the Stripe webhook (`azal_stripe_mark_paid`) did not: both payments went through and the balance went negative. Now the webhook takes the same per-member lock and re-checks the balance. A payment whose points are no longer there is not marked paid; it is flagged `needs_refund` (reason `points_insufficient`) and its card payment is queued to go back in full.
2. **A kitchen reject kept a paid order's money.** `staff_update_order(order, 'reject', reason)` cancelled the order but left it paid with no refund. It now goes through the same refund path as Management's cancel: test money is refunded at once; a Stripe payment gets one full refund request, the order stays `paid` until Stripe confirms, and the cancellation email waits for the money (0033). A Stripe order with no recorded payment_intent is cancelled and flagged `payment_needs_refund` (`kitchen_reject`) for Management.
3. **Money that arrived when it should not was only logged.** A second Checkout paid for an already-paid order, or a payment for a cancelled or expired order, wrote `payment_succeeded_needs_refund`/`payment_needs_refund` and nothing else. Now each such payment gets its own refund request (kind `extra`, one per payment_intent) for the amount Stripe took, sent by the existing stripe-refund function. An extra refund never counts against the order's own refunds and never marks the order refunded; when it succeeds the timeline shows `extra_payment_refunded`. A repeat event for the payment that already paid the order (same Checkout session or payment_intent) is a `duplicate` and is never refunded.

No page, edge function or secret changes. The stripe-refund function already sends any claimed request against its own payment_intent and amount.

## Staging

Run the **Staging migrations** workflow on this branch: `plan` first (it should list only `0052_payment_refund_fixes.sql`), then `apply`. Then the read-only checks below.

```sql
select pg_get_constraintdef(oid) from pg_constraint where conname = 'refund_requests_kind_check';
-- CHECK kind in ('full','partial','extra')
select indexname from pg_indexes where tablename = 'refund_requests' and indexname like 'refund_requests_%once';
-- refund_requests_extra_once, refund_requests_once
select has_function_privilege('anon', 'public.azal_stripe_mark_paid(uuid,text,text,integer,text,text)', 'EXECUTE') as anon_webhook,
       has_function_privilege('authenticated', 'public.staff_update_order__core(uuid,text,text)', 'EXECUTE') as auth_reject_core;
-- false | false
```

Behaviour: `tests/sql/payment-refund-fixes-behaviour.sql` (CI: full chain with 0052 applied twice, and a pin that it fails without 0052).

## Rollback (staging)

Re-run the function bodies from 0034 (`azal_refund_request_from_event`, `azal_refund_result`), 0023 (`azal_stripe_mark_paid`) and 0048 (`staff_update_order__core`), then delete any `kind = 'extra'` rows and restore the old check and `unique (order_id, kind)` constraint. Do not roll back production without the owner's word.

## Production

Only on the owner's word naming the release. Run `supabase/migrations/0052_payment_refund_fixes.sql` from the tested SHA in the production SQL Editor, run the checks above, and record it in `supabase/production-applied.txt`. Production's `payments_mode` is untouched.
