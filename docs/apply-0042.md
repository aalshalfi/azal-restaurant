# Apply 0042: this order's points on the guest's tracking page

**Operator:** Muse, through `MUSE-REQUESTS.md` (#53). **Staging only.** Production needs the owner's own word naming this file.
**Needs:** 0039 (it re-creates 0039's `azal_order_track` and adds one key). Idempotent (create or replace).
**Why:** Owner Decision 29. Every paid guest order's private tracking page shows the same card, "Collect points from this order", with only this order's server-confirmed points, or "points pending" without a number until they exist.

## What it changes

`azal_order_track(p_order, p_secret)` returns everything it returned before, plus `guest_points`:

- `null` for a member's order, an unpaid order or a cancelled one (no card);
- `{"state":"pending","points":null}` before handover (guest points are written at handover, 0004);
- `{"state":"ready"|"claimed"|"expired","points":N}` from this order's own claim row.

It reads only the order's own claim row. There is no account lookup, so the page cannot reveal whether an email is registered. Same arguments, same access check (`azal_order_may_view`), same grants.

## Staging (azal-staging)

1. SQL editor: run `supabase/migrations/0042_track_guest_points.sql` as a whole file. Expected: Success, ending `commit;`.
2. Check (read-only):

   ```sql
   select position('guest_points' in pg_get_functiondef('public.azal_order_track(uuid, text)'::regprocedure)) > 0 as has_key;  -- true
   ```

3. Live check with the staging site: see #53 steps 4–6.

## Proof (CI)

`tests/sql/track-guest-points-behaviour.sql` (7 checks): unpaid → no card; paid before handover → pending without a number, the same for a registered and an unregistered email; after handover → this order's points and only them; a member's own order → no guest card. Pinned in `run-suites.sh`.
