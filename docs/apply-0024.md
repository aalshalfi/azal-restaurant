# Apply 0024: menu manager (sold out today, per-branch price, names, retire)

**Operator:** the owner. Production is applied by hand in the Supabase dashboard, as for every earlier
migration (see `docs/staging.md` §3).

**Approval and order (owner, 2026-11-29 22:13 Toronto):**
1. Apply 0024 to production first.
2. Then merge PR #132.

Staging (azal-staging) already has it:
- apply run 46345051574;
- verify run 46345122190.

## Needs only what production already has

0024 needs:
- 0014 and 0015, for the admin and manager roles and `admin_audit_log`;
- 0020, for the trilingual menu columns.

It does **not** need 0021, 0022 or 0023, which are not on production yet. CI pins this. The suite
`prod-menu-manager` in `tests/sql/run-suites.sh` runs all 42 menu-manager checks on production's own chain plus
0024, applied twice:
- 0002–0004, 0006–0010, 0012–0017;
- then 0019, 0018, 0020.

## What it changes

- Adds one nullable column, `branch_menu_items.sold_out_until`. Null means the dish is not paused, so every
  existing dish stays exactly as it is.
- Adds one trigger, `order_items_refuse_paused`. It refuses an order line for a dish whose pause is still in the
  future, with the code `item_unavailable`. Nothing is paused at apply time, so no order changes.
- Adds five functions:
  - `azal_menu_can_manage`;
  - `azal_admin_menu`;
  - `azal_admin_menu_set_availability`;
  - `azal_admin_menu_update_item`;
  - `azal_admin_menu_set_active`.

  Each one checks the caller's role. Each write also adds one row to `admin_audit_log`.
- No row is deleted, and no existing column, policy or function changes. The file is safe to re-run.

## Steps

1. Open Supabase, then the **production** project (`nrnkhnmlgkjytyryinlj`), then **SQL Editor**, then **New query**.
2. Paste the whole of `supabase/migrations/0024_menu_manager.sql` from branch `claude/project-thread-f7apk5`, and
   click **Run**. Expected result: "Success. No rows returned".
3. Check, in the same editor:

   ```sql
   select count(*) from information_schema.columns
    where table_name = 'branch_menu_items' and column_name = 'sold_out_until';             -- 1
   select count(*) from pg_trigger where tgname = 'order_items_refuse_paused';               -- 1
   select count(*) from pg_proc where proname like 'azal_admin_menu%' or proname = 'azal_menu_can_manage'; -- 5
   select count(*) from public.branch_menu_items where sold_out_until is not null;            -- 0
   ```

4. Tell Claude in the thread "تم". Claude then:
   - adds `0024_menu_manager.sql` to `supabase/production-applied.txt`;
   - merges PR #132.

## If something looks wrong

The storefront works with or without 0024: `menu-source.js` falls back to the old query. To take the pause out
of checkout, run:

```sql
drop trigger if exists order_items_refuse_paused on public.order_items;
```

This drops only the trigger. The column and the functions can stay; they do nothing on their own.
