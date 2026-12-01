# Put the full real menu on production (MUSE-REQUESTS #19)

**What it is:** the restaurant's actual menu (MENU-DATA.md, owner-provided): 45 dishes in 7 sections with their
real prices, sizes and extras, shown on the owner-approved full-menu page (`docs/design-concepts/2026-12-01-menu-*.png`).
**Branch:** `claude/project-thread-rnzwpe`. **Production only on the owner's own word.** Staging needs no word.

## Why production needs three migrations first

The real menu has sizes and extras (a Half Chicken Mandi is +$8.40). Production does not have 0021, 0022, 0023,
and today's production `place_order` **silently ignores** the options a guest picks: a Half would be charged as a
Quarter (CI pins this in `tests/sql/options-ignored-pre0023.sql`). So the order is fixed:

1. `supabase/migrations/0021_tip_and_hst.sql`
2. `supabase/migrations/0022_test_payments_guard.sql` (runbook `docs/apply-0022.md`)
3. `supabase/migrations/0023_options_and_stripe_test.sql` (runbook `docs/apply-0023.md`)
4. `supabase/seed/azal-menu-real.sql`
5. `supabase/seed/azal-menu-options.sql`
6. Merge the branch (the storefront switches to the 45 dishes in the same step).

None of 0021–0023 redefines anything 0024–0036 changed (checked function by function), and CI applies the
candidates on production's recorded chain and then both seeds, twice (`tests/sql/rehearse-staging-flow.sh`, step 4b).

**Test payments keep working.** With `payments_mode = 'test'`, no real payment provider and no
`azal.environment = 'production'` tag, 0022 lets test payments through exactly as today. The owner's decision of
2026-12-01 (test mode stays until the Stripe step) is not touched. Do **not** set the production tag and do **not**
change `payments_mode` as part of this request.

**Nothing is deleted.** The five old sample dishes and the old category names are set inactive, not removed, because
past orders point at them.

## Checks after step 5 (production SQL editor, read-only)

```sql
select count(*) from public.menu_items mi join public.menu_categories c on c.id = mi.category_id
 where mi.active and c.active;                                                        -- 45
select slug from public.menu_items where active and category_id is null;              -- expect no rows; list any
select count(*) from public.menu_categories where active;                             -- 7
select count(*) from public.branch_menu_items b join public.menu_items mi on mi.id = b.menu_item_id
 where mi.active and b.branch_slug = 'ottawa' and b.available;                        -- 45
select count(*) from public.menu_item_option_groups g join public.menu_items mi on mi.id = g.menu_item_id
 where mi.active;                                                                     -- 41
select slug, price_cents from public.branch_menu_items b join public.menu_items mi on mi.id = b.menu_item_id
 where mi.slug in ('chicken-mandi','lamb-mandi','family-lamb-mandi','hummus','adeni-chai') order by 1;
-- adeni-chai 475, chicken-mandi 1555, family-lamb-mandi 6595, hummus 835, lamb-mandi 2755
select locked from public.azal_payments_lock;                                         -- false
select value from public.app_settings where key = 'payments_mode';                    -- test (unchanged)
```

## Live check after the merge (published site, phone and desktop)

1. Menu shows 7 sections and 45 dishes; the section bar jumps to Desserts; search "burrito" shows 3.
2. Add a Half Chicken Mandi with sliced almonds: the button reads `Add · $24.90`; the bag shows $24.90.
3. Place it as a test order. Kitchen and receipt show "Half" and "Sliced almonds"; the total before tax is $24.90.
4. Cancel the test order in Management.
