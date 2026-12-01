# Apply 0034 and the stripe-refund function: refunds reach Stripe (test mode)

**Operator:** Muse, through `MUSE-REQUESTS.md` (#14). Staging only for now: production has no Stripe yet (0021–0023 are not applied there), so 0034 goes to production only together with them, on the owner's word.
**Needs:** 0023 (Stripe test), 0025, 0029, 0033 on the database; `stripe-checkout` and `stripe-webhook` already working on staging.

## What it changes

- `refund_requests`: one row per refund an order needs (`full` or `partial`), never two of the same kind, never more than was paid. Service role only.
- Management **cancel** or **refund** on a Stripe test order now works (it used to stop with "Refund it in Stripe"). Points are settled at once; the money is requested from Stripe; the order stays **Paid** (Management shows "Cancelled · refund due") until Stripe confirms, then turns **Refunded**.
- The customer's missing-item choice (0029): cancelling (or no answer in 10 minutes) asks Stripe for a full refund; continuing asks for the part.
- `functions/stripe-refund`: once a minute, sends each request to Stripe with `Idempotency-Key: azal-refund-<request id>`, checks a pending one again by its id, records the answer. A live key is refused.
- A full refund that Stripe confirms releases the held cancellation email (0033), with the amount.
- A Stripe payment whose `payment_intent` was never recorded is still refused (as before), so nothing can be cancelled into a refund that cannot happen.

## Staging (azal-staging)

1. Apply `supabase/migrations/0034_stripe_refunds.sql` (workflow `plan` then `apply`, or the SQL Editor). Expected: Success, ending `commit;`. Then:

   ```sql
   select count(*) from pg_proc where proname in ('azal_refund_claim','azal_refund_result','azal_refund_request_from_event'); -- 3
   select has_table_privilege('anon','public.refund_requests','select');                                                   -- false
   ```

2. Function secrets (staging): `REFUND_CRON_SECRET` = a new random string of 40+ characters. `STRIPE_SECRET_KEY` is already there (sk_test_).
3. Deploy: `supabase functions deploy stripe-refund --project-ref <staging-ref> --no-verify-jwt`. Check: 401 without the header; with it `{"claimed":0,...}`.
4. Schedule (staging SQL Editor):

   ```sql
   select vault.create_secret('<REFUND_CRON_SECRET>', 'azal_refund_cron_secret');
   select cron.schedule('azal-stripe-refund', '* * * * *', $job$
     select net.http_post(
       url := 'https://<staging-ref>.supabase.co/functions/v1/stripe-refund',
       headers := jsonb_build_object('content-type', 'application/json',
                  'x-azal-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'azal_refund_cron_secret')),
       body := '{}'::jsonb);
   $job$);
   ```

5. Live checks on staging, each with a Stripe test card (4242 4242 4242 4242):
   1. Pay an order; cancel it in Management. Expected: "…the refund is on its way through Stripe (test)". Within 2 minutes the Stripe test dashboard shows the refund, Management shows Refunded, and the guest gets **Cancelled and refunded** with the amount.
   2. Pay an order with two dishes; on the kitchen screen mark one missing; continue on the order page. Expected: a partial refund in Stripe for that dish plus its tax; the order stays Paid.
   3. Same, but tap Cancel the order. Expected: full refund in Stripe and the email.
   4. Check:

      ```sql
      select kind, amount_cents, status, attempts, stripe_refund_id, last_error from public.refund_requests order by created_at desc limit 10;
      ```

      Expected: `succeeded`, a `re_…` id, no error.

To stop it: `select cron.unschedule('azal-stripe-refund');` (requests wait, nothing is lost).
