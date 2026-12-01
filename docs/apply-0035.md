# Apply 0035 and redeploy email-sender: the two fixes from the #13 staging trial

**Operator:** Muse, through `MUSE-REQUESTS.md` (#15). Staging now. Production only together with 0033, on the owner's own word.
**Needs:** 0033 on the database. Independent of 0034.

## What it changes

1. **The restaurant's new-order alert can be sent.** Every `NEW_ORDER` row now carries the same payload as the customer emails (six-digit order code, customer name and phone, items, ASAP or scheduled). Before, every one failed with `render_order_code_required`. Alerts that failed for that reason in the last 6 hours are rebuilt and queued again once; older ones stay failed.
2. **The "kitchen accepted" email never says "soon".** The kitchen sets its promised time a moment after Accept, so the accepted email waits 45 seconds for it and is rebuilt whenever the time is set or changed before it goes out. With no promised time it shows the checkout estimate. A scheduled order always shows its own slot (with the day when it is not today), and its subject reads "pickup …" instead of "ready by …".
3. `email-sender` must be redeployed: the accepted-email template changed (`_shared/email-templates.mjs`).

## Staging (azal-staging)

1. Apply `supabase/migrations/0035_email_fixes.sql` (run once; it is idempotent). Expected: Success, ending `commit;`. Then:

   ```sql
   select count(*) from pg_trigger where tgname = 'orders_email_refresh_ready_by';                      -- 1
   select count(*) from public.order_outbox where event_type = 'NEW_ORDER'
     and last_error like 'render_order_code_required%' and created_at > now() - interval '6 hours';    -- 0
   ```

2. Redeploy `email-sender` with the files from `main` (same way as #13 step 4, JWT verification OFF). Check: no header gives 401; with the cron header gives 200.
3. Re-run the two checks that failed in #13:
   - **A.** Place and pay one ASAP test order (guest email on the allowlist). Within two minutes the `NEW_ORDER` row is `sent`:

     ```sql
     select event_type, status, attempts, last_error, payload->>'order_code' as code
       from public.order_outbox where order_id = '<order id>' order by created_at;
     ```

     Expected: `NEW_ORDER sent`, a six-digit code, `last_error` empty. The alert goes to the branch inbox, which is not on the allowlist, so on staging it may end `failed / not_on_allowlist`; that still proves it rendered. Either is a PASS; `render_…` is a FAIL.
   - **B.** Accept that order, then set a promised time (for example 20 minutes) within 45 seconds. The accepted email that arrives reads "AZAL order ######: ready by H:MM PM" with that time. Its subject never contains "soon".
   - **B2 (optional).** Accept a scheduled test order: the subject reads "pickup <its slot>".

## Production

Not before the owner's own word. 0033 and 0035 go together; then the `email-sender` deploy and its schedule as in `docs/apply-0033.md`.

## Roll back

Not needed for safety: 0035 only rebuilds email payloads and delays the accepted email by up to 45 seconds. To undo the delay alone, re-run the `azal_outbox_queue_on_insert` definition from 0033.
