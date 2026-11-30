# Apply 0026: give five dishes back the ids the site sells

**Operator:** Muse, through `MUSE-REQUESTS.md`, and only once the owner has approved it for production.
**Order:**
1. Staging first: the Staging migrations workflow on this branch, with `plan` and then `apply`.
2. Production: by hand in the SQL Editor, on the owner's word.

## The problem it fixes

On production, five of the nine dishes on the menu cannot be ordered: Lamb Mandi, Chicken Mandi, Lamb Haneeth, Hummus and Adeni Chai. Any order holding one is refused at checkout with "Something in your order is no longer available." (Muse, MUSE-REQUESTS #3, and the owner's own order on 2026-11-30.)

Cause: production already held the old staging sample menu (ids `a2a10000-…`). Five of its slugs were the same as the real dishes' slugs. The provisional menu seed inserts "on conflict (slug) do update", so for those five it updated the old rows in place and kept their old ids. Its last lines then switched the whole old sample off. The site sells the dishes under the `a7a10000-…` ids, which therefore never existed for those five.

## What it changes

For each of the five dishes, and only where that collision actually happened:
- the old sample row's slug becomes `<slug>-sample-retired` (the row is kept, so past orders keep their history);
- the dish is created under the id the site sells, copying every column of the old row (names and descriptions in all three languages, story, badge, image, category), active;
- it gets its Ottawa row with the old row's price and sort order, **available**;
- any option groups on the old row move to the new one.

The four dishes that already work (Fahsa, Saltah, Sahawiq & Fresh Bread, Fresh Mango Juice) are not touched, so a price or availability a manager set on them stays. No row is deleted. The file is safe to re-run: a second run changes nothing.

Proof: `tests/sql/run-suites.sh` rebuilds production's exact state (its own chain, the staging sample, then the seed as it was) and runs 9 checks, including a real `place_order` with the five dishes. Without 0026 that order is refused with `item_unavailable`; with 0026 it is accepted.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0026_menu_identity_repair.sql` and click **Run**. Expected: Success, with five notices "restored … under a7a10000-…".
2. Check:

   ```sql
   select count(*) from public.menu_items where active and id::text like 'a7a10000-0000-4000-8000-00000000000%';         -- 9
   select count(*) from public.branch_menu_items where branch_slug = 'ottawa' and available
      and menu_item_id::text like 'a7a10000-0000-4000-8000-00000000000%';                                                -- 9 (fewer only if a manager has a dish Off)
   select count(*) from public.menu_items where id::text like 'a2a10000-0000-4000-8000-%';                               -- 9 (kept)
   select count(*) from (select slug from public.menu_items group by slug having count(*) > 1) d;                        -- 0
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
