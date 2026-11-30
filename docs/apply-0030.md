# Apply 0030: an order turns Ready by itself at the promised time

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:** staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor, on the owner's word.
**Owner directive:** LIVE-CHAT, 2026-11-30 16:12 Toronto: an accepted order with a ready time moves to Ready when that time arrives; Ready by hand before it stays; Hand over stays manual.

## Needs only what production already has

0030 needs 0027 (`orders.ready_by`) and 0029 (`orders.removal_state`). The site works before it is applied: the kitchen screen's call answers 404 and is ignored, and orders move only by hand, as today.

`tests/sql/run-suites.sh` runs 31 checks on production's own chain (`prod-auto-ready`) and on the full chain (`full-auto-ready`), and a pin that requires the suite to FAIL without 0030.

## What it changes

- New function `azal_settle_auto_ready(branch, order)`: moves paid orders in Accepted/Cooking whose `ready_by` has passed to Ready, skipping any order waiting for the customer's answer (0029). Not callable by any signed-in user.
- New function `azal_kitchen_settle_ready(branch)`: the kitchen screen calls it on each refresh (every 20 s); the branch's staff, its manager or the Admin only.
- Each move writes an `order_events` row `auto_ready` with no actor and the promised time. Management shows it as "Ready · automatically at the promised time".

No table or column changes. No row is deleted. Safe to re-run.

**Limit:** the move happens on the kitchen screen's next refresh after the time, so it needs the kitchen screen open (it always is during service). A customer page can later call the same core for its own order.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0030_auto_ready.sql` and click **Run**. Expected: Success. The last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from pg_proc where proname in ('azal_settle_auto_ready','azal_kitchen_settle_ready');   -- 2
   select has_function_privilege('authenticated','public.azal_settle_auto_ready(text,uuid)','execute');      -- false
   select has_function_privilege('authenticated','public.azal_kitchen_settle_ready(text)','execute');        -- true
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
