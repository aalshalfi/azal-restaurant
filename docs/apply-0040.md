# Apply 0040: no limit on orders per pickup time

**Operator:** Muse, through `MUSE-REQUESTS.md` (#25). Staging first, then production. **The owner's word for production is given** (2026-12-01 12:05 Toronto, in the project chat: «بدون عدد محدد», "no set number", answering what the 5 per slot was).
**Needs:** 0023 (it re-creates 0023's `place_order`). Independent of 0024–0039.
**Why:** `place_order` refused an order with `slot_full` once one 15-minute pickup time held 6 orders (paid, or unpaid and younger than 15 minutes). Muse met it on staging during the menu drive (#19, after 5 paid orders). The owner wants no cap.

## What it changes

`place_order` is re-created exactly as 0023 wrote it, minus the capacity count, its advisory lock and the constant `c_slot_cap`. Same arguments, same checks (hours, too soon, pause, items, options, phone, tip, idempotency), same grants. Table bookings keep their own seat limit (0005, not touched).

## Staging (azal-staging), then Production

1. SQL editor: run `supabase/migrations/0040_no_slot_cap.sql` as a whole file. Expected: Success, ending `commit;`.
2. Check (read-only):

   ```sql
   select pg_catalog.position('slot_full' in pg_catalog.pg_get_functiondef('public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text, integer, integer)'::regprocedure)) = 0 as no_cap;  -- true
   ```

3. Staging only, optional: place 7 test orders for the same pickup time (the menu drive's way). Expected: all 7 accepted.
4. Production: record `0040` in `supabase/production-applied.txt`.

## Proof (CI)

`tests/sql/no-slot-cap-behaviour.sql`: 10 paid orders for one pickup time all accepted, idempotency and opening hours unchanged; on the chain WITHOUT 0040 the 7th order fails with `slot_full` (pinned in `run-suites.sh`).
