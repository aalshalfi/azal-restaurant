# Apply 0029: part of an order is unavailable, the customer decides

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:** staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor, on the owner's word.
**Concept (owner-approved 2026-11-30):** `docs/design-concepts/2026-11-30-partial-availability.png`.

## Needs only what production already has

0029 needs 0012, 0025, 0027 and 0028 before it. It does not need 0021–0023. The site works before it is applied: without the new columns the kitchen never shows the "Something is out of stock?" link, `order.html` says it cannot open the order, and the Majlis page shows no banner.

`tests/sql/run-suites.sh` runs 39 checks on production's own chain (`prod-partial`) and on the full chain (`full-partial`), and a pin that requires the suite to FAIL without 0029.

## What it changes

- `orders`: `removal_state` (pending | accepted | refused | expired), `removal_deadline`, `removal_refund_cents`, `removal_prep_minutes`, `removal_token_hash` (sha256 of the email-link secret; the secret itself is only in the outbox payload).
- `order_items`: `missing_at` (marked by the kitchen), `removed_at` (taken out when the customer continues).
- `order_outbox.event_type` now also allows `REMOVAL_PROPOSED`. The row is queued as `blocked`: nothing is emailed until the owner sets up a sender.
- Trigger `orders_hold_while_customer_decides`: an order cannot move forward while the customer is deciding.
- Functions: `azal_kitchen_propose_removal`, `azal_kitchen_settle_removals` (staff), `azal_order_removal`, `azal_order_removal_answer` (customer: member by session, guest by link secret or order email).
- Money: Continue lowers subtotal, tax and total and records `partial_refund_succeeded` (test provider) or `refund_due` (real provider, never auto-refunded). Cancel or no answer in 10 minutes cancels the order and refunds in full through the existing `azal_admin_refund_effects`. Points used are returned; points earned follow the new total.

No row is deleted. Safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0029_partial_availability.sql` and click **Run**. Expected: Success. Check the last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from information_schema.columns where table_name='orders' and column_name like 'removal\_%';          -- 5
   select count(*) from information_schema.columns where table_name='order_items' and column_name in ('missing_at','removed_at'); -- 2
   select count(*) from pg_trigger where tgname='orders_hold_while_customer_decides';                                    -- 1
   select count(*) from pg_proc where proname in ('azal_kitchen_propose_removal','azal_kitchen_settle_removals','azal_order_removal','azal_order_removal_answer'); -- 4
   select count(*) from public.orders where removal_state is not null;                                                   -- 0
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
