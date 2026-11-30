# Apply 0031: the customer follows the order (tracking), and a fix to 0029's check

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:** 0030 first, then 0031. Staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor, on the owner's word.
**Concept (owner-approved 2026-11-30 16:45 Toronto):** `docs/design-concepts/2026-11-30-tracking-mobile.png` and `-desktop.png`.

## Needs only what production already has

0031 needs 0029 (removal helpers) and 0030 (auto-Ready core). It does not need 0021–0023: optional columns (tip) are read through `to_jsonb()`. Before it is applied the site behaves as today: the confirmation after paying stays as it was, and the email link opens the choice card alone.

`tests/sql/run-suites.sh` runs 35 checks on production's own chain (`prod-tracking`) and on the full chain (`full-tracking`), and a pin that requires the suite to FAIL without 0031.

## What it changes

- `orders.track_token`: the secret of the customer's tracking link, made the first time a link is asked for.
- `azal_order_may_view(order, secret)`: the owner (signed in), the holder of the tracking or removal link, or a guest naming the order's email. Not callable directly.
- `azal_removal_may_answer` (0029) now calls it. **Security fix:** 0029's version returned NULL instead of false for a member's order when nobody was signed in, and "not NULL" let the caller through: anyone holding a member order's id could see and answer that order's missing-item question. The new check treats every unknown as a refusal.
- `azal_order_track(order, secret)`: the tracking view (status, times, items, money). It first settles an expired removal question and a passed ready time, so the customer sees what the kitchen sees.
- `azal_order_track_link(order, secret)`: the link to keep (`order.html?o=…&t=…`), the same each time.

No row is deleted. Safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0031_order_tracking.sql` and click **Run**. Expected: Success. The last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from information_schema.columns where table_name='orders' and column_name='track_token';                       -- 1
   select count(*) from pg_proc where proname in ('azal_order_may_view','azal_order_track','azal_order_track_link');               -- 3
   select has_function_privilege('anon','public.azal_order_track(uuid,text)','execute');                                           -- true
   select has_function_privilege('anon','public.azal_order_may_view(public.orders,text)','execute');                               -- false
   select count(*) from public.orders where track_token is not null;                                                                -- 0
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
