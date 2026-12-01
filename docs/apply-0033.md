# Apply 0033 and the email-sender function: the order emails go out

**Operator:** Muse, through `MUSE-REQUESTS.md` (#13). Staging needs no one's word. Production (migration, function deploy, schedule) only on the owner's own word.
**Concept (owner-approved 2026-11-30 19:14 Toronto):** `docs/design-concepts/2026-12-01-emails-mobile-1.png`, `-mobile-2.png`, `-desktop.png`.
**Brief:** `docs/email-notifications-brief.md`.

## What it is

- `supabase/migrations/0033_email_sender.sql`: the customer emails (confirmed, accepted, ready, cancelled) join the outbox; new rows are `queued` instead of `blocked`; the old backlog becomes `skipped` and is **never** sent; a cancellation email is `held` until its refund is recorded (it never claims a refund that has not happened); two service-role functions let the sender claim a batch (5-minute lease) and record each result (retries at 2, 4, 8, 16 minutes, then stays `failed` with its error).
- `supabase/functions/email-sender`: claims the batch, renders it with `_shared/email-templates.mjs`, sends through Resend with `Idempotency-Key: azal-outbox-<id>`, records the result. Sends nothing unless `EMAIL_ENABLED=true`. Only a caller with the `x-azal-cron` secret can start it.
- A schedule (pg_cron + pg_net, both free on Supabase) calls the function once a minute.
- `assets/email/azal-logo-email.png`: the AZAL logo as PNG (Gmail and Outlook do not show SVG). It is served by GitHub Pages, so it shows in emails only once the branch is merged and published.

Not in this step: reservation emails (reservations, 0005, are not on production), account emails (Supabase Auth SMTP, an owner step), real Stripe refunds (next step; until then a Stripe order's cancellation email stays `held`).

## Staging (azal-staging)

1. **Migration.** Staging migrations workflow, `plan` then `apply`, or paste the whole of `0033_email_sender.sql` in the staging SQL Editor and Run. Expected: Success, ending `commit;`. Then:

   ```sql
   select count(*) from pg_proc where proname in ('azal_email_claim','azal_email_result','azal_email_order_payload','azal_enqueue_customer_emails'); -- 4
   select count(*) from public.order_outbox where status = 'blocked' and last_error = 'sender_disabled';                                       -- 0
   select has_function_privilege('anon', 'public.azal_email_claim(integer)', 'execute');                                                       -- false
   ```

2. **A Resend key for staging.** In Resend → API Keys → Create: name `azal-staging`, permission **Sending access**, domain `azalrestaurant.com`. Copy it once. (The production key stays where it is.)

3. **Function secrets** (staging project → Edge Functions → Secrets):
   - `RESEND_API_KEY` = the staging key from step 2
   - `EMAIL_CRON_SECRET` = a new random string of 40+ characters (keep it for step 5)
   - `EMAIL_ENABLED` = `true`
   - `EMAIL_ALLOWLIST` = the test inboxes only, comma-separated (for example `info@azalrestaurant.com,<Muse's test inbox>`). On staging nobody else can receive mail.
   - `AZAL_SITE_URL` = `https://aalshalfi.github.io/azal-restaurant/`

4. **Deploy the function** from the PR branch: `supabase functions deploy email-sender --project-ref <staging-ref> --no-verify-jwt`. Check: a POST without the header returns 401; with the header returns `{"claimed":0,"sent":0,"failed":0}` (or a count).

5. **Schedule** (staging SQL Editor; replace the two placeholders):

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select vault.create_secret('<EMAIL_CRON_SECRET from step 3>', 'azal_email_cron_secret');
   select cron.schedule('azal-email-sender', '* * * * *', $job$
     select net.http_post(
       url := 'https://<staging-ref>.supabase.co/functions/v1/email-sender',
       headers := jsonb_build_object('content-type', 'application/json',
                  'x-azal-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'azal_email_cron_secret')),
       body := '{}'::jsonb);
   $job$);
   select jobname, schedule, active from cron.job where jobname = 'azal-email-sender';   -- 1 row, active
   ```

6. **Live checks** on the staging site, with an allowlisted email as the guest. After each, within 2 minutes the email arrives and looks like the concept:
   1. Place and pay an order → **Order confirmed** to the guest, **New order** to the restaurant inbox (if allowlisted).
   2. Accept it on the kitchen screen → **Kitchen accepted**, with the ready-by time.
   3. Mark it ready → **Ready for pickup**, the code in green.
   4. New order; on the kitchen screen mark one item unavailable → **Item unavailable**; its button opens the order page with the choice inside.
   5. New order; cancel it from Management → with test money the refund is immediate, so **Cancelled and refunded** arrives with the amount.
   6. Check the outbox:

      ```sql
      select event_type, status, attempts, last_error, sent_at from public.order_outbox order by id desc limit 15;
      ```

      Expected: the rows above `sent`, attempts 1, no error.

## Production (only on the owner's word)

Same steps 1, 3 (the production `RESEND_API_KEY` is already there; **no** `EMAIL_ALLOWLIST`), 4 and 5 on the production project, then one real test order end to end. Record the apply in `supabase/production-applied.txt`.

To stop all email at once: set `EMAIL_ENABLED=false` (nothing is claimed; rows wait), or `select cron.unschedule('azal-email-sender');`.
