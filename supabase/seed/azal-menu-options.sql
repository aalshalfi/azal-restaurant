-- AZAL dish options and extras — owner-provided (MENU-DATA.md, 2026-11-29), lifted unchanged from the
-- structured record at the end of azal-menu-real.sql into the option tables. Requires 0023.
--
-- Source of truth for options: tools/build-menu.mjs reads THIS file to put the options in menu.json,
-- and tests/menu-options.test.mjs fails if the two drift. Re-runnable: every row keys on its id.
-- Run after the menu seed (real or provisional). Rows for a dish the loaded menu does not carry are
-- skipped (insert ... select finds no dish), so the same file serves both menus.
--
-- Prices are CAD cents per unit of the dish, before tax. Wording that MENU-DATA.md did not record and
-- that is ours, not the restaurant's: the French and Arabic word for "Size" ("Taille", "الحجم"), and
-- the "No …" wording of the free "Remove toppings" choices. One limit is ASSUMED, not recorded:
-- Fahsa's Extra Sahawiq has no maximum in MENU-DATA.md, so it uses the 10 the other dishes state.
-- Pending owner: confirm those, and every option price, before go-live.

begin;

-- lamb-mandi-special-deal
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000001', mi.id, 'Drink', 'Boisson', 'المشروب', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'lamb-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000001', g.id, 'Pepsi', 'Pepsi', 'Pepsi', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000001'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000002', g.id, 'Pepsi Zero', 'Pepsi Zero', 'Pepsi Zero', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000002'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000003', g.id, 'Coke', 'Coke', 'Coke', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000003'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000004', g.id, 'Coke Diet', 'Coke Diet', 'Coke Diet', 1, true, 40
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000004'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000005', g.id, '7up', '7up', '7up', 1, true, 50
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000005'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000006', g.id, 'Crush Orange', 'Crush Orange', 'Crush Orange', 1, true, 60
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000006'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000007', g.id, 'Canada Dry', 'Canada Dry', 'Canada Dry', 1, true, 70
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000007'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000008', g.id, 'Fanta Orange', 'Fanta Orange', 'Fanta Orange', 1, true, 80
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000001'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000008'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000002', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'lamb-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000009', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000002'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000009'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000010', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000002'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000010'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000011', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000002'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000011'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000003', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'lamb-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000012', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000003'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000012'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000013', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000003'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000013'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000014', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000003'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000014'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- chicken-mandi-special-deal
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000004', mi.id, 'Drink', 'Boisson', 'المشروب', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'chicken-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000015', g.id, 'Pepsi', 'Pepsi', 'Pepsi', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000015'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000016', g.id, 'Pepsi Zero', 'Pepsi Zero', 'Pepsi Zero', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000016'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000017', g.id, 'Coke', 'Coke', 'Coke', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000017'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000018', g.id, 'Coke Diet', 'Coke Diet', 'Coke Diet', 1, true, 40
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000018'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000019', g.id, '7up', '7up', '7up', 1, true, 50
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000019'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000020', g.id, 'Crush Orange', 'Crush Orange', 'Crush Orange', 1, true, 60
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000020'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000021', g.id, 'Canada Dry', 'Canada Dry', 'Canada Dry', 1, true, 70
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000021'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000022', g.id, 'Fanta Orange', 'Fanta Orange', 'Fanta Orange', 1, true, 80
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000004'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000022'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000005', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'chicken-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000023', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000005'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000023'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000024', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000005'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000024'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000025', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000005'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000025'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000006', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'chicken-mandi-special-deal'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000026', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000006'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000026'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000027', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000006'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000027'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000028', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000006'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000028'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- muqalqal-meat
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000007', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'muqalqal-meat'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000029', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000007'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000029'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000030', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000007'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000030'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- liver
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000008', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'liver'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000031', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000008'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000031'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000032', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000008'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000032'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- yemeni-dry-white-beans
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000009', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'yemeni-dry-white-beans'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000033', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000009'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000033'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000034', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000009'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000034'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- beans-mudara
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000010', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'beans-mudara'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000035', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000010'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000035'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000036', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000010'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000036'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- shakshuka
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000011', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'shakshuka'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000037', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000011'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000037'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000038', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000011'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000038'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- yemeni-foul
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000012', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'yemeni-foul'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000039', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000012'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000039'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000040', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000012'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000040'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- chicken-mandi
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000013', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'chicken-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000041', g.id, 'Quarter', 'Quart', 'ربع', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000013'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000041'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000042', g.id, 'Half', 'Moitié', 'نصف', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000013'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 840 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000042'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000043', g.id, 'Whole', 'Entier', 'كامل', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000013'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 3000 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000043'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000014', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'chicken-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000044', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000014'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000044'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000045', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000014'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000045'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000046', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000014'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000046'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000015', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'chicken-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000047', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000015'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000047'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000048', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000015'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000048'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000049', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000015'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000049'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000016', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 40
from public.menu_items mi where mi.slug = 'chicken-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000050', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000016'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000050'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- lamb-mandi
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000017', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000051', g.id, 'Single', 'Simple', 'فردي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000017'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000051'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000052', g.id, 'Double', 'Double', 'مزدوج', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000017'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 840 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000052'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000018', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000053', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000018'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000053'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000054', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000018'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000054'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000055', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000018'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000055'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000019', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000056', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000019'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000056'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000057', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000019'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000057'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000058', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000019'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000058'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000020', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 40
from public.menu_items mi where mi.slug = 'lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000059', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000020'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000059'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- haneeth-lamb
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000021', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'haneeth-lamb'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000060', g.id, 'Single 250G', 'Simple 250 g', 'فردي 250 غرام', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000021'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000060'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000061', g.id, 'Double', 'Double', 'مزدوج', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000021'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 840 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000061'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000022', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'haneeth-lamb'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000062', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000022'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000062'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000063', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000022'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000063'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000064', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000022'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000064'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000023', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'haneeth-lamb'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000065', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000023'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000065'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000066', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000023'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000066'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000067', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000023'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000067'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- family-lamb-mandi
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000024', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'family-lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000068', g.id, 'Small 2–3', 'Petit 2–3', 'صغير 2–3', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000024'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000068'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000069', g.id, 'Large 5–6', 'Grand 5–6', 'كبير 5–6', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000024'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 6000 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000069'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000025', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'family-lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000070', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000025'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000070'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000071', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000025'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000071'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000072', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000025'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000072'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000026', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'family-lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000073', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000026'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000073'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000074', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000026'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000074'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000075', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000026'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000075'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000027', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 40
from public.menu_items mi where mi.slug = 'family-lamb-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000076', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000027'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000076'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- family-mix-mandi
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000028', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'family-mix-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000077', g.id, 'Small 2–3', 'Petit 2–3', 'صغير 2–3', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000028'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000077'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000078', g.id, 'Large 5–6', 'Grand 5–6', 'كبير 5–6', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000028'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 5160 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000078'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000029', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'family-mix-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000079', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000029'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000079'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000080', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000029'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000080'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000081', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000029'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000081'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000030', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'family-mix-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000082', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000030'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000082'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000083', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000030'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000083'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000084', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000030'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000084'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000031', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 40
from public.menu_items mi where mi.slug = 'family-mix-mandi'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000085', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000031'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000085'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- fahsa
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000032', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'fahsa'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000086', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000032'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000086'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000087', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000032'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000087'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000033', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 20
from public.menu_items mi where mi.slug = 'fahsa'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000088', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000033'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000088'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- salta
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000034', mi.id, 'Add bread', 'Ajouter du pain', 'إضافة خبز', false, 0, 1, 10
from public.menu_items mi where mi.slug = 'salta'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000089', g.id, 'Yemeni Bread', 'Pain yéménite', 'خبز يمني', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000034'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 345 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000089'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000090', g.id, 'Pita Bread', 'Pain pita', 'خبز بيتا', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000034'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000090'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- mandi-rice
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000035', mi.id, 'Size', 'Taille', 'الحجم', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'mandi-rice'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000091', g.id, 'Single', 'Simple', 'فردي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000035'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000091'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000092', g.id, 'Double', 'Double', 'مزدوج', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000035'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 240 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000092'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000093', g.id, 'Family Small (2–3)', 'Familial petit (2–3)', 'عائلي صغير (2–3)', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000035'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 960 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000093'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000094', g.id, 'Family Large (4–5)', 'Familial grand (4–5)', 'عائلي كبير (4–5)', 1, true, 40
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000035'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 2760 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000094'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000036', mi.id, 'Extra toppings', 'Garnitures supplémentaires', 'إضافات علوية', false, 0, 3, 20
from public.menu_items mi where mi.slug = 'mandi-rice'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000095', g.id, 'Fried Onions', 'Oignons frits', 'بصل مقلي', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000036'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000095'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000096', g.id, 'Sliced Almonds', 'Amandes effilées', 'لوز شرائح', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000036'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000096'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000097', g.id, 'Raisins', 'Raisins secs', 'زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000036'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000097'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000037', mi.id, 'Remove toppings', 'Retirer des garnitures', 'إزالة إضافات', false, 0, 3, 30
from public.menu_items mi where mi.slug = 'mandi-rice'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000098', g.id, 'No Almonds', 'Sans amandes', 'بدون لوز', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000037'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000098'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000099', g.id, 'No Fried Onions', 'Sans oignons frits', 'بدون بصل مقلي', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000037'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000099'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000100', g.id, 'No Raisins', 'Sans raisins secs', 'بدون زبيب', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000037'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000100'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000038', mi.id, 'Extra Sahawiq (hot sauce)', 'Sahawiq supplémentaire (sauce piquante)', 'سحاوق إضافي (صلصة حارة)', false, 0, 10, 40
from public.menu_items mi where mi.slug = 'mandi-rice'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000101', g.id, 'Extra Sahawiq', 'Sahawiq supplémentaire', 'سحاوق إضافي', 10, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000038'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 95 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000101'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- masoub
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000039', mi.id, 'Extra', 'Supplément', 'إضافة', false, 0, 2, 10
from public.menu_items mi where mi.slug = 'masoub'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000102', g.id, 'Cream (Qishta)', 'Crème (Qishta)', 'قشطة', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000039'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 145 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000102'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000103', g.id, 'Honey', 'Miel', 'عسل', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000039'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 145 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000103'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- date-fatteh
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000040', mi.id, 'Extra', 'Supplément', 'إضافة', false, 0, 2, 10
from public.menu_items mi where mi.slug = 'date-fatteh'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000104', g.id, 'Cream (Qishta)', 'Crème (Qishta)', 'قشطة', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000040'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 145 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000104'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000105', g.id, 'Honey', 'Miel', 'عسل', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000040'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 145 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000105'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
-- soft-drinks
insert into public.menu_item_option_groups (id, menu_item_id, name_en, name_fr, name_ar, required, min_select, max_select, sort_order)
select 'a7a20000-0000-4000-8000-000000000041', mi.id, 'Drink', 'Boisson', 'المشروب', true, 1, 1, 10
from public.menu_items mi where mi.slug = 'soft-drinks'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  required = excluded.required, min_select = excluded.min_select, max_select = excluded.max_select, sort_order = excluded.sort_order;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000106', g.id, 'Pepsi', 'Pepsi', 'Pepsi', 1, true, 10
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000106'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000107', g.id, 'Pepsi Zero', 'Pepsi Zero', 'Pepsi Zero', 1, true, 20
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000107'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000108', g.id, 'Coke', 'Coke', 'Coke', 1, true, 30
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000108'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000109', g.id, 'Coke Diet', 'Coke Diet', 'Coke Diet', 1, true, 40
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000109'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000110', g.id, '7up', '7up', '7up', 1, true, 50
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000110'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000111', g.id, 'Crush Orange', 'Crush Orange', 'Crush Orange', 1, true, 60
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000111'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000112', g.id, 'Canada Dry', 'Canada Dry', 'Canada Dry', 1, true, 70
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000112'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;
insert into public.menu_item_options (id, group_id, name_en, name_fr, name_ar, max_quantity, active, sort_order)
select 'a7a30000-0000-4000-8000-000000000113', g.id, 'Fanta Orange', 'Fanta Orange', 'Fanta Orange', 1, true, 80
from public.menu_item_option_groups g where g.id = 'a7a20000-0000-4000-8000-000000000041'
on conflict (id) do update set name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  max_quantity = excluded.max_quantity, active = excluded.active, sort_order = excluded.sort_order;
insert into public.branch_option_prices (branch_slug, option_id, price_delta_cents)
select 'ottawa', o.id, 0 from public.menu_item_options o where o.id = 'a7a30000-0000-4000-8000-000000000113'
on conflict (branch_slug, option_id) do update set price_delta_cents = excluded.price_delta_cents;

commit;
