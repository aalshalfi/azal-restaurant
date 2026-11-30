# Apply 0025: cancel, refund and points adjustment (Admin only)

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:**
1. Staging first: the Staging migrations workflow on this branch, with `plan` and then `apply`.
2. Production: by hand in the SQL Editor, on the owner's word.

## Needs only what production already has

0025 needs 0014/0015 (roles and `admin_audit_log`), 0006 (points ledger) and 0004 (orders and payment events). It does **not** need 0021–0023.

`tests/sql/run-suites.sh` runs all 51 checks on both chains:
- `prod-cancel-refund`: production's own chain, then 0024, then 0025 twice;
- `full-cancel-refund`: the full chain.

## What it changes

- `points_ledger`:
  - adds a new entry type, `adjustment`, which can be positive or negative but never 0;
  - the existing types keep their signs.
- `points_claims.status` can also be `voided`. A guest cannot claim points from an order that was cancelled or refunded.
- `orders.cancel_reason`: the restaurant's reason, which the customer sees. The kitchen's `rejection_reason` is left as it is.
- An index on `admin_audit_log`, used to find an earlier answer to the same request key.
- Three Admin-only RPCs:
  - `azal_admin_order_cancel`;
  - `azal_admin_order_refund`;
  - `azal_admin_points_adjust`.

  Each one writes one audit row. A repeated key returns the first answer.
- Four private helpers that no client may call.
- **Refunds are test refunds only.** An order paid through `azal-test` is recorded as refunded. Any other provider gets `refund_requires_provider`, and nothing changes.

No row is deleted, and no order snapshot or total changes. The file is safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0025_admin_cancel_refund_points.sql` and click **Run**. Expected result: Success.
2. Check:

   ```sql
   select count(*) from pg_proc where proname in ('azal_admin_order_cancel','azal_admin_order_refund','azal_admin_points_adjust'); -- 3
   select count(*) from information_schema.columns where table_name='orders' and column_name='cancel_reason';                  -- 1
   select pg_get_constraintdef(oid) like '%adjustment%' from pg_constraint where conname='points_ledger_entry_type_check';      -- true
   select count(*) from public.points_ledger where entry_type='adjustment';                                                    -- 0
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
