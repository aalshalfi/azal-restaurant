# Apply 0027: pause new orders, and the ready time the kitchen promises

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:** staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor, on the owner's word.

## Needs only what production already has

0027 needs 0015 (managers, `admin_audit_log`) and the baseline orders tables. It does not need 0021–0023. The site works before it is applied (the pages step back when the columns are missing) and after.

`tests/sql/run-suites.sh` runs 25 checks on production's own chain (`prod-pause-ready-by`) and on the full chain (`full-pause-ready-by`).

## What it changes

- `branches.orders_paused_until`, `branches.orders_paused_reason`: while the time is in the future the branch takes no new order.
- Trigger `orders_refuse_paused_branch` on `orders` (before insert): refuses a new order while paused (`orders_paused`). Orders already placed are untouched.
- `orders.ready_by`: the time the kitchen promised when it accepted.
- RPCs, for the branch's staff, its manager or the Admin only:
  - `azal_branch_pause_orders(branch, minutes, reason)`: pause 1–1440 minutes, or resume with 0; audited (`orders_paused` / `orders_resumed`);
  - `azal_kitchen_set_ready_by(order, minutes)`: 1–240 minutes, accepted or preparing orders only; written as an order event.

No row is deleted. Safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0027_pause_orders_ready_by.sql` and click **Run**. Expected: Success. Check the last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from information_schema.columns where table_name='branches' and column_name in ('orders_paused_until','orders_paused_reason'); -- 2
   select count(*) from information_schema.columns where table_name='orders' and column_name='ready_by';                                     -- 1
   select count(*) from pg_trigger where tgname='orders_refuse_paused_branch';                                                               -- 1
   select count(*) from pg_proc where proname in ('azal_branch_pause_orders','azal_kitchen_set_ready_by','azal_service_can_access');        -- 3
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
