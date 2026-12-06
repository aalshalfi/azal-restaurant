# Apply 0041: menu photo failures, seen by the owner

**Operator:** Muse, through `MUSE-REQUESTS.md` (#53). **Staging only.** Production needs the owner's own word naming this file.
**Needs:** 0015 (`azal_is_admin`). Independent of 0016–0040. Idempotent (safe to run twice).
**Why:** Owner Decision 30. When a dish photo fails to load in a guest's browser (after one retry), the menu shows the designed no-photo card and records the failure once, so the owner can see which dish photos break.

## What it adds

- Table `public.menu_photo_failures`: one row per dish (`menu_item_id`, `cause` = `load_error` or `offline`, first and last failure time, a counter). No IP, no user, no user agent, no URL.
- Function `public.log_menu_photo_failure(p_item uuid, p_cause text)`: callable by anyone (anon), counts a dish at most once per hour, ignores unknown dishes and causes silently, never touches `menu_items`.
- Read access: admins only (RLS). Guests can call the function and nothing else.

## Staging (azal-staging)

1. SQL editor: run `supabase/migrations/0041_menu_photo_failures.sql` as a whole file. Expected: Success.
2. Checks (read-only):

   ```sql
   select to_regclass('public.menu_photo_failures') is not null as table_ok;                                  -- true
   select has_function_privilege('anon', 'public.log_menu_photo_failure(uuid,text)', 'execute') as anon_call; -- true
   select has_table_privilege('anon', 'public.menu_photo_failures', 'select') as anon_read;                  -- false
   ```

3. Behaviour (staging only): pick any dish id, then run the call twice and read the row.

   ```sql
   select public.log_menu_photo_failure((select id from public.menu_items limit 1), 'load_error');
   select public.log_menu_photo_failure((select id from public.menu_items limit 1), 'load_error');
   select cause, failures from public.menu_photo_failures;  -- one row: load_error, 1 (the second call is inside the hour)
   delete from public.menu_photo_failures;                  -- leave the table clean
   ```

## Proof (CI)

`tests/sql/photo-failures-behaviour.sql` (11 checks): a guest logs a failed photo, at most one count per dish per hour, the catalogue fact untouched, the owner can read it and a signed-in customer cannot. Pinned in `run-suites.sh` (fails on the chain without 0041).
