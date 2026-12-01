# Apply 0039: the order page shows each dish's size and extras

**Operator:** Muse, through `MUSE-REQUESTS.md` (#23). Staging now. Production only on the owner's own word.
**Needs:** 0031 (order tracking) and 0023 (options). Independent of 0032–0037.
**Defect:** live test of 2026-12-01 (menu thread): the customer's confirmation / tracking page listed "1× Chicken Mandi" without "Half" or "Sliced almonds", while the kitchen screen and the receipt showed them.

## What it changes

`azal_order_track()` (0031) is re-created with one more key per line, `options: [{name_en, name_fr, name_ar, quantity}]`, read from `order_item_options`. Same arguments, same access check (`azal_order_may_view`), same grants. `track.js` shows them under the dish in the page's language: "Half · Sliced almonds · Extra Sahawiq × 2". Without 0039 the page still works and simply shows no options (the field is absent).

## Staging (azal-staging)

1. Apply `supabase/migrations/0039_track_item_options.sql` (idempotent). Expected: Success, ending `commit;`.
2. Check against the last paid order that has options:

   ```sql
   select public.azal_order_track(o.id, o.track_token)->'items'
     from public.orders o
    where exists (select 1 from public.order_items i join public.order_item_options x on x.order_item_id = i.id where i.order_id = o.id)
      and o.track_token is not null
    order by o.placed_at desc limit 1;
   ```

   Expected: the dish with options carries `"options": [{"name_en": "Half", …}, …]`; other dishes `"options": []`.
3. On the staging site, order a Chicken Mandi with Half + Sliced almonds, pay with the test card, open the order page and tap Details. Expected: under "1× Chicken Mandi", the small line "Half · Sliced almonds".

## Production

The owner's word is given (2026-12-01 12:12 Toronto, MUSE #23). Same file and step 2's check, only after staging passes; then record 0039 in `supabase/production-applied.txt`.

## Proof (CI)

`tests/sql/track-options-behaviour.sql` on the full chain + 0039 (applied twice): 5 PASS. `run-suites.sh` pins it: on the full chain WITHOUT 0039, "the Mandi line carries its size and extras" fails with NULL. Browser: `tests/order-tracking.browser.mjs` part 12 (EN and AR, 320 px).
