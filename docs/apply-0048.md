# Apply 0048: the Kitchen's order actions refuse a Management-only (Admin) account

**Operator:** Muse, through `MUSE-REQUESTS.md`. **Staging:** applied 2026-12-07 (Staging migrations, apply). **Production:** the owner's word «انقل», 2026-12-08 13:07 Toronto, in the bookings thread.
**Needs:** 0004/0006/0012/0027/0028/0029/0036 (the four functions it guards). Run once, as a whole file.
**Why:** Request #44, Decision 17: no doorway from Management into the Kitchen. 0044 kept Admin out of bookings; this keeps an Admin-only identity out of accept, reject, ready, hand over, pause, ready-by and "something is out of stock".

## What it changes

- `staff_update_order` (both forms), `azal_branch_pause_orders`, `azal_kitchen_set_ready_by`, `azal_kitchen_propose_removal`: each body is renamed to `<name>__core` (unchanged, callable only from its guard) and a thin guard with the same name and arguments refuses with `not_kitchen` when the caller is Admin and not also staff or manager of that branch.
- Not changed on purpose: `azal_staff_can_access`, `azal_service_can_access` (printing 0046, reservations RLS and the settlers keep working for Admin).
- Management keeps its own tools: `azal_admin_order_cancel`, `azal_admin_order_refund`.

## Checks after applying (SQL editor, read-only)

```sql
select p.proname, p.prosrc like '%azal_kitchen_admin_only%' as guarded
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('staff_update_order','azal_branch_pause_orders','azal_kitchen_set_ready_by','azal_kitchen_propose_removal')
 order by 1;                                  -- 5 rows, all guarded = true
select count(*) from pg_proc where proname like '%\_\_core' and proname <> 'claim_guest_points__core';   -- 5
```

Live: the kitchen account accepts an order as before. Management signed in on staff.html gets "Management accounts can’t work kitchen orders".

## Proof (CI)

`tests/sql/kitchen-admin-deny-behaviour.sql` (14 checks), pinned in `run-suites.sh` (fails without 0048).

## Rollback

Per function: `drop function public.<name>(<args>); alter function public.<name>__core(<args>) rename to <name>;` then re-grant execute to authenticated.
