# Apply 0028: ASAP orders in the kitchen Queue, and Reject only before Accept

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:** staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor, on the owner's word.

## Needs only what production already has

0028 needs 0012 (kitchen reject) and 0027 before it. It does not need 0021–0023. The kitchen screen works before it is applied: without the `asap` column it treats an order due within 26 minutes of being placed as ASAP, and it already hides Reject after Accept.

`tests/sql/run-suites.sh` runs 13 checks on production's own chain (`prod-asap-reject`) and on the full chain (`full-asap-reject`), and a pin that requires the suite to FAIL without 0028.

## What it changes

- `orders.asap` (boolean): true when the customer asked for "as soon as possible", false when they chose a time. Copied from the `placed` order event that `place_order` already writes, by the trigger `order_events_set_asap`; past orders are back-filled from the same events. `place_order` is not touched.
- `staff_update_order(order, 'reject', reason)`: refuses with `already_accepted` once the order is no longer new. After Accept, Management's cancel flow is the way out.

No row is deleted. Safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0028_asap_flag_reject_before_accept.sql` and click **Run**. Expected: Success. Check the last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from information_schema.columns where table_name='orders' and column_name='asap';                 -- 1
   select count(*) from pg_trigger where tgname='order_events_set_asap';                                             -- 1
   select count(*) from pg_proc where proname='staff_update_order' and prosrc like '%already_accepted%';             -- 1
   select count(*) from public.orders where asap is null and placed_at > now() - interval '7 days';                  -- 0
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
