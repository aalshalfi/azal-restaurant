# Apply 0050: one rule for pickup times; the checkout's list comes from the server

**Operator:** Muse, through `MUSE-REQUESTS.md`. **Staging first.** Production needs the owner's own word naming this file.
**Needs:** 0040 (it re-creates 0040's `place_order`). Independent of 0049. Idempotent (create or replace).
**Why:** Launch plan P1-2; diagnosis PR #192; observed in Request #51. The checkout offered Saturday 11:30 and 12:00, which `place_order` refused as "closed", because the page used a fixed 11:00–21:00 for every day while the server reads `branch_hours` per weekday (Sat 12:00–22:00, Sun 12:00–21:00).

## What it changes

- `azal_pickup_window(branch, day)` (internal): first pickup = opening + 20 min, last = closing − 15 min, for that weekday's hours. The only copy of that rule.
- `place_order`: 0040's function word for word, except its hours loop reads `azal_pickup_window`. Same arguments, checks, error codes and grants.
- `pickup_plan(p_branch default 'ottawa')` (anon + members, read-only): `{status, day, date, asap, slots, opens, tz}`. `slots` are minutes of the local day on the 15-minute grid. Every time listed passes `place_order`'s own checks at that moment. `status` is `open`, `before_open`, `closed_today` (list is for tomorrow) or `closed` (nothing today or tomorrow).
- The site (script.js / checkout.js) asks `pickup_plan` when the sheet opens and shows only that list. If the server has no 0050 (404) it keeps the old list, and `place_order` still refuses a wrong time as before.

## Staging (azal-staging)

Actions → **Staging migrations** → branch `staging` → action `apply` (or SQL editor: run `supabase/migrations/0050_pickup_slots.sql` as a whole file).

Checks (read-only, SQL editor):

```sql
select public.pickup_plan('ottawa');                                   -- a plan; on a Saturday or Sunday the first time is 12:30 or later
select weekday, opens_local, closes_local, closed from public.branch_hours where branch_slug = 'ottawa' order by weekday;
```

## Proof (CI)

- `tests/sql/pickup-slots-behaviour.sql` (35 checks): Friday 20:40 → Saturday 12:30 to 21:45 (38 times), never 11:30–12:15; Saturday before opening, open, late evening; weekdays unchanged; closed days; overnight hours; spring-forward Sunday; `place_order` refuses Saturday 11:30/12:00/12:15/22:00 and accepts 12:30/21:45; every time `pickup_plan` offers right now is accepted by `place_order`; visitors may call only `pickup_plan`. Pinned in `run-suites.sh` (fails without 0050).
- `tests/pickup-slots.browser.mjs` (12 checks): the sheet shows the server's list and sends Saturday 12:30 Toronto; nothing can be chosen while it loads; a list read before midnight keeps its date; fallback without 0050; closed; malformed answer ignored. On the old code 8 of them fail.

## Rollback

Re-run `0040_no_slot_cap.sql` (restores the earlier `place_order` body; identical behaviour). `pickup_plan` and the helpers can stay: without the site calling them they do nothing. The site falls back by itself if `pickup_plan` is dropped.
